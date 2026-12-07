import express from 'express';
import { isRecord } from '../shared/guards.js';
import { createDeepResearchSession } from './session.js';

const MAX_ACTIVE_SESSIONS = 100;

export function registerDeepResearchRoutes(app, { requireAuthorized = null, now = () => Date.now() } = {}) {
  const json = express.json({ limit: '256kb' });
  const sessions = new Map();
  let seq = 0;

  const body = (req) => (isRecord(req.body) ? req.body : {});

  const handle = (fn) => async (req, res) => {
    if (requireAuthorized) {
      const ok = await requireAuthorized(req, res);
      if (!ok) {
        if (!res.headersSent) res.status(401).json({ error: 'Unauthorized' });
        return;
      }
    }
    try {
      const result = await fn(req, res);
      if (!res.headersSent) res.json(result);
    } catch (err) {
      const msg = String(err?.message || 'Deep research request failed');
      const status = msg.startsWith('Unknown ') ? 404 : 400;
      res.status(status).json({ error: msg });
    }
  };

  const requireSession = (id) => {
    const entry = sessions.get(id);
    if (!entry) throw new Error(`Unknown research session '${id}'.`);
    return entry;
  };

  app.get(
    '/api/deep-research/sessions',
    handle(() => ({
      sessions: Array.from(sessions.values()).map(({ id, query, createdAt, session }) => {
        const report = session.synthesizeReport();
        return { id, query, createdAt, sourceCount: report.sourceCount, findingCount: report.findingCount };
      }),
    })),
  );

  app.post(
    '/api/deep-research/sessions',
    json,
    handle((req) => {
      if (sessions.size >= MAX_ACTIVE_SESSIONS) {
        const oldestKey = sessions.keys().next().value;
        if (oldestKey) sessions.delete(oldestKey);
      }
      const payload = body(req);
      const session = createDeepResearchSession({
        query: payload.query,
        maxSources: payload.maxSources,
        now,
      });
      const id = `research_${++seq}`;
      const entry = { id, query: String(payload.query).trim(), createdAt: now(), session };
      sessions.set(id, entry);
      return { id: entry.id, query: entry.query, createdAt: entry.createdAt };
    }),
  );

  app.post(
    '/api/deep-research/sessions/:id/sources',
    json,
    handle((req) => requireSession(req.params.id).session.recordSource(body(req))),
  );

  app.post(
    '/api/deep-research/sessions/:id/findings',
    json,
    handle((req) => requireSession(req.params.id).session.recordFinding(body(req))),
  );

  app.get(
    '/api/deep-research/sessions/:id/sources',
    handle((req) => ({ sources: requireSession(req.params.id).session.synthesizeReport().sources })),
  );

  app.get(
    '/api/deep-research/sessions/:id/findings',
    handle((req) => ({ findings: requireSession(req.params.id).session.synthesizeReport().findings })),
  );

  app.get(
    '/api/deep-research/sessions/:id/report',
    handle((req) => requireSession(req.params.id).session.synthesizeReport()),
  );
}
