import express from 'express';

const VALID_CLIENTS = new Set(['claude-code', 'codex', 'claude-desktop']);

export function registerModelGatewayRoutes(app, { runtime, requireAuthorized } = {}) {
  const json = express.json({ limit: '64kb' });
  const guard = async (req, res) => {
    if (requireAuthorized) {
      const ok = await requireAuthorized(req, res);
      if (!ok) {
        if (!res.headersSent) res.status(401).json({ error: 'Unauthorized' });
        return false;
      }
    }
    return true;
  };

  app.get('/api/model-gateway/status', async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      res.json(await runtime.getStatus());
    } catch (err) {
      res.status(err?.status || 500).json({ error: err?.message || 'Failed to read gateway status' });
    }
  });

  app.post('/api/model-gateway/start', async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      res.json(await runtime.start());
    } catch (err) {
      res.status(err?.status || 500).json({ error: err?.message || 'Failed to start gateway' });
    }
  });

  app.post('/api/model-gateway/stop', async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      res.json(await runtime.stop());
    } catch (err) {
      res.status(err?.status || 500).json({ error: err?.message || 'Failed to stop gateway' });
    }
  });

  app.get('/api/model-gateway/models', async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const refresh = req.query?.refresh === '1';
      res.json(await runtime.getModels(refresh));
    } catch (err) {
      res.status(err?.status || 502).json({ error: err?.message || 'Failed to fetch gateway models' });
    }
  });

  app.get('/api/model-gateway/cooldowns', async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      res.json(await runtime.getCooldowns());
    } catch (err) {
      res.status(err?.status || 502).json({ error: err?.message || 'Failed to fetch cooldowns' });
    }
  });

  app.get('/api/model-gateway/usage', async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      res.json(await runtime.getUsage());
    } catch (err) {
      res.status(err?.status || 502).json({ error: err?.message || 'Failed to fetch usage' });
    }
  });

  app.post('/api/model-gateway/config', json, async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      res.json(await runtime.updateConfig(req.body || {}));
    } catch (err) {
      res.status(err?.status || 502).json({ error: err?.message || 'Failed to update gateway config' });
    }
  });

  app.post('/api/model-gateway/setup/:client', json, async (req, res) => {
    if (!(await guard(req, res))) return;
    const client = String(req.params?.client || '');
    if (!VALID_CLIENTS.has(client)) {
      return res.status(400).json({ error: `Unsupported client '${client}'` });
    }
    try {
      res.json(await runtime.setupClient(client, req.body || {}));
    } catch (err) {
      res.status(err?.status || 500).json({ error: err?.message || 'Failed to configure client' });
    }
  });

  app.post('/api/model-gateway/undo/:client', async (req, res) => {
    if (!(await guard(req, res))) return;
    const client = String(req.params?.client || '');
    if (!VALID_CLIENTS.has(client)) {
      return res.status(400).json({ error: `Unsupported client '${client}'` });
    }
    try {
      res.json(await runtime.undoClient(client));
    } catch (err) {
      res.status(err?.status || 500).json({ error: err?.message || 'Failed to undo client setup' });
    }
  });
}
