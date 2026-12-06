import crypto from 'node:crypto';
import { BotRunnerError } from './contract.js';

const DEFAULT_TAKEOVER_TTL_MS = 60_000;
const MAX_TAKEOVER_TTL_MS = 5 * 60_000;

export function createBotDesktopViewer({ botRunner, now = () => Date.now() }) {
  const frames = new Map();
  const pausedRunners = new Set();
  const takeovers = new Map();

  function clearRunnerState(runnerId) {
    frames.delete(runnerId);
    takeovers.delete(runnerId);
  }

  function clearAllState() {
    frames.clear();
    takeovers.clear();
  }

  function pruneExpiredTakeover(runnerId) {
    const active = takeovers.get(runnerId);
    if (active && now() >= active.expiresAt) {
      takeovers.delete(runnerId);
      return null;
    }
    return active || null;
  }

  function publishFrame({ runnerId, sessionId, leaseId, projectPath, mimeType = 'image/png', dataBase64, width = 1280, height = 720 }) {
    if (!dataBase64) {
      throw new BotRunnerError('INVALID_INPUT', 'Frame payload dataBase64 is required.');
    }
    const verified = botRunner.verifyLease({ runnerId, sessionId, leaseId, projectPath });
    if (pausedRunners.has(runnerId)) {
      frames.delete(runnerId);
      throw new BotRunnerError('STOPPED', 'Desktop viewer is paused; frame discarded.');
    }
    const frame = {
      runnerId,
      sessionId,
      projectPath: verified.lease?.projectPath || projectPath,
      mimeType,
      dataBase64,
      width,
      height,
      capturedAt: now(),
    };
    frames.set(runnerId, frame);
    return { ok: true, capturedAt: frame.capturedAt };
  }

  function getLatestFrame({ runnerId, sessionId, leaseId, projectPath }) {
    if (pausedRunners.has(runnerId)) {
      frames.delete(runnerId);
      return { frame: null, paused: true, takeover: null };
    }
    const verified = botRunner.verifyLease({ runnerId, sessionId, leaseId, projectPath });
    const frame = frames.get(runnerId) || null;
    const verifiedProject = verified.lease?.projectPath || projectPath;
    if (frame && frame.projectPath !== verifiedProject) {
      frames.delete(runnerId);
      throw new BotRunnerError('PROJECT_NOT_ALLOWED', 'Frame does not belong to the requested project.');
    }
    const activeTakeover = pruneExpiredTakeover(runnerId);
    return {
      frame,
      paused: false,
      takeover: activeTakeover
        ? {
            operatorId: activeTakeover.operatorId,
            projectPath: activeTakeover.projectPath,
            expiresAt: activeTakeover.expiresAt,
            remainingMs: Math.max(0, activeTakeover.expiresAt - now()),
          }
        : null,
    };
  }

  function pauseViewer(runnerId) {
    pausedRunners.add(runnerId);
    clearRunnerState(runnerId);
    return { ok: true, runnerId, paused: true, framesCleared: true };
  }

  function resumeViewer(runnerId) {
    pausedRunners.delete(runnerId);
    return { ok: true, runnerId, paused: false };
  }

  function switchProject(runnerId) {
    clearRunnerState(runnerId);
    return { ok: true, runnerId, framesCleared: true };
  }

  function requestTakeover({ runnerId, sessionId, leaseId, projectPath, operatorId, ttlMs = DEFAULT_TAKEOVER_TTL_MS }) {
    if (!operatorId) {
      throw new BotRunnerError('INVALID_INPUT', 'operatorId is required for input takeover.');
    }
    if (pausedRunners.has(runnerId)) {
      throw new BotRunnerError('STOPPED', 'Cannot take over input while viewer is paused.');
    }
    const verified = botRunner.verifyLease({ runnerId, sessionId, leaseId, projectPath });

    const existing = pruneExpiredTakeover(runnerId);
    if (existing && existing.operatorId !== operatorId) {
      throw new BotRunnerError('RUNNER_BUSY', `Input takeover is already held by '${existing.operatorId}'.`);
    }

    const boundedTtl = Math.max(1000, Math.min(Number(ttlMs) || DEFAULT_TAKEOVER_TTL_MS, MAX_TAKEOVER_TTL_MS));
    const takeoverToken = `tk_${crypto.randomBytes(24).toString('hex')}`;
    const issuedAt = now();
    const record = {
      runnerId,
      sessionId,
      projectPath: verified.lease?.projectPath || projectPath,
      operatorId,
      takeoverToken,
      issuedAt,
      expiresAt: issuedAt + boundedTtl,
    };
    takeovers.set(runnerId, record);
    return {
      ok: true,
      takeoverToken,
      operatorId,
      projectPath: record.projectPath,
      expiresAt: record.expiresAt,
    };
  }

  function dispatchInput({ runnerId, sessionId, leaseId, projectPath, takeoverToken, event }) {
    if (pausedRunners.has(runnerId)) {
      clearRunnerState(runnerId);
      throw new BotRunnerError('STOPPED', 'Input denied because viewer is paused.');
    }
    const verified = botRunner.verifyLease({ runnerId, sessionId, leaseId, projectPath });

    const active = pruneExpiredTakeover(runnerId);
    if (!active) {
      throw new BotRunnerError('LEASE_EXPIRED', 'Exclusive input takeover lease is missing or expired.');
    }
    if (active.takeoverToken !== takeoverToken) {
      throw new BotRunnerError('LEASE_NOT_HELD', 'Invalid takeover token.');
    }
    const verifiedProject = verified.lease?.projectPath || projectPath;
    if (active.projectPath !== verifiedProject) {
      throw new BotRunnerError('PROJECT_NOT_ALLOWED', 'Takeover lease does not match the requested project.');
    }
    return {
      ok: true,
      accepted: true,
      runnerId,
      operatorId: active.operatorId,
      eventType: event?.type || 'unknown',
      dispatchedAt: now(),
    };
  }

  function releaseTakeover({ runnerId, takeoverToken }) {
    const active = takeovers.get(runnerId);
    if (!active) return { ok: true, released: false };
    if (takeoverToken && active.takeoverToken !== takeoverToken) {
      throw new BotRunnerError('LEASE_NOT_HELD', 'Cannot release another operator takeover.');
    }
    takeovers.delete(runnerId);
    return { ok: true, released: true };
  }

  function emergencyStop(reason) {
    clearAllState();
    return botRunner.emergencyStop(reason || 'desktop_viewer_emergency_stop');
  }

  return {
    publishFrame,
    getLatestFrame,
    pauseViewer,
    resumeViewer,
    switchProject,
    requestTakeover,
    dispatchInput,
    releaseTakeover,
    emergencyStop,
  };
}
