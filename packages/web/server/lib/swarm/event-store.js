import crypto from 'node:crypto';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const EVENT_SCHEMA_VERSION = 1;

export const TERMINAL_STATES = new Set(['retired', 'killed']);

export const ALLOWED_TRANSITIONS = {
  created: new Set(['active', 'killed']),
  active: new Set(['standing_by', 'verifying', 'paused', 'failed', 'killed']),
  standing_by: new Set(['active', 'paused', 'retired', 'killed']),
  verifying: new Set(['active', 'retired', 'failed', 'paused', 'killed']),
  paused: new Set(['active', 'killed']),
  failed: new Set(['active', 'killed']),
  retired: new Set([]),
  killed: new Set([]),
};

const normalizeSlash = (p) => String(p || '').replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');

const pathMatchesGlob = (relPath, pattern) => {
  const normRel = normalizeSlash(relPath).toLowerCase();
  const normPat = normalizeSlash(pattern).toLowerCase();
  if (!normPat) return false;
  if (normPat.endsWith('/**')) {
    const prefix = normPat.slice(0, -3);
    return normRel === prefix || normRel.startsWith(`${prefix}/`);
  }
  const regexStr = normPat
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '.*')
    .replace(/\*/g, '[^/]*');
  return new RegExp(`^${regexStr}$`, 'i').test(normRel);
};

export const checkWriteOwnership = ({ member, targetPath, workspaceDir }) => {
  if (!member) return { allowed: false, reason: 'UNKNOWN_MEMBER' };
  if (member.role === 'coordinator') {
    return { allowed: false, reason: 'COORDINATOR_EDIT_FORBIDDEN' };
  }
  const wsRoot = path.resolve(workspaceDir || process.cwd());
  const absTarget = path.resolve(wsRoot, targetPath);
  const rel = path.relative(wsRoot, absTarget);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return { allowed: false, reason: 'PATH_TRAVERSAL_BLOCKED' };
  }
  const forbidden = Array.isArray(member.forbiddenPaths) ? member.forbiddenPaths : [];
  for (const pat of forbidden) {
    if (pathMatchesGlob(rel, pat)) {
      return { allowed: false, reason: `FORBIDDEN_PATH:${pat}` };
    }
  }
  const owned = Array.isArray(member.ownedPaths) ? member.ownedPaths : [];
  if (owned.length === 0) return { allowed: true, reason: null, relativePath: normalizeSlash(rel) };
  for (const pat of owned) {
    if (pathMatchesGlob(rel, pat)) {
      return { allowed: true, reason: null, relativePath: normalizeSlash(rel) };
    }
  }
  return { allowed: false, reason: `OUTSIDE_OWNED_PATHS:${normalizeSlash(rel)}` };
};

export const reduceSwarmEvents = (events, upToSequence = null) => {
  const filtered = upToSequence === null || upToSequence === undefined
    ? events
    : events.filter((e) => e.sequenceNumber <= upToSequence);

  const state = {
    swarmId: null,
    title: '',
    goal: '',
    verificationCriteria: [],
    directory: '',
    status: 'active',
    maxParallel: 4,
    sequenceCount: events.length,
    currentSequence: filtered.length > 0 ? filtered[filtered.length - 1].sequenceNumber : 0,
    isReplay: upToSequence !== null && upToSequence !== undefined && upToSequence < (events[events.length - 1]?.sequenceNumber ?? 0),
    groups: {},
    members: {},
    boardPosts: [],
    privateSteerings: [],
    dependencies: [],
    pendingApprovals: [],
    artifacts: [],
    recentArcs: [],
    lastEvent: filtered.length > 0 ? filtered[filtered.length - 1] : null,
  };

  let postSeq = 0;

  for (const ev of filtered) {
    const p = ev.payload || {};
    state.swarmId = ev.swarmId;

    if (ev.eventType === 'swarm.created') {
      state.title = p.title || 'Swarm';
      state.goal = p.goal || '';
      state.verificationCriteria = Array.isArray(p.verificationCriteria) ? p.verificationCriteria : [];
      state.directory = p.directory || '';
      state.maxParallel = Number(p.maxParallel || 4);
      state.status = 'active';
    } else if (ev.eventType === 'swarm.status_changed') {
      state.status = p.status || state.status;
    } else if (ev.eventType === 'group.created') {
      state.groups[p.groupId] = {
        groupId: p.groupId,
        name: p.name,
        objective: p.objective || '',
        memberIds: [],
        tasksTotal: Number(p.tasksTotal || 1),
        tasksDone: 0,
        verified: false,
        status: 'active',
        latestEvent: ev.timestamp,
      };
    } else if (ev.eventType === 'member.created') {
      state.members[p.memberId] = {
        memberId: p.memberId,
        handle: p.handle,
        role: p.role,
        groupId: p.groupId || null,
        modelId: p.modelId || null,
        developerId: p.developerId || 'unknown',
        status: 'active',
        pauseReason: null,
        objective: p.objective || '',
        ownedPaths: Array.isArray(p.ownedPaths) ? p.ownedPaths : [],
        forbiddenPaths: Array.isArray(p.forbiddenPaths) ? p.forbiddenPaths : [],
        deliverables: Array.isArray(p.deliverables) ? p.deliverables : [],
        dependencies: Array.isArray(p.dependencies) ? p.dependencies : [],
        worktreePath: p.worktreePath || null,
        instructionSnapshotId: p.instructionSnapshotId || null,
        instructionLayerCount: Number(p.instructionLayerCount || 0),
        activeToolCall: null,
        latestActivity: p.objective || 'Initialized',
        heartbeatAt: ev.timestamp,
        createdAt: ev.timestamp,
      };
      if (p.groupId && state.groups[p.groupId]) {
        if (!state.groups[p.groupId].memberIds.includes(p.memberId)) {
          state.groups[p.groupId].memberIds.push(p.memberId);
        }
      }
      if (Array.isArray(p.dependencies)) {
        for (const depHandle of p.dependencies) {
          state.dependencies.push({
            id: `${p.memberId}->${depHandle}`,
            fromMemberId: p.memberId,
            fromHandle: p.handle,
            toHandle: depHandle,
            resolved: false,
          });
        }
      }
    } else if (ev.eventType === 'member.state_changed') {
      const m = state.members[p.memberId];
      if (m) {
        m.status = p.toStatus;
        m.pauseReason = p.reason || null;
        if (p.activity) m.latestActivity = p.activity;
        m.heartbeatAt = ev.timestamp;
        if (p.toStatus === 'retired') {
          for (const dep of state.dependencies) {
            if (dep.toHandle === m.handle || dep.toHandle === m.memberId) {
              dep.resolved = true;
            }
          }
          if (m.groupId && state.groups[m.groupId]) {
            const g = state.groups[m.groupId];
            g.tasksDone = Math.min(g.tasksTotal, g.tasksDone + 1);
            g.latestEvent = ev.timestamp;
          }
        }
      }
    } else if (ev.eventType === 'member.model_changed') {
      const m = state.members[p.memberId];
      if (m) {
        m.modelId = p.modelId;
        if (p.developerId) m.developerId = p.developerId;
        if (p.instructionSnapshotId) m.instructionSnapshotId = p.instructionSnapshotId;
      }
    } else if (ev.eventType === 'board.posted') {
      postSeq += 1;
      const post = {
        postNumber: postSeq,
        eventId: ev.eventId,
        sequenceNumber: ev.sequenceNumber,
        timestamp: ev.timestamp,
        actorId: ev.actorId,
        actorHandle: p.actorHandle || ev.actorId,
        actorRole: ev.actorRole,
        modelId: p.modelId || null,
        developerId: p.developerId || 'unknown',
        taskId: ev.taskId || null,
        message: p.message || '',
        mentions: Array.isArray(p.mentions) ? p.mentions : [],
        kind: p.kind || 'update',
        diffSummary: p.diffSummary || null,
        testOutput: p.testOutput || null,
      };
      state.boardPosts.push(post);
      if (state.members[ev.actorId]) {
        state.members[ev.actorId].latestActivity = post.message.slice(0, 140);
        state.members[ev.actorId].heartbeatAt = ev.timestamp;
      }
      for (const mention of post.mentions) {
        state.recentArcs.push({
          eventId: ev.eventId,
          sequenceNumber: ev.sequenceNumber,
          fromActorId: ev.actorId,
          fromHandle: post.actorHandle,
          toHandle: mention,
          timestamp: ev.timestamp,
          summary: post.message.slice(0, 80),
        });
      }
      if (state.recentArcs.length > 24) state.recentArcs = state.recentArcs.slice(-24);
    } else if (ev.eventType === 'steering.private') {
      state.privateSteerings.push({
        eventId: ev.eventId,
        sequenceNumber: ev.sequenceNumber,
        timestamp: ev.timestamp,
        workerId: p.workerId,
        message: p.message,
      });
    } else if (ev.eventType === 'approval.requested') {
      state.pendingApprovals.push({
        approvalId: p.approvalId,
        memberId: p.memberId,
        memberHandle: p.memberHandle,
        operation: p.operation,
        summary: p.summary,
        status: 'pending',
        requestedAt: ev.timestamp,
      });
      if (state.members[p.memberId]) {
        state.members[p.memberId].activeToolCall = p.operation;
      }
    } else if (ev.eventType === 'approval.resolved') {
      const item = state.pendingApprovals.find((a) => a.approvalId === p.approvalId);
      if (item) {
        item.status = p.approved ? 'approved' : 'denied';
        item.resolvedAt = ev.timestamp;
      }
      const m = item ? state.members[item.memberId] : null;
      if (m) m.activeToolCall = null;
    } else if (ev.eventType === 'verification.recorded') {
      const g = p.groupId ? state.groups[p.groupId] : null;
      if (g) {
        g.verified = Boolean(p.approved);
        g.status = p.approved ? 'completed' : 'active';
        if (p.approved) g.tasksDone = g.tasksTotal;
        g.latestEvent = ev.timestamp;
      }
    } else if (ev.eventType === 'artifact.recorded') {
      state.artifacts.push({
        artifactId: p.artifactId,
        sequenceNumber: ev.sequenceNumber,
        title: p.title,
        kind: p.kind || 'milestone',
        path: p.path || null,
        summary: p.summary || '',
        timestamp: ev.timestamp,
      });
    }
  }

  const memberList = Object.values(state.members);
  const groupList = Object.values(state.groups);
  const openApprovals = state.pendingApprovals.filter((a) => a.status === 'pending');
  const unresolvedDeps = state.dependencies.filter((d) => !d.resolved);

  const counters = {
    active: memberList.filter((m) => m.status === 'active').length,
    standing_by: memberList.filter((m) => m.status === 'standing_by').length,
    verifying: memberList.filter((m) => m.status === 'verifying').length,
    completed: memberList.filter((m) => m.status === 'retired').length,
    paused: memberList.filter((m) => m.status === 'paused').length,
    blocked: unresolvedDeps.length + openApprovals.length,
    failedOrKilled: memberList.filter((m) => m.status === 'failed' || m.status === 'killed').length,
  };

  const bottlenecks = [];
  if (counters.verifying > 0) bottlenecks.push(`${counters.verifying} active in @verifier review`);
  if (openApprovals.length > 0) bottlenecks.push(`${openApprovals.length} awaiting tool approval`);
  if (unresolvedDeps.length > 0) bottlenecks.push(`${unresolvedDeps.length} waiting on dependencies`);
  if (counters.paused > 0) bottlenecks.push(`${counters.paused} paused (quota or operator hold)`);

  return {
    ...state,
    groups: groupList,
    members: memberList,
    openApprovals,
    unresolvedDependencies: unresolvedDeps,
    counters,
    bottlenecks,
  };
};

export const createSwarmEventStore = ({ dbPath, now = Date.now } = {}) => {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS swarm_events (
      event_id TEXT PRIMARY KEY,
      swarm_id TEXT NOT NULL,
      sequence_number INTEGER NOT NULL,
      timestamp INTEGER NOT NULL,
      actor_id TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      event_type TEXT NOT NULL,
      visibility TEXT NOT NULL DEFAULT 'public',
      correlation_id TEXT,
      causation_id TEXT,
      task_id TEXT,
      payload_json TEXT NOT NULL,
      schema_version INTEGER NOT NULL DEFAULT 1,
      UNIQUE(swarm_id, sequence_number)
    );
    CREATE INDEX IF NOT EXISTS idx_swarm_events_seq ON swarm_events(swarm_id, sequence_number);
  `);

  const appendEvent = ({
    swarmId,
    actorId,
    actorRole,
    eventType,
    visibility = 'public',
    correlationId = null,
    causationId = null,
    taskId = null,
    payload = {},
  }) => {
    const ts = now();
    const eventId = `sev_${crypto.randomBytes(8).toString('hex')}`;
    db.exec('BEGIN IMMEDIATE');
    try {
      const row = db.prepare('SELECT COALESCE(MAX(sequence_number), 0) AS maxSeq FROM swarm_events WHERE swarm_id = ?').get(swarmId);
      const sequenceNumber = Number(row?.maxSeq || 0) + 1;
      db.prepare(`
        INSERT INTO swarm_events (
          event_id, swarm_id, sequence_number, timestamp, actor_id, actor_role,
          event_type, visibility, correlation_id, causation_id, task_id, payload_json, schema_version
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        eventId, swarmId, sequenceNumber, ts, actorId, actorRole,
        eventType, visibility, correlationId, causationId, taskId,
        JSON.stringify(payload), EVENT_SCHEMA_VERSION,
      );
      db.exec('COMMIT');
      return {
        eventId,
        swarmId,
        sequenceNumber,
        timestamp: ts,
        actorId,
        actorRole,
        eventType,
        visibility,
        correlationId,
        causationId,
        taskId,
        payload,
        schemaVersion: EVENT_SCHEMA_VERSION,
      };
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };

  const listEvents = (swarmId) => db.prepare(
    'SELECT * FROM swarm_events WHERE swarm_id = ? ORDER BY sequence_number ASC'
  ).all(swarmId).map((row) => ({
    eventId: row.event_id,
    swarmId: row.swarm_id,
    sequenceNumber: row.sequence_number,
    timestamp: row.timestamp,
    actorId: row.actor_id,
    actorRole: row.actor_role,
    eventType: row.event_type,
    visibility: row.visibility,
    correlationId: row.correlation_id,
    causationId: row.causation_id,
    taskId: row.task_id,
    payload: JSON.parse(row.payload_json),
    schemaVersion: row.schema_version,
  }));

  const listSwarmIds = () => db.prepare(
    'SELECT swarm_id, MAX(timestamp) AS lastTs FROM swarm_events GROUP BY swarm_id ORDER BY lastTs DESC'
  ).all().map((r) => r.swarm_id);

  return {
    appendEvent,
    listEvents,
    listSwarmIds,
    close: () => db.close(),
  };
};
