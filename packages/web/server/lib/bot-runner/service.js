import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  BotRunnerError,
  HEARTBEAT_TTL_MS,
  LEASE_DEFAULT_TTL_MS,
  LEASE_MAX_TTL_MS,
  LEASE_MIN_TTL_MS,
  MAX_ID,
  MAX_LABEL,
  MAX_PROJECTS,
  MAX_RUNNERS,
  RUNNER_KINDS,
  isProjectInside,
  normalizeProjectPath,
} from './contract.js';
import { asNonEmptyString, isBoolean, isString } from '../shared/guards.js';

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

const sameSecret = (a, b) => {
  if (!isString(a) || !isString(b)) return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

const requireText = (value, name, max) => {
  if (!isString(value) || !value.trim() || value.trim().length > max) {
    throw new BotRunnerError('INVALID_INPUT', `${name} must be 1 to ${max} characters.`);
  }
  return value.trim();
};

const normalizeProjects = (value) => {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_PROJECTS) {
    throw new BotRunnerError('INVALID_INPUT', `Give 1 to ${MAX_PROJECTS} absolute project folders.`);
  }
  const projects = value.map((entry) => normalizeProjectPath(entry));
  if (projects.some((entry) => entry === null)) {
    throw new BotRunnerError('INVALID_INPUT', 'Every project must be an absolute folder path that is not a drive root and has no "..", UNC or special segments.');
  }
  return [...new Set(projects)];
};

const clampTtl = (value) => {
  if (value === undefined) return LEASE_DEFAULT_TTL_MS;
  if (!Number.isFinite(value)) throw new BotRunnerError('INVALID_INPUT', 'ttlMs must be a number.');
  return Math.min(LEASE_MAX_TTL_MS, Math.max(LEASE_MIN_TTL_MS, Math.round(value)));
};

export const createBotRunnerService = ({ store, now = () => Date.now(), createId = randomUUID, createToken = () => randomBytes(32).toString('base64url') }) => {
  const isOnline = (runner) => runner.lastSeenAt !== null && now() - runner.lastSeenAt <= HEARTBEAT_TTL_MS;

  const requireRunner = (runnerId) => {
    const runner = isString(runnerId) ? store.getRunner(runnerId) : null;
    if (!runner) throw new BotRunnerError('RUNNER_UNKNOWN', 'No runner is registered with that id.');
    return runner;
  };

  const activeLease = (runnerId) => {
    const lease = store.getLease(runnerId);
    if (lease && lease.expiresAt <= now()) {
      store.deleteLease(runnerId);
      return null;
    }
    return lease;
  };

  const leaseView = (lease) => (lease ? {
    botId: lease.botId,
    botRevision: lease.botRevision,
    sessionId: lease.sessionId,
    projectPath: lease.projectPath,
    acquiredAt: lease.acquiredAt,
    expiresAt: lease.expiresAt,
  } : null);

  const runnerView = (runner) => ({
    id: runner.id,
    label: runner.label,
    kind: runner.kind,
    ownerBotId: runner.ownerBotId,
    independentOfDesktop: runner.independentOfDesktop,
    allowedProjects: runner.allowedProjects,
    lastSeenAt: runner.lastSeenAt,
    online: isOnline(runner),
    lease: leaseView(activeLease(runner.id)),
  });

  const requireHolder = (input) => {
    const runner = requireRunner(input?.runnerId);
    const lease = store.getLease(runner.id);
    if (!lease || !sameSecret(lease.leaseId, input.leaseId) || lease.sessionId !== input.sessionId) {
      throw new BotRunnerError('LEASE_NOT_HELD', 'This session does not hold the runner lease.');
    }
    return { runner, lease };
  };

  const requireLive = ({ runner, lease }) => {
    if (lease.expiresAt <= now()) {
      store.deleteLease(runner.id);
      throw new BotRunnerError('LEASE_EXPIRED', 'The runner lease expired. Start the task again to get a new one.');
    }
    if (!isOnline(runner)) throw new BotRunnerError('RUNNER_OFFLINE', 'The runner is offline, so the Bot cannot work there.');
  };

  const registerRunner = (input) => {
    const label = requireText(input?.label, 'label', MAX_LABEL);
    const ownerBotId = requireText(input?.ownerBotId, 'ownerBotId', MAX_ID);
    if (!RUNNER_KINDS.includes(input?.kind)) throw new BotRunnerError('INVALID_INPUT', `kind must be one of ${RUNNER_KINDS.join(', ')}.`);
    if (!isBoolean(input?.independentOfDesktop)) throw new BotRunnerError('INVALID_INPUT', 'independentOfDesktop must be true or false.');
    const allowedProjects = normalizeProjects(input?.allowedProjects);
    if (store.countRunners() >= MAX_RUNNERS) throw new BotRunnerError('LIMIT_REACHED', `At most ${MAX_RUNNERS} runners can be registered.`);
    const token = createToken();
    const runner = {
      id: createId(),
      label,
      kind: input.kind,
      ownerBotId,
      independentOfDesktop: input.independentOfDesktop,
      allowedProjects,
      tokenHash: hashToken(token),
      lastSeenAt: null,
      createdAt: now(),
    };
    store.insertRunner(runner);
    return { runner: runnerView(runner), token };
  };

  const heartbeat = ({ runnerId, token }) => {
    const runner = isString(runnerId) ? store.getRunner(runnerId) : null;
    if (!runner || !isString(token) || !sameSecret(hashToken(token), runner.tokenHash)) {
      throw new BotRunnerError('BAD_RUNNER_TOKEN', 'The runner id or token is not valid.');
    }
    const at = now();
    store.touch(runner.id, at);
    return { online: true, lastSeenAt: at };
  };

  const setAllowedProjects = (runnerId, projects) => {
    const runner = requireRunner(runnerId);
    const allowedProjects = normalizeProjects(projects);
    store.setProjects(runner.id, allowedProjects);
    const lease = store.getLease(runner.id);
    if (lease && !isProjectInside(lease.projectPath, allowedProjects)) store.deleteLease(runner.id);
    return runnerView(store.getRunner(runner.id));
  };

  const removeRunner = (runnerId) => {
    const runner = requireRunner(runnerId);
    store.deleteLease(runner.id);
    store.deleteRunner(runner.id);
    return { removed: runner.id };
  };

  const acquireLease = (input) => {
    const botId = requireText(input?.botId, 'botId', MAX_ID);
    const sessionId = requireText(input?.sessionId, 'sessionId', MAX_ID);
    if (!Number.isInteger(input?.botRevision) || input.botRevision < 1) throw new BotRunnerError('INVALID_INPUT', 'botRevision must be a whole number of 1 or more.');
    const projectPath = normalizeProjectPath(input?.projectPath);
    if (!projectPath) throw new BotRunnerError('INVALID_INPUT', 'projectPath must be an absolute folder path.');
    const ttlMs = clampTtl(input?.ttlMs);
    const stop = store.getStop();
    if (stop) throw new BotRunnerError('STOPPED', 'Runners are stopped. Resume them before starting a task.');
    const runner = requireRunner(input?.runnerId);
    if (!isOnline(runner)) throw new BotRunnerError('RUNNER_OFFLINE', 'The runner is offline, so the Bot cannot work there. Spleen does not fall back to this desktop.');
    if (runner.ownerBotId !== botId) throw new BotRunnerError('RUNNER_NOT_OWNER', 'This runner belongs to a different Bot.');
    if (!isProjectInside(projectPath, runner.allowedProjects)) throw new BotRunnerError('PROJECT_NOT_ALLOWED', 'This runner is not allowed to work in that project.');
    if (activeLease(runner.id)) throw new BotRunnerError('RUNNER_BUSY', 'The runner already has an active lease.');
    const acquiredAt = now();
    const lease = { runnerId: runner.id, leaseId: createId(), botId, botRevision: input.botRevision, sessionId, projectPath, acquiredAt, expiresAt: acquiredAt + ttlMs };
    store.putLease(lease);
    return { leaseId: lease.leaseId, lease: leaseView(lease) };
  };

  const renewLease = (input) => {
    const held = requireHolder(input);
    requireLive(held);
    const expiresAt = now() + clampTtl(input.ttlMs);
    store.extendLease(held.runner.id, expiresAt);
    return { lease: leaseView({ ...held.lease, expiresAt }) };
  };

  const releaseLease = (input) => {
    const { runner } = requireHolder(input);
    store.deleteLease(runner.id);
    return { released: true };
  };

  const verifyLease = (input) => {
    const held = requireHolder(input);
    requireLive(held);
    const projectPath = normalizeProjectPath(input.projectPath);
    if (!projectPath || !isProjectInside(projectPath, [held.lease.projectPath]) || !isProjectInside(projectPath, held.runner.allowedProjects)) {
      throw new BotRunnerError('PROJECT_NOT_ALLOWED', 'That project is outside this lease.');
    }
    return { ok: true, lease: leaseView(held.lease) };
  };

  const emergencyStop = (reason) => {
    const revoked = store.deleteAllLeases();
    store.setStop({ reason: asNonEmptyString(reason)?.slice(0, 200) ?? 'Emergency stop', at: now() });
    return { stopped: true, revoked };
  };

  const resume = () => {
    store.setStop(null);
    return { stopped: false };
  };

  const getStatus = () => ({ stop: store.getStop(), runners: store.listRunners().map(runnerView) });

  return { registerRunner, heartbeat, setAllowedProjects, removeRunner, acquireLease, renewLease, releaseLease, verifyLease, emergencyStop, resume, getStatus };
};
