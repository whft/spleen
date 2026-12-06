import crypto from 'node:crypto';
import { asNonEmptyString } from '../shared/guards.js';
import { inferDeveloperId } from '../hosted-platform/adapters.js';
import {
  ALLOWED_TRANSITIONS,
  TERMINAL_STATES,
  checkWriteOwnership,
  createSwarmEventStore,
  reduceSwarmEvents,
} from './event-store.js';

const parseMentions = (text) => {
  const matches = String(text || '').match(/@[a-zA-Z0-9_-]+/g) || [];
  return Array.from(new Set(matches.map((m) => m.toLowerCase())));
};

export const createSwarmEngine = ({
  dbPath,
  instructionResolver = null,
  quotaEngine = null,
  broadcastEvent = null,
  now = Date.now,
} = {}) => {
  const eventStore = createSwarmEventStore({ dbPath, now });

  const emit = (swarmId, event) => {
    if (broadcastEvent) {
      broadcastEvent('spleen:swarm-event', { swarmId, event });
    }
  };

  const appendAndEmit = (args) => {
    const ev = eventStore.appendEvent(args);
    emit(args.swarmId, ev);
    return ev;
  };

  const getSwarm = (swarmId, { upToSequence = null } = {}) => {
    const events = eventStore.listEvents(swarmId);
    if (events.length === 0) return null;
    return reduceSwarmEvents(events, upToSequence);
  };

  const listSwarms = () => eventStore.listSwarmIds()
    .map((id) => getSwarm(id))
    .filter(Boolean);

  const captureInstructionSnapshot = ({ workspaceDir, modelId, role }) => {
    if (!instructionResolver) return { snapshotId: null, activeLayerCount: 0 };
    const providerId = modelId && String(modelId).includes('::') ? String(modelId).split('::')[0] : null;
    const snap = instructionResolver.recordSnapshot({
      workspaceDir,
      providerId,
      modelId,
      role,
    });
    return { snapshotId: snap.snapshotId, activeLayerCount: snap.activeLayerCount };
  };

  const createSwarm = ({
    title,
    goal,
    verificationCriteria = [],
    directory = process.cwd(),
    coordinatorModelId = 'kilo::kilo-auto/free',
    workers = [],
    maxParallel = 4,
  }) => {
    const cleanGoal = asNonEmptyString(goal);
    if (!cleanGoal) throw new Error('Swarm goal is required');
    const swarmId = `swm_${crypto.randomBytes(6).toString('hex')}`;
    const swarmTitle = asNonEmptyString(title) || cleanGoal.slice(0, 64);

    appendAndEmit({
      swarmId,
      actorId: 'coordinator',
      actorRole: 'coordinator',
      eventType: 'swarm.created',
      payload: {
        title: swarmTitle,
        goal: cleanGoal,
        verificationCriteria: Array.isArray(verificationCriteria) ? verificationCriteria : [],
        directory,
        maxParallel: Math.max(1, Math.min(8, Number(maxParallel) || 4)),
      },
    });

    const coordSnap = captureInstructionSnapshot({ workspaceDir: directory, modelId: coordinatorModelId, role: 'coordinator' });
    appendAndEmit({
      swarmId,
      actorId: 'coordinator',
      actorRole: 'coordinator',
      eventType: 'member.created',
      payload: {
        memberId: 'coordinator',
        handle: '@coordinator',
        role: 'coordinator',
        groupId: null,
        modelId: coordinatorModelId,
        developerId: inferDeveloperId(coordinatorModelId),
        objective: cleanGoal,
        ownedPaths: [],
        forbiddenPaths: ['**'],
        instructionSnapshotId: coordSnap.snapshotId,
        instructionLayerCount: coordSnap.activeLayerCount,
      },
    });

    const resolvedWorkers = Array.isArray(workers) && workers.length > 0
      ? workers
      : [
        { handle: '@core', groupName: 'Core Implementation', objective: `Implement primary slice for: ${cleanGoal}`, ownedPaths: ['src/**'] },
        { handle: '@tests', groupName: 'Verification & Tests', objective: `Write automated verification for: ${cleanGoal}`, ownedPaths: ['**/*.test.*'], dependencies: ['@core'] },
      ];

    const groupMap = new Map();
    let implCount = 0;

    for (const w of resolvedWorkers) {
      const groupName = asNonEmptyString(w.groupName) || 'Execution';
      let groupId = groupMap.get(groupName);
      if (!groupId) {
        groupId = `grp_${crypto.randomBytes(4).toString('hex')}`;
        groupMap.set(groupName, groupId);
        appendAndEmit({
          swarmId,
          actorId: 'coordinator',
          actorRole: 'coordinator',
          eventType: 'group.created',
          payload: {
            groupId,
            name: groupName,
            objective: w.groupObjective || w.objective || groupName,
            tasksTotal: resolvedWorkers.filter((item) => (asNonEmptyString(item.groupName) || 'Execution') === groupName).length,
          },
        });
      }
      const handle = String(w.handle || `@worker-${implCount + 1}`).startsWith('@')
        ? String(w.handle || `@worker-${implCount + 1}`).toLowerCase()
        : `@${String(w.handle).toLowerCase()}`;
      const memberId = handle.slice(1);
      const modelId = asNonEmptyString(w.modelId) || coordinatorModelId;
      const role = asNonEmptyString(w.role) || 'worker';
      const snap = captureInstructionSnapshot({ workspaceDir: directory, modelId, role });

      appendAndEmit({
        swarmId,
        actorId: 'coordinator',
        actorRole: 'coordinator',
        eventType: 'member.created',
        payload: {
          memberId,
          handle,
          role,
          groupId,
          modelId,
          developerId: inferDeveloperId(modelId),
          objective: w.objective || cleanGoal,
          ownedPaths: Array.isArray(w.ownedPaths) ? w.ownedPaths : [],
          forbiddenPaths: Array.isArray(w.forbiddenPaths) ? w.forbiddenPaths : [],
          deliverables: Array.isArray(w.deliverables) ? w.deliverables : [],
          dependencies: Array.isArray(w.dependencies) ? w.dependencies : [],
          worktreePath: w.worktreePath || null,
          instructionSnapshotId: snap.snapshotId,
          instructionLayerCount: snap.activeLayerCount,
        },
      });
      implCount += 1;
    }

    if (implCount >= 2) {
      const vGroupId = `grp_verify_${crypto.randomBytes(3).toString('hex')}`;
      appendAndEmit({
        swarmId,
        actorId: 'coordinator',
        actorRole: 'coordinator',
        eventType: 'group.created',
        payload: { groupId: vGroupId, name: 'Independent Verification', objective: 'Verify diffs, tests, and requirements', tasksTotal: 1 },
      });
      const vSnap = captureInstructionSnapshot({ workspaceDir: directory, modelId: coordinatorModelId, role: 'verifier' });
      appendAndEmit({
        swarmId,
        actorId: 'coordinator',
        actorRole: 'coordinator',
        eventType: 'member.created',
        payload: {
          memberId: 'verifier',
          handle: '@verifier',
          role: 'verifier',
          groupId: vGroupId,
          modelId: coordinatorModelId,
          developerId: inferDeveloperId(coordinatorModelId),
          objective: 'Independently inspect implementation, run tests, reject gaps, or sign off.',
          ownedPaths: [],
          forbiddenPaths: [],
          instructionSnapshotId: vSnap.snapshotId,
          instructionLayerCount: vSnap.activeLayerCount,
        },
      });
      appendAndEmit({
        swarmId,
        actorId: 'verifier',
        actorRole: 'verifier',
        eventType: 'member.state_changed',
        payload: { memberId: 'verifier', toStatus: 'standing_by', activity: 'Standing by for worker deliverables' },
      });
    }

    const mSnap = captureInstructionSnapshot({ workspaceDir: directory, modelId: coordinatorModelId, role: 'monitor' });
    appendAndEmit({
      swarmId,
      actorId: 'coordinator',
      actorRole: 'coordinator',
      eventType: 'member.created',
      payload: {
        memberId: 'monitor',
        handle: '@monitor',
        role: 'monitor',
        groupId: null,
        modelId: coordinatorModelId,
        developerId: inferDeveloperId(coordinatorModelId),
        objective: 'Deterministic stall, heartbeat, approval, and quota watchdog.',
        ownedPaths: [],
        forbiddenPaths: ['**'],
        instructionSnapshotId: mSnap.snapshotId,
        instructionLayerCount: mSnap.activeLayerCount,
      },
    });
    appendAndEmit({
      swarmId,
      actorId: 'monitor',
      actorRole: 'monitor',
      eventType: 'member.state_changed',
      payload: { memberId: 'monitor', toStatus: 'standing_by', activity: 'Dormant (zero inference while healthy)' },
    });

    appendAndEmit({
      swarmId,
      actorId: 'coordinator',
      actorRole: 'coordinator',
      eventType: 'board.posted',
      payload: {
        actorHandle: '@coordinator',
        modelId: coordinatorModelId,
        developerId: inferDeveloperId(coordinatorModelId),
        kind: 'brief',
        message: `Swarm initialized for: ${cleanGoal}. Published task briefs to ${resolvedWorkers.map((w) => w.handle || '@worker').join(', ')}.`,
        mentions: resolvedWorkers.map((w) => (String(w.handle || '').startsWith('@') ? String(w.handle).toLowerCase() : `@${String(w.handle || '').toLowerCase()}`)),
      },
    });

    return getSwarm(swarmId);
  };

  const transitionMember = ({ swarmId, memberId, toStatus, reason = null, activity = null }) => {
    const swarm = getSwarm(swarmId);
    if (!swarm) throw new Error(`Swarm "${swarmId}" not found`);
    const member = swarm.members.find((m) => m.memberId === memberId);
    if (!member) throw new Error(`Member "${memberId}" not found`);
    if (TERMINAL_STATES.has(member.status)) {
      throw new Error(`Cannot transition terminal member "${member.handle}" from "${member.status}" to "${toStatus}"`);
    }
    const allowed = ALLOWED_TRANSITIONS[member.status];
    if (!allowed || !allowed.has(toStatus)) {
      throw new Error(`Invalid transition for ${member.handle}: ${member.status} -> ${toStatus}`);
    }
    appendAndEmit({
      swarmId,
      actorId: memberId,
      actorRole: member.role,
      eventType: 'member.state_changed',
      payload: { memberId, fromStatus: member.status, toStatus, reason, activity },
    });
    return getSwarm(swarmId);
  };

  const postToBoard = ({ swarmId, actorId, message, taskId = null, kind = 'update', diffSummary = null, testOutput = null }) => {
    const swarm = getSwarm(swarmId);
    if (!swarm) throw new Error(`Swarm "${swarmId}" not found`);
    const actor = swarm.members.find((m) => m.memberId === actorId) || {
      memberId: actorId,
      handle: actorId === 'user' ? '@user' : `@${actorId}`,
      role: actorId === 'user' ? 'user' : 'worker',
      modelId: null,
      developerId: 'unknown',
    };
    const mentions = parseMentions(message);
    const posted = appendAndEmit({
      swarmId,
      actorId: actor.memberId,
      actorRole: actor.role,
      eventType: 'board.posted',
      taskId,
      payload: {
        actorHandle: actor.handle,
        modelId: actor.modelId,
        developerId: actor.developerId,
        kind,
        message: String(message || ''),
        mentions,
        diffSummary,
        testOutput,
      },
    });

    for (const member of swarm.members) {
      if (member.status !== 'standing_by') continue;
      const mentioned = mentions.includes('@all')
        || mentions.includes(member.handle.toLowerCase())
        || mentions.includes(`@${member.role.toLowerCase()}`);
      if (mentioned) {
        appendAndEmit({
          swarmId,
          actorId: member.memberId,
          actorRole: member.role,
          eventType: 'member.state_changed',
          causationId: posted.eventId,
          payload: {
            memberId: member.memberId,
            fromStatus: 'standing_by',
            toStatus: 'active',
            activity: `Woken by ${actor.handle} on Board`,
          },
        });
      }
    }

    return getSwarm(swarmId);
  };

  const steerWorkerPrivately = ({ swarmId, workerId, message }) => {
    const swarm = getSwarm(swarmId);
    if (!swarm) throw new Error(`Swarm "${swarmId}" not found`);
    const member = swarm.members.find((m) => m.memberId === workerId);
    if (!member) throw new Error(`Worker "${workerId}" not found`);
    if (TERMINAL_STATES.has(member.status)) {
      throw new Error(`Cannot steer terminal worker ${member.handle}`);
    }
    appendAndEmit({
      swarmId,
      actorId: 'user',
      actorRole: 'user',
      eventType: 'steering.private',
      visibility: 'private',
      payload: { workerId, message: String(message || '') },
    });
    if (member.status === 'standing_by') {
      transitionMember({ swarmId, memberId: workerId, toStatus: 'active', activity: 'Woken by private user steering' });
    }
    return getSwarm(swarmId);
  };

  const switchMemberModel = ({ swarmId, memberId, modelId }) => {
    const swarm = getSwarm(swarmId);
    if (!swarm) throw new Error(`Swarm "${swarmId}" not found`);
    const member = swarm.members.find((m) => m.memberId === memberId);
    if (!member) throw new Error(`Member "${memberId}" not found`);
    if (TERMINAL_STATES.has(member.status)) {
      throw new Error(`Cannot switch model on terminal member ${member.handle}`);
    }
    const snap = captureInstructionSnapshot({ workspaceDir: swarm.directory, modelId, role: member.role });
    appendAndEmit({
      swarmId,
      actorId: 'coordinator',
      actorRole: 'coordinator',
      eventType: 'member.model_changed',
      payload: {
        memberId,
        modelId,
        developerId: inferDeveloperId(modelId),
        instructionSnapshotId: snap.snapshotId,
      },
    });
    return getSwarm(swarmId);
  };

  const requestToolApproval = ({ swarmId, memberId, operation, summary }) => {
    const swarm = getSwarm(swarmId);
    if (!swarm) throw new Error(`Swarm "${swarmId}" not found`);
    const member = swarm.members.find((m) => m.memberId === memberId);
    if (!member) throw new Error(`Member "${memberId}" not found`);
    const approvalId = `apr_${crypto.randomBytes(6).toString('hex')}`;
    appendAndEmit({
      swarmId,
      actorId: memberId,
      actorRole: member.role,
      eventType: 'approval.requested',
      payload: { approvalId, memberId, memberHandle: member.handle, operation, summary },
    });
    if (member.status === 'active') {
      transitionMember({ swarmId, memberId, toStatus: 'paused', reason: 'awaiting_approval', activity: `Awaiting approval: ${operation}` });
    }
    return { approvalId, swarm: getSwarm(swarmId) };
  };

  const resolveToolApproval = ({ swarmId, approvalId, approved }) => {
    const swarm = getSwarm(swarmId);
    if (!swarm) throw new Error(`Swarm "${swarmId}" not found`);
    const item = swarm.pendingApprovals.find((a) => a.approvalId === approvalId && a.status === 'pending');
    if (!item) throw new Error(`Pending approval "${approvalId}" not found`);
    appendAndEmit({
      swarmId,
      actorId: 'user',
      actorRole: 'user',
      eventType: 'approval.resolved',
      payload: { approvalId, approved: Boolean(approved) },
    });
    const member = swarm.members.find((m) => m.memberId === item.memberId);
    if (member && member.status === 'paused') {
      transitionMember({
        swarmId,
        memberId: member.memberId,
        toStatus: 'active',
        activity: approved ? `Approved: ${item.operation}` : `Denied: ${item.operation}`,
      });
    }
    return getSwarm(swarmId);
  };

  const recordVerification = ({ swarmId, workerId, groupId, approved, findings, testOutput = null }) => {
    const swarm = getSwarm(swarmId);
    if (!swarm) throw new Error(`Swarm "${swarmId}" not found`);
    const worker = swarm.members.find((m) => m.memberId === workerId);
    if (!worker) throw new Error(`Worker "${workerId}" not found`);

    appendAndEmit({
      swarmId,
      actorId: 'verifier',
      actorRole: 'verifier',
      eventType: 'verification.recorded',
      payload: { workerId, groupId: groupId || worker.groupId, approved: Boolean(approved), findings },
    });

    postToBoard({
      swarmId,
      actorId: 'verifier',
      kind: approved ? 'verification_passed' : 'verification_rejected',
      message: approved
        ? `Verified ${worker.handle}: ${findings || 'All requirements and tests passed.'}`
        : `Rejected ${worker.handle}: ${findings || 'Defects found; please revise and resubmit.'}`,
      testOutput,
    });

    if (approved) {
      if (!TERMINAL_STATES.has(worker.status)) {
        if (worker.status === 'active') {
          transitionMember({ swarmId, memberId: workerId, toStatus: 'verifying', activity: 'Verification complete' });
        }
        transitionMember({ swarmId, memberId: workerId, toStatus: 'retired', activity: 'Verified & retired' });
      }
    } else if (worker.status === 'verifying' || worker.status === 'standing_by' || worker.status === 'paused') {
      transitionMember({ swarmId, memberId: workerId, toStatus: 'active', activity: 'Addressing verifier feedback' });
    }

    const updated = getSwarm(swarmId);
    const allImplRetired = updated.members
      .filter((m) => m.role === 'worker' || m.role === 'executor')
      .every((m) => m.status === 'retired');
    if (allImplRetired && updated.status === 'active') {
      appendAndEmit({
        swarmId,
        actorId: 'coordinator',
        actorRole: 'coordinator',
        eventType: 'swarm.status_changed',
        payload: { status: 'completed' },
      });
    }
    return getSwarm(swarmId);
  };

  const validateWorkerWrite = ({ swarmId, memberId, targetPath }) => {
    const swarm = getSwarm(swarmId);
    if (!swarm) return { allowed: false, reason: 'SWARM_NOT_FOUND' };
    const member = swarm.members.find((m) => m.memberId === memberId);
    return checkWriteOwnership({ member, targetPath, workspaceDir: swarm.directory });
  };

  const runDeterministicMonitorCheck = (swarmId, { stallThresholdMs = 5 * 60_000 } = {}) => {
    const swarm = getSwarm(swarmId);
    if (!swarm) return null;
    const ts = now();
    const stalled = swarm.members.filter((m) => m.status === 'active' && (ts - m.heartbeatAt) > stallThresholdMs);
    const quotaAlerts = quotaEngine ? quotaEngine.getSnapshot().cooldowns : [];
    const needsIntervention = stalled.length > 0 || swarm.openApprovals.length > 0;
    return {
      swarmId,
      checkedAt: ts,
      inferenceInvoked: false,
      stalledMembers: stalled.map((m) => m.handle),
      openApprovals: swarm.openApprovals.length,
      unresolvedDependencies: swarm.unresolvedDependencies.length,
      activeCooldowns: quotaAlerts.length,
      needsIntervention,
    };
  };

  const cancelSwarm = (swarmId, reason = 'Cancelled by user') => {
    const swarm = getSwarm(swarmId);
    if (!swarm) throw new Error(`Swarm "${swarmId}" not found`);
    for (const member of swarm.members) {
      if (!TERMINAL_STATES.has(member.status)) {
        appendAndEmit({
          swarmId,
          actorId: 'coordinator',
          actorRole: 'coordinator',
          eventType: 'member.state_changed',
          payload: { memberId: member.memberId, fromStatus: member.status, toStatus: 'killed', reason, activity: 'Terminated' },
        });
      }
    }
    appendAndEmit({
      swarmId,
      actorId: 'coordinator',
      actorRole: 'coordinator',
      eventType: 'swarm.status_changed',
      payload: { status: 'cancelled', reason },
    });
    return getSwarm(swarmId);
  };

  const reconcileOnStartup = () => {
    const swarms = listSwarms();
    let pausedCount = 0;
    for (const s of swarms) {
      if (s.status !== 'active') continue;
      for (const m of s.members) {
        if (m.status === 'active' && m.activeToolCall) {
          appendAndEmit({
            swarmId: s.swarmId,
            actorId: 'monitor',
            actorRole: 'monitor',
            eventType: 'member.state_changed',
            payload: {
              memberId: m.memberId,
              fromStatus: 'active',
              toStatus: 'paused',
              reason: 'interrupted_tool_call_requires_confirmation',
              activity: `Interrupted during ${m.activeToolCall}; confirm before resuming`,
            },
          });
          pausedCount += 1;
        }
      }
    }
    return { swarmsRestored: swarms.length, interruptedWorkersPaused: pausedCount };
  };

  return {
    createSwarm,
    getSwarm,
    listSwarms,
    listEvents: (swarmId) => eventStore.listEvents(swarmId),
    replayAt: (swarmId, sequenceNumber) => getSwarm(swarmId, { upToSequence: Number(sequenceNumber) }),
    transitionMember,
    postToBoard,
    steerWorkerPrivately,
    switchMemberModel,
    requestToolApproval,
    resolveToolApproval,
    recordVerification,
    validateWorkerWrite,
    runDeterministicMonitorCheck,
    cancelSwarm,
    reconcileOnStartup,
    close: () => eventStore.close(),
  };
};
