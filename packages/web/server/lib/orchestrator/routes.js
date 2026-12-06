import express from 'express';

export const registerOrchestratorRoutes = (app, { orchestrator, requireAuthorized = null }) => {
  const guard = async (req, res) => {
    if (!requireAuthorized) return true;
    return Boolean(await requireAuthorized(req, res));
  };

  app.get('/api/orchestrator/config', async (req, res) => {
    if (!(await guard(req, res))) return;
    res.json({ ok: true, config: orchestrator.getConfig(), runs: orchestrator.listRuns(15) });
  });

  app.post('/api/orchestrator/config', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    res.json({ ok: true, config: orchestrator.updateConfig(req.body || {}) });
  });

  app.post('/api/orchestrator/runs', express.json({ limit: '256kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const run = orchestrator.createPlanRun(req.body || {});
      res.status(201).json({ ok: true, run });
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Plan creation failed' });
    }
  });

  app.post('/api/orchestrator/runs/:id/approve', async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      res.json({ ok: true, run: orchestrator.approvePlan(req.params.id) });
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Approval failed' });
    }
  });

  app.post('/api/orchestrator/runs/:id/steps/:stepId', express.json({ limit: '128kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const run = orchestrator.recordStepResult({
        runId: req.params.id,
        stepId: req.params.stepId,
        status: String(req.body?.status || 'completed'),
        result: req.body?.result ?? null,
      });
      res.json({ ok: true, run });
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Step update failed' });
    }
  });

  app.post('/api/orchestrator/runs/:id/cancel', async (req, res) => {
    if (!(await guard(req, res))) return;
    res.json({ ok: true, run: orchestrator.cancelRun(req.params.id) });
  });
};
