import { describe, expect, it, vi } from 'vitest';
import { registerComputerUseRoutes } from './routes.js';

const setup = (enabled) => {
  const handlers = new Map();
  const app = {
    get: (route, ...fns) => handlers.set(`GET ${route}`, fns.at(-1)),
    post: (route, ...fns) => handlers.set(`POST ${route}`, fns.at(-1)),
  };
  const computerUse = { act: vi.fn(async () => ({ ok: true })), getStatus: vi.fn(async () => ({ ok: true })) };
  registerComputerUseRoutes(app, { computerUse, isEnabled: async () => enabled });
  const call = async (key) => {
    const res = { headersSent: false, statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; this.headersSent = true; } };
    await handlers.get(key)({ body: {}, query: {} }, res);
    return { res, computerUse };
  };
  return { call, computerUse };
};

describe('computer-use routes gate', () => {
  it('refuses act and observe while the setting is off, but still serves status', async () => {
    const { call, computerUse } = setup(false);
    expect((await call('POST /api/computer-use/act')).res.statusCode).toBe(403);
    expect((await call('POST /api/computer-use/observe')).res.statusCode).toBe(403);
    expect(computerUse.act).not.toHaveBeenCalled();
    expect((await call('GET /api/computer-use/status')).res.statusCode).toBe(200);
  });

  it('runs act once the setting is on', async () => {
    const { call, computerUse } = setup(true);
    expect((await call('POST /api/computer-use/act')).res.statusCode).toBe(200);
    expect(computerUse.act).toHaveBeenCalledTimes(1);
  });
});
