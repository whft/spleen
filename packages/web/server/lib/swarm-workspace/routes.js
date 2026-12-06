import express from 'express';
import { isRecord } from '../shared/guards.js';

const toErrorStatus = (err) => {
  const msg = String(err?.message || '');
  if (msg.startsWith('Worktree conflict') || msg.includes('already exists')) return 409;
  if (msg.startsWith('Unknown ')) return 404;
  return 400;
};

export function registerSwarmWorkspaceRoutes(app, { coordinator, requireAuthorized = null }) {
  const json = express.json({ limit: '64kb' });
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
      const result = await fn(req);
      res.json(result);
    } catch (err) {
      res.status(toErrorStatus(err)).json({ error: err?.message || 'Swarm request failed' });
    }
  };

  app.get('/api/swarm-workspace/snapshot', handle(() => coordinator.getSnapshot()));
  app.post('/api/swarm-workspace/workers', json, handle((req) => coordinator.registerWorker(body(req))));
  app.patch(
    '/api/swarm-workspace/workers/:id/state',
    json,
    handle((req) => coordinator.setWorkerState(req.params.id, body(req).state)),
  );
  app.post('/api/swarm-workspace/tasks', json, handle((req) => coordinator.addTask(body(req))));
  app.get('/api/swarm-workspace/tasks/ready', handle(() => ({ tasks: coordinator.listReadyTasks() })));
  app.post('/api/swarm-workspace/tasks/:id/complete', json, handle((req) => coordinator.completeTask(req.params.id)));
  app.post(
    '/api/swarm-workspace/tasks/:id/fail-verification',
    json,
    handle((req) => coordinator.failVerification(req.params.id, body(req).reason)),
  );
  app.post('/api/swarm-workspace/board', json, handle((req) => coordinator.postMessage(body(req))));
  app.post('/api/swarm-workspace/stop', json, handle((req) => coordinator.stopSwarm(body(req).reason)));
}
