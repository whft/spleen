import express from 'express';

export const registerInstructionRoutes = (app, { resolver, requireAuthorized = null }) => {
  const guard = async (req, res) => {
    if (!requireAuthorized) return true;
    return Boolean(await requireAuthorized(req, res));
  };

  app.get('/api/instructions/tree', async (req, res) => {
    if (!(await guard(req, res))) return;
    const workspaceDir = String(req.query?.workspaceDir || process.cwd());
    res.json({ ok: true, ...resolver.inspectTree(workspaceDir) });
  });

  app.get('/api/instructions/file', async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const filePath = String(req.query?.path || '');
      const workspaceDir = String(req.query?.workspaceDir || process.cwd());
      res.json({ ok: true, ...resolver.readEditableFile(filePath, workspaceDir) });
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Read failed' });
    }
  });

  app.put('/api/instructions/file', express.json({ limit: '512kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const result = resolver.writeEditableFileAtomic({
        targetPath: String(req.body?.path || ''),
        workspaceDir: String(req.body?.workspaceDir || process.cwd()),
        content: String(req.body?.content ?? ''),
        expectedMtimeMs: req.body?.expectedMtimeMs ?? null,
      });
      res.status(result.ok ? 200 : 409).json(result);
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Write failed' });
    }
  });

  app.post('/api/instructions/resolve', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    res.json({ ok: true, ...resolver.resolveEffective(req.body || {}) });
  });

  app.post('/api/instructions/snapshot', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    res.json({ ok: true, ...resolver.recordSnapshot(req.body || {}) });
  });

  app.get('/api/instructions/snapshots', async (req, res) => {
    if (!(await guard(req, res))) return;
    res.json({ ok: true, snapshots: resolver.listSnapshots(req.query?.limit) });
  });

  app.post('/api/instructions/compare', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      res.json({ ok: true, ...resolver.compareContexts(req.body || {}) });
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Comparison failed' });
    }
  });
};
