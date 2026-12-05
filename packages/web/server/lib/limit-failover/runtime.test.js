import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createProviderGate } from '../execution-coordinator/provider-gate.js';
import { createLimitFailoverRuntime } from './runtime.js';
import { classifyLimitFailure, DEFAULT_EXHAUSTION_MS, isLimitError, parseLimitResetAt, parseModelSetting } from './policy.js';

const NOW = Date.parse('2026-10-20T10:00:00.000Z');
const ACCOUNT_A = { id: 'cred_a', label: 'Work' };
const ACCOUNT_B = { id: 'cred_b', label: 'Personal' };
const ACCOUNT_C = { id: 'cred_c', label: 'Spare' };

const temporaryDirectories = [];
afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => fs.rm(directory, { recursive: true, force: true })));
});

const createRuntime = ({ settings = { accountSwitchProviders: ['anthropic'] }, now = () => NOW, providerGate = null } = {}) => {
  const broadcastUiEvent = vi.fn();
  const runtime = createLimitFailoverRuntime({
    fsPromises: fs,
    path,
    instanceDir: os.tmpdir(),
    readSettings: async () => settings,
    authorizeRequest: (req) => req.headers.authorization === 'Bearer token',
    providerGate,
    broadcastUiEvent,
    now,
  });
  return { runtime, broadcastUiEvent };
};

const quotaReport = (overrides = {}) => ({
  sessionID: 'ses_1',
  providerID: 'anthropic',
  modelID: 'claude-opus',
  error: { type: 'provider.quota', message: 'usage limit reached', body: null },
  proposed: { retry: false },
  credentials: [ACCOUNT_A, ACCOUNT_B],
  activeCredentialID: ACCOUNT_A.id,
  ...overrides,
});

describe('limit failure classification', () => {
  it('counts a quota error and a rate limit that waits a minute or more', () => {
    expect(classifyLimitFailure(quotaReport(), NOW)).not.toBeNull();
    const rateLimit = (delay) => quotaReport({ error: { type: 'provider.rate-limit', message: '', body: null }, proposed: { retry: true, delay } });
    expect(classifyLimitFailure(rateLimit(15 * 60_000), NOW)).not.toBeNull();
    expect(classifyLimitFailure(rateLimit(8_000), NOW)).toBeNull();
    expect(classifyLimitFailure(quotaReport({ error: { type: 'provider.auth', message: '', body: null } }), NOW)).toBeNull();
  });

  it('reads the reset from the body, and skips an account an hour when the body says nothing', () => {
    const body = (value) => ({ type: 'provider.quota', message: '', body: JSON.stringify(value) });
    expect(parseLimitResetAt(body({ error: { resets_in_seconds: 7200 } }), NOW)).toBe(NOW + 7_200_000);
    expect(parseLimitResetAt(body({ error: { type: 'rate_limit', resets_at: '2026-10-20T12:20:00.000Z' } }), NOW)).toBe(Date.parse('2026-10-20T12:20:00.000Z'));
    expect(parseLimitResetAt(body({ resets_at: Math.floor(NOW / 1000) + 600 }), NOW)).toBe(NOW + 600_000);
    expect(parseLimitResetAt(body({ resets_at: '2026-10-19T00:00:00.000Z' }), NOW)).toBeNull();
    expect(classifyLimitFailure(quotaReport(), NOW)).toEqual({ resetAt: NOW + DEFAULT_EXHAUSTION_MS });
  });

  it('counts OpenCode free-tier exhaustion and Console spend limits as quota errors', () => {
    for (const type of ['provider.free-limit', 'provider.budget-limit', 'provider.model-budget-limit', 'provider.go-limit', 'provider.chatgpt-limit']) {
      const report = quotaReport({ providerID: 'opencode', error: { type, message: '', body: null } });
      expect(classifyLimitFailure(report, NOW)).toEqual({ resetAt: NOW + DEFAULT_EXHAUSTION_MS });
    }
  });

  it('takes the reset from retryAfterMs before the body, and ignores a zero wait', () => {
    const error = (retryAfterMs) => ({ type: 'provider.quota', message: '', body: JSON.stringify({ resets_in_seconds: 7200 }), retryAfterMs });
    expect(parseLimitResetAt(error(5 * 60_000), NOW)).toBe(NOW + 300_000);
    expect(parseLimitResetAt(error(0), NOW)).toBe(NOW + 7_200_000);
    const longRateLimit = quotaReport({
      error: { type: 'provider.rate-limit', message: '', body: null, retryAfterMs: 10 * 60_000 },
      proposed: { retry: true, delay: 10_000 },
    });
    expect(classifyLimitFailure(longRateLimit, NOW)).toEqual({ resetAt: NOW + 600_000 });
  });

  it('treats a short rate limit as a throttle even when the body names a near reset', () => {
    const report = quotaReport({
      error: { type: 'provider.rate-limit', message: '', body: JSON.stringify({ retry_after: 20 }) },
      proposed: { retry: true, delay: 20_000 },
    });
    expect(classifyLimitFailure(report, NOW)).toBeNull();
  });

  it('parses the stored fallback model, keeping slashes in the model id', () => {
    expect(parseModelSetting('openrouter/anthropic/claude-sonnet')).toEqual({ providerID: 'openrouter', id: 'anthropic/claude-sonnet' });
    expect(parseModelSetting('openai/gpt-5.6', 'high')).toEqual({ providerID: 'openai', id: 'gpt-5.6', variant: 'high' });
    expect(parseModelSetting('openai/gpt-5.6', '')).toEqual({ providerID: 'openai', id: 'gpt-5.6' });
    expect(parseModelSetting('nomodel')).toBeNull();
    expect(parseModelSetting('')).toBeNull();
  });
});

describe('limit failover decisions', () => {
  it('switches an opted-in provider to its next account, and announces it once the plugin made the switch', async () => {
    const { runtime, broadcastUiEvent } = createRuntime();
    const answer = await runtime.decide(quotaReport());
    expect(answer).toMatchObject({ action: 'activate-credential', credentialID: ACCOUNT_B.id });
    expect(broadcastUiEvent).not.toHaveBeenCalled();

    expect(runtime.settle(answer.ticket, true)).toBe(true);
    expect(broadcastUiEvent).toHaveBeenCalledWith({
      type: 'spleen:limit-failover',
      properties: { kind: 'account', sessionId: 'ses_1', providerId: 'anthropic', fromAccount: 'Work', toAccount: 'Personal' },
    });
    // A ticket settles once.
    expect(runtime.settle(answer.ticket, true)).toBe(false);
  });

  it('announces nothing for a switch the plugin could not make, and forgets it', async () => {
    let now = NOW;
    const { runtime, broadcastUiEvent } = createRuntime({ now: () => now });
    const answer = await runtime.decide(quotaReport({ sessionID: 'ses_1' }));
    runtime.settle(answer.ticket, false);
    expect(broadcastUiEvent).not.toHaveBeenCalled();
    now += 1_000;
    // B was never made active, so a failure on B is B's own: no grace retry.
    const onB = quotaReport({ sessionID: 'ses_2', credentials: [ACCOUNT_B, ACCOUNT_A], activeCredentialID: ACCOUNT_B.id });
    await expect(runtime.decide(onB)).resolves.toEqual({ action: 'none' });
  });

  it('leaves a provider the user did not opt in alone', async () => {
    const { runtime } = createRuntime({ settings: { accountSwitchProviders: ['openai'] } });
    await expect(runtime.decide(quotaReport())).resolves.toEqual({ action: 'none' });
  });

  it('ignores a short throttle', async () => {
    const { runtime } = createRuntime();
    const report = quotaReport({ error: { type: 'provider.rate-limit', message: '', body: null }, proposed: { retry: true, delay: 4_000 } });
    await expect(runtime.decide(report)).resolves.toEqual({ action: 'none' });
  });

  it('offers every stored account when no stored account is active', async () => {
    const { runtime } = createRuntime();
    // An environment key serves the provider; the stored accounts are all candidates, the last one too.
    await expect(runtime.decide(quotaReport({ credentials: [ACCOUNT_B], activeCredentialID: undefined })))
      .resolves.toMatchObject({ action: 'activate-credential', credentialID: ACCOUNT_B.id });
  });

  it('moves to the fallback model once every account has run out', async () => {
    let now = NOW;
    const { runtime, broadcastUiEvent } = createRuntime({
      settings: { accountSwitchProviders: ['anthropic'], fallbackModel: 'openai/gpt-5.6' },
      now: () => now,
    });
    await runtime.decide(quotaReport());
    now += 2 * 60_000;
    const answer = await runtime.decide(quotaReport({ credentials: [ACCOUNT_B, ACCOUNT_A], activeCredentialID: ACCOUNT_B.id }));
    expect(answer).toMatchObject({ action: 'switch-model', model: { providerID: 'openai', id: 'gpt-5.6' } });
    runtime.settle(answer.ticket, true);
    expect(broadcastUiEvent).toHaveBeenLastCalledWith({
      type: 'spleen:limit-failover',
      properties: { kind: 'model', sessionId: 'ses_1', providerId: 'anthropic', modelId: 'claude-opus', toProviderId: 'openai', toModelId: 'gpt-5.6' },
    });
  });

  it('switches to the fallback model with its thinking level', async () => {
    const { runtime } = createRuntime({ settings: { fallbackModel: 'openai/gpt-5.6', fallbackVariant: 'high' } });
    await expect(runtime.decide(quotaReport()))
      .resolves.toMatchObject({ action: 'switch-model', model: { providerID: 'openai', id: 'gpt-5.6', variant: 'high' } });
  });

  it('uses the fallback model without account switching, and stops on the fallback itself', async () => {
    const { runtime } = createRuntime({ settings: { fallbackModel: 'anthropic/claude-sonnet' } });
    await expect(runtime.decide(quotaReport()))
      .resolves.toMatchObject({ action: 'switch-model', model: { providerID: 'anthropic', id: 'claude-sonnet' } });
    await expect(runtime.decide(quotaReport({ modelID: 'claude-sonnet' }))).resolves.toEqual({ action: 'none' });
  });

  it('skips an account that ran out until its reset, then offers it again', async () => {
    let now = NOW;
    const { runtime } = createRuntime({ now: () => now });
    const three = [ACCOUNT_A, ACCOUNT_B, ACCOUNT_C];
    await runtime.decide(quotaReport({ credentials: three }));
    now += 2 * 60_000;
    await expect(runtime.decide(quotaReport({ credentials: three, activeCredentialID: ACCOUNT_B.id })))
      .resolves.toMatchObject({ action: 'activate-credential', credentialID: ACCOUNT_C.id });
    now += 2 * 60_000;
    await expect(runtime.decide(quotaReport({ credentials: three, activeCredentialID: ACCOUNT_C.id })))
      .resolves.toEqual({ action: 'none' });
    now += DEFAULT_EXHAUSTION_MS;
    await expect(runtime.decide(quotaReport({ credentials: three, activeCredentialID: ACCOUNT_C.id })))
      .resolves.toMatchObject({ action: 'activate-credential', credentialID: ACCOUNT_A.id });
  });

  it('skips an account only as long as the rate limit says to wait', async () => {
    let now = NOW;
    const { runtime } = createRuntime({ now: () => now });
    const longRateLimit = (overrides) => quotaReport({
      error: { type: 'provider.rate-limit', message: '', body: null },
      proposed: { retry: true, delay: 180_000 },
      ...overrides,
    });
    await runtime.decide(longRateLimit({}));
    now += 4 * 60_000;
    // A's three-minute wait is over, so A is the way out when B runs out.
    await expect(runtime.decide(longRateLimit({ credentials: [ACCOUNT_B, ACCOUNT_A], activeCredentialID: ACCOUNT_B.id })))
      .resolves.toMatchObject({ action: 'activate-credential', credentialID: ACCOUNT_A.id });
  });

  it('gives another session one retry on the account just switched to, without blaming it', async () => {
    let now = NOW;
    const { runtime } = createRuntime({ now: () => now });
    const first = await runtime.decide(quotaReport({ sessionID: 'ses_1' }));
    runtime.settle(first.ticket, true);
    now += 1_000;
    // ses_2's request went out with A, but the plugin reads B as active by now.
    const stale = quotaReport({ sessionID: 'ses_2', credentials: [ACCOUNT_B, ACCOUNT_A], activeCredentialID: ACCOUNT_B.id });
    await expect(runtime.decide(stale)).resolves.toEqual({ action: 'retry' });
    // A second failure on B from the same session is real: B has run out too.
    await expect(runtime.decide(stale)).resolves.toEqual({ action: 'none' });
  });

  it('switches once when two sessions report the same account together', async () => {
    const { runtime, broadcastUiEvent } = createRuntime();
    const [first, second] = await Promise.all([
      runtime.decide(quotaReport({ sessionID: 'ses_1' })),
      runtime.decide(quotaReport({ sessionID: 'ses_2' })),
    ]);
    expect(first).toMatchObject({ action: 'activate-credential', credentialID: ACCOUNT_B.id });
    expect(second).toEqual({ action: 'activate-credential', credentialID: ACCOUNT_B.id });
    runtime.settle(first.ticket, true);
    expect(broadcastUiEvent).toHaveBeenCalledTimes(1);
  });
});

describe('limit failover route', () => {
  const createApp = (options) => {
    const { runtime } = createRuntime(options);
    const app = express();
    runtime.registerRoutes(app, express);
    return app;
  };

  it('refuses a caller without the managed child token', async () => {
    await request(createApp()).post('/api/spleen/limit-failover').send(quotaReport()).expect(401);
  });

  it('refuses a malformed report', async () => {
    await request(createApp())
      .post('/api/spleen/limit-failover')
      .set('authorization', 'Bearer token')
      .send({ sessionID: 'ses_1' })
      .expect(400);
  });

  it('answers a valid report', async () => {
    const response = await request(createApp())
      .post('/api/spleen/limit-failover')
      .set('authorization', 'Bearer token')
      .send(quotaReport())
      .expect(200);
    expect(response.body).toMatchObject({ action: 'activate-credential', credentialID: ACCOUNT_B.id });
  });

  const free = { input: 0, output: 0, cache: { read: 0, write: 0 } };
  it.each([
    { label: 'cache reads cost money', cost: [{ ...free, cache: { read: 0.1, write: 0 } }], action: 'none' },
    { label: 'a larger context tier charges for cache writes', cost: [free, { ...free, tier: { type: 'context', size: 200_000 }, cache: { read: 0, write: 0.5 } }], action: 'none' },
    { label: 'cache pricing is missing', cost: [{ input: 0, output: 0 }], action: 'none' },
    { label: 'a token price is null', cost: [{ ...free, input: null }], action: 'none' },
    { label: 'all tier prices are numeric zero', cost: [free, { ...free, tier: { type: 'context', size: 200_000 } }], action: 'switch-model' },
  ])('only authorizes verified-free failover when $label', async ({ cost, action }) => {
    const settings = { freeZenFailoverEnabled: true };
    const providerGate = createProviderGate({
      now: () => NOW,
      readSettings: async () => settings,
      readModelCatalog: async () => [{
        providerID: 'opencode',
        id: 'candidate',
        modelID: 'candidate',
        cost,
      }],
    });
    try {
      const response = await request(createApp({ settings, providerGate }))
        .post('/api/spleen/limit-failover')
        .set('authorization', 'Bearer token')
        .send(quotaReport({
          providerID: 'opencode',
          modelID: 'primary',
          error: { type: 'provider.free-limit', message: 'free usage limit reached' },
          credentials: [],
          activeCredentialID: undefined,
        }))
        .expect(200);
      if (action === 'none') {
        expect(response.body).toEqual({ action: 'none' });
        expect(providerGate.listActiveFailovers()).toEqual([]);
      } else {
        expect(response.body).toMatchObject({ action, model: { providerID: 'opencode', id: 'candidate' } });
      }
    } finally {
      providerGate.close();
    }
  });

  it.each(['rejected', 'expired', 'stale', 'applied'])('persists only a current successful model settlement: %s', async (outcome) => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'spleen-failover-db-'));
    temporaryDirectories.push(directory);
    const dbPath = path.join(directory, 'provider-gate.sqlite');
    let at = NOW;
    let candidate = 'first-choice';
    const now = () => at;
    const settings = { freeZenFailoverEnabled: true };
    const openGate = () => createProviderGate({
      dbPath,
      now,
      readSettings: async () => settings,
      readModelCatalog: async () => [{ providerID: 'opencode', id: candidate, cost: [free] }],
    });
    const providerGate = openGate();
    const { runtime, broadcastUiEvent } = createRuntime({ settings, providerGate, now });
    const app = express();
    runtime.registerRoutes(app, express);
    const decide = async (action = 'switch-model') => {
      const { body } = await request(app)
        .post('/api/spleen/limit-failover')
        .set('authorization', 'Bearer token')
        .send(quotaReport({
          providerID: 'opencode',
          modelID: 'primary',
          error: { type: 'provider.free-limit', message: 'free usage limit reached' },
          credentials: [],
          activeCredentialID: undefined,
        }))
        .expect(200);
      if (action === 'none') {
        expect(body).toEqual({ action });
        return null;
      }
      expect(body).toMatchObject({ action, model: { providerID: 'opencode', id: candidate } });
      expect(body.ticket).toEqual(expect.any(String));
      return body.ticket;
    };
    const settle = async (ticket, applied, settled) => {
      await request(app)
        .post('/api/spleen/limit-failover/settle')
        .set('authorization', 'Bearer token')
        .send({ ticket, applied })
        .expect(200, { settled });
    };

    try {
      const first = await decide();
      if (outcome === 'rejected') await settle(first, false, true);
      if (outcome === 'expired') {
        at += 60_000;
        await settle(first, true, false);
      }
      if (outcome === 'stale') {
        await decide('none');
        at += 60_000;
        candidate = 'latest-choice';
        const latest = await decide();
        await settle(latest, true, true);
        await settle(first, true, false);
      }
      if (outcome === 'applied') {
        expect(providerGate.listActiveFailovers()).toEqual([]);
        at += 1_000;
        await settle(first, true, true);
      }
      await settle(first, true, false);
      expect(broadcastUiEvent).toHaveBeenCalledTimes(outcome === 'applied' || outcome === 'stale' ? 1 : 0);
      expect(providerGate.getCooldown({ providerID: 'opencode', modelID: 'primary' }).blocked).toBe(true);
    } finally {
      providerGate.close();
    }

    const reopened = openGate();
    try {
      if (outcome === 'applied' || outcome === 'stale') {
        expect(reopened.listActiveFailovers()).toEqual([expect.objectContaining({
          sessionID: 'ses_1',
          originalModelID: 'primary',
          activeModelID: candidate,
          switchedAt: at,
        })]);
      } else {
        expect(reopened.listActiveFailovers()).toEqual([]);
      }
    } finally {
      reopened.close();
    }
  });

  it('settles a ticket only for the managed child, once', async () => {
    const app = createApp();
    const decided = await request(app)
      .post('/api/spleen/limit-failover')
      .set('authorization', 'Bearer token')
      .send(quotaReport())
      .expect(200);
    await request(app).post('/api/spleen/limit-failover/settle').send({ ticket: decided.body.ticket, applied: true }).expect(401);
    await request(app).post('/api/spleen/limit-failover/settle').set('authorization', 'Bearer token').send({ ticket: 1 }).expect(400);
    const settled = await request(app)
      .post('/api/spleen/limit-failover/settle')
      .set('authorization', 'Bearer token')
      .send({ ticket: decided.body.ticket, applied: true })
      .expect(200);
    expect(settled.body).toEqual({ settled: true });
  });
});

describe('limit failover plugin', () => {
  const loadPlugin = async () => {
    const instanceDir = await fs.mkdtemp(path.join(os.tmpdir(), 'spleen-limit-failover-'));
    temporaryDirectories.push(instanceDir);
    const runtime = createLimitFailoverRuntime({ fsPromises: fs, path, instanceDir, readSettings: async () => ({}), authorizeRequest: () => true });
    const directory = await runtime.materializePlugin();
    const manifest = JSON.parse(await fs.readFile(path.join(directory, 'package.json'), 'utf8'));
    expect(manifest.exports['.']).toBe('./index.js');
    const module = await import(`${pathToFileURL(path.join(directory, 'index.js')).href}?t=${Date.now()}`);
    return module.default;
  };

  const createContext = () => {
    const hooks = {};
    return {
      hooks,
      ctx: {
        session: {
          hook: async (name, callback) => { hooks[name] = callback; },
          switchModel: vi.fn(async () => undefined),
        },
        provider: { get: vi.fn(async () => ({ location: {}, data: { id: 'anthropic', integrationID: 'anthropic' } })) },
        integration: {
          get: vi.fn(async () => ({
            location: {},
            data: { id: 'anthropic', connections: [{ type: 'env', name: 'ANTHROPIC_API_KEY' }, { type: 'credential', ...ACCOUNT_A }, { type: 'credential', ...ACCOUNT_B }] },
          })),
          connection: { active: vi.fn(async () => ({ type: 'credential', ...ACCOUNT_A })) },
        },
        credential: { activate: vi.fn(async () => undefined) },
      },
    };
  };

  const retryEvent = (type = 'provider.quota') => ({
    sessionID: 'ses_1',
    agent: 'build',
    model: { providerID: 'anthropic', id: 'claude-opus' },
    error: { type, message: 'usage limit', response: { body: '{}' }, retryAfterMs: 90_000 },
    attempt: 2,
    decision: { retry: false },
  });

  const withCallbackEnv = async (run) => {
    const saved = { url: process.env.SPLEEN_AGENT_TOOL_URL, token: process.env.SPLEEN_AGENT_TOOL_TOKEN };
    process.env.SPLEEN_AGENT_TOOL_URL = 'http://127.0.0.1:4100/api/spleen/agent-tool';
    process.env.SPLEEN_AGENT_TOOL_TOKEN = 'token';
    try {
      await run();
    } finally {
      for (const [key, value] of [['SPLEEN_AGENT_TOOL_URL', saved.url], ['SPLEEN_AGENT_TOOL_TOKEN', saved.token]]) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      vi.unstubAllGlobals();
    }
  };

  it('reports the failure with the stored accounts and activates the account the server names', async () => {
    const plugin = await loadPlugin();
    const { ctx, hooks } = createContext();
    await plugin.setup(ctx);
    await withCallbackEnv(async () => {
      const fetchMock = vi.fn(async () => new Response(JSON.stringify({ action: 'activate-credential', credentialID: ACCOUNT_B.id, ticket: 't1' })));
      vi.stubGlobal('fetch', fetchMock);
      const event = retryEvent();
      await hooks.retry(event);

      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('http://127.0.0.1:4100/api/spleen/limit-failover');
      expect(init.headers.authorization).toBe('Bearer token');
      expect(JSON.parse(init.body)).toMatchObject({
        sessionID: 'ses_1',
        providerID: 'anthropic',
        modelID: 'claude-opus',
        error: { type: 'provider.quota', body: '{}', retryAfterMs: 90_000 },
        proposed: { retry: false },
        credentials: [ACCOUNT_A, ACCOUNT_B],
        activeCredentialID: ACCOUNT_A.id,
      });
      expect(ctx.credential.activate).toHaveBeenCalledWith({ credentialID: ACCOUNT_B.id });
      expect(event.decision).toEqual({ retry: true, delay: 0 });
      const [settleUrl, settleInit] = fetchMock.mock.calls[1];
      expect(settleUrl).toBe('http://127.0.0.1:4100/api/spleen/limit-failover/settle');
      expect(JSON.parse(settleInit.body)).toEqual({ ticket: 't1', applied: true });
    });
  });

  it('reports a switch that failed and keeps OpenCode\'s decision', async () => {
    const plugin = await loadPlugin();
    const { ctx, hooks } = createContext();
    ctx.credential.activate.mockRejectedValueOnce(new Error('credential removed'));
    await plugin.setup(ctx);
    await withCallbackEnv(async () => {
      const fetchMock = vi.fn(async () => new Response(JSON.stringify({ action: 'activate-credential', credentialID: ACCOUNT_B.id, ticket: 't2' })));
      vi.stubGlobal('fetch', fetchMock);
      const event = retryEvent();
      await hooks.retry(event);
      expect(event.decision).toEqual({ retry: false });
      expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ ticket: 't2', applied: false });
    });
  });

  it('keeps only one same-session engine switch in flight even after its ticket expires', async () => {
    let at = NOW;
    let candidate = 'first-choice';
    const now = () => at;
    const settings = { freeZenFailoverEnabled: true };
    const providerGate = createProviderGate({
      now,
      readSettings: async () => settings,
      readModelCatalog: async () => [{ providerID: 'opencode', id: candidate, cost: [{ input: 0, output: 0, cache: { read: 0, write: 0 } }] }],
    });
    const app = express();
    const { runtime } = createRuntime({ settings, providerGate, now });
    runtime.registerRoutes(app, express);
    const server = app.listen(0, '127.0.0.1');
    try {
      await new Promise((resolve) => server.once('listening', resolve));
      const plugin = await loadPlugin();
      const { ctx, hooks } = createContext();
      const entered = Promise.withResolvers();
      const release = Promise.withResolvers();
      let engineModel = 'primary';
      ctx.session.switchModel.mockImplementation(async ({ model }) => {
        if (model.id === 'first-choice') {
          entered.resolve();
          await release.promise;
        }
        engineModel = model.id;
      });
      await plugin.setup(ctx);
      const event = () => ({ ...retryEvent('provider.free-limit'), model: { providerID: 'opencode', id: engineModel } });
      await withCallbackEnv(async () => {
        process.env.SPLEEN_AGENT_TOOL_URL = `http://127.0.0.1:${server.address().port}`;
        const first = hooks.retry(event());
        try {
          await Promise.race([entered.promise, first.then(() => { throw new Error('Switch did not reach the engine'); })]);
          at += 60_000;
          candidate = 'latest-choice';
          const overlap = event();
          await hooks.retry(overlap);
          expect(overlap.decision).toEqual({ retry: false });
          expect(engineModel).toBe('primary');
          expect(ctx.session.switchModel).toHaveBeenCalledTimes(1);
        } finally {
          release.resolve();
          await first;
        }
        expect(engineModel).toBe('first-choice');
        expect(providerGate.listActiveFailovers()).toEqual([]);
        await hooks.retry(event());
        expect(engineModel).toBe('latest-choice');
        expect(providerGate.listActiveFailovers()).toEqual([expect.objectContaining({ activeModelID: engineModel })]);
      });
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      providerGate.close();
    }
  });

  it('switches the session model when told to', async () => {
    const plugin = await loadPlugin();
    const { ctx, hooks } = createContext();
    await plugin.setup(ctx);
    await withCallbackEnv(async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ action: 'switch-model', model: { providerID: 'openai', id: 'gpt-5.6' } }))));
      const event = retryEvent();
      await hooks.retry(event);
      expect(ctx.session.switchModel).toHaveBeenCalledWith({ sessionID: 'ses_1', model: { providerID: 'openai', id: 'gpt-5.6' } });
      expect(event.decision).toEqual({ retry: true, delay: 0 });
    });
  });

  it("keeps OpenCode's decision for other errors, a 'none' answer, or a failed call", async () => {
    const plugin = await loadPlugin();
    const { ctx, hooks } = createContext();
    await plugin.setup(ctx);
    await withCallbackEnv(async () => {
      const fetchMock = vi.fn(async () => new Response(JSON.stringify({ action: 'none' })));
      vi.stubGlobal('fetch', fetchMock);
      const other = retryEvent('provider.internal');
      await hooks.retry(other);
      expect(fetchMock).not.toHaveBeenCalled();

      await hooks.retry(retryEvent('provider.free-limit'));
      expect(JSON.parse(fetchMock.mock.calls[0][1].body).error.type).toBe('provider.free-limit');
      await hooks.retry(retryEvent('provider.model-budget-limit'));
      expect(JSON.parse(fetchMock.mock.calls[1][1].body).error.type).toBe('provider.model-budget-limit');

      const none = retryEvent();
      await hooks.retry(none);
      expect(none.decision).toEqual({ retry: false });

      fetchMock.mockRejectedValueOnce(new Error('offline'));
      const failed = retryEvent();
      await hooks.retry(failed);
      expect(failed.decision).toEqual({ retry: false });
      expect(ctx.credential.activate).not.toHaveBeenCalled();
    });
  });

  it('detects HTTP 429 APIErrors, natural-language reset durations, and invokes onFailoverApplied', async () => {
    expect(isLimitError({ type: 'APIError', status: 429, message: 'Too many requests' })).toBe(true);
    expect(isLimitError({ type: 'APIError', message: 'You hit the usage limit, try again in 4 minutes' })).toBe(true);
    expect(isLimitError({ type: 'provider.auth', status: 401, message: 'rate limit? no invalid_api_key' })).toBe(false);
    expect(isLimitError({ type: 'provider.internal', message: 'socket hang up' })).toBe(false);

    expect(parseLimitResetAt({ message: 'Try again in 4 minutes' }, NOW)).toBe(NOW + 4 * 60_000);
    expect(parseLimitResetAt({ message: 'Quota exhausted. Resets in 2h 15m.' }, NOW)).toBe(NOW + (2 * 60 + 15) * 60_000);
    expect(parseLimitResetAt({ message: 'Please wait 90 seconds before retrying' }, NOW)).toBe(NOW + 90_000);
    expect(parseLimitResetAt({ message: 'Rate limit exceeded, retry after 45s' }, NOW)).toBe(NOW + 45_000);
    expect(parseLimitResetAt({ message: 'Resets at 2026-10-20T11:30:00Z' }, NOW)).toBe(Date.parse('2026-10-20T11:30:00Z'));

    const generic429 = classifyLimitFailure({
      sessionID: 'ses_2',
      providerID: 'anthropic',
      modelID: 'claude-opus',
      error: { type: 'APIError', status: 429, message: 'Usage limit reached, try again in 10 minutes' },
      proposed: { retry: false },
      credentials: [],
    }, NOW);
    expect(generic429).toEqual({ resetAt: NOW + 10 * 60_000 });

    const onFailoverApplied = vi.fn();
    const runtime = createLimitFailoverRuntime({
      fsPromises: fs,
      path,
      instanceDir: os.tmpdir(),
      readSettings: async () => ({ accountSwitchProviders: ['anthropic'] }),
      authorizeRequest: () => true,
      broadcastUiEvent: vi.fn(),
      onFailoverApplied,
      now: () => NOW,
    });
    const decision = await runtime.decide(quotaReport());
    expect(decision.action).toBe('activate-credential');
    expect(runtime.settle(decision.ticket, true)).toBe(true);
    expect(onFailoverApplied).toHaveBeenCalledTimes(1);
    expect(onFailoverApplied.mock.calls[0][0]).toMatchObject({ kind: 'account', sessionId: 'ses_1' });
  });
});
