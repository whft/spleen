import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { asNonEmptyString, isRecord } from '../shared/guards.js';

const parseJson = (raw, fallback) => {
  if (!asNonEmptyString(raw)) return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
};

export const createComputerUseStore = ({ dbPath, now = () => Date.now() }) => {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS computer_use_permissions (
      scope_key TEXT NOT NULL,
      permission TEXT NOT NULL,
      decision TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (scope_key, permission)
    );
    CREATE TABLE IF NOT EXISTS computer_use_actions (
      action_id TEXT PRIMARY KEY,
      objective_id TEXT,
      session_id TEXT,
      environment_id TEXT NOT NULL,
      generation INTEGER NOT NULL,
      observation_id TEXT,
      action_kind TEXT NOT NULL,
      intent TEXT,
      target_json TEXT,
      risk_class TEXT NOT NULL,
      permission_decision TEXT NOT NULL,
      status TEXT NOT NULL,
      result_json TEXT,
      error_code TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_cu_actions_created ON computer_use_actions(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_cu_actions_status ON computer_use_actions(status);
    CREATE TABLE IF NOT EXISTS computer_use_checkpoints (
      environment_id TEXT PRIMARY KEY,
      objective_id TEXT,
      session_id TEXT,
      generation INTEGER NOT NULL,
      last_observation_json TEXT,
      foreground_target_json TEXT,
      takeover_active INTEGER NOT NULL DEFAULT 0,
      has_uncertain_action INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
  `);

  const stmts = {
    getPerm: db.prepare('SELECT decision, updated_at FROM computer_use_permissions WHERE scope_key = ? AND permission = ?'),
    setPerm: db.prepare('INSERT INTO computer_use_permissions (scope_key, permission, decision, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(scope_key, permission) DO UPDATE SET decision = excluded.decision, updated_at = excluded.updated_at'),
    listPerms: db.prepare('SELECT scope_key, permission, decision, updated_at FROM computer_use_permissions ORDER BY scope_key, permission'),
    insertAction: db.prepare(`INSERT INTO computer_use_actions (action_id, objective_id, session_id, environment_id, generation, observation_id, action_kind, intent, target_json, risk_class, permission_decision, status, result_json, error_code, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    updateAction: db.prepare('UPDATE computer_use_actions SET status = ?, result_json = ?, error_code = ?, updated_at = ? WHERE action_id = ?'),
    listActions: db.prepare('SELECT * FROM computer_use_actions ORDER BY created_at DESC LIMIT ?'),
    listDispatched: db.prepare("SELECT * FROM computer_use_actions WHERE status = 'dispatched' ORDER BY created_at ASC"),
    markUncertain: db.prepare("UPDATE computer_use_actions SET status = 'uncertain', error_code = 'UNCERTAIN_SIDE_EFFECT', updated_at = ? WHERE status = 'dispatched'"),
    upsertCheckpoint: db.prepare(`INSERT INTO computer_use_checkpoints (environment_id, objective_id, session_id, generation, last_observation_json, foreground_target_json, takeover_active, has_uncertain_action, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(environment_id) DO UPDATE SET objective_id = excluded.objective_id, session_id = excluded.session_id, generation = excluded.generation, last_observation_json = excluded.last_observation_json, foreground_target_json = excluded.foreground_target_json, takeover_active = excluded.takeover_active, has_uncertain_action = excluded.has_uncertain_action, updated_at = excluded.updated_at`),
    getCheckpoint: db.prepare('SELECT * FROM computer_use_checkpoints WHERE environment_id = ?'),
  };

  let closed = false;

  return {
    getPermission(scopeKey, permission) {
      const exact = stmts.getPerm.get(scopeKey || 'global', permission);
      if (exact) return exact.decision;
      if (scopeKey && scopeKey !== 'global') {
        const globalRow = stmts.getPerm.get('global', permission);
        if (globalRow) return globalRow.decision;
      }
      return null;
    },
    setPermission(scopeKey, permission, decision) {
      stmts.setPerm.run(scopeKey || 'global', permission, decision, now());
      return { scopeKey: scopeKey || 'global', permission, decision };
    },
    listPermissions() {
      return stmts.listPerms.all().map((row) => ({
        scopeKey: row.scope_key,
        permission: row.permission,
        decision: row.decision,
        updatedAt: row.updated_at,
      }));
    },
    recordActionDispatched(entry) {
      const actionId = entry.actionId || `cua_${randomUUID().slice(0, 12)}`;
      const ts = now();
      stmts.insertAction.run(
        actionId,
        entry.objectiveId ?? null,
        entry.sessionId ?? null,
        entry.environmentId,
        Number(entry.generation) || 0,
        entry.observationId ?? null,
        entry.actionKind,
        entry.intent ?? null,
        JSON.stringify(isRecord(entry.target) ? entry.target : {}),
        entry.riskClass || 'reversible',
        entry.permissionDecision || 'allow',
        'dispatched',
        null,
        null,
        ts,
        ts,
      );
      return actionId;
    },
    settleAction(actionId, { status, result = null, errorCode = null }) {
      stmts.updateAction.run(status, result ? JSON.stringify(result) : null, errorCode, now(), actionId);
    },
    listRecentActions(limit = 30) {
      return stmts.listActions.all(Math.max(1, Math.min(200, Number(limit) || 30))).map((row) => ({
        actionId: row.action_id,
        objectiveId: row.objective_id,
        sessionId: row.session_id,
        environmentId: row.environment_id,
        generation: row.generation,
        observationId: row.observation_id,
        actionKind: row.action_kind,
        intent: row.intent,
        target: parseJson(row.target_json, {}),
        riskClass: row.risk_class,
        permissionDecision: row.permission_decision,
        status: row.status,
        result: parseJson(row.result_json, null),
        errorCode: row.error_code,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
    },
    reconcileInterruptedActions() {
      const interrupted = stmts.listDispatched.all();
      if (interrupted.length > 0) {
        stmts.markUncertain.run(now());
      }
      return interrupted.map((row) => ({
        actionId: row.action_id,
        objectiveId: row.objective_id,
        actionKind: row.action_kind,
        riskClass: row.risk_class,
        environmentId: row.environment_id,
      }));
    },
    saveCheckpoint(cp) {
      stmts.upsertCheckpoint.run(
        cp.environmentId,
        cp.objectiveId ?? null,
        cp.sessionId ?? null,
        Number(cp.generation) || 0,
        cp.lastObservation ? JSON.stringify(cp.lastObservation) : null,
        cp.foregroundTarget ? JSON.stringify(cp.foregroundTarget) : null,
        cp.takeoverActive ? 1 : 0,
        cp.hasUncertainAction ? 1 : 0,
        now(),
      );
    },
    getCheckpoint(environmentId) {
      const row = stmts.getCheckpoint.get(environmentId);
      if (!row) return null;
      return {
        environmentId: row.environment_id,
        objectiveId: row.objective_id,
        sessionId: row.session_id,
        generation: row.generation,
        lastObservation: parseJson(row.last_observation_json, null),
        foregroundTarget: parseJson(row.foreground_target_json, null),
        takeoverActive: row.takeover_active === 1,
        hasUncertainAction: row.has_uncertain_action === 1,
        updatedAt: row.updated_at,
      };
    },
    isClosed() { return closed; },
    close() {
      if (closed) return;
      closed = true;
      try { db.close(); } catch {}
    },
  };
};
