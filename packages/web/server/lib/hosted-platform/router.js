import { DatabaseSync } from 'node:sqlite';
import { asNonEmptyString } from '../shared/guards.js';

const satisfiesPrivacyPolicy = (model, { privateZdrOnly = false } = {}) => {
  if (!privateZdrOnly) return true;
  const training = model?.privacy?.training || 'unknown';
  const retention = model?.privacy?.retention || 'unknown';
  return training === 'no' && retention === 'zero';
};

const satisfiesRequirements = (model, requirements = {}) => {
  if (!model || !model.access?.available || model.retired) {
    return { ok: false, reason: 'MODEL_UNAVAILABLE' };
  }
  if (!requirements.allowPaid && !model.pricing?.verifiedFree) {
    return { ok: false, reason: 'PAID_BLOCKED_ZERO_SPEND' };
  }
  if (!satisfiesPrivacyPolicy(model, { privateZdrOnly: Boolean(requirements.privateZdrOnly) })) {
    return { ok: false, reason: 'PRIVACY_ZDR_EXCLUDED' };
  }
  if (requirements.requireTools && model.capabilities?.tools === false) {
    return { ok: false, reason: 'TOOLS_UNSUPPORTED' };
  }
  if (requirements.requireVision && model.capabilities?.vision === false) {
    return { ok: false, reason: 'VISION_UNSUPPORTED' };
  }
  if (requirements.requireReasoning && model.capabilities?.reasoning === false) {
    return { ok: false, reason: 'REASONING_UNSUPPORTED' };
  }
  if (requirements.minContextTokens && model.contextWindow !== null && model.contextWindow < requirements.minContextTokens) {
    return { ok: false, reason: 'CONTEXT_TOO_SMALL' };
  }
  return { ok: true, reason: null };
};

export const createHostedRouter = ({
  dbPath,
  registry,
  quotaEngine,
  adapters,
} = {}) => {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS routing_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  const readSetting = (key, fallback) => {
    const row = db.prepare('SELECT value_json FROM routing_settings WHERE key = ?').get(key);
    if (!row) return fallback;
    try {
      return JSON.parse(row.value_json);
    } catch {
      return fallback;
    }
  };

  const writeSetting = (key, value) => {
    db.prepare(`
      INSERT INTO routing_settings (key, value_json, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
    `).run(key, JSON.stringify(value), Date.now());
  };

  const getConfig = () => ({
    strictZeroSpend: readSetting('strictZeroSpend', true),
    privateZdrOnly: readSetting('privateZdrOnly', false),
    failoverChain: readSetting('failoverChain', [
      'kilo::kilo-auto/free',
      'openrouter::openrouter/free',
    ]),
    specialistModelId: readSetting('specialistModelId', 'kilo::kilo-auto/free'),
    sensitivePaths: readSetting('sensitivePaths', ['.env', '.env.*', '*.pem', '*.key', 'credentials.json']),
  });

  const updateConfig = (patch = {}) => {
    if (patch.strictZeroSpend !== undefined) writeSetting('strictZeroSpend', Boolean(patch.strictZeroSpend));
    if (patch.privateZdrOnly !== undefined) writeSetting('privateZdrOnly', Boolean(patch.privateZdrOnly));
    if (Array.isArray(patch.failoverChain)) {
      writeSetting('failoverChain', patch.failoverChain.map((v) => String(v).trim()).filter(Boolean));
    }
    if (patch.specialistModelId !== undefined) {
      writeSetting('specialistModelId', asNonEmptyString(patch.specialistModelId) || null);
    }
    if (Array.isArray(patch.sensitivePaths)) {
      writeSetting('sensitivePaths', patch.sensitivePaths.map((v) => String(v).trim()).filter(Boolean));
    }
    return getConfig();
  };

  const resolveRoute = ({
    requestedModelId = null,
    consumer = 'chat',
    requireTools = false,
    requireVision = false,
    requireReasoning = false,
    minContextTokens = 0,
    allowPaidOverride = false,
  } = {}) => {
    const config = getConfig();
    const isBackground = consumer === 'specialist' || consumer === 'title' || consumer === 'summary' || consumer === 'monitor';
    const allowPaid = isBackground ? false : (!config.strictZeroSpend && Boolean(allowPaidOverride));
    const reqs = {
      allowPaid,
      privateZdrOnly: config.privateZdrOnly,
      requireTools,
      requireVision,
      requireReasoning,
      minContextTokens,
    };

    const candidateIds = [];
    if (isBackground && config.specialistModelId) {
      candidateIds.push(config.specialistModelId);
    } else if (requestedModelId) {
      candidateIds.push(requestedModelId);
    }
    for (const id of config.failoverChain) {
      if (!candidateIds.includes(id)) candidateIds.push(id);
    }
    const allFree = registry.listModels({ onlyFree: true });
    for (const m of allFree) {
      if (!candidateIds.includes(m.id)) candidateIds.push(m.id);
    }

    const rejected = [];
    for (const modelId of candidateIds) {
      const model = registry.getModel(modelId);
      if (!model) {
        rejected.push({ modelId, reason: 'NOT_FOUND' });
        continue;
      }
      const check = satisfiesRequirements(model, reqs);
      if (!check.ok) {
        rejected.push({ modelId, reason: check.reason });
        continue;
      }
      const cd = quotaEngine.isOnCooldown(model.gatewayId, model.upstreamModelId);
      if (cd) {
        rejected.push({ modelId, reason: `COOLDOWN_${cd.reason_code}`, untilAt: cd.until_at });
        continue;
      }
      const bucketKey = model.quotaPolicyId || `${model.gatewayId}:free`;
      const reservation = quotaEngine.reserveBucket({ bucketKey, amount: 1, consumer });
      if (!reservation.ok) {
        rejected.push({ modelId, reason: reservation.code, resetAt: reservation.resetAt });
        continue;
      }
      return {
        ok: true,
        model,
        fallbackUsed: Boolean(requestedModelId && requestedModelId !== model.id),
        requestedModelId,
        reservationId: reservation.reservationId,
        enforceZdr: config.privateZdrOnly,
        rejected,
      };
    }

    return {
      ok: false,
      code: 'NO_ELIGIBLE_MODEL',
      message: config.privateZdrOnly
        ? 'No eligible zero-data-retention free model is currently available. Adjust Private / ZDR policy or wait for cooldown reset.'
        : 'No eligible zero-spend model is currently available. Check provider credentials or wait for quota reset.',
      rejected,
    };
  };

  const handleFailure = ({ model, error, reservationId = null }) => {
    if (reservationId) {
      quotaEngine.reconcileReservation(reservationId, { release: true });
    }
    const adapter = adapters.get(model.gatewayId);
    const normalized = adapter ? adapter.normalizeError(error) : {
      gatewayId: model.gatewayId,
      code: 'PROVIDER_ERROR',
      retryable: false,
      retryAfterMs: null,
      message: String(error?.message || error || 'Provider error'),
    };
    if (normalized.code === 'RATE_LIMITED') {
      quotaEngine.recordCooldown({
        gatewayId: model.gatewayId,
        modelId: model.upstreamModelId,
        reasonCode: 'RATE_LIMITED',
        message: normalized.message,
        durationMs: normalized.retryAfterMs || 60_000,
      });
    } else if (normalized.code === 'AUTH_FAILED') {
      quotaEngine.recordCooldown({
        gatewayId: model.gatewayId,
        reasonCode: 'AUTH_FAILED',
        message: normalized.message,
        durationMs: 15 * 60_000,
      });
    } else if (normalized.code === 'CREDIT_EXHAUSTED') {
      quotaEngine.recordCooldown({
        gatewayId: model.gatewayId,
        reasonCode: 'CREDIT_EXHAUSTED',
        message: normalized.message,
        durationMs: 60 * 60_000,
      });
    } else if (normalized.code === 'TRANSIENT_UPSTREAM') {
      quotaEngine.recordCooldown({
        gatewayId: model.gatewayId,
        modelId: model.upstreamModelId,
        reasonCode: 'TRANSIENT_UPSTREAM',
        message: normalized.message,
        durationMs: 20_000,
      });
    }
    return normalized;
  };

  return {
    getConfig,
    updateConfig,
    resolveRoute,
    handleFailure,
    close: () => db.close(),
  };
};
