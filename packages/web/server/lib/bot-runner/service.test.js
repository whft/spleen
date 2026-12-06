import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { HEARTBEAT_TTL_MS, LEASE_DEFAULT_TTL_MS, isProjectInside, normalizeProjectPath } from './contract.js';
import { createBotRunnerService } from './service.js';
import { createBotRunnerStore } from './store.js';

const stores = [];
const dirs = [];

const setup = ({ dbPath = ':memory:' } = {}) => {
  const clock = { at: 1_000_000 };
  const store = createBotRunnerStore({ dbPath });
  stores.push(store);
  let counter = 0;
  const service = createBotRunnerService({
    store,
    now: () => clock.at,
    createId: () => `id-${++counter}`,
    createToken: () => `token-${counter + 1}`,
  });
  return { service, store, clock };
};

afterEach(() => {
  for (const store of stores.splice(0)) {
    try { store.close(); } catch {}
  }
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const runnerInput = (overrides = {}) => ({
  label: 'Lab desktop',
  kind: 'isolated-desktop',
  ownerBotId: 'bot-a',
  independentOfDesktop: true,
  allowedProjects: ['C:\\Work\\App'],
  ...overrides,
});

const online = (overrides = {}) => {
  const ctx = setup();
  const { runner, token } = ctx.service.registerRunner(runnerInput(overrides));
  ctx.service.heartbeat({ runnerId: runner.id, token });
  return { ...ctx, runner, token };
};

const lease = (runner, overrides = {}) => ({
  runnerId: runner.id,
  botId: 'bot-a',
  botRevision: 2,
  sessionId: 'ses_1',
  projectPath: 'c:/work/app',
  ...overrides,
});

const code = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.code;
  }
  return null;
};

describe('project paths', () => {
  it('normalizes slash style and drive-letter case, and keeps POSIX case', () => {
    expect(normalizeProjectPath('C:\\Work\\App\\')).toBe('c:/work/app');
    expect(normalizeProjectPath('/Srv/App//src/')).toBe('/Srv/App/src');
  });

  it.each([
    ['relative', 'work/app'],
    ['parent segment', 'C:/work/../secret'],
    ['dot segment', '/work/./app'],
    ['drive root', 'C:\\'],
    ['posix root', '/'],
    ['UNC share', '\\\\server\\share\\app'],
    ['drive-relative', 'C:work'],
    ['alternate stream', 'C:/work/app:stream'],
    ['trailing dot', 'C:/work/app.'],
    ['not text', 42],
  ])('refuses %s', (_name, input) => {
    expect(normalizeProjectPath(input)).toBeNull();
  });

  it('matches whole folders only, not a shared name prefix', () => {
    expect(isProjectInside('c:/work/app/src', ['c:/work/app'])).toBe(true);
    expect(isProjectInside('c:/work/app', ['c:/work/app'])).toBe(true);
    expect(isProjectInside('c:/work/app2', ['c:/work/app'])).toBe(false);
  });
});

describe('registration', () => {
  it('returns the token once and never lists it', () => {
    const { service } = setup();
    const { runner, token } = service.registerRunner(runnerInput());
    expect(token).toBe('token-1');
    expect(JSON.stringify(service.getStatus())).not.toContain(token);
    expect(JSON.stringify(runner)).not.toContain('tokenHash');
    expect(runner.allowedProjects).toEqual(['c:/work/app']);
    expect(runner.online).toBe(false);
  });

  it('refuses a bad kind, a missing flag, empty or unsafe projects and an overlong label', () => {
    const { service } = setup();
    expect(code(() => service.registerRunner(runnerInput({ kind: 'this-desktop' })))).toBe('INVALID_INPUT');
    expect(code(() => service.registerRunner(runnerInput({ independentOfDesktop: undefined })))).toBe('INVALID_INPUT');
    expect(code(() => service.registerRunner(runnerInput({ allowedProjects: [] })))).toBe('INVALID_INPUT');
    expect(code(() => service.registerRunner(runnerInput({ allowedProjects: ['C:\\'] })))).toBe('INVALID_INPUT');
    expect(code(() => service.registerRunner(runnerInput({ allowedProjects: ['C:/work', '../x'] })))).toBe('INVALID_INPUT');
    expect(code(() => service.registerRunner(runnerInput({ label: 'x'.repeat(61) })))).toBe('INVALID_INPUT');
    expect(service.getStatus().runners).toEqual([]);
  });

  it('stops at the runner limit', () => {
    const { service } = setup();
    for (let i = 0; i < 16; i += 1) service.registerRunner(runnerInput());
    expect(code(() => service.registerRunner(runnerInput()))).toBe('LIMIT_REACHED');
  });
});

describe('availability', () => {
  it('refuses a runner that never reported in, and one whose heartbeat went stale, with no fallback', () => {
    const { service, clock } = setup();
    const { runner, token } = service.registerRunner(runnerInput());
    expect(code(() => service.acquireLease(lease(runner)))).toBe('RUNNER_OFFLINE');
    service.heartbeat({ runnerId: runner.id, token });
    expect(service.acquireLease(lease(runner)).leaseId).toBeTruthy();
    service.releaseLease({ runnerId: runner.id, leaseId: 'id-2', sessionId: 'ses_1' });
    clock.at += HEARTBEAT_TTL_MS + 1;
    expect(code(() => service.acquireLease(lease(runner)))).toBe('RUNNER_OFFLINE');
    expect(service.getStatus().runners[0].online).toBe(false);
  });

  it('refuses a heartbeat with a wrong token or an unknown runner', () => {
    const { service, runner, token } = online();
    expect(code(() => service.heartbeat({ runnerId: runner.id, token: 'nope' }))).toBe('BAD_RUNNER_TOKEN');
    expect(code(() => service.heartbeat({ runnerId: runner.id, token: '' }))).toBe('BAD_RUNNER_TOKEN');
    expect(code(() => service.heartbeat({ runnerId: 'missing', token }))).toBe('BAD_RUNNER_TOKEN');
  });
});

describe('acquire', () => {
  it('grants a lease for the owner Bot in an allowed project, and reports it without the lease secret', () => {
    const { service, runner } = online();
    const granted = service.acquireLease(lease(runner));
    expect(granted.lease).toMatchObject({ botId: 'bot-a', botRevision: 2, sessionId: 'ses_1', projectPath: 'c:/work/app', expiresAt: 1_000_000 + LEASE_DEFAULT_TTL_MS });
    const status = JSON.stringify(service.getStatus());
    expect(status).toContain('ses_1');
    expect(status).not.toContain(granted.leaseId);
  });

  it('refuses an unknown runner, another Bot, and unusable input', () => {
    const { service, runner } = online();
    expect(code(() => service.acquireLease(lease({ id: 'missing' })))).toBe('RUNNER_UNKNOWN');
    expect(code(() => service.acquireLease(lease(runner, { botId: 'bot-b' })))).toBe('RUNNER_NOT_OWNER');
    expect(code(() => service.acquireLease(lease(runner, { botRevision: 0 })))).toBe('INVALID_INPUT');
    expect(code(() => service.acquireLease(lease(runner, { sessionId: '' })))).toBe('INVALID_INPUT');
    expect(code(() => service.acquireLease(lease(runner, { ttlMs: 'soon' })))).toBe('INVALID_INPUT');
  });

  it('refuses projects outside the runner list: other folder, name prefix, traversal and the parent', () => {
    const { service, runner } = online();
    expect(code(() => service.acquireLease(lease(runner, { projectPath: 'C:/Work/Other' })))).toBe('PROJECT_NOT_ALLOWED');
    expect(code(() => service.acquireLease(lease(runner, { projectPath: 'C:/Work/App2' })))).toBe('PROJECT_NOT_ALLOWED');
    expect(code(() => service.acquireLease(lease(runner, { projectPath: 'C:/Work/App/../Secret' })))).toBe('INVALID_INPUT');
    expect(code(() => service.acquireLease(lease(runner, { projectPath: 'C:/Work' })))).toBe('PROJECT_NOT_ALLOWED');
    expect(service.getStatus().runners[0].lease).toBeNull();
  });

  it('allows a subfolder and the same folder spelled with another case and slash style', () => {
    const { service, runner } = online();
    expect(service.acquireLease(lease(runner, { projectPath: 'C:\\WORK\\app\\src' })).lease.projectPath).toBe('c:/work/app/src');
  });

  it('refuses a second lease while one is active, and clamps the lifetime', () => {
    const { service, runner } = online();
    const first = service.acquireLease(lease(runner, { ttlMs: 1 }));
    expect(first.lease.expiresAt - first.lease.acquiredAt).toBe(5_000);
    expect(code(() => service.acquireLease(lease(runner, { sessionId: 'ses_2' })))).toBe('RUNNER_BUSY');
  });
});

describe('holder checks', () => {
  it('lets only the holder renew, verify or release, and a refusal leaves the lease alone', () => {
    const { service, runner } = online();
    const { leaseId } = service.acquireLease(lease(runner));
    const holder = { runnerId: runner.id, leaseId, sessionId: 'ses_1' };
    const wrongSecret = { ...holder, leaseId: 'guess' };
    const wrongSession = { ...holder, sessionId: 'ses_2' };
    for (const call of [service.renewLease, service.releaseLease, (input) => service.verifyLease({ ...input, projectPath: 'c:/work/app' })]) {
      expect(code(() => call(wrongSecret))).toBe('LEASE_NOT_HELD');
      expect(code(() => call(wrongSession))).toBe('LEASE_NOT_HELD');
    }
    expect(service.getStatus().runners[0].lease.sessionId).toBe('ses_1');
    expect(service.verifyLease({ ...holder, projectPath: 'c:/work/app' }).ok).toBe(true);
    expect(service.releaseLease(holder)).toEqual({ released: true });
    expect(service.getStatus().runners[0].lease).toBeNull();
    expect(code(() => service.releaseLease(holder))).toBe('LEASE_NOT_HELD');
  });

  it('denies an action in another project even when the runner allows both', () => {
    const { service, runner } = online({ allowedProjects: ['C:/Work/App', 'C:/Work/Docs'] });
    const { leaseId } = service.acquireLease(lease(runner));
    const holder = { runnerId: runner.id, leaseId, sessionId: 'ses_1' };
    expect(service.verifyLease({ ...holder, projectPath: 'C:/Work/App/src' }).ok).toBe(true);
    expect(code(() => service.verifyLease({ ...holder, projectPath: 'C:/Work/Docs' }))).toBe('PROJECT_NOT_ALLOWED');
    expect(code(() => service.verifyLease({ ...holder, projectPath: 'C:/Work/App/../Docs' }))).toBe('PROJECT_NOT_ALLOWED');
    expect(code(() => service.verifyLease({ ...holder, projectPath: undefined }))).toBe('PROJECT_NOT_ALLOWED');
  });

  it('renews before expiry and refuses after it, and an expired lease frees the runner for a new holder', () => {
    const { service, runner, clock, token } = online();
    const { leaseId } = service.acquireLease(lease(runner, { ttlMs: 10_000 }));
    const holder = { runnerId: runner.id, leaseId, sessionId: 'ses_1' };
    clock.at += 9_000;
    expect(service.renewLease({ ...holder, ttlMs: 10_000 }).lease.expiresAt).toBe(clock.at + 10_000);
    clock.at += 10_001;
    service.heartbeat({ runnerId: runner.id, token });
    expect(code(() => service.renewLease(holder))).toBe('LEASE_EXPIRED');
    expect(code(() => service.verifyLease({ ...holder, projectPath: 'c:/work/app' }))).toBe('LEASE_NOT_HELD');
    const next = service.acquireLease(lease(runner, { sessionId: 'ses_2' }));
    expect(code(() => service.renewLease(holder))).toBe('LEASE_NOT_HELD');
    expect(service.renewLease({ runnerId: runner.id, leaseId: next.leaseId, sessionId: 'ses_2' }).lease.sessionId).toBe('ses_2');
  });

  it('refuses to renew or verify once the runner goes offline', () => {
    const { service, runner, clock } = online();
    const { leaseId } = service.acquireLease(lease(runner, { ttlMs: 900_000 }));
    const holder = { runnerId: runner.id, leaseId, sessionId: 'ses_1' };
    clock.at += HEARTBEAT_TTL_MS + 1;
    expect(code(() => service.renewLease(holder))).toBe('RUNNER_OFFLINE');
    expect(code(() => service.verifyLease({ ...holder, projectPath: 'c:/work/app' }))).toBe('RUNNER_OFFLINE');
  });
});

describe('emergency stop', () => {
  it('revokes every lease, blocks new ones until resumed, and survives a restart', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-runner-'));
    dirs.push(dir);
    const dbPath = path.join(dir, 'bot-runner.sqlite3');
    const ctx = setup({ dbPath });
    const first = ctx.service.registerRunner(runnerInput());
    const second = ctx.service.registerRunner(runnerInput({ ownerBotId: 'bot-b' }));
    ctx.service.heartbeat({ runnerId: first.runner.id, token: first.token });
    ctx.service.heartbeat({ runnerId: second.runner.id, token: second.token });
    const { leaseId } = ctx.service.acquireLease(lease(first.runner));
    ctx.service.acquireLease(lease(second.runner, { botId: 'bot-b', sessionId: 'ses_9' }));

    expect(ctx.service.emergencyStop('  user pressed stop  ')).toEqual({ stopped: true, revoked: 2 });
    expect(ctx.service.getStatus().stop).toMatchObject({ reason: 'user pressed stop' });
    expect(code(() => ctx.service.verifyLease({ runnerId: first.runner.id, leaseId, sessionId: 'ses_1', projectPath: 'c:/work/app' }))).toBe('LEASE_NOT_HELD');
    expect(code(() => ctx.service.acquireLease(lease(first.runner)))).toBe('STOPPED');

    ctx.store.close();
    const reopened = setup({ dbPath });
    reopened.clock.at = ctx.clock.at;
    expect(reopened.service.getStatus().stop).toMatchObject({ reason: 'user pressed stop' });
    expect(reopened.service.getStatus().runners).toHaveLength(2);
    expect(code(() => reopened.service.acquireLease(lease(first.runner)))).toBe('STOPPED');
    expect(reopened.service.resume()).toEqual({ stopped: false });
    reopened.service.heartbeat({ runnerId: first.runner.id, token: first.token });
    expect(reopened.service.acquireLease(lease(first.runner)).leaseId).toBeTruthy();
  });
});

describe('changing runners', () => {
  it('narrowing the allowed projects revokes a lease that no longer fits, and widening grants nothing by itself', () => {
    const { service, runner } = online({ allowedProjects: ['C:/Work/App', 'C:/Work/Docs'] });
    service.acquireLease(lease(runner));
    expect(service.setAllowedProjects(runner.id, ['C:/Work/Docs']).lease).toBeNull();
    expect(code(() => service.acquireLease(lease(runner)))).toBe('PROJECT_NOT_ALLOWED');
    service.acquireLease(lease(runner, { projectPath: 'C:/Work/Docs/guide' }));
    expect(service.setAllowedProjects(runner.id, ['C:/Work/Docs', 'C:/Work/App']).lease.projectPath).toBe('c:/work/docs/guide');
    expect(code(() => service.setAllowedProjects(runner.id, ['C:/']))).toBe('INVALID_INPUT');
  });

  it('removing a runner drops its lease and refuses its old token', () => {
    const { service, runner, token } = online();
    const { leaseId } = service.acquireLease(lease(runner));
    expect(service.removeRunner(runner.id)).toEqual({ removed: runner.id });
    expect(code(() => service.verifyLease({ runnerId: runner.id, leaseId, sessionId: 'ses_1', projectPath: 'c:/work/app' }))).toBe('RUNNER_UNKNOWN');
    expect(code(() => service.heartbeat({ runnerId: runner.id, token }))).toBe('BAD_RUNNER_TOKEN');
    expect(code(() => service.removeRunner(runner.id))).toBe('RUNNER_UNKNOWN');
  });
});
