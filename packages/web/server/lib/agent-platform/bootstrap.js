import path from 'node:path';
import { asNonEmptyString } from '../shared/guards.js';
import { createMemFsStore } from '../agent-memory/memfs-store.js';
import { createMemoryCurator } from '../agent-memory/curator.js';
import { registerMemFsRoutes } from '../agent-memory/memfs-routes.js';
import { createBotRunnerService, createBotRunnerStore, registerBotRunnerRoutes } from '../bot-runner/index.js';
import { createComputerUseStore, createComputerUseRuntime, registerComputerUseRoutes } from '../computer-use/index.js';
import { createSessionImportService, registerSessionImportRoutes } from '../session-import/index.js';
import { createModelGatewayRuntime } from '../model-gateway/runtime.js';
import { registerModelGatewayRoutes } from '../model-gateway/routes.js';
import { createSwarmCoordinator } from '../swarm-workspace/coordinator.js';
import { registerSwarmWorkspaceRoutes } from '../swarm-workspace/routes.js';
import { createMissionControlEngine } from '../mission-control/engine.js';
import { registerMissionControlRoutes } from '../mission-control/routes.js';
import { registerDeepResearchRoutes } from '../deep-research/routes.js';

export const bootstrapAgentPlatform = (app, {
  dataDir,
  requireAuthorized = null,
  broadcastEvent = null,
  sessionService = null,
  isComputerUseEnabled = null,
} = {}) => {
  const memfsStore = createMemFsStore({ dbPath: path.join(dataDir, 'memory.sqlite3') });
  const memoryCurator = createMemoryCurator({ memfsStore });
  const computerUseStore = createComputerUseStore({ dbPath: path.join(dataDir, 'computer-use.sqlite3') });
  const computerUse = createComputerUseRuntime({
    store: computerUseStore,
    onEvent: (event) => {
      if (broadcastEvent) broadcastEvent(event.type, event);
    },
  });
  computerUse.reconcileOnStartup();

  registerComputerUseRoutes(app, { computerUse, requireAuthorized, isEnabled: isComputerUseEnabled });
  const botRunnerStore = createBotRunnerStore({ dbPath: path.join(dataDir, 'bot-runner.sqlite3') });
  registerBotRunnerRoutes(app, { botRunner: createBotRunnerService({ store: botRunnerStore }), requireAuthorized });
  const modelGatewayRuntime = createModelGatewayRuntime();
  registerModelGatewayRoutes(app, { runtime: modelGatewayRuntime, requireAuthorized });
  const swarmCoordinator = createSwarmCoordinator();
  registerSwarmWorkspaceRoutes(app, { coordinator: swarmCoordinator, requireAuthorized });
  const missionControlEngine = createMissionControlEngine();
  registerMissionControlRoutes(app, { engine: missionControlEngine, requireAuthorized });
  registerDeepResearchRoutes(app, { requireAuthorized });
  const sessionImportService = createSessionImportService({
    dbPath: path.join(dataDir, 'session-imports.sqlite3'),
    sessionService,
  });
  registerSessionImportRoutes(app, { sessionImportService, requireAuthorized });
  registerMemFsRoutes(app, { memfsStore, curator: memoryCurator, requireAuthorized });

  const handleControlAction = async (action, input = {}, context = {}) => {
    const dir = asNonEmptyString(input.directory) || asNonEmptyString(context?.contextDirectory) || process.cwd();
    const callerSessionId = asNonEmptyString(context?.contextSessionId);
    switch (action) {
      case 'computer.capabilities': return computerUse.getCapabilities(input);
      case 'computer.status': return computerUse.getStatus();
      case 'computer.windows': return await computerUse.listWindows();
      case 'computer.accessibility': return await computerUse.inspectAccessibility(input, { sessionId: callerSessionId });
      case 'computer.uiaAct': return await computerUse.uiaAct(input, { sessionId: callerSessionId });
      case 'computer.observe': return await computerUse.observe({ ...input, sessionId: callerSessionId });
      case 'computer.act': return await computerUse.act({ ...input, action: input.action || input, sessionId: callerSessionId });
      case 'computer.takeover': return computerUse.takeOver(input);
      case 'computer.returnControl': return await computerUse.returnControl();
      case 'computer.emergencyStop': return computerUse.emergencyStop(asNonEmptyString(input.reason) || 'Emergency stop via agent control');
      case 'computer.clipboardRead': return await computerUse.clipboardRead({ sessionId: callerSessionId });
      case 'computer.clipboardWrite': return await computerUse.clipboardWrite(input.text, { sessionId: callerSessionId });
      case 'memfs.save': return memfsStore.saveMemory({
        ...input,
        scopeId: asNonEmptyString(input.scopeId) ?? dir,
        originClass: asNonEmptyString(input.originClass) || 'agent',
        sessionKind: asNonEmptyString(input.sessionKind) || 'interactive',
      });
      case 'memfs.search': return { entries: memfsStore.searchMemories({ ...input, query: asNonEmptyString(input.query) || '' }) };
      case 'memfs.history': return { history: memfsStore.listHistory(asNonEmptyString(input.memoryId) || asNonEmptyString(input.id)) };
      case 'memfs.rollback': return memfsStore.rollbackMemory(asNonEmptyString(input.memoryId) || asNonEmptyString(input.id), input.version);
      case 'memfs.curate': return memoryCurator.curateFromEpisode({ ...input, scopeId: asNonEmptyString(input.scopeId) ?? dir });
      case 'memfs.consolidate': return memoryCurator.consolidateMemories({ ...input, scopeId: asNonEmptyString(input.scopeId) ?? dir });
      default: return null;
    }
  };

  const stop = () => {
    try { memfsStore.close(); } catch {}
    try { computerUseStore.close(); } catch {}
    try { botRunnerStore.close(); } catch {}
    try { sessionImportService.close(); } catch {}
    try { void modelGatewayRuntime.stop(); } catch {}
  };

  return {
    memfsStore,
    memoryCurator,
    computerUseStore,
    computerUse,
    handleControlAction,
    stop,
  };
};
