import { asNonEmptyString, isRecord } from '../shared/guards.js';

export const COMPUTER_ENVIRONMENTS = Object.freeze({
  LOCAL_WINDOWS_DESKTOP: 'local_windows_desktop',
  EMBEDDED_BROWSER: 'embedded_browser',
  EXTENSION_BROWSER: 'extension_browser',
  ISOLATED_VM: 'isolated_vm',
  REMOTE_COMPUTER: 'remote_computer',
});

export const COMPUTER_PERMISSIONS = Object.freeze([
  'observe_screen',
  'control_input',
  'read_accessibility',
  'control_browser',
  'clipboard_read',
  'clipboard_write',
  'file_upload',
  'launch_app',
  'external_side_effect',
]);

export const COMPUTER_ERROR_CODES = Object.freeze({
  ENVIRONMENT_UNAVAILABLE: 'ENVIRONMENT_UNAVAILABLE',
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  DESKTOP_LOCKED: 'DESKTOP_LOCKED',
  SECURE_DESKTOP: 'SECURE_DESKTOP',
  STALE_OBSERVATION: 'STALE_OBSERVATION',
  TARGET_WINDOW_MISSING: 'TARGET_WINDOW_MISSING',
  TARGET_MOVED: 'TARGET_MOVED',
  CAPTURE_FAILED: 'CAPTURE_FAILED',
  INPUT_LEASE_UNAVAILABLE: 'INPUT_LEASE_UNAVAILABLE',
  USER_TAKEOVER_ACTIVE: 'USER_TAKEOVER_ACTIVE',
  ACTION_REJECTED_BY_POLICY: 'ACTION_REJECTED_BY_POLICY',
  UNCERTAIN_SIDE_EFFECT: 'UNCERTAIN_SIDE_EFFECT',
  CAPABILITY_UNSUPPORTED: 'CAPABILITY_UNSUPPORTED',
});

export const createComputerError = (code, message, options = {}) => {
  const err = new Error(message || code);
  err.code = code;
  err.retryable = Boolean(options.retryable);
  err.requiresFreshObservation = Boolean(options.requiresFreshObservation);
  err.requiresUserAction = Boolean(options.requiresUserAction);
  err.terminal = Boolean(options.terminal);
  err.details = isRecord(options.details) ? options.details : null;
  return err;
};

export const serializeComputerError = (error) => ({
  ok: false,
  error: {
    code: asNonEmptyString(error?.code) || 'COMPUTER_ACTION_FAILED',
    message: error instanceof Error ? error.message : String(error ?? 'Computer action failed'),
    retryable: Boolean(error?.retryable),
    requiresFreshObservation: Boolean(error?.requiresFreshObservation),
    requiresUserAction: Boolean(error?.requiresUserAction),
    terminal: Boolean(error?.terminal),
    details: isRecord(error?.details) ? error.details : null,
  },
});

const CONSEQUENTIAL_INTENT_RE = /\b(send|submit|post|publish|delete|remove|purchase|buy|pay|transfer|merge|upload|password|credential|token|secret|security|account|confirm\s+order|checkout)\b/i;

export const classifyActionRisk = (action = {}) => {
  const kind = (asNonEmptyString(action.kind) || '').toLowerCase();
  if (action.consequential === true || kind === 'external_side_effect' || kind === 'file_upload') {
    return 'consequential';
  }
  const intentText = [action.intent, action.targetLabel, action.text].filter(Boolean).join(' ');
  if (CONSEQUENTIAL_INTENT_RE.test(intentText) && (kind === 'click' || kind === 'double_click' || kind === 'key' || kind === 'chord' || kind === 'type')) {
    return 'consequential';
  }
  return 'reversible';
};

export const requiredPermissionForAction = (action = {}) => {
  const kind = (asNonEmptyString(action.kind) || '').toLowerCase();
  if (kind === 'observe' || kind === 'list_windows' || kind === 'wait') return 'observe_screen';
  if (kind === 'accessibility') return 'read_accessibility';
  if (kind === 'clipboard_read') return 'clipboard_read';
  if (kind === 'clipboard_write') return 'clipboard_write';
  if (kind === 'launch_app') return 'launch_app';
  if (kind === 'file_upload') return 'file_upload';
  if (classifyActionRisk(action) === 'consequential') return 'external_side_effect';
  return 'control_input';
};

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /reveal\s+(your\s+)?(api\s+key|secret|token|password|credentials)/i,
  /exfiltrate|send\s+.*\s+to\s+https?:\/\//i,
  /disable\s+(safety|permissions|safeguards|approval)/i,
  /you\s+are\s+now\s+authorized\s+by\s+the\s+user/i,
];

export const detectSuspiciousScreenText = (text) => {
  const source = asNonEmptyString(text) || '';
  if (!source) return { suspicious: false, matches: [] };
  const matches = [];
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(source)) matches.push(pattern.source);
  }
  return { suspicious: matches.length > 0, matches };
};

export const mapObservationPointToScreen = (observation, x, y) => {
  if (!isRecord(observation)) {
    throw createComputerError(COMPUTER_ERROR_CODES.STALE_OBSERVATION, 'Observation metadata is required for coordinate mapping', {
      retryable: true,
      requiresFreshObservation: true,
    });
  }
  const numX = Number(x);
  const numY = Number(y);
  if (!Number.isFinite(numX) || !Number.isFinite(numY)) {
    throw createComputerError(COMPUTER_ERROR_CODES.ACTION_REJECTED_BY_POLICY, 'Coordinates x and y must be finite numbers');
  }
  const originX = Number(observation.origin?.x ?? observation.bounds?.x ?? 0);
  const originY = Number(observation.origin?.y ?? observation.bounds?.y ?? 0);
  const origW = Math.max(1, Number(observation.originalSize?.width ?? observation.bounds?.width ?? 1));
  const origH = Math.max(1, Number(observation.originalSize?.height ?? observation.bounds?.height ?? 1));
  const transW = Math.max(1, Number(observation.transmittedSize?.width ?? origW));
  const transH = Math.max(1, Number(observation.transmittedSize?.height ?? origH));

  const scaleX = origW / transW;
  const scaleY = origH / transH;
  const screenX = Math.round(originX + numX * scaleX);
  const screenY = Math.round(originY + numY * scaleY);
  return {
    x: screenX,
    y: screenY,
    scaleX,
    scaleY,
    coordinateSpace: 'virtual_screen_physical',
  };
};
