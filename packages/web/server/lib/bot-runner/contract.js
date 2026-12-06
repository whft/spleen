import { isString } from '../shared/guards.js';

export const RUNNER_KINDS = ['isolated-desktop', 'remote-host'];

export const HEARTBEAT_TTL_MS = 30_000;
export const LEASE_DEFAULT_TTL_MS = 60_000;
export const LEASE_MIN_TTL_MS = 5_000;
export const LEASE_MAX_TTL_MS = 900_000;
export const MAX_RUNNERS = 16;
export const MAX_PROJECTS = 32;
export const MAX_LABEL = 60;
export const MAX_ID = 128;

const STATUS_BY_CODE = {
  INVALID_INPUT: 400,
  BAD_RUNNER_TOKEN: 401,
  RUNNER_NOT_OWNER: 403,
  PROJECT_NOT_ALLOWED: 403,
  LEASE_NOT_HELD: 403,
  RUNNER_UNKNOWN: 404,
  RUNNER_BUSY: 409,
  LEASE_EXPIRED: 409,
  STOPPED: 409,
  LIMIT_REACHED: 409,
  RUNNER_OFFLINE: 503,
};

export class BotRunnerError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'BotRunnerError';
    this.code = code;
    this.status = STATUS_BY_CODE[code] ?? 400;
  }
}

export const serializeBotRunnerError = (error) => {
  if (error instanceof BotRunnerError) return { status: error.status, body: { error: { code: error.code, message: error.message } } };
  return { status: 500, body: { error: { code: 'INTERNAL', message: 'The runner request failed.' } } };
};

const DRIVE_PATH = /^([a-z]):\//i;
const FORBIDDEN_SEGMENT = /[:*?"<>|\0]|[. ]$/;

export const normalizeProjectPath = (input) => {
  if (!isString(input)) return null;
  const raw = input.trim().replace(/\\/g, '/');
  if (!raw || raw.startsWith('//')) return null;
  const drive = DRIVE_PATH.exec(raw);
  const rest = drive ? raw.slice(3) : raw.startsWith('/') ? raw.slice(1) : null;
  if (rest === null) return null;
  const segments = rest.split('/').filter((segment) => segment !== '');
  if (segments.length === 0) return null;
  if (segments.some((segment) => segment === '.' || segment === '..' || FORBIDDEN_SEGMENT.test(segment))) return null;
  return drive ? `${drive[1]}:/${segments.join('/')}`.toLowerCase() : `/${segments.join('/')}`;
};

export const isProjectInside = (candidate, roots) => roots.some((root) => candidate === root || candidate.startsWith(`${root}/`));
