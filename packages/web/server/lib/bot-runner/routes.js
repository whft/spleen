import express from 'express';
import { isRecord, isString } from '../shared/guards.js';
import { serializeBotRunnerError } from './contract.js';

const bearerToken = (req) => {
  const header = req.headers?.authorization;
  return isString(header) && header.startsWith('Bearer ') ? header.slice(7).trim() : '';
};

export const registerBotRunnerRoutes = (app, { botRunner, requireAuthorized = null }) => {
  const json = express.json({ limit: '64kb' });
  const body = (req) => (isRecord(req.body) ? req.body : {});

  const respond = (run, { operator }) => async (req, res) => {
    if (operator && requireAuthorized) {
      const ok = await requireAuthorized(req, res);
      if (!ok) return;
    }
    try {
      const result = await run(req);
      if (!res.headersSent) res.json(result);
    } catch (error) {
      const { status, body: payload } = serializeBotRunnerError(error);
      if (!res.headersSent) res.status(status).json(payload);
    }
  };

  const operator = (run) => respond(run, { operator: true });

  app.get('/api/bot-runner/status', operator(() => botRunner.getStatus()));
  app.post('/api/bot-runner/runners', json, operator((req) => botRunner.registerRunner(body(req))));
  app.post('/api/bot-runner/runners/:id/projects', json, operator((req) => botRunner.setAllowedProjects(req.params.id, body(req).allowedProjects)));
  app.delete('/api/bot-runner/runners/:id', operator((req) => botRunner.removeRunner(req.params.id)));
  app.post('/api/bot-runner/runners/:id/heartbeat', respond((req) => botRunner.heartbeat({ runnerId: req.params.id, token: bearerToken(req) }), { operator: false }));
  app.post('/api/bot-runner/leases', json, operator((req) => botRunner.acquireLease(body(req))));
  app.post('/api/bot-runner/leases/renew', json, operator((req) => botRunner.renewLease(body(req))));
  app.post('/api/bot-runner/leases/release', json, operator((req) => botRunner.releaseLease(body(req))));
  app.post('/api/bot-runner/leases/verify', json, operator((req) => botRunner.verifyLease(body(req))));
  app.post('/api/bot-runner/emergency-stop', json, operator((req) => botRunner.emergencyStop(body(req).reason)));
  app.post('/api/bot-runner/resume', json, operator(() => botRunner.resume()));
};
