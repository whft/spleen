import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { isString } from '../shared/guards.js';

const IN_MEMORY = ':memory:';

const parseProjects = (raw) => {
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value.filter(isString) : [];
  } catch {
    return [];
  }
};

const toRunner = (row) => (row ? {
  id: row.id,
  label: row.label,
  kind: row.kind,
  ownerBotId: row.owner_bot_id,
  independentOfDesktop: row.independent === 1,
  allowedProjects: parseProjects(row.allowed_projects),
  tokenHash: row.token_hash,
  lastSeenAt: row.last_seen_at,
  createdAt: row.created_at,
} : null);

const toLease = (row) => (row ? {
  runnerId: row.runner_id,
  leaseId: row.lease_id,
  botId: row.bot_id,
  botRevision: row.bot_revision,
  sessionId: row.session_id,
  projectPath: row.project_path,
  acquiredAt: row.acquired_at,
  expiresAt: row.expires_at,
} : null);

export const createBotRunnerStore = ({ dbPath }) => {
  if (dbPath !== IN_MEMORY) fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS bot_runners (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      kind TEXT NOT NULL,
      owner_bot_id TEXT NOT NULL,
      independent INTEGER NOT NULL,
      allowed_projects TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      last_seen_at INTEGER,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS bot_runner_leases (
      runner_id TEXT PRIMARY KEY REFERENCES bot_runners(id) ON DELETE CASCADE,
      lease_id TEXT NOT NULL,
      bot_id TEXT NOT NULL,
      bot_revision INTEGER NOT NULL,
      session_id TEXT NOT NULL,
      project_path TEXT NOT NULL,
      acquired_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS bot_runner_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  db.exec('PRAGMA foreign_keys = ON');

  const stmts = {
    insertRunner: db.prepare('INSERT INTO bot_runners (id, label, kind, owner_bot_id, independent, allowed_projects, token_hash, last_seen_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)'),
    getRunner: db.prepare('SELECT * FROM bot_runners WHERE id = ?'),
    listRunners: db.prepare('SELECT * FROM bot_runners ORDER BY created_at, id'),
    countRunners: db.prepare('SELECT COUNT(*) AS n FROM bot_runners'),
    setProjects: db.prepare('UPDATE bot_runners SET allowed_projects = ? WHERE id = ?'),
    touch: db.prepare('UPDATE bot_runners SET last_seen_at = ? WHERE id = ?'),
    deleteRunner: db.prepare('DELETE FROM bot_runners WHERE id = ?'),
    getLease: db.prepare('SELECT * FROM bot_runner_leases WHERE runner_id = ?'),
    putLease: db.prepare('INSERT OR REPLACE INTO bot_runner_leases (runner_id, lease_id, bot_id, bot_revision, session_id, project_path, acquired_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
    extendLease: db.prepare('UPDATE bot_runner_leases SET expires_at = ? WHERE runner_id = ?'),
    deleteLease: db.prepare('DELETE FROM bot_runner_leases WHERE runner_id = ?'),
    deleteAllLeases: db.prepare('DELETE FROM bot_runner_leases'),
    getState: db.prepare('SELECT value FROM bot_runner_state WHERE key = ?'),
    putState: db.prepare('INSERT OR REPLACE INTO bot_runner_state (key, value) VALUES (?, ?)'),
    deleteState: db.prepare('DELETE FROM bot_runner_state WHERE key = ?'),
  };

  return {
    insertRunner: (runner) => {
      stmts.insertRunner.run(runner.id, runner.label, runner.kind, runner.ownerBotId, runner.independentOfDesktop ? 1 : 0, JSON.stringify(runner.allowedProjects), runner.tokenHash, runner.createdAt);
    },
    getRunner: (id) => toRunner(stmts.getRunner.get(id)),
    listRunners: () => stmts.listRunners.all().map(toRunner),
    countRunners: () => stmts.countRunners.get().n,
    setProjects: (id, projects) => { stmts.setProjects.run(JSON.stringify(projects), id); },
    touch: (id, at) => { stmts.touch.run(at, id); },
    deleteRunner: (id) => { stmts.deleteRunner.run(id); },
    getLease: (runnerId) => toLease(stmts.getLease.get(runnerId)),
    putLease: (lease) => {
      stmts.putLease.run(lease.runnerId, lease.leaseId, lease.botId, lease.botRevision, lease.sessionId, lease.projectPath, lease.acquiredAt, lease.expiresAt);
    },
    extendLease: (runnerId, expiresAt) => { stmts.extendLease.run(expiresAt, runnerId); },
    deleteLease: (runnerId) => { stmts.deleteLease.run(runnerId); },
    deleteAllLeases: () => Number(stmts.deleteAllLeases.run().changes),
    getStop: () => {
      const row = stmts.getState.get('stop');
      if (!row) return null;
      try { return JSON.parse(row.value); } catch { return { reason: 'unknown', at: 0 }; }
    },
    setStop: (stop) => {
      if (stop) stmts.putState.run('stop', JSON.stringify(stop));
      else stmts.deleteState.run('stop');
    },
    close: () => db.close(),
  };
};
