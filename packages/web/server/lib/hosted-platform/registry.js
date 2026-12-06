import { DatabaseSync } from 'node:sqlite';
import { asNonEmptyString } from '../shared/guards.js';

const DEFAULT_STALE_MS = 60 * 60 * 1000;

export const createHostedModelRegistry = ({
  dbPath,
  adapters,
  staleMs = DEFAULT_STALE_MS,
  now = Date.now,
} = {}) => {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS cached_models (
      id TEXT PRIMARY KEY,
      gateway_id TEXT NOT NULL,
      developer_id TEXT NOT NULL,
      upstream_model_id TEXT NOT NULL,
      tier TEXT NOT NULL,
      verified_free INTEGER NOT NULL DEFAULT 0,
      available INTEGER NOT NULL DEFAULT 1,
      retired INTEGER NOT NULL DEFAULT 0,
      payload_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS gateway_sync (
      gateway_id TEXT PRIMARY KEY,
      last_sync_at INTEGER,
      last_error TEXT,
      model_count INTEGER NOT NULL DEFAULT 0,
      free_count INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS user_model_prefs (
      model_id TEXT PRIMARY KEY,
      favorite INTEGER NOT NULL DEFAULT 0,
      last_used_at INTEGER,
      hour_multiplier INTEGER
    );
  `);

  const readPrefsMap = () => {
    const rows = db.prepare('SELECT model_id, favorite, last_used_at, hour_multiplier FROM user_model_prefs').all();
    const map = new Map();
    for (const r of rows) {
      map.set(r.model_id, {
        favorite: Boolean(r.favorite),
        lastUsedAt: r.last_used_at ?? null,
        hourMultiplier: r.hour_multiplier ?? null,
      });
    }
    return map;
  };

  const refreshGateway = async (gatewayId) => {
    const adapter = adapters.get(gatewayId);
    if (!adapter) {
      return { ok: false, gatewayId, error: `Unknown gateway "${gatewayId}"` };
    }
    const ts = now();
    try {
      const { models } = await adapter.listModels();
      const incomingIds = new Set(models.map((m) => m.id));
      const existingRows = db.prepare('SELECT id FROM cached_models WHERE gateway_id = ?').all(gatewayId);

      const upsert = db.prepare(`
        INSERT INTO cached_models (id, gateway_id, developer_id, upstream_model_id, tier, verified_free, available, retired, payload_json, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          developer_id = excluded.developer_id,
          tier = excluded.tier,
          verified_free = excluded.verified_free,
          available = 1,
          retired = 0,
          payload_json = excluded.payload_json,
          updated_at = excluded.updated_at
      `);

      let freeCount = 0;
      db.exec('BEGIN');
      try {
        for (const model of models) {
          if (model.pricing?.verifiedFree) freeCount += 1;
          upsert.run(
            model.id,
            model.gatewayId,
            model.developerId,
            model.upstreamModelId,
            model.access?.tier || 'connected_paid',
            model.pricing?.verifiedFree ? 1 : 0,
            JSON.stringify(model),
            ts,
          );
        }
        const retireStmt = db.prepare('UPDATE cached_models SET available = 0, retired = 1, updated_at = ? WHERE id = ?');
        for (const row of existingRows) {
          if (!incomingIds.has(row.id)) {
            retireStmt.run(ts, row.id);
          }
        }
        db.prepare(`
          INSERT INTO gateway_sync (gateway_id, last_sync_at, last_error, model_count, free_count)
          VALUES (?, ?, NULL, ?, ?)
          ON CONFLICT(gateway_id) DO UPDATE SET
            last_sync_at = excluded.last_sync_at,
            last_error = NULL,
            model_count = excluded.model_count,
            free_count = excluded.free_count
        `).run(gatewayId, ts, models.length, freeCount);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      return { ok: true, gatewayId, modelCount: models.length, freeCount };
    } catch (error) {
      const msg = asNonEmptyString(error?.message) || 'Catalog refresh failed';
      db.prepare(`
        INSERT INTO gateway_sync (gateway_id, last_sync_at, last_error, model_count, free_count)
        VALUES (?, NULL, ?, 0, 0)
        ON CONFLICT(gateway_id) DO UPDATE SET last_error = excluded.last_error
      `).run(gatewayId, msg);
      return { ok: false, gatewayId, error: msg };
    }
  };

  const refreshAll = async ({ onlyReachable = true } = {}) => {
    const results = [];
    for (const [gatewayId, adapter] of adapters.entries()) {
      const ident = adapter.getIdentity();
      if (onlyReachable && !ident.anonymousFreeSupported && !ident.hasCredentials) {
        continue;
      }
      results.push(await refreshGateway(gatewayId));
    }
    return results;
  };

  const listModels = ({ includeRetired = false, onlyFree = false, gatewayId = null, search = '' } = {}) => {
    const prefs = readPrefsMap();
    const syncRows = db.prepare('SELECT * FROM gateway_sync').all();
    const syncMap = new Map(syncRows.map((s) => [s.gateway_id, s]));
    const rows = db.prepare('SELECT id, available, retired, payload_json, updated_at FROM cached_models ORDER BY verified_free DESC, id ASC').all();
    const q = asNonEmptyString(search)?.toLowerCase() || '';
    const out = [];
    const ts = now();

    for (const row of rows) {
      if (!includeRetired && row.retired) continue;
      let parsed;
      try {
        parsed = JSON.parse(row.payload_json);
      } catch {
        continue;
      }
      if (gatewayId && parsed.gatewayId !== gatewayId) continue;
      if (onlyFree && !parsed.pricing?.verifiedFree) continue;
      if (q) {
        const hay = `${parsed.id} ${parsed.displayName} ${parsed.developerId} ${parsed.gatewayId}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      const pref = prefs.get(parsed.id) || { favorite: false, lastUsedAt: null, hourMultiplier: null };
      const sync = syncMap.get(parsed.gatewayId);
      const stale = !sync?.last_sync_at || (ts - sync.last_sync_at > staleMs);
      const adapter = adapters.get(parsed.gatewayId);
      const ident = adapter?.getIdentity();
      const canRun = Boolean(
        !row.retired && (
          ident?.hasCredentials
          || (ident?.anonymousFreeSupported && parsed.pricing?.verifiedFree)
        )
      );

      out.push({
        ...parsed,
        hourMultiplier: pref.hourMultiplier ?? parsed.hourMultiplier,
        favorite: pref.favorite,
        lastUsedAt: pref.lastUsedAt,
        stale,
        retired: Boolean(row.retired),
        access: {
          ...parsed.access,
          available: Boolean(row.available) && canRun,
        },
      });
    }
    return out;
  };

  const getGroupedCatalog = (filters = {}) => {
    const models = listModels(filters);
    const groups = {
      no_account_free: [],
      free_daily_api: [],
      hour_metered_unmetered: [],
      connected_paid: [],
    };
    for (const m of models) {
      if (m.pricing?.verifiedFree && m.access?.authenticationRequired === false) {
        groups.no_account_free.push(m);
      } else if (m.pricing?.verifiedFree) {
        groups.free_daily_api.push(m);
      } else if (m.hourMultiplier !== null && m.hourMultiplier !== undefined && m.hourMultiplier >= 0 && m.access?.tier === 'hour_metered') {
        groups.hour_metered_unmetered.push(m);
      } else {
        groups.connected_paid.push(m);
      }
    }
    const syncRows = db.prepare('SELECT * FROM gateway_sync').all();
    const gateways = [];
    for (const [id, adapter] of adapters.entries()) {
      const ident = adapter.getIdentity();
      const sync = syncRows.find((s) => s.gateway_id === id) || null;
      gateways.push({
        ...ident,
        lastSyncAt: sync?.last_sync_at ?? null,
        lastError: sync?.last_error ?? null,
        modelCount: sync?.model_count ?? 0,
        freeCount: sync?.free_count ?? 0,
      });
    }
    return { groups, totalModels: models.length, gateways };
  };

  const getModel = (modelId) => {
    const row = db.prepare('SELECT payload_json, available, retired FROM cached_models WHERE id = ?').get(modelId);
    if (!row) return null;
    try {
      const parsed = JSON.parse(row.payload_json);
      return { ...parsed, retired: Boolean(row.retired), access: { ...parsed.access, available: Boolean(row.available) && !row.retired } };
    } catch {
      return null;
    }
  };

  const setFavorite = (modelId, favorite) => {
    db.prepare(`
      INSERT INTO user_model_prefs (model_id, favorite) VALUES (?, ?)
      ON CONFLICT(model_id) DO UPDATE SET favorite = excluded.favorite
    `).run(modelId, favorite ? 1 : 0);
  };

  const markUsed = (modelId) => {
    db.prepare(`
      INSERT INTO user_model_prefs (model_id, last_used_at) VALUES (?, ?)
      ON CONFLICT(model_id) DO UPDATE SET last_used_at = excluded.last_used_at
    `).run(modelId, now());
  };

  const seedModels = (models) => {
    const ts = now();
    const upsert = db.prepare(`
      INSERT INTO cached_models (id, gateway_id, developer_id, upstream_model_id, tier, verified_free, available, retired, payload_json, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?)
      ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, available = 1, retired = 0, updated_at = excluded.updated_at
    `);
    for (const m of models) {
      upsert.run(m.id, m.gatewayId, m.developerId, m.upstreamModelId, m.access?.tier || 'no_account_free', m.pricing?.verifiedFree ? 1 : 0, JSON.stringify(m), ts);
    }
  };

  return {
    refreshGateway,
    refreshAll,
    listModels,
    getGroupedCatalog,
    getModel,
    setFavorite,
    markUsed,
    seedModels,
    close: () => db.close(),
  };
};
