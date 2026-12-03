import express from 'express';

export const registerSessionImportRoutes = (app, { sessionImportService, requireAuthorized = null }) => {
  const guard = async (req, res) => {
    if (!requireAuthorized) return true;
    return Boolean(await requireAuthorized(req, res));
  };

  app.get('/api/session-import/discover', async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const provider = String(req.query?.provider || 'all');
      res.json(sessionImportService.discover({ provider }));
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Discovery failed' });
    }
  });

  app.get('/api/session-import/history', async (req, res) => {
    if (!(await guard(req, res))) return;
    res.json({ ok: true, items: sessionImportService.listHistory(req.query?.limit) });
  });

  app.post('/api/session-import/preview', express.json({ limit: '16mb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const result = sessionImportService.previewImport(req.body || {});
      res.json(result);
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Preview failed' });
    }
  });

  app.post('/api/session-import/import', express.json({ limit: '16mb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const result = await sessionImportService.importSession(req.body || {});
      res.status(result.ok ? 200 : 409).json(result);
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Import failed' });
    }
  });

  app.post('/api/session-import/resume', express.json({ limit: '16mb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const result = await sessionImportService.resumeSession(req.body || {});
      res.json(result);
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Resume failed' });
    }
  });
};
