import { afterEach, describe, expect, it } from 'vitest';
import { registerBotRunnerRoutes } from './routes.js';
import { createBotRunnerService } from './service.js';
import { createBotRunnerStore } from './store.js';

const stores = [];

afterEach(() => {
  for (const store of stores.splice(0)) store.close();
});

const setup = ({ authorized = true } = {}) => {
  const handlers = new Map();
  const app = {
    get: (route, ...fns) => handlers.set(`GET ${route}`, fns.at(-1)),
    post: (route, ...fns) => handlers.set(`POST ${route}`, fns.at(-1)),
    delete: (route, ...fns) => handlers.set(`DELETE ${route}`, fns.at(-1)),
  };
  const store = createBotRunnerStore({ dbPath: ':memory:' });
  stores.push(store);
  let counter = 0;
  const service = createBotRunnerService({ store, now: () => 5_000_000, createId: () => `id-${++counter}`, createToken: () => `token-${counter + 1}` });
  const guard = { calls: 0 };
  registerBotRunnerRoutes(app, {
    botRunner: service,
    requireAuthorized: async (_req, res) => {
      guard.calls += 1;
      if (!authorized) {
        res.status(401).json({ error: 'Unauthorized' });
        return false;
      }
      return true;
    },
  });
  const call = async (key, { body, params = {}, headers = {} } = {}) => {
    const res = { headersSent: false, statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(payload) { this.body = payload; this.headersSent = true; } };
    await handlers.get(key)({ body, params, headers, query: {} }, res);
    return res;
  };
  return { call, guard, service };
};

const register = async (call) => {
  const res = await call('POST /api/bot-runner/runners', {
    body: { label: 'Lab', kind: 'isolated-desktop', ownerBotId: 'bot-a', independentOfDesktop: true, allowedProjects: ['C:/Work/App'] },
  });
  return { runnerId: res.body.runner.id, token: res.body.token };
};

const beat = (call, runnerId, token) => call('POST /api/bot-runner/runners/:id/heartbeat', { params: { id: runnerId }, headers: { authorization: `Bearer ${token}` } });

describe('bot-runner routes', () => {
  it('stops every operator route at the auth guard and runs none of them', async () => {
    const { call, guard, service } = setup({ authorized: false });
    const keys = [
      ['GET /api/bot-runner/status'],
      ['POST /api/bot-runner/runners', { body: {} }],
      ['POST /api/bot-runner/runners/:id/projects', { params: { id: 'x' }, body: {} }],
      ['DELETE /api/bot-runner/runners/:id', { params: { id: 'x' } }],
      ['POST /api/bot-runner/leases', { body: {} }],
      ['POST /api/bot-runner/leases/renew', { body: {} }],
      ['POST /api/bot-runner/leases/release', { body: {} }],
      ['POST /api/bot-runner/leases/verify', { body: {} }],
      ['POST /api/bot-runner/emergency-stop', { body: {} }],
      ['POST /api/bot-runner/resume', { body: {} }],
    ];
    for (const [key, options] of keys) expect((await call(key, options)).statusCode, key).toBe(401);
    expect(guard.calls).toBe(keys.length);
    expect(service.getStatus()).toEqual({ stop: null, runners: [] });
  });

  it('answers the runner heartbeat with its token alone, and refuses a missing or wrong one', async () => {
    const { call, guard } = setup();
    const { runnerId, token } = await register(call);
    const before = guard.calls;
    expect((await beat(call, runnerId, token)).body).toMatchObject({ online: true });
    expect(guard.calls).toBe(before);
    expect((await beat(call, runnerId, 'wrong')).statusCode).toBe(401);
    expect((await call('POST /api/bot-runner/runners/:id/heartbeat', { params: { id: runnerId } })).statusCode).toBe(401);
  });

  it('maps refusals to their status: offline 503, unknown 404, not owner and wrong project 403, busy 409, bad input 400', async () => {
    const { call } = setup();
    const { runnerId, token } = await register(call);
    const lease = { runnerId, botId: 'bot-a', botRevision: 1, sessionId: 'ses_1', projectPath: 'C:/Work/App' };
    const acquire = (overrides) => call('POST /api/bot-runner/leases', { body: { ...lease, ...overrides } });

    expect((await acquire()).statusCode).toBe(503);
    await beat(call, runnerId, token);
    expect((await acquire({ runnerId: 'missing' })).statusCode).toBe(404);
    expect((await acquire({ botId: 'bot-b' })).statusCode).toBe(403);
    expect((await acquire({ projectPath: 'C:/Work/Other' })).statusCode).toBe(403);
    expect((await acquire({ botRevision: 'one' })).statusCode).toBe(400);
    expect((await call('POST /api/bot-runner/leases', { body: 'not an object' })).statusCode).toBe(400);
    const granted = await acquire();
    expect(granted.statusCode).toBe(200);
    expect((await acquire({ sessionId: 'ses_2' })).statusCode).toBe(409);
    expect((await acquire({ sessionId: 'ses_2' })).body.error.code).toBe('RUNNER_BUSY');
  });

  it('runs a lease through verify, a cross-project denial, release and an emergency stop', async () => {
    const { call } = setup();
    const { runnerId, token } = await register(call);
    await beat(call, runnerId, token);
    const { body: granted } = await call('POST /api/bot-runner/leases', {
      body: { runnerId, botId: 'bot-a', botRevision: 1, sessionId: 'ses_1', projectPath: 'C:/Work/App' },
    });
    const holder = { runnerId, leaseId: granted.leaseId, sessionId: 'ses_1' };
    expect((await call('POST /api/bot-runner/leases/verify', { body: { ...holder, projectPath: 'C:/Work/App/src' } })).body.ok).toBe(true);
    const crossed = await call('POST /api/bot-runner/leases/verify', { body: { ...holder, projectPath: 'C:/Work/Docs' } });
    expect(crossed.statusCode).toBe(403);
    expect(crossed.body.error.code).toBe('PROJECT_NOT_ALLOWED');
    const stranger = await call('POST /api/bot-runner/leases/release', { body: { ...holder, sessionId: 'ses_2' } });
    expect(stranger.statusCode).toBe(403);
    expect(stranger.body.error.code).toBe('LEASE_NOT_HELD');

    expect((await call('POST /api/bot-runner/emergency-stop', { body: { reason: 'test' } })).body).toEqual({ stopped: true, revoked: 1 });
    expect((await call('POST /api/bot-runner/leases/verify', { body: { ...holder, projectPath: 'C:/Work/App' } })).statusCode).toBe(403);
    const blocked = await call('POST /api/bot-runner/leases', { body: { runnerId, botId: 'bot-a', botRevision: 1, sessionId: 'ses_3', projectPath: 'C:/Work/App' } });
    expect(blocked.body.error.code).toBe('STOPPED');
    await call('POST /api/bot-runner/resume', { body: {} });
    expect((await call('GET /api/bot-runner/status')).body.stop).toBeNull();
  });

  it('never returns the runner token or a lease secret from the status route', async () => {
    const { call } = setup();
    const { runnerId, token } = await register(call);
    await beat(call, runnerId, token);
    const { body: granted } = await call('POST /api/bot-runner/leases', {
      body: { runnerId, botId: 'bot-a', botRevision: 1, sessionId: 'ses_1', projectPath: 'C:/Work/App' },
    });
    const status = JSON.stringify((await call('GET /api/bot-runner/status')).body);
    expect(status).not.toContain(token);
    expect(status).not.toContain(granted.leaseId);
    expect(status).not.toContain('tokenHash');
  });
});
