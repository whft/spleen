import { describe, expect, it } from 'vitest';
import { createMissionControlEngine } from './engine.js';
import { registerMissionControlRoutes } from './routes.js';

const createHarness = ({ authorized = true } = {}) => {
  const handlers = new Map();
  const app = {
    get: (route, ...fns) => handlers.set(`GET ${route}`, fns.at(-1)),
    post: (route, ...fns) => handlers.set(`POST ${route}`, fns.at(-1)),
  };
  const engine = createMissionControlEngine({ now: () => 20_000 });
  registerMissionControlRoutes(app, {
    engine,
    requireAuthorized: async (_req, res) => {
      if (!authorized) {
        res.status(401).json({ error: 'Unauthorized' });
        return false;
      }
      return true;
    },
  });
  const call = async (key, { body = {}, params = {}, query = {} } = {}) => {
    const res = {
      headersSent: false,
      statusCode: 200,
      body: null,
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.body = payload; this.headersSent = true; },
    };
    await handlers.get(key)({ body, params, query }, res);
    return res;
  };
  return { call };
};

describe('mission-control routes', () => {
  it('blocks unauthorized callers with 401', async () => {
    const { call } = createHarness({ authorized: false });
    expect((await call('GET /api/mission-control/runs')).statusCode).toBe(401);
    expect((await call('POST /api/mission-control/runs', { body: { title: 'Release' } })).statusCode).toBe(401);
  });

  it('executes bounded plan -> build -> review run with inbox approval and linked artifacts', async () => {
    const { call } = createHarness();
    const created = await call('POST /api/mission-control/runs', { body: { id: 'run-1', title: 'v2 Integration', maxSteps: 5 } });
    expect(created.statusCode).toBe(200);
    expect(created.body.currentStage).toBe('plan');

    await call('POST /api/mission-control/runs/:id/advance', {
      params: { id: 'run-1' },
      body: { summary: 'Planned', artifact: { kind: 'plan', title: 'Plan', content: 'ok' } },
    });

    const approval = await call('POST /api/mission-control/runs/:id/approval', {
      params: { id: 'run-1' },
      body: { title: 'Approve build' },
    });
    expect((await call('GET /api/mission-control/inbox', { query: { pending: '1' } })).body.items).toHaveLength(1);

    await call('POST /api/mission-control/inbox/:id/resolve', {
      params: { id: approval.body.id },
      body: { decision: 'approve' },
    });

    await call('POST /api/mission-control/runs/:id/advance', { params: { id: 'run-1' }, body: { summary: 'Built' } });
    const done = await call('POST /api/mission-control/runs/:id/advance', { params: { id: 'run-1' }, body: { summary: 'Reviewed' } });
    expect(done.body.status).toBe('complete');
    expect((await call('GET /api/mission-control/artifacts', { query: { runId: 'run-1' } })).body.artifacts).toHaveLength(1);
    expect((await call('GET /api/mission-control/runs/:id', { params: { id: 'missing' } })).statusCode).toBe(404);
  });
});
