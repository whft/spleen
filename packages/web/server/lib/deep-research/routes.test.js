import { describe, expect, it } from 'vitest';
import { registerDeepResearchRoutes } from './routes.js';

const createHarness = ({ authorized = true } = {}) => {
  const handlers = new Map();
  const app = {
    get: (route, ...fns) => handlers.set(`GET ${route}`, fns.at(-1)),
    post: (route, ...fns) => handlers.set(`POST ${route}`, fns.at(-1)),
  };
  registerDeepResearchRoutes(app, {
    now: () => 30_000,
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

describe('deep-research routes', () => {
  it('blocks unauthorized callers with 401', async () => {
    const { call } = createHarness({ authorized: false });
    expect((await call('GET /api/deep-research/sessions')).statusCode).toBe(401);
    expect((await call('POST /api/deep-research/sessions', { body: { query: 'test' } })).statusCode).toBe(401);
  });

  it('deduplicates canonical URLs, rejects unverified citations with 400, and synthesizes a grounded report', async () => {
    const { call } = createHarness();
    const created = await call('POST /api/deep-research/sessions', { body: { query: 'OpenCode Zen pricing' } });
    expect(created.statusCode).toBe(200);
    const id = created.body.id;

    const src1 = await call('POST /api/deep-research/sessions/:id/sources', {
      params: { id },
      body: { url: 'https://opencode.ai/docs?utm_source=test#top', title: 'OpenCode Docs' },
    });
    const src2 = await call('POST /api/deep-research/sessions/:id/sources', {
      params: { id },
      body: { url: 'https://opencode.ai/docs', title: 'Duplicate' },
    });
    expect(src2.body.deduplicated).toBe(true);

    const bad = await call('POST /api/deep-research/sessions/:id/findings', {
      params: { id },
      body: { claim: 'Unsupported claim', citationIds: ['src_999'] },
    });
    expect(bad.statusCode).toBe(400);

    const finding = await call('POST /api/deep-research/sessions/:id/findings', {
      params: { id },
      body: { claim: 'OpenCode Zen exposes live pricing metadata.', citationIds: [src1.body.id] },
    });
    expect(finding.statusCode).toBe(200);

    const report = await call('GET /api/deep-research/sessions/:id/report', { params: { id } });
    expect(report.statusCode).toBe(200);
    expect(report.body.markdown).toContain('[1]');
    expect(report.body.markdown).toContain('https://opencode.ai/docs');

    const sourcesList = await call('GET /api/deep-research/sessions/:id/sources', { params: { id } });
    expect(sourcesList.statusCode).toBe(200);
    expect(sourcesList.body.sources).toHaveLength(1);

    const findingsList = await call('GET /api/deep-research/sessions/:id/findings', { params: { id } });
    expect(findingsList.statusCode).toBe(200);
    expect(findingsList.body.findings).toHaveLength(1);

    expect((await call('GET /api/deep-research/sessions/:id/report', { params: { id: 'missing' } })).statusCode).toBe(404);
  });
});
