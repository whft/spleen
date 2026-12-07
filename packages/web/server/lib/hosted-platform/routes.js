import express from 'express';

export const registerHostedPlatformRoutes = (app, {
  registry,
  quotaEngine,
  router,
  adapters,
  requireAuthorized = null,
}) => {
  const guard = async (req, res) => {
    if (!requireAuthorized) return true;
    return Boolean(await requireAuthorized(req, res));
  };

  app.get('/api/hosted-platform/catalog', async (req, res) => {
    if (!(await guard(req, res))) return;
    const onlyFree = String(req.query?.onlyFree || '') === 'true';
    const search = String(req.query?.search || '');
    const gatewayId = req.query?.gateway ? String(req.query.gateway) : null;
    res.json({
      ok: true,
      ...registry.getGroupedCatalog({ onlyFree, search, gatewayId }),
      routing: router.getConfig(),
    });
  });

  app.post('/api/hosted-platform/catalog/refresh', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    const gatewayId = req.body?.gatewayId ? String(req.body.gatewayId) : null;
    const results = gatewayId
      ? [await registry.refreshGateway(gatewayId)]
      : await registry.refreshAll({ onlyReachable: req.body?.all !== true });
    res.json({ ok: true, results, catalog: registry.getGroupedCatalog() });
  });

  app.post('/api/hosted-platform/models/favorite', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    const modelId = String(req.body?.modelId || '').trim();
    if (!modelId) return res.status(400).json({ ok: false, error: 'modelId is required' });
    registry.setFavorite(modelId, Boolean(req.body?.favorite));
    res.json({ ok: true });
  });

  app.get('/api/hosted-platform/quota', async (req, res) => {
    if (!(await guard(req, res))) return;
    res.json({ ok: true, ...quotaEngine.getSnapshot(), routing: router.getConfig() });
  });

  app.post('/api/hosted-platform/quota/cooldowns/clear', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    const result = quotaEngine.clearCooldowns({
      gatewayId: req.body?.gatewayId ? String(req.body.gatewayId) : null,
      resetIpBuckets: req.body?.resetIpBuckets !== false,
    });
    res.json({ ok: true, ...result, ...quotaEngine.getSnapshot() });
  });

  app.post('/api/hosted-platform/quota/policy', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    const ledger = quotaEngine.configureHourPolicy(req.body || {});
    res.json({ ok: true, hourLedger: ledger });
  });

  app.post('/api/hosted-platform/quota/session/start', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    try {
      const result = quotaEngine.startOrReuseMeteredSession({
        modelId: String(req.body?.modelId || ''),
        gatewayId: String(req.body?.gatewayId || ''),
        multiplier: Number(req.body?.multiplier ?? 1),
      });
      res.status(result.ok ? 200 : 429).json(result);
    } catch (error) {
      res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Session start failed' });
    }
  });

  app.get('/api/hosted-platform/routing', async (req, res) => {
    if (!(await guard(req, res))) return;
    res.json({ ok: true, routing: router.getConfig() });
  });

  app.post('/api/hosted-platform/routing', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    const updated = router.updateConfig(req.body || {});
    res.json({ ok: true, routing: updated });
  });

  app.post('/api/hosted-platform/routing/resolve', express.json({ limit: '64kb' }), async (req, res) => {
    if (!(await guard(req, res))) return;
    const result = router.resolveRoute(req.body || {});
    if (result.reservationId) {
      quotaEngine.reconcileReservation(result.reservationId, { release: true });
    }
    res.status(result.ok ? 200 : 503).json(result);
  });

  app.get('/api/hosted-platform/health', async (req, res) => {
    if (!(await guard(req, res))) return;
    const checks = [];
    for (const adapter of adapters.values()) {
      checks.push(await adapter.getHealth());
    }
    res.json({ ok: true, gateways: checks });
  });
};
