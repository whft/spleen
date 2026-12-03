import { randomUUID } from 'node:crypto';
import { asNonEmptyString, isRecord } from '../shared/guards.js';
import {
  COMPUTER_ENVIRONMENTS,
  COMPUTER_ERROR_CODES,
  classifyActionRisk,
  createComputerError,
  detectSuspiciousScreenText,
  mapObservationPointToScreen,
  requiredPermissionForAction,
} from './contract.js';
import { translateProviderComputerAction, detectModelComputerCapabilities } from './provider-adapters.js';

const DEFAULT_LEASE_MS = 60_000;
const OBSERVATION_TTL_MS = 30_000;

export const createComputerUseRuntime = ({
  store,
  desktopBridgeUrl = process.env.SPLEEN_DESKTOP_BRIDGE_URL || '',
  desktopBridgeToken = process.env.SPLEEN_DESKTOP_BRIDGE_TOKEN || '',
  browserControl = null,
  fetchImpl = fetch,
  now = () => Date.now(),
  onEvent = () => {},
}) => {
  let generation = 1;
  let emergencyStopped = false;
  let emergencyStopReason = null;
  let activeLease = null;
  let takeover = { active: false, by: null, since: null, reason: null };
  const liveObservations = new Map();

  const emit = (type, payload) => {
    try { onEvent({ type, ...payload, at: now() }); } catch {}
  };

  const callDesktopBridge = async (route, body = null) => {
    const base = asNonEmptyString(desktopBridgeUrl);
    const token = asNonEmptyString(desktopBridgeToken);
    if (!base || !token) {
      throw createComputerError(
        COMPUTER_ERROR_CODES.ENVIRONMENT_UNAVAILABLE,
        'Native Windows desktop driver is only available inside the Spleen Desktop host.',
        { retryable: false, terminal: true },
      );
    }
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    };
    if (body) headers['Content-Type'] = 'application/json';
    const requestInit = {
      method: body ? 'POST' : 'GET',
      headers,
      signal: AbortSignal.timeout(15_000),
    };
    if (body) requestInit.body = JSON.stringify(body);
    const response = await fetchImpl(`${base.replace(/\/$/, '')}${route}`, requestInit).catch((error) => {
      throw createComputerError(
        COMPUTER_ERROR_CODES.ENVIRONMENT_UNAVAILABLE,
        `Desktop bridge unreachable: ${error?.message || error}`,
        { retryable: true },
      );
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || payload?.ok === false) {
      const code = asNonEmptyString(payload?.code) || COMPUTER_ERROR_CODES.CAPTURE_FAILED;
      throw createComputerError(code, asNonEmptyString(payload?.error) || `Desktop bridge HTTP ${response.status}`, {
        retryable: code === COMPUTER_ERROR_CODES.STALE_OBSERVATION || code === COMPUTER_ERROR_CODES.CAPTURE_FAILED,
        requiresUserAction: code === COMPUTER_ERROR_CODES.DESKTOP_LOCKED || code === COMPUTER_ERROR_CODES.SECURE_DESKTOP,
      });
    }
    return payload;
  };

  const pruneLease = () => {
    if (activeLease && activeLease.leaseUntil <= now()) {
      activeLease = null;
    }
  };

  const acquireInputLease = ({ sessionId, objectiveId = null, priority = 50, leaseMs = DEFAULT_LEASE_MS }) => {
    if (emergencyStopped) {
      throw createComputerError(COMPUTER_ERROR_CODES.ACTION_REJECTED_BY_POLICY, emergencyStopReason || 'Emergency stop is active', {
        requiresUserAction: true,
      });
    }
    if (takeover.active) {
      throw createComputerError(COMPUTER_ERROR_CODES.USER_TAKEOVER_ACTIVE, 'User has taken over desktop control; waiting for control return', {
        retryable: true,
        requiresUserAction: true,
      });
    }
    pruneLease();
    const owner = asNonEmptyString(sessionId) || asNonEmptyString(objectiveId) || 'agent';
    if (activeLease && activeLease.ownerSessionId !== owner && activeLease.priority >= priority) {
      throw createComputerError(
        COMPUTER_ERROR_CODES.INPUT_LEASE_UNAVAILABLE,
        `Physical desktop input is currently leased by ${activeLease.ownerSessionId}`,
        { retryable: true, details: { currentOwner: activeLease.ownerSessionId, leaseUntil: activeLease.leaseUntil } },
      );
    }
    activeLease = {
      ownerSessionId: owner,
      objectiveId: asNonEmptyString(objectiveId),
      priority,
      generation,
      acquiredAt: activeLease?.ownerSessionId === owner ? activeLease.acquiredAt : now(),
      heartbeatAt: now(),
      leaseUntil: now() + Math.max(5_000, Number(leaseMs) || DEFAULT_LEASE_MS),
    };
    emit('computer:lease-acquired', { lease: activeLease });
    return activeLease;
  };

  const releaseLeaseForObjective = (objectiveId, reason = 'released') => {
    if (activeLease && activeLease.objectiveId === objectiveId) {
      activeLease = null;
      generation += 1;
      emit('computer:lease-released', { objectiveId, reason, generation });
    }
  };

  const releaseLeaseForSession = (sessionId, reason = 'released') => {
    if (activeLease && activeLease.ownerSessionId === sessionId) {
      activeLease = null;
      generation += 1;
      emit('computer:lease-released', { sessionId, reason, generation });
    }
  };

  const takeOver = ({ by = 'user', reason = 'User took control' } = {}) => {
    takeover = { active: true, by, since: now(), reason };
    activeLease = null;
    generation += 1;
    liveObservations.clear();
    store.saveCheckpoint({
      environmentId: COMPUTER_ENVIRONMENTS.LOCAL_WINDOWS_DESKTOP,
      generation,
      takeoverActive: true,
    });
    emit('computer:takeover', { takeover, generation });
    return takeover;
  };

  const returnControl = async () => {
    takeover = { active: false, by: null, since: null, reason: null };
    emergencyStopped = false;
    emergencyStopReason = null;
    generation += 1;
    liveObservations.clear();
    store.saveCheckpoint({
      environmentId: COMPUTER_ENVIRONMENTS.LOCAL_WINDOWS_DESKTOP,
      generation,
      takeoverActive: false,
    });
    emit('computer:control-returned', { generation });
    return { ok: true, generation, requiresFreshObservation: true };
  };

  const emergencyStop = (reason = 'Emergency stop triggered') => {
    emergencyStopped = true;
    emergencyStopReason = reason;
    activeLease = null;
    generation += 1;
    liveObservations.clear();
    emit('computer:emergency-stop', { reason, generation });
    return { ok: true, emergencyStopped: true, generation, reason };
  };

  const checkPermission = (permission, { sessionId = null, objectiveId = null, riskClass = 'reversible' } = {}) => {
    const scopeKey = asNonEmptyString(objectiveId) || asNonEmptyString(sessionId) || 'global';
    const decision = store.getPermission(scopeKey, permission);
    if (decision === 'deny') {
      throw createComputerError(COMPUTER_ERROR_CODES.PERMISSION_DENIED, `Computer permission "${permission}" is denied`, {
        requiresUserAction: true,
      });
    }
    if (decision === 'allow') return 'allow';
    if (riskClass === 'consequential' || permission === 'external_side_effect' || permission === 'clipboard_write' || permission === 'file_upload') {
      throw createComputerError(
        COMPUTER_ERROR_CODES.PERMISSION_DENIED,
        `Explicit approval required for "${permission}" (${riskClass} action). Grant permission in Autonomy Lab or Computer Use panel.`,
        { requiresUserAction: true, details: { permission, scopeKey, riskClass } },
      );
    }
    return 'allow';
  };

  const observe = async ({
    environmentId = COMPUTER_ENVIRONMENTS.LOCAL_WINDOWS_DESKTOP,
    target = 'primary',
    windowTitle = null,
    crop = null,
    includeImage = true,
    maxWidth = 1280,
    sessionId = null,
    objectiveId = null,
  } = {}) => {
    checkPermission('observe_screen', { sessionId, objectiveId });
    const raw = await callDesktopBridge('/observe', {
      target,
      windowTitle,
      crop,
      includeImage,
      maxWidth,
    });
    const observationId = `obs_${randomUUID().slice(0, 12)}`;
    const injection = detectSuspiciousScreenText(raw.foregroundWindow?.title || '');
    const envelope = {
      observationId,
      environmentId,
      capturedAt: now(),
      generation,
      target: raw.target || target,
      origin: raw.origin || { x: 0, y: 0 },
      originalSize: raw.originalSize || { width: 1920, height: 1080 },
      transmittedSize: raw.transmittedSize || raw.originalSize || { width: 1280, height: 720 },
      scaleMapping: raw.scaleMapping || { scaleX: 1, scaleY: 1, dpi: 96, dpiScale: 1 },
      cursor: raw.cursor || { x: 0, y: 0 },
      displays: raw.displays || [],
      foregroundWindow: raw.foregroundWindow || null,
      imageBase64: includeImage ? (raw.imageBase64 || null) : null,
      mimeType: raw.mimeType || 'image/png',
      privacyRedaction: { redacted: false, suspiciousPromptInjection: injection.suspicious },
    };
    liveObservations.set(observationId, envelope);
    if (liveObservations.size > 24) {
      const oldestKey = liveObservations.keys().next().value;
      if (oldestKey) liveObservations.delete(oldestKey);
    }
    store.saveCheckpoint({
      environmentId,
      objectiveId,
      sessionId,
      generation,
      lastObservation: {
        observationId,
        capturedAt: envelope.capturedAt,
        originalSize: envelope.originalSize,
        transmittedSize: envelope.transmittedSize,
        scaleMapping: envelope.scaleMapping,
      },
      foregroundTarget: envelope.foregroundWindow,
      takeoverActive: takeover.active,
      hasUncertainAction: false,
    });
    emit('computer:observed', { observationId, environmentId, foregroundWindow: envelope.foregroundWindow });
    return envelope;
  };

  const act = async ({
    provider = 'spleen',
    action: rawAction,
    environmentId = COMPUTER_ENVIRONMENTS.LOCAL_WINDOWS_DESKTOP,
    sessionId = null,
    objectiveId = null,
    verifyAfter = true,
  } = {}) => {
    const action = translateProviderComputerAction(provider, rawAction);
    const riskClass = classifyActionRisk(action);
    const permission = requiredPermissionForAction(action);
    const permissionDecision = checkPermission(permission, { sessionId, objectiveId, riskClass });

    if (action.kind === 'observe') {
      return { ok: true, action, observation: await observe({ environmentId, sessionId, objectiveId }) };
    }
    if (action.kind === 'list_windows') {
      const result = await callDesktopBridge('/windows');
      return { ok: true, action, windows: result.windows || [] };
    }
    if (action.kind === 'wait') {
      const durationMs = Math.max(50, Math.min(10_000, Number(action.durationMs) || 500));
      await new Promise((resolve) => setTimeout(resolve, durationMs));
      return { ok: true, action, waitedMs: durationMs };
    }

    const lease = acquireInputLease({ sessionId, objectiveId });
    const expectedGen = lease.generation;

    let mappedCoords = null;
    if (action.x !== undefined && action.y !== undefined) {
      const obsId = asNonEmptyString(action.observationId);
      const obs = obsId ? liveObservations.get(obsId) : null;
      if (!obs || now() - obs.capturedAt > OBSERVATION_TTL_MS || obs.generation !== expectedGen) {
        throw createComputerError(
          COMPUTER_ERROR_CODES.STALE_OBSERVATION,
          'Coordinate action rejected: observation is missing, expired, or from an older generation. Capture a fresh observation first.',
          { retryable: true, requiresFreshObservation: true },
        );
      }
      mappedCoords = mapObservationPointToScreen(obs, action.x, action.y);
      if (action.fromX !== undefined && action.fromY !== undefined) {
        const fromMapped = mapObservationPointToScreen(obs, action.fromX, action.fromY);
        mappedCoords.fromX = fromMapped.x;
        mappedCoords.fromY = fromMapped.y;
      }
    }

    const actionId = store.recordActionDispatched({
      objectiveId,
      sessionId,
      environmentId,
      generation: expectedGen,
      observationId: asNonEmptyString(action.observationId),
      actionKind: action.kind,
      intent: asNonEmptyString(action.intent) || action.kind,
      target: mappedCoords || { windowTitle: action.windowTitle || null },
      riskClass,
      permissionDecision,
    });

    try {
      const nativePayload = { ...action };
      if (mappedCoords) {
        nativePayload.screenX = mappedCoords.x;
        nativePayload.screenY = mappedCoords.y;
        nativePayload.fromScreenX = mappedCoords.fromX;
        nativePayload.fromScreenY = mappedCoords.fromY;
      }
      const nativeResult = await callDesktopBridge('/act', nativePayload);
      if (generation !== expectedGen || emergencyStopped) {
        store.settleAction(actionId, { status: 'cancelled', errorCode: 'GENERATION_SUPERSEDED' });
        throw createComputerError(COMPUTER_ERROR_CODES.ACTION_REJECTED_BY_POLICY, 'Action superseded by stop/takeover');
      }
      store.settleAction(actionId, { status: 'completed', result: nativeResult });
      const followUp = verifyAfter && (action.kind === 'click' || action.kind === 'double_click' || action.kind === 'type' || action.kind === 'chord' || action.kind === 'focus_window')
        ? await observe({ environmentId, sessionId, objectiveId, includeImage: true }).catch(() => null)
        : null;
      emit('computer:acted', { actionId, actionKind: action.kind, riskClass, verified: Boolean(followUp) });
      return { ok: true, actionId, action, mappedCoords, result: nativeResult, observation: followUp };
    } catch (error) {
      store.settleAction(actionId, { status: 'failed', errorCode: asNonEmptyString(error?.code) || 'FAILED' });
      throw error;
    }
  };

  const reconcileOnStartup = () => {
    liveObservations.clear();
    activeLease = null;
    const uncertain = store.reconcileInterruptedActions();
    return {
      reconciledAt: now(),
      uncertainActions: uncertain,
      requiresFreshObservation: true,
    };
  };

  const getStatus = () => {
    pruneLease();
    return {
      available: Boolean(asNonEmptyString(desktopBridgeUrl) && asNonEmptyString(desktopBridgeToken)),
      environments: [
        {
          id: COMPUTER_ENVIRONMENTS.LOCAL_WINDOWS_DESKTOP,
          available: Boolean(asNonEmptyString(desktopBridgeUrl) && asNonEmptyString(desktopBridgeToken)),
          semanticLayer: 'win32_native',
        },
        {
          id: COMPUTER_ENVIRONMENTS.EMBEDDED_BROWSER,
          available: Boolean(browserControl),
          semanticLayer: 'dom_cdp_preferred',
        },
      ],
      generation,
      emergencyStopped,
      emergencyStopReason,
      takeover,
      lease: activeLease,
      permissions: store.listPermissions(),
      recentActions: store.listRecentActions(15),
    };
  };

  return {
    getStatus,
    getCapabilities: (modelInfo = {}) => ({
      preferenceOrder: ['spleen_typed_tool', 'mcp_or_app_api', 'browser_dom_cdp', 'windows_ui_automation', 'visual_coordinates'],
      model: detectModelComputerCapabilities(modelInfo),
      status: getStatus(),
    }),
    observe,
    act,
    listWindows: () => callDesktopBridge('/windows'),
    inspectAccessibility: async (input = {}, ctx = {}) => {
      checkPermission('read_accessibility', ctx);
      const result = await callDesktopBridge('/accessibility', {
        hwnd: Number(input.hwnd) || 0,
        maxDepth: Number(input.maxDepth) || 4,
        maxNodes: Number(input.maxNodes) || 80,
      });
      const sampleText = (result.nodes || []).map((n) => `${n.name || ''} ${n.value || ''}`).join('\n');
      const injection = detectSuspiciousScreenText(sampleText);
      return { ...result, suspiciousPromptInjection: injection.suspicious };
    },
    uiaAct: async (input = {}, ctx = {}) => {
      const riskClass = classifyActionRisk({ kind: input.operation || 'invoke', intent: `${input.operation || 'invoke'} ${input.name || input.automationId || ''} ${input.value || ''}` });
      checkPermission(riskClass === 'consequential' ? 'external_side_effect' : 'control_input', { ...ctx, riskClass });
      acquireInputLease({ sessionId: ctx.sessionId, objectiveId: ctx.objectiveId });
      const actionId = store.recordActionDispatched({
        objectiveId: ctx.objectiveId ?? null,
        sessionId: ctx.sessionId ?? null,
        environmentId: COMPUTER_ENVIRONMENTS.LOCAL_WINDOWS_DESKTOP,
        generation,
        actionKind: `uia:${input.operation || 'invoke'}`,
        intent: `${input.operation || 'invoke'} ${input.name || input.automationId || ''}`.trim(),
        target: { hwnd: Number(input.hwnd) || 0, name: input.name || '', automationId: input.automationId || '' },
        riskClass,
        permissionDecision: 'allow',
      });
      try {
        const result = await callDesktopBridge('/uia-act', input);
        store.settleAction(actionId, { status: 'completed', result });
        emit('computer:acted', { actionId, actionKind: `uia:${input.operation || 'invoke'}`, riskClass, verified: true });
        return { ...result, actionId };
      } catch (error) {
        store.settleAction(actionId, { status: 'failed', errorCode: asNonEmptyString(error?.code) || 'FAILED' });
        throw error;
      }
    },
    clipboardRead: async (ctx = {}) => {
      checkPermission('clipboard_read', ctx);
      return callDesktopBridge('/clipboard', { operation: 'read' });
    },
    clipboardWrite: async (text, ctx = {}) => {
      checkPermission('clipboard_write', { ...ctx, riskClass: 'consequential' });
      return callDesktopBridge('/clipboard', { operation: 'write', text: String(text ?? '') });
    },
    acquireInputLease,
    releaseLeaseForObjective,
    releaseLeaseForSession,
    takeOver,
    returnControl,
    emergencyStop,
    grantPermission: (scopeKey, permission) => store.setPermission(scopeKey, permission, 'allow'),
    revokePermission: (scopeKey, permission) => {
      generation += 1;
      return store.setPermission(scopeKey, permission, 'deny');
    },
    reconcileOnStartup,
  };
};
