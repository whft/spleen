import express from 'express';
import { asNonEmptyString, isRecord } from '../shared/guards.js';
import { COMPUTER_ERROR_CODES, createComputerError, serializeComputerError } from './contract.js';

export const registerComputerUseRoutes = (app, { computerUse, requireAuthorized = null, isEnabled = null }) => {
  const json = express.json({ limit: '2mb' });

  const handle = (fn) => async (req, res) => {
    if (requireAuthorized) {
      const ok = await requireAuthorized(req, res);
      if (!ok) return;
    }
    try {
      const result = await fn(req, res);
      if (!res.headersSent) res.json(result);
    } catch (error) {
      const payload = serializeComputerError(error);
      const status = payload.error.code === 'PERMISSION_DENIED'
        ? 403
        : payload.error.code === 'ENVIRONMENT_UNAVAILABLE'
          ? 503
          : payload.error.code === 'STALE_OBSERVATION' || payload.error.code === 'INPUT_LEASE_UNAVAILABLE' || payload.error.code === 'USER_TAKEOVER_ACTIVE'
            ? 409
            : 400;
      if (!res.headersSent) res.status(status).json(payload);
    }
  };

  // Routes that read or drive the desktop stay shut until the user turns Computer Use on.
  const gated = (fn) => handle(async (req, res) => {
    if (isEnabled && !(await isEnabled())) {
      throw createComputerError(COMPUTER_ERROR_CODES.PERMISSION_DENIED, 'Computer use is turned off in Spleen settings', { requiresUserAction: true });
    }
    return fn(req, res);
  });

  app.get('/api/computer-use/status', handle(async () => computerUse.getStatus()));
  app.get('/api/computer-use/capabilities', handle(async (req) => computerUse.getCapabilities({
    providerID: asNonEmptyString(req.query?.providerID),
    id: asNonEmptyString(req.query?.modelID),
  })));
  app.get('/api/computer-use/windows', gated(async () => computerUse.listWindows()));
  app.post('/api/computer-use/accessibility', json, gated(async (req) => computerUse.inspectAccessibility(isRecord(req.body) ? req.body : {})));
  app.post('/api/computer-use/uia-act', json, gated(async (req) => computerUse.uiaAct(isRecord(req.body) ? req.body : {})));
  app.post('/api/computer-use/observe', json, gated(async (req) => computerUse.observe(isRecord(req.body) ? req.body : {})));
  app.post('/api/computer-use/act', json, gated(async (req) => computerUse.act(isRecord(req.body) ? req.body : {})));
  app.post('/api/computer-use/takeover', json, handle(async (req) => computerUse.takeOver(isRecord(req.body) ? req.body : {})));
  app.post('/api/computer-use/return-control', json, handle(async () => computerUse.returnControl()));
  app.post('/api/computer-use/emergency-stop', json, handle(async (req) => computerUse.emergencyStop(asNonEmptyString(req.body?.reason) || 'Emergency stop via UI')));
  app.post('/api/computer-use/permissions', json, handle(async (req) => {
    const scopeKey = asNonEmptyString(req.body?.scopeKey) || 'global';
    const permission = asNonEmptyString(req.body?.permission);
    const decision = asNonEmptyString(req.body?.decision) || 'allow';
    if (!permission) return { ok: false, error: 'permission is required' };
    return decision === 'deny'
      ? computerUse.revokePermission(scopeKey, permission)
      : computerUse.grantPermission(scopeKey, permission);
  }));
  app.post('/api/computer-use/reconcile', json, handle(async () => computerUse.reconcileOnStartup()));
};
