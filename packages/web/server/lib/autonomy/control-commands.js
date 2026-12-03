import { asNonEmptyString, isRecord } from '../shared/guards.js';

const INTERVAL_TOKEN_RE = /^(\d+)\s*([smhd])$/i;

export const parseLoopArguments = (rawArgument) => {
  const text = asNonEmptyString(rawArgument) || '';
  if (!text) return null;

  const cronQuoted = /^"([^"]+)"\s+([\s\S]+)$/.exec(text) || /^'([^']+)'\s+([\s\S]+)$/.exec(text);
  if (cronQuoted) {
    return {
      schedule: { kind: 'cron', cron: cronQuoted[1].trim(), overlapPolicy: 'skip', missedRunPolicy: 'run_once' },
      prompt: cronQuoted[2].trim(),
    };
  }

  const parts = text.split(/\s+/);
  const first = parts[0] || '';
  const match = INTERVAL_TOKEN_RE.exec(first);
  if (match && parts.length >= 2) {
    const amount = Math.max(1, Number.parseInt(match[1], 10));
    const unit = match[2].toLowerCase();
    const intervalMinutes = unit === 's'
      ? Math.max(1, Math.ceil(amount / 60))
      : unit === 'm'
        ? amount
        : unit === 'h'
          ? amount * 60
          : amount * 1440;
    const prompt = text.slice(first.length).trim();
    const cron = intervalMinutes < 60
      ? `*/${intervalMinutes} * * * *`
      : intervalMinutes % 60 === 0 && intervalMinutes < 1440
        ? `0 */${Math.max(1, Math.floor(intervalMinutes / 60))} * * *`
        : '0 0 * * *';
    return {
      schedule: { kind: 'cron', cron, intervalMinutes, overlapPolicy: 'skip', missedRunPolicy: 'run_once' },
      prompt,
    };
  }

  return {
    schedule: { kind: 'cron', cron: '*/30 * * * *', intervalMinutes: 30, overlapPolicy: 'skip', missedRunPolicy: 'run_once' },
    prompt: text,
  };
};

const findTargetObjective = (store, { objectiveId = null, sessionId = null, directory = null } = {}) => {
  if (objectiveId) return store.getObjective(objectiveId);
  const list = store.listObjectives({ limit: 50 });
  if (sessionId) {
    const bySession = list.find((o) => o.sessionId === sessionId && !['completed', 'cancelled'].includes(o.status))
      || list.find((o) => o.sessionId === sessionId);
    if (bySession) return store.getObjective(bySession.id);
  }
  if (directory) {
    const byDir = list.find((o) => o.directory === directory && !['completed', 'cancelled'].includes(o.status));
    if (byDir) return store.getObjective(byDir.id);
  }
  const active = list.find((o) => !['completed', 'cancelled'].includes(o.status));
  return active ? store.getObjective(active.id) : null;
};

export const buildStatusReport = ({ store, computerUse = null, objectiveId = null, sessionId = null, directory = null }) => {
  const detail = findTargetObjective(store, { objectiveId, sessionId, directory });
  if (!detail) {
    return {
      found: false,
      summary: 'No active autonomous objective or goal for this session.',
      computerUse: computerUse?.getStatus?.() ?? null,
    };
  }

  const tasks = Array.isArray(detail.tasks) ? detail.tasks : [];
  const completed = tasks.filter((t) => t.status === 'completed');
  const running = tasks.filter((t) => t.status === 'running');
  const pending = tasks.filter((t) => t.status === 'pending');
  const blocked = tasks.filter((t) => t.status === 'failed' || t.status === 'blocked');
  const verifications = Array.isArray(detail.verifications) ? detail.verifications : [];
  const latestVerification = verifications[0] ?? null;
  const latestCheckpoint = store.getLatestCheckpoint ? store.getLatestCheckpoint(detail.id) : null;
  const cuStatus = computerUse?.getStatus?.() ?? null;

  const nextIntendedAction = running.length > 0
    ? `Executing: ${running.map((t) => t.title).join(', ')}`
    : detail.waitingReason === 'waiting_provider'
      ? `Waiting for provider capacity reset${detail.waitingUntil ? ` until ${new Date(detail.waitingUntil).toISOString()}` : ''}`
      : pending.length > 0
        ? `Next queued task: ${pending[0].title}`
        : detail.mode === 'ongoing'
          ? `Sleeping until next scheduled review${detail.nextWakeAt ? ` (${new Date(detail.nextWakeAt).toISOString()})` : ''}`
          : detail.status === 'completed'
            ? 'Objective verified and completed'
            : `Status: ${detail.status}`;

  const summaryLines = [
    `Objective: ${detail.title} (${detail.mode} · ${detail.status} · phase ${detail.phase})`,
    `Progress: ${completed.length}/${tasks.length} tasks done, ${running.length} running, ${pending.length} pending, ${blocked.length} blocked/failed`,
    `Turns: ${detail.turnsUsed}${detail.budget?.maxTurns ? `/${detail.budget.maxTurns}` : '/unlimited'} · Provider waits: ${detail.providerWaits || 0}`,
    latestVerification ? `Latest verification: ${latestVerification.status} (${latestVerification.summary || latestVerification.command || 'checked'})` : 'Latest verification: none yet',
    `Next: ${nextIntendedAction}`,
  ];

  return {
    found: true,
    objectiveId: detail.id,
    title: detail.title,
    mode: detail.mode,
    status: detail.status,
    phase: detail.phase,
    runEpoch: detail.runEpoch,
    sessionId: detail.sessionId,
    waitingReason: detail.waitingReason ?? null,
    waitingUntil: detail.waitingUntil ?? null,
    nextWakeAt: detail.nextWakeAt ?? null,
    providerWaits: detail.providerWaits || 0,
    counts: {
      total: tasks.length,
      completed: completed.length,
      running: running.length,
      pending: pending.length,
      blocked: blocked.length,
    },
    completedWork: completed.slice(-8).map((t) => ({ id: t.id, title: t.title, result: String(t.result || '').slice(0, 280) })),
    activeWork: running.map((t) => ({ id: t.id, title: t.title, role: t.role })),
    pendingWork: pending.slice(0, 8).map((t) => ({ id: t.id, title: t.title, role: t.role })),
    blockers: blocked.map((t) => ({ id: t.id, title: t.title, error: t.error || t.result || 'blocked' })),
    latestVerification,
    latestCheckpoint,
    recentDecisions: (detail.decisions || []).slice(0, 6),
    computerUse: cuStatus,
    nextIntendedAction,
    summary: summaryLines.join('\n'),
  };
};

export const applyOperatorRedirection = ({
  store,
  supervisor,
  objectiveId = null,
  sessionId = null,
  directory = null,
  instruction,
  mode = 'checkpoint',
}) => {
  const cleanInstruction = asNonEmptyString(instruction);
  if (!cleanInstruction) {
    return { ok: false, error: 'instruction is required' };
  }
  const detail = findTargetObjective(store, { objectiveId, sessionId, directory });
  if (!detail) {
    return { ok: false, error: 'No active objective found to redirect' };
  }

  const normalizedMode = mode === 'immediate' || mode === 'replan' ? 'replan' : 'checkpoint';
  if (normalizedMode === 'replan') {
    const replanned = supervisor.replanObjective(detail.id, {
      reason: `Operator redirection: ${cleanInstruction}`,
      newTasks: [{
        title: cleanInstruction.slice(0, 120),
        prompt: `Operator redirection (apply immediately):\n${cleanInstruction}`,
        role: 'engineer',
        kind: 'code',
        priority: 100,
      }],
    });
    void supervisor.tick({ awaitTasks: false });
    return { ok: true, mode: 'replan', objectiveId: detail.id, objective: replanned };
  }

  const addedTask = store.addTask(detail.id, {
    title: `Priority redirection: ${cleanInstruction.slice(0, 100)}`,
    prompt: `Operator steering update (queued for next safe checkpoint — do not discard completed work):\n${cleanInstruction}`,
    role: 'engineer',
    kind: 'code',
    priority: 100,
  });
  store.recordDecision({
    objectiveId: detail.id,
    taskId: addedTask?.id ?? null,
    kind: 'operator_redirect',
    summary: `Queued checkpoint redirection: ${cleanInstruction.slice(0, 160)}`,
    details: { rationale: 'Preserves currently executing turn without cancelling in-flight work.' },
  });
  if (detail.status === 'waiting' || detail.status === 'paused') {
    supervisor.resumeObjective(detail.id);
  }
  void supervisor.tick({ awaitTasks: false });
  return {
    ok: true,
    mode: 'checkpoint',
    objectiveId: detail.id,
    task: addedTask,
    message: `Queued priority redirection for next safe checkpoint on "${detail.title}" without interrupting the active turn.`,
  };
};

export const executeControlCommand = async ({
  command,
  argument = '',
  sessionId = null,
  directory = '',
  store,
  supervisor,
  scheduledTasksService = null,
  teamsService = null,
  computerUse = null,
}) => {
  const cmd = (asNonEmptyString(command) || '').toLowerCase().replace(/^\//, '');
  const arg = asNonEmptyString(argument) || '';

  if (cmd === 'status') {
    const report = buildStatusReport({ store, computerUse, sessionId, directory });
    return { ok: true, command: 'status', report, message: report.summary };
  }

  if (cmd === 'goal') {
    if (!arg) return { ok: false, command: 'goal', error: 'Provide a goal objective, e.g. /goal Finish feature and verify tests pass.' };
    const created = supervisor.createObjective({
      title: arg.slice(0, 120),
      description: arg,
      directory,
      sessionId,
      mode: 'finite',
      runImmediately: true,
    });
    void supervisor.tick({ awaitTasks: false });
    return { ok: true, command: 'goal', objective: created, message: `Started persistent finite goal "${created.title}" (${created.id}).` };
  }

  if (cmd === 'autonomous') {
    if (!arg) return { ok: false, command: 'autonomous', error: 'Provide ongoing instructions, e.g. /autonomous Monitor tests and fix regressions.' };
    const created = supervisor.createObjective({
      title: arg.slice(0, 120),
      description: arg,
      directory,
      sessionId,
      mode: 'ongoing',
      budget: { maxTurns: null, maxRuntimeMs: null, reviewIntervalMs: 300_000, maxParallel: 2 },
      runImmediately: true,
    });
    void supervisor.tick({ awaitTasks: false });
    return { ok: true, command: 'autonomous', objective: created, message: `Started ongoing autonomous objective "${created.title}" (${created.id}).` };
  }

  if (cmd === 'loop') {
    const parsed = parseLoopArguments(arg);
    if (!parsed || !parsed.prompt) {
      return { ok: false, command: 'loop', error: 'Usage: /loop <5m|30m|1h|"cron"> <instructions>' };
    }
    if (!scheduledTasksService?.createTask) {
      return { ok: false, command: 'loop', error: 'Scheduled task service is unavailable' };
    }
    const created = await scheduledTasksService.createTask({
      directory,
      name: `Loop: ${parsed.prompt.slice(0, 72)}`,
      prompt: parsed.prompt,
      enabled: true,
      schedule: parsed.schedule,
      runAsGoal: true,
      overlapPolicy: parsed.schedule.overlapPolicy,
      missedRunPolicy: parsed.schedule.missedRunPolicy,
    });
    return {
      ok: true,
      command: 'loop',
      task: created,
      message: `Created durable scheduled loop (${parsed.schedule.cron}, overlap=${parsed.schedule.overlapPolicy}, missed=${parsed.schedule.missedRunPolicy}).`,
    };
  }

  if (cmd === 'pause') {
    const target = findTargetObjective(store, { sessionId, directory });
    if (!target) return { ok: false, command: 'pause', error: 'No active objective to pause.' };
    const paused = supervisor.pauseObjective(target.id, arg || 'Paused by /pause command');
    computerUse?.releaseLeaseForObjective?.(target.id, 'objective_paused');
    return { ok: true, command: 'pause', objective: paused, message: `Paused "${target.title}".` };
  }

  if (cmd === 'resume') {
    const target = findTargetObjective(store, { sessionId, directory });
    if (!target) return { ok: false, command: 'resume', error: 'No paused objective to resume.' };
    const resumed = supervisor.resumeObjective(target.id);
    if (resumed) void supervisor.tick({ awaitTasks: false });
    return { ok: true, command: 'resume', objective: resumed, message: `Resumed "${target.title}".` };
  }

  if (cmd === 'stop') {
    const target = findTargetObjective(store, { sessionId, directory });
    if (!target) {
      computerUse?.emergencyStop?.('Stopped by /stop command');
      return { ok: true, command: 'stop', message: 'No active objective; cleared any active computer-use control.' };
    }
    const cancelled = supervisor.cancelObjective(target.id, arg || 'Stopped by /stop command');
    computerUse?.releaseLeaseForObjective?.(target.id, 'objective_stopped');
    return { ok: true, command: 'stop', objective: cancelled, message: `Stopped "${target.title}".` };
  }

  if (cmd === 'swarm') {
    if (!arg) return { ok: false, command: 'swarm', error: 'Provide a swarm goal, e.g. /swarm Audit and fix authentication edge cases.' };
    if (!teamsService?.createTeam) return { ok: false, command: 'swarm', error: 'Teams/Swarm service is unavailable' };
    const created = await teamsService.createTeam({
      name: arg.slice(0, 60),
      goal: arg,
      directory,
      preset: 'autonomous-lab',
      maxParallel: 3,
      useWorktrees: true,
    });
    return { ok: true, command: 'swarm', team: created, message: `Launched Autonomous Swarm "${created.name}" (${created.id}).` };
  }

  if (cmd === 'redirect') {
    const target = isRecord(argument) ? argument : { instruction: arg, mode: 'checkpoint' };
    return applyOperatorRedirection({
      store,
      supervisor,
      sessionId,
      directory,
      instruction: target.instruction,
      mode: target.mode,
    });
  }

  return { ok: false, command: cmd, error: `Unsupported runtime control command: /${cmd}` };
};
