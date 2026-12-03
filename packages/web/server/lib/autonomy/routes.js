import express from 'express';
import { asNonEmptyString } from '../shared/guards.js';
import { applyOperatorRedirection, buildStatusReport, executeControlCommand } from './control-commands.js';

export const registerAutonomyRoutes = (app, {
  store = null,
  supervisor,
  executionCoordinator = null,
  listSessions = null,
  requireAuthorized = null,
  computerUse = null,
  getScheduledTasksService = null,
  getTeamsService = null,
}) => {
  const wrap = (handler) => async (req, res) => {
    if (requireAuthorized) {
      const ok = await requireAuthorized(req, res);
      if (!ok) return;
    }
    try {
      await handler(req, res);
    } catch (error) {
      const status = Number(error?.statusCode ?? error?.status) || 400;
      res.status(status).json({ error: error instanceof Error ? error.message : 'Autonomy request failed' });
    }
  };

  app.get('/api/autonomy/status', wrap(async (_req, res) => {
    res.json(supervisor.getStatus());
  }));

  app.get('/api/autonomy/coordinator', wrap(async (req, res) => {
    const base = executionCoordinator ? executionCoordinator.getStatus() : { lanes: {}, activeSessions: [], parkedSessions: [], cooldowns: [], activeFailovers: [] };
    const freeZenModels = executionCoordinator?.providerGate
      ? await executionCoordinator.providerGate.discoverFreeZenModels(asNonEmptyString(req.query?.directory) || '')
      : [];
    res.json({ ...base, freeZenModels });
  }));

  app.post('/api/autonomy/cooldowns/clear', express.json({ limit: '16kb' }), wrap(async (req, res) => {
    executionCoordinator?.providerGate?.clearCooldown({
      providerID: asNonEmptyString(req.body?.providerID) || '',
      modelID: asNonEmptyString(req.body?.modelID) || '',
      credentialID: asNonEmptyString(req.body?.credentialID) || '',
    });
    void supervisor.tick({ awaitTasks: false });
    res.json({ ok: true, cooldowns: executionCoordinator?.providerGate?.listCooldowns() ?? [] });
  }));

  app.get('/api/autonomy/sessions', wrap(async (req, res) => {
    const sessions = listSessions ? await listSessions(req.query?.limit) : [];
    res.json({ sessions });
  }));

  app.get('/api/autonomy/objectives', wrap(async (req, res) => {
    const objectives = supervisor.listObjectives({
      status: asNonEmptyString(req.query?.status),
      directory: asNonEmptyString(req.query?.directory),
      limit: req.query?.limit,
    });
    res.json({ objectives });
  }));

  app.post('/api/autonomy/objectives', express.json({ limit: '256kb' }), wrap(async (req, res) => {
    const created = supervisor.createObjective(req.body ?? {});
    if (req.body?.runImmediately !== false) {
      void supervisor.tick({ awaitTasks: false });
    }
    res.status(201).json(created);
  }));

  app.get('/api/autonomy/objectives/:id', wrap(async (req, res) => {
    const detail = supervisor.getObjective(req.params.id);
    if (!detail) return res.status(404).json({ error: 'Objective not found' });
    res.json(detail);
  }));

  app.patch('/api/autonomy/objectives/:id', express.json({ limit: '64kb' }), wrap(async (req, res) => {
    const updated = supervisor.updateObjective(req.params.id, req.body ?? {});
    if (!updated) return res.status(404).json({ error: 'Objective not found' });
    res.json(updated);
  }));

  app.post('/api/autonomy/objectives/:id/tasks', express.json({ limit: '128kb' }), wrap(async (req, res) => {
    const added = supervisor.addTask(req.params.id, req.body ?? {});
    void supervisor.tick({ awaitTasks: false });
    res.status(201).json(added);
  }));

  app.post('/api/autonomy/objectives/:id/replan', express.json({ limit: '256kb' }), wrap(async (req, res) => {
    const replanned = supervisor.replanObjective(req.params.id, req.body ?? {});
    void supervisor.tick({ awaitTasks: false });
    res.json(replanned);
  }));

  app.post('/api/autonomy/objectives/:id/pause', express.json({ limit: '32kb' }), wrap(async (req, res) => {
    const updated = supervisor.pauseObjective(req.params.id, asNonEmptyString(req.body?.reason) || 'Paused by user');
    if (!updated) return res.status(404).json({ error: 'Objective not found' });
    res.json(updated);
  }));

  app.post('/api/autonomy/objectives/:id/resume', wrap(async (req, res) => {
    const updated = supervisor.resumeObjective(req.params.id);
    if (!updated) return res.status(404).json({ error: 'Objective not found' });
    void supervisor.tick({ awaitTasks: false });
    res.json(updated);
  }));

  app.post('/api/autonomy/objectives/:id/continue', express.json({ limit: '64kb' }), wrap(async (req, res) => {
    const updated = supervisor.continueObjective(req.params.id, req.body?.note ?? '');
    if (!updated) return res.status(404).json({ error: 'Objective not found' });
    void supervisor.tick({ awaitTasks: false });
    res.json(updated);
  }));

  app.post('/api/autonomy/objectives/:id/attach-session', express.json({ limit: '32kb' }), wrap(async (req, res) => {
    const updated = supervisor.attachSession(req.params.id, req.body?.sessionId ?? null);
    if (!updated) return res.status(404).json({ error: 'Objective not found' });
    res.json(updated);
  }));

  app.post('/api/autonomy/objectives/:id/run-now', wrap(async (req, res) => {
    const existing = supervisor.getObjective(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Objective not found' });
    void supervisor.tick({ awaitTasks: false });
    res.json({ ok: true, id: existing.id });
  }));

  app.post('/api/autonomy/objectives/:id/cancel', express.json({ limit: '32kb' }), wrap(async (req, res) => {
    const updated = supervisor.cancelObjective(req.params.id, asNonEmptyString(req.body?.reason) || 'Cancelled by user');
    if (!updated) return res.status(404).json({ error: 'Objective not found' });
    res.json(updated);
  }));

  app.post('/api/autonomy/objectives/:id/verify', express.json({ limit: '32kb' }), wrap(async (req, res) => {
    res.json(await supervisor.verifyObjective(req.params.id, { autoDetect: req.body?.autoDetect === true }));
  }));

  app.post('/api/autonomy/emergency-stop', express.json({ limit: '32kb' }), wrap(async (req, res) => {
    const reason = asNonEmptyString(req.body?.reason) || 'Emergency stop triggered';
    computerUse?.emergencyStop?.(reason);
    res.json(supervisor.emergencyStopAll(reason));
  }));

  app.get('/api/autonomy/objectives/:id/status-report', wrap(async (req, res) => {
    if (!store) return res.status(503).json({ error: 'Autonomy store unavailable' });
    res.json(buildStatusReport({ store, computerUse, objectiveId: req.params.id }));
  }));

  app.post('/api/autonomy/objectives/:id/redirect', express.json({ limit: '64kb' }), wrap(async (req, res) => {
    if (!store) return res.status(503).json({ error: 'Autonomy store unavailable' });
    res.json(applyOperatorRedirection({
      store,
      supervisor,
      objectiveId: req.params.id,
      instruction: req.body?.instruction,
      mode: req.body?.mode,
    }));
  }));

  app.post('/api/autonomy/command', express.json({ limit: '64kb' }), wrap(async (req, res) => {
    if (!store) return res.status(503).json({ error: 'Autonomy store unavailable' });
    const result = await executeControlCommand({
      command: req.body?.command,
      argument: req.body?.argument,
      sessionId: asNonEmptyString(req.body?.sessionId),
      directory: asNonEmptyString(req.body?.directory) || process.cwd(),
      store,
      supervisor,
      scheduledTasksService: getScheduledTasksService?.() ?? null,
      teamsService: getTeamsService?.() ?? null,
      computerUse,
    });
    res.status(result.ok ? 200 : 400).json(result);
  }));
};
