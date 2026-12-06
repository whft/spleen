import { describe, expect, it } from 'vitest';
import { createSwarmCoordinator } from './coordinator.js';
import { registerSwarmWorkspaceRoutes } from './routes.js';

const createHarness = ({ authorized = true } = {}) => {
  const handlers = new Map();
  const app = {
    get: (route, ...fns) => handlers.set(`GET ${route}`, fns.at(-1)),
    post: (route, ...fns) => handlers.set(`POST ${route}`, fns.at(-1)),
    patch: (route, ...fns) => handlers.set(`PATCH ${route}`, fns.at(-1)),
  };
  const coordinator = createSwarmCoordinator({ now: () => 10_000 });
  registerSwarmWorkspaceRoutes(app, {
    coordinator,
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

describe('swarm-workspace routes', () => {
  it('blocks unauthorized callers with 401', async () => {
    const { call } = createHarness({ authorized: false });
    expect((await call('GET /api/swarm-workspace/snapshot')).statusCode).toBe(401);
    expect((await call('POST /api/swarm-workspace/workers', { body: { id: 'w1', name: 'Bee 1' } })).statusCode).toBe(401);
  });

  it('registers workers, refuses conflicting worktrees with 409, resolves task DAG, and stops cleanly', async () => {
    const { call } = createHarness();
    expect((await call('POST /api/swarm-workspace/workers', {
      body: { id: 'w1', name: 'Builder', worktreePath: 'C:/Work/wt-1', state: 'coding' },
    })).statusCode).toBe(200);

    const conflict = await call('POST /api/swarm-workspace/workers', {
      body: { id: 'w2', name: 'Duplicate', worktreePath: 'c:\\work\\wt-1\\', state: 'coding' },
    });
    expect(conflict.statusCode).toBe(409);

    await call('POST /api/swarm-workspace/tasks', { body: { id: 't1', title: 'Step 1', assigneeId: 'w1' } });
    await call('POST /api/swarm-workspace/tasks', { body: { id: 't2', title: 'Step 2', dependsOn: ['t1'] } });

    expect((await call('GET /api/swarm-workspace/tasks/ready')).body.tasks.map((t) => t.id)).toEqual(['t1']);
    await call('POST /api/swarm-workspace/tasks/:id/complete', { params: { id: 't1' } });
    expect((await call('GET /api/swarm-workspace/tasks/ready')).body.tasks.map((t) => t.id)).toEqual(['t2']);

    const stopped = await call('POST /api/swarm-workspace/stop', { body: { reason: 'done' } });
    expect(stopped.body).toEqual({ stopped: true, reason: 'done' });
    expect((await call('GET /api/swarm-workspace/tasks/ready')).body.tasks).toEqual([]);
  });
});
