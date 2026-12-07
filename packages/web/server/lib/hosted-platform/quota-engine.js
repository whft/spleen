import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { asNonEmptyString } from '../shared/guards.js';

export const UNITS_PER_HOUR = 5;
const SESSION_DURATION_MS = 60 * 60 * 1000;
const SUPPORTED_MULTIPLIERS = new Set([0, 1, 2, 3]);

const getZonedDateParts = (timestampMs, timeZone) => {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(new Date(timestampMs));
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour,
    minute: map.minute,
    second: map.second,
  };
};

const zonedMidnightUtcMs = (year, month, day, timeZone) => {
  const guess = Date.UTC(year, month - 1, day, 0, 0, 0);
  const actual = getZonedDateParts(guess, timeZone);
  const actualAsUtc = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second);
  const offsetMs = actualAsUtc - guess;
  const firstPass = guess - offsetMs;
  const verify = getZonedDateParts(firstPass, timeZone);
  const verifyAsUtc = Date.UTC(verify.year, verify.month - 1, verify.day, verify.hour, verify.minute, verify.second);
  const targetAsUtc = Date.UTC(year, month - 1, day, 0, 0, 0);
  return firstPass + (targetAsUtc - verifyAsUtc);
};

export const computeNextResetAt = (resetPolicy, nowMs, { serverResetAt = null, timeZone = null } = {}) => {
  if (resetPolicy === 'unknown') return null;
  if (resetPolicy === 'server_reported') {
    return Number.isFinite(Number(serverResetAt)) ? Number(serverResetAt) : null;
  }
  if (resetPolicy === 'rolling_1h') return nowMs + 60 * 60 * 1000;
  if (resetPolicy === 'rolling_24h') return nowMs + 24 * 60 * 60 * 1000;
  if (resetPolicy === 'utc_midnight') {
    const d = new Date(nowMs);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0);
  }
  if (resetPolicy === 'pacific_midnight' || resetPolicy === 'local_midnight') {
    const tz = resetPolicy === 'pacific_midnight'
      ? 'America/Los_Angeles'
      : (asNonEmptyString(timeZone) || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    const today = getZonedDateParts(nowMs, tz);
    const nextDayDate = new Date(Date.UTC(today.year, today.month - 1, today.day + 1));
    return zonedMidnightUtcMs(
      nextDayDate.getUTCFullYear(),
      nextDayDate.getUTCMonth() + 1,
      nextDayDate.getUTCDate(),
      tz,
    );
  }
  return null;
};

export const sessionUnitCost = (multiplier) => {
  const m = Number(multiplier);
  if (!SUPPORTED_MULTIPLIERS.has(m)) {
    throw new Error(`Unsupported session multiplier: ${multiplier}`);
  }
  return m * UNITS_PER_HOUR;
};

export const createQuotaEngine = ({
  dbPath,
  now = Date.now,
  defaultDailyHours = 0,
  defaultWalletHours = 0,
  dailyResetPolicy = 'utc_midnight',
  localTimeZone = null,
} = {}) => {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS quota_buckets (
      bucket_key TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      account_scope TEXT NOT NULL,
      model_scope TEXT NOT NULL,
      quota_type TEXT NOT NULL,
      limit_amount INTEGER,
      consumed INTEGER NOT NULL DEFAULT 0,
      reserved INTEGER NOT NULL DEFAULT 0,
      reset_policy TEXT NOT NULL DEFAULT 'unknown',
      reset_at INTEGER,
      source TEXT NOT NULL DEFAULT 'local_tracked',
      confidence TEXT NOT NULL DEFAULT 'estimated',
      last_sync_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS quota_reservations (
      reservation_id TEXT PRIMARY KEY,
      bucket_key TEXT NOT NULL,
      amount INTEGER NOT NULL,
      consumer TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at INTEGER NOT NULL,
      reconciled_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS hour_ledger (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      daily_limit_units INTEGER NOT NULL DEFAULT 0,
      daily_consumed_units INTEGER NOT NULL DEFAULT 0,
      daily_reserved_units INTEGER NOT NULL DEFAULT 0,
      wallet_units INTEGER NOT NULL DEFAULT 0,
      wallet_reserved_units INTEGER NOT NULL DEFAULT 0,
      wallet_expires_at INTEGER,
      reset_policy TEXT NOT NULL DEFAULT 'utc_midnight',
      next_reset_at INTEGER,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS metered_sessions (
      session_id TEXT PRIMARY KEY,
      model_id TEXT NOT NULL,
      gateway_id TEXT NOT NULL,
      multiplier INTEGER NOT NULL,
      charged_units INTEGER NOT NULL,
      daily_units_used INTEGER NOT NULL DEFAULT 0,
      wallet_units_used INTEGER NOT NULL DEFAULT 0,
      started_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active'
    );
    CREATE TABLE IF NOT EXISTS model_daily_caps (
      model_id TEXT PRIMARY KEY,
      daily_cap INTEGER NOT NULL,
      consumed INTEGER NOT NULL DEFAULT 0,
      reset_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS provider_cooldowns (
      scope_key TEXT PRIMARY KEY,
      gateway_id TEXT NOT NULL,
      model_id TEXT,
      reason_code TEXT NOT NULL,
      message TEXT NOT NULL,
      until_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  const initNow = now();
  db.prepare(`
    INSERT OR IGNORE INTO hour_ledger (
      id, daily_limit_units, daily_consumed_units, daily_reserved_units,
      wallet_units, wallet_reserved_units, reset_policy, next_reset_at, updated_at
    ) VALUES (1, ?, 0, 0, ?, 0, ?, ?, ?)
  `).run(
    Math.max(0, Math.trunc(defaultDailyHours)) * UNITS_PER_HOUR,
    Math.max(0, Math.trunc(defaultWalletHours)) * UNITS_PER_HOUR,
    dailyResetPolicy,
    computeNextResetAt(dailyResetPolicy, initNow, { timeZone: localTimeZone }),
    initNow,
  );

  const reconcileResets = () => {
    const ts = now();
    const ledger = db.prepare('SELECT * FROM hour_ledger WHERE id = 1').get();
    if (ledger) {
      let nextReset = ledger.next_reset_at;
      if (nextReset !== null && ts >= nextReset) {
        nextReset = computeNextResetAt(ledger.reset_policy, ts, { timeZone: localTimeZone });
        db.prepare(`
          UPDATE hour_ledger
          SET daily_consumed_units = 0, daily_reserved_units = 0, next_reset_at = ?, updated_at = ?
          WHERE id = 1
        `).run(nextReset, ts);
      }
      if (ledger.wallet_expires_at !== null && ts >= ledger.wallet_expires_at && ledger.wallet_units > 0) {
        db.prepare('UPDATE hour_ledger SET wallet_units = 0, updated_at = ? WHERE id = 1').run(ts);
      }
    }

    db.prepare(`
      UPDATE metered_sessions SET status = 'expired'
      WHERE status = 'active' AND expires_at <= ?
    `).run(ts);

    const buckets = db.prepare('SELECT * FROM quota_buckets WHERE reset_at IS NOT NULL AND reset_at <= ?').all(ts);
    for (const b of buckets) {
      const next = computeNextResetAt(b.reset_policy, ts, { timeZone: localTimeZone });
      db.prepare('UPDATE quota_buckets SET consumed = 0, reset_at = ?, last_sync_at = ? WHERE bucket_key = ?')
        .run(next, ts, b.bucket_key);
    }

    const caps = db.prepare('SELECT * FROM model_daily_caps WHERE reset_at IS NOT NULL AND reset_at <= ?').all(ts);
    for (const cap of caps) {
      const next = computeNextResetAt(dailyResetPolicy, ts, { timeZone: localTimeZone });
      db.prepare('UPDATE model_daily_caps SET consumed = 0, reset_at = ? WHERE model_id = ?').run(next, cap.model_id);
    }

    db.prepare('DELETE FROM provider_cooldowns WHERE until_at <= ?').run(ts);
  };

  const reconcileOnStartup = () => {
    const ts = now();
    reconcileResets();
    const staleRes = db.prepare("SELECT * FROM quota_reservations WHERE status = 'active'").all();
    db.exec('BEGIN');
    try {
      for (const r of staleRes) {
        db.prepare('UPDATE quota_buckets SET reserved = MAX(0, reserved - ?) WHERE bucket_key = ?')
          .run(r.amount, r.bucket_key);
        db.prepare("UPDATE quota_reservations SET status = 'released_on_restart', reconciled_at = ? WHERE reservation_id = ?")
          .run(ts, r.reservation_id);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return { releasedReservations: staleRes.length };
  };

  const upsertBucket = ({
    bucketKey,
    provider,
    accountScope = 'default',
    modelScope = '*',
    quotaType = 'requests_per_day',
    limitAmount = null,
    resetPolicy = 'unknown',
    serverResetAt = null,
    source = 'provider_documented',
    confidence = 'provider_documented',
  }) => {
    const ts = now();
    const nextReset = computeNextResetAt(resetPolicy, ts, { serverResetAt, timeZone: localTimeZone });
    db.prepare(`
      INSERT INTO quota_buckets (
        bucket_key, provider, account_scope, model_scope, quota_type,
        limit_amount, consumed, reserved, reset_policy, reset_at, source, confidence, last_sync_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?)
      ON CONFLICT(bucket_key) DO UPDATE SET
        limit_amount = excluded.limit_amount,
        reset_policy = excluded.reset_policy,
        reset_at = COALESCE(excluded.reset_at, quota_buckets.reset_at),
        source = excluded.source,
        confidence = excluded.confidence,
        last_sync_at = excluded.last_sync_at
    `).run(
      bucketKey, provider, accountScope, modelScope, quotaType,
      limitAmount, resetPolicy, nextReset, source, confidence, ts,
    );
  };

  const reserveBucket = ({ bucketKey, amount = 1, consumer = 'chat' }) => {
    reconcileResets();
    const qty = Math.max(1, Math.trunc(Number(amount) || 1));
    const ts = now();
    db.exec('BEGIN IMMEDIATE');
    try {
      const bucket = db.prepare('SELECT * FROM quota_buckets WHERE bucket_key = ?').get(bucketKey);
      if (!bucket) {
        db.exec('COMMIT');
        return { ok: true, reservationId: null, untracked: true };
      }
      if (bucket.limit_amount !== null) {
        const remaining = bucket.limit_amount - bucket.consumed - bucket.reserved;
        if (remaining < qty) {
          db.exec('ROLLBACK');
          return { ok: false, code: 'QUOTA_EXHAUSTED', remaining: Math.max(0, remaining), resetAt: bucket.reset_at };
        }
      }
      const reservationId = `res_${crypto.randomBytes(8).toString('hex')}`;
      db.prepare('UPDATE quota_buckets SET reserved = reserved + ? WHERE bucket_key = ?').run(qty, bucketKey);
      db.prepare(`
        INSERT INTO quota_reservations (reservation_id, bucket_key, amount, consumer, status, created_at)
        VALUES (?, ?, ?, ?, 'active', ?)
      `).run(reservationId, bucketKey, qty, consumer, ts);
      db.exec('COMMIT');
      return { ok: true, reservationId, bucketKey, amount: qty };
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };

  const reconcileReservation = (reservationId, { actualAmount = null, release = false } = {}) => {
    if (!reservationId) return { ok: true };
    const ts = now();
    db.exec('BEGIN IMMEDIATE');
    try {
      const res = db.prepare('SELECT * FROM quota_reservations WHERE reservation_id = ?').get(reservationId);
      if (!res || res.status !== 'active') {
        db.exec('COMMIT');
        return { ok: true, alreadyReconciled: true };
      }
      const consumedDelta = release ? 0 : Math.max(0, Math.trunc(actualAmount ?? res.amount));
      db.prepare('UPDATE quota_buckets SET reserved = MAX(0, reserved - ?), consumed = consumed + ? WHERE bucket_key = ?')
        .run(res.amount, consumedDelta, res.bucket_key);
      db.prepare('UPDATE quota_reservations SET status = ?, reconciled_at = ? WHERE reservation_id = ?')
        .run(release ? 'released' : 'reconciled', ts, reservationId);
      db.exec('COMMIT');
      return { ok: true, consumedDelta };
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };

  const configureHourPolicy = ({ dailyHours, walletHours, resetPolicy, walletExpiresAt = null }) => {
    const ts = now();
    const policy = asNonEmptyString(resetPolicy) || dailyResetPolicy;
    const nextReset = computeNextResetAt(policy, ts, { timeZone: localTimeZone });
    db.prepare(`
      UPDATE hour_ledger
      SET daily_limit_units = COALESCE(?, daily_limit_units),
          wallet_units = COALESCE(?, wallet_units),
          wallet_expires_at = ?,
          reset_policy = ?,
          next_reset_at = ?,
          updated_at = ?
      WHERE id = 1
    `).run(
      dailyHours !== undefined ? Math.max(0, Math.trunc(Number(dailyHours))) * UNITS_PER_HOUR : null,
      walletHours !== undefined ? Math.max(0, Math.trunc(Number(walletHours))) * UNITS_PER_HOUR : null,
      walletExpiresAt,
      policy,
      nextReset,
      ts,
    );
    return getHourLedger();
  };

  const startOrReuseMeteredSession = ({ modelId, gatewayId, multiplier = 1 }) => {
    reconcileResets();
    const ts = now();
    const unitCost = sessionUnitCost(multiplier);

    db.exec('BEGIN IMMEDIATE');
    try {
      const existing = db.prepare(`
        SELECT * FROM metered_sessions
        WHERE model_id = ? AND gateway_id = ? AND status = 'active' AND expires_at > ?
        ORDER BY expires_at DESC LIMIT 1
      `).get(modelId, gatewayId, ts);
      if (existing) {
        db.exec('COMMIT');
        return { ok: true, reused: true, session: existing };
      }

      const cap = db.prepare('SELECT * FROM model_daily_caps WHERE model_id = ?').get(modelId);
      if (cap && cap.consumed >= cap.daily_cap) {
        db.exec('ROLLBACK');
        return { ok: false, code: 'MODEL_DAILY_CAP_REACHED', resetAt: cap.reset_at };
      }

      const ledger = db.prepare('SELECT * FROM hour_ledger WHERE id = 1').get();
      const dailyRemaining = Math.max(0, ledger.daily_limit_units - ledger.daily_consumed_units - ledger.daily_reserved_units);
      const walletRemaining = Math.max(0, ledger.wallet_units - ledger.wallet_reserved_units);
      const totalAvailable = dailyRemaining + walletRemaining;

      if (unitCost > 0 && totalAvailable < unitCost) {
        db.exec('ROLLBACK');
        return {
          ok: false,
          code: 'HOUR_ALLOWANCE_EXHAUSTED',
          requiredUnits: unitCost,
          availableUnits: totalAvailable,
          nextResetAt: ledger.next_reset_at,
        };
      }

      const dailyUsed = Math.min(dailyRemaining, unitCost);
      const walletUsed = unitCost - dailyUsed;

      if (dailyUsed > 0 || walletUsed > 0) {
        db.prepare(`
          UPDATE hour_ledger
          SET daily_consumed_units = daily_consumed_units + ?,
              wallet_units = wallet_units - ?,
              updated_at = ?
          WHERE id = 1
        `).run(dailyUsed, walletUsed, ts);
      }

      if (cap) {
        db.prepare('UPDATE model_daily_caps SET consumed = consumed + 1 WHERE model_id = ?').run(modelId);
      }

      const sessionId = `mses_${crypto.randomBytes(8).toString('hex')}`;
      const expiresAt = ts + SESSION_DURATION_MS;
      db.prepare(`
        INSERT INTO metered_sessions (
          session_id, model_id, gateway_id, multiplier, charged_units,
          daily_units_used, wallet_units_used, started_at, expires_at, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
      `).run(sessionId, modelId, gatewayId, Number(multiplier), unitCost, dailyUsed, walletUsed, ts, expiresAt);
      db.exec('COMMIT');

      const created = db.prepare('SELECT * FROM metered_sessions WHERE session_id = ?').get(sessionId);
      return { ok: true, reused: false, session: created };
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };

  const setModelDailyCap = (modelId, dailyCap) => {
    const ts = now();
    const next = computeNextResetAt(dailyResetPolicy, ts, { timeZone: localTimeZone });
    db.prepare(`
      INSERT INTO model_daily_caps (model_id, daily_cap, consumed, reset_at)
      VALUES (?, ?, 0, ?)
      ON CONFLICT(model_id) DO UPDATE SET daily_cap = excluded.daily_cap
    `).run(modelId, Math.max(1, Math.trunc(Number(dailyCap) || 1)), next);
  };

  const recordCooldown = ({ gatewayId, modelId = null, reasonCode, message, durationMs }) => {
    const ts = now();
    const untilAt = ts + Math.max(1000, Math.trunc(Number(durationMs) || 60_000));
    const scopeKey = modelId ? `${gatewayId}::${modelId}` : gatewayId;
    db.prepare(`
      INSERT INTO provider_cooldowns (scope_key, gateway_id, model_id, reason_code, message, until_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(scope_key) DO UPDATE SET
        reason_code = excluded.reason_code,
        message = excluded.message,
        until_at = MAX(provider_cooldowns.until_at, excluded.until_at),
        updated_at = excluded.updated_at
    `).run(scopeKey, gatewayId, modelId, reasonCode, String(message || ''), untilAt, ts);
    return { scopeKey, untilAt };
  };

  const isOnCooldown = (gatewayId, modelId = null) => {
    const ts = now();
    const gw = db.prepare('SELECT * FROM provider_cooldowns WHERE scope_key = ? AND until_at > ?').get(gatewayId, ts);
    if (gw) return gw;
    if (modelId) {
      const m = db.prepare('SELECT * FROM provider_cooldowns WHERE scope_key = ? AND until_at > ?').get(`${gatewayId}::${modelId}`, ts);
      if (m) return m;
    }
    return null;
  };

  const clearCooldowns = ({ gatewayId = null, resetIpBuckets = true } = {}) => {
    const ts = now();
    const gw = asNonEmptyString(gatewayId);
    const cleared = gw
      ? db.prepare('DELETE FROM provider_cooldowns WHERE gateway_id = ?').run(gw).changes
      : db.prepare('DELETE FROM provider_cooldowns').run().changes;
    let resetBuckets = 0;
    if (resetIpBuckets) {
      const ipBuckets = db.prepare("SELECT bucket_key, reset_policy FROM quota_buckets WHERE account_scope = 'ip_free_tier'").all();
      for (const b of ipBuckets) {
        if (gw && !b.bucket_key.startsWith(`${gw}:`)) continue;
        const next = computeNextResetAt(b.reset_policy, ts, { timeZone: localTimeZone });
        db.prepare('UPDATE quota_buckets SET consumed = 0, reserved = 0, reset_at = ?, last_sync_at = ? WHERE bucket_key = ?')
          .run(next, ts, b.bucket_key);
        resetBuckets += 1;
      }
    }
    return { cleared, resetBuckets };
  };

  const getHourLedger = () => {
    reconcileResets();
    const row = db.prepare('SELECT * FROM hour_ledger WHERE id = 1').get();
    const dailyRemainingUnits = Math.max(0, row.daily_limit_units - row.daily_consumed_units - row.daily_reserved_units);
    const walletRemainingUnits = Math.max(0, row.wallet_units - row.wallet_reserved_units);
    return {
      unitsPerHour: UNITS_PER_HOUR,
      sessionDurationMs: SESSION_DURATION_MS,
      dailyLimitUnits: row.daily_limit_units,
      dailyConsumedUnits: row.daily_consumed_units,
      dailyRemainingUnits,
      dailyRemainingHours: Number((dailyRemainingUnits / UNITS_PER_HOUR).toFixed(2)),
      walletUnits: row.wallet_units,
      walletRemainingUnits,
      walletRemainingHours: Number((walletRemainingUnits / UNITS_PER_HOUR).toFixed(2)),
      resetPolicy: row.reset_policy,
      nextResetAt: row.next_reset_at,
      source: 'local_tracked',
      note: 'Local Spleen hour accounting tracks configured allowance; upstream provider limits remain authoritative.',
    };
  };

  const getSnapshot = () => {
    reconcileResets();
    const ts = now();
    const buckets = db.prepare('SELECT * FROM quota_buckets ORDER BY provider ASC, bucket_key ASC').all().map((b) => ({
      bucketKey: b.bucket_key,
      provider: b.provider,
      accountScope: b.account_scope,
      modelScope: b.model_scope,
      quotaType: b.quota_type,
      limit: b.limit_amount,
      consumed: b.consumed,
      reserved: b.reserved,
      remaining: b.limit_amount === null ? null : Math.max(0, b.limit_amount - b.consumed - b.reserved),
      resetPolicy: b.reset_policy,
      resetAt: b.reset_at,
      source: b.source,
      confidence: b.confidence,
      lastSyncAt: b.last_sync_at,
    }));
    const activeSessions = db.prepare("SELECT * FROM metered_sessions WHERE status = 'active' AND expires_at > ? ORDER BY expires_at ASC").all(ts);
    const activeReservations = db.prepare("SELECT * FROM quota_reservations WHERE status = 'active'").all();
    const cooldowns = db.prepare('SELECT * FROM provider_cooldowns WHERE until_at > ? ORDER BY until_at ASC').all(ts);
    return {
      timestamp: ts,
      hourLedger: getHourLedger(),
      buckets,
      activeSessions,
      activeReservationsCount: activeReservations.length,
      cooldowns,
    };
  };

  return {
    reconcileResets,
    reconcileOnStartup,
    upsertBucket,
    reserveBucket,
    reconcileReservation,
    configureHourPolicy,
    startOrReuseMeteredSession,
    setModelDailyCap,
    recordCooldown,
    isOnCooldown,
    clearCooldowns,
    getHourLedger,
    getSnapshot,
    close: () => db.close(),
  };
};
