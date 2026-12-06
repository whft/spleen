import express from 'express';
import { isRecord } from '../shared/guards.js';

const toErrorStatus = (err) => {
  const msg = String(err?.message || '');
  if (msg.includes('already exists')) return 409;
  if (msg.startsWith('Unknown ')) return 404;
  return 400;
};

export function registerMissionControlRoutes(app, { engine, requireAuthorized = null }) {
  const json = express.json({ limit: '256kb' });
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
      res.status(toErrorStatus(err)).json({ error: err?.message || 'Mission control request failed' });
    }
  };

  app.get('/api/mission-control/runs', handle(() => ({ runs: engine.listRuns() })));
  app.post('/api/mission-control/runs', json, handle((req) => engine.startRun(body(req))));
  app.get(
    '/api/mission-control/runs/:id',
    handle((req, res) => {
      const run = engine.getRunStatus(req.params.id);
      if (!run) {
        res.status(404).json({ error: `Unknown workflow run '${req.params.id}'.` });
        return null;
      }
      return run;
    }),
  );
  app.post('/api/mission-control/runs/:id/advance', json, handle((req) => engine.advanceStage(req.params.id, body(req))));
  app.post('/api/mission-control/runs/:id/approval', json, handle((req) => engine.requestApproval(req.params.id, body(req))));
  app.post('/api/mission-control/runs/:id/stop', json, handle((req) => engine.stopRun(req.params.id, body(req).reason)));
  app.get(
    '/api/mission-control/inbox',
    handle((req) => ({ items: engine.listInbox({ onlyPending: req.query?.pending === '1' }) })),
  );
  app.post('/api/mission-control/inbox/:id/resolve', json, handle((req) => engine.resolveInboxItem(req.params.id, body(req))));
  app.get(
    '/api/mission-control/artifacts',
    handle((req) => ({ artifacts: engine.listArtifacts(req.query?.runId || undefined) })),
  );
}
