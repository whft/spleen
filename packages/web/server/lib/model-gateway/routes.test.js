import { describe, expect, it, vi } from 'vitest';
import { registerModelGatewayRoutes } from './routes.js';

const createHarness = ({ authorized = true } = {}) => {
  const handlers = new Map();
  const app = {
    get: (route, ...fns) => handlers.set(`GET ${route}`, fns.at(-1)),
    post: (route, ...fns) => handlers.set(`POST ${route}`, fns.at(-1)),
  };
  const runtime = {
    getStatus: vi.fn(async () => ({ running: false, host: '127.0.0.1', port: 4789 })),
    start: vi.fn(async () => ({ running: true })),
    stop: vi.fn(async () => ({ running: false })),
    getModels: vi.fn(async () => ({ data: [] })),
    getCooldowns: vi.fn(async () => ({ cooldowns: [] })),
    getUsage: vi.fn(async () => ({ requests: 0 })),
    updateConfig: vi.fn(async (body) => ({ updated: body })),
    setupClient: vi.fn(async (client) => ({ client, configured: true })),
    undoClient: vi.fn(async (client) => ({ client, restored: true })),
  };
  registerModelGatewayRoutes(app, {
    runtime,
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
  return { call, runtime };
};

describe('model-gateway routes', () => {
  it('enforces requireAuthorized on every route without double-sending headers', async () => {
    const { call, runtime } = createHarness({ authorized: false });
    const keys = [
      ['GET /api/model-gateway/status'],
      ['POST /api/model-gateway/start'],
      ['POST /api/model-gateway/stop'],
      ['GET /api/model-gateway/models'],
      ['GET /api/model-gateway/cooldowns'],
      ['GET /api/model-gateway/usage'],
      ['POST /api/model-gateway/config'],
      ['POST /api/model-gateway/setup/:client', { params: { client: 'codex' } }],
      ['POST /api/model-gateway/undo/:client', { params: { client: 'codex' } }],
    ];
    for (const [key, opts] of keys) {
      expect((await call(key, opts)).statusCode, key).toBe(401);
    }
    expect(runtime.start).not.toHaveBeenCalled();
    expect(runtime.setupClient).not.toHaveBeenCalled();
  });

  it('rejects unsupported client names with 400 and forwards valid client setup', async () => {
    const { call, runtime } = createHarness({ authorized: true });
    expect((await call('POST /api/model-gateway/setup/:client', { params: { client: 'unknown' } })).statusCode).toBe(400);
    const ok = await call('POST /api/model-gateway/setup/:client', { params: { client: 'claude-code' } });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toEqual({ client: 'claude-code', configured: true });
    expect(runtime.setupClient).toHaveBeenCalledWith('claude-code', {});
  });
});
