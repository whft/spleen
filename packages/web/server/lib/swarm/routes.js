import express from 'express';

export const registerSwarmRoutes = (app, { swarmEngine, requireAuthorized = null }) => {
  const guard = async (req, res) => {
    if (!requireAuthorized) return true;
    return Boolean(await requireAuthorized(req, res));
  };

  app.get('/api/swarm', async (req, res) => {
    if (!(await guard(req, res))) return;
    res.json({ ok: true, swarms: swarmEngine.listSwarms() });
  });

  app.post('/api/swarm', express.json({ limit: '256kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const swarm = swarmEngine.createSwarm(req.body || {});
      res.status(201).json({ ok: true, swarm });
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Swarm creation failed' });
    }
  });

  app.get('/api/swarm/:id', async (req, res) => {
    if (!(await guard(req, res))) return;
    const swarm = swarmEngine.getSwarm(req.params.id);
    if (!swarm) return res.status(404).json({ ok: false, error: 'Swarm not found' });
    res.json({ ok: true, swarm, events: swarmEngine.listEvents(req.params.id) });
  });

  app.get('/api/swarm/:id/replay/:seq', async (req, res) => {
    if (!(await guard(req, res))) return;
    const swarm = swarmEngine.replayAt(req.params.id, Number(req.params.seq));
    if (!swarm) return res.status(404).json({ ok: false, error: 'Swarm not found' });
    res.json({ ok: true, swarm });
  });

  app.post('/api/swarm/:id/board', express.json({ limit: '256kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const swarm = swarmEngine.postToBoard({
        swarmId: req.params.id,
        actorId: String(req.body?.actorId || 'user'),
        message: String(req.body?.message || ''),
        taskId: req.body?.taskId || null,
        kind: req.body?.kind || 'update',
        diffSummary: req.body?.diffSummary || null,
        testOutput: req.body?.testOutput || null,
      });
      res.json({ ok: true, swarm });
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Board post failed' });
    }
  });

  app.post('/api/swarm/:id/members/:memberId/steer', express.json({ limit: '128kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const swarm = swarmEngine.steerWorkerPrivately({
        swarmId: req.params.id,
        workerId: req.params.memberId,
        message: String(req.body?.message || ''),
      });
      res.json({ ok: true, swarm });
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Steering failed' });
    }
  });

  app.post('/api/swarm/:id/members/:memberId/state', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const swarm = swarmEngine.transitionMember({
        swarmId: req.params.id,
        memberId: req.params.memberId,
        toStatus: String(req.body?.toStatus || ''),
        reason: req.body?.reason || null,
        activity: req.body?.activity || null,
      });
      res.json({ ok: true, swarm });
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Transition failed' });
    }
  });

  app.post('/api/swarm/:id/members/:memberId/model', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const swarm = swarmEngine.switchMemberModel({
        swarmId: req.params.id,
        memberId: req.params.memberId,
        modelId: String(req.body?.modelId || ''),
      });
      res.json({ ok: true, swarm });
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Model switch failed' });
    }
  });

  app.post('/api/swarm/:id/approvals/:approvalId', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const swarm = swarmEngine.resolveToolApproval({
        swarmId: req.params.id,
        approvalId: req.params.approvalId,
        approved: Boolean(req.body?.approved),
      });
      res.json({ ok: true, swarm });
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Approval failed' });
    }
  });

  app.post('/api/swarm/:id/verify', express.json({ limit: '256kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const swarm = swarmEngine.recordVerification({
        swarmId: req.params.id,
        workerId: String(req.body?.workerId || ''),
        groupId: req.body?.groupId || null,
        approved: Boolean(req.body?.approved),
        findings: req.body?.findings || '',
        testOutput: req.body?.testOutput || null,
      });
      res.json({ ok: true, swarm });
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Verification failed' });
    }
  });

  app.post('/api/swarm/:id/cancel', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const swarm = swarmEngine.cancelSwarm(req.params.id, req.body?.reason || 'Cancelled by user');
      res.json({ ok: true, swarm });
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Cancel failed' });
    }
  });

  app.post('/api/swarm/:id/monitor-check', async (req, res) => {
    if (!(await guard(req, res))) return;
    const report = swarmEngine.runDeterministicMonitorCheck(req.params.id);
    if (!report) return res.status(404).json({ ok: false, error: 'Swarm not found' });
    res.json({ ok: true, report });
  });
};
