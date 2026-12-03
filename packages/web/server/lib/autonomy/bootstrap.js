import path from 'node:path';
import { asNonEmptyString, isRecord } from '../shared/guards.js';
import { createAutonomyStore } from './store.js';
import { createEvidenceVerifier } from './verifier.js';
import { createAutonomySupervisor } from './supervisor.js';
import { createAutonomySessionExecutor, createOpenCodeSessionAdapter } from './executor.js';
import { createCompactionBridge } from './compaction-bridge.js';
import { registerAutonomyRoutes } from './routes.js';
import { createMemFsStore } from '../agent-memory/memfs-store.js';
import { createMemoryCurator } from '../agent-memory/curator.js';
import { registerMemFsRoutes } from '../agent-memory/memfs-routes.js';
import { createResearchStore } from '../research/store.js';
import { createResearchIngestor } from '../research/ingest.js';
import { registerResearchRoutes } from '../research/routes.js';
import { createComputerUseStore, createComputerUseRuntime, registerComputerUseRoutes } from '../computer-use/index.js';
import { createSessionImportService, registerSessionImportRoutes } from '../session-import/index.js';
import { applyOperatorRedirection, buildStatusReport } from './control-commands.js';

export const bootstrapAutonomyPlatform = (app, {
  dataDir,
  requireAuthorized = null,
  broadcastEvent = null,
  globalEventHub = null,
  executionCoordinator = null,
  activityProbe = null,
  getSessionRecoveryRuntime = null,
  getScheduledTasksRuntime = null,
  getDiscordGateway = null,
  sessionService = null,
  readOpenCodeJson = null,
  executeTask = null,
  autoStart = true,
} = {}) => {
  const autonomyStore = createAutonomyStore({ dbPath: path.join(dataDir, 'autonomy.sqlite3') });
  const memfsStore = createMemFsStore({ dbPath: path.join(dataDir, 'memory.sqlite3') });
  const memoryCurator = createMemoryCurator({ memfsStore });
  const researchStore = createResearchStore({ dbPath: path.join(dataDir, 'research.sqlite3') });
  const researchIngestor = createResearchIngestor({ store: researchStore });
  const computerUseStore = createComputerUseStore({ dbPath: path.join(dataDir, 'computer-use.sqlite3') });
  const computerUse = createComputerUseRuntime({
    store: computerUseStore,
    onEvent: (event) => {
      if (broadcastEvent) broadcastEvent(event.type, event);
    },
  });
  computerUse.reconcileOnStartup();
  const verifier = createEvidenceVerifier();
  const openCodeAdapter = createOpenCodeSessionAdapter({ readOpenCodeJson, activityProbe });
  const compactionBridge = createCompactionBridge({
    autonomyStore,
    memfsStore,
    globalEventHub,
    broadcastEvent,
  });

  const resolvedExecutor = executeTask || (sessionService
    ? createAutonomySessionExecutor({
      store: autonomyStore,
      sessionService,
      executionCoordinator,
      memfsStore,
      readSessionStatus: openCodeAdapter.readSessionStatus,
      readLastAssistantMessage: openCodeAdapter.readLastAssistantMessage,
    }).executeTask
    : null);

  const supervisor = createAutonomySupervisor({
    store: autonomyStore,
    verifier,
    executeTask: resolvedExecutor,
    executionCoordinator,
    globalEventHub,
    broadcastEvent,
    onObjectiveCompleted: (detail, verifyRes) => {
      memoryCurator.curateFromEpisode({
        scope: 'project',
        scopeId: detail?.directory || '',
        objectiveTitle: detail?.title || 'Objective',
        tasks: detail?.tasks || [],
        verification: verifyRes?.verification || { status: verifyRes?.status, summary: verifyRes?.summary },
      });
    },
  });

  compactionBridge.start();
  if (autoStart) {
    supervisor.start();
  }
  registerAutonomyRoutes(app, {
    store: autonomyStore,
    supervisor,
    executionCoordinator,
    listSessions: openCodeAdapter.listSessions,
    requireAuthorized,
    computerUse,
    getScheduledTasksService: getScheduledTasksRuntime,
  });
  registerComputerUseRoutes(app, { computerUse, requireAuthorized });
  const sessionImportService = createSessionImportService({
    dbPath: path.join(dataDir, 'session-imports.sqlite3'),
    sessionService,
  });
  registerSessionImportRoutes(app, { sessionImportService, requireAuthorized });
  registerMemFsRoutes(app, { memfsStore, curator: memoryCurator, requireAuthorized });
  registerResearchRoutes(app, { store: researchStore, ingestor: researchIngestor, requireAuthorized });

  app.get('/api/diagnostics/overview', async (req, res) => {
    if (requireAuthorized) {
      const ok = await requireAuthorized(req, res);
      if (!ok) return;
    }
    const recovery = getSessionRecoveryRuntime?.();
    const scheduler = getScheduledTasksRuntime?.();
    const gateway = getDiscordGateway?.();
    res.json({
      timestamp: new Date().toISOString(),
      uptimeSec: Math.round(process.uptime()),
      memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      autonomy: supervisor.getStatus(),
      computerUse: computerUse.getStatus(),
      coordinator: executionCoordinator ? executionCoordinator.getStatus() : null,
      research: {
        sources: researchStore.listSources().length,
        findings: researchStore.listFindings({ limit: 500 }).length,
      },
      memfs: {
        total: memfsStore.listMemories({ limit: 500 }).length,
        verified: memfsStore.listMemories({ verificationStatus: 'verified', limit: 500 }).length,
        contradicted: memfsStore.listMemories({ verificationStatus: 'contradicted', limit: 500 }).length,
      },
      recovery: recovery?.status ? recovery.status() : (recovery?.getStatus ? await Promise.resolve(recovery.getStatus()).catch(() => null) : null),
      scheduler: scheduler?.getStatus ? scheduler.getStatus() : null,
      discordGateway: gateway?.getHealth ? gateway.getHealth() : null,
    });
  });

  const handleControlAction = async (action, input = {}, context = {}) => {
    const dir = asNonEmptyString(input.directory) || asNonEmptyString(context?.contextDirectory) || process.cwd();
    const callerSessionId = asNonEmptyString(context?.contextSessionId);
    switch (action) {
      case 'autonomy.create': {
        const targetSessionId = input.newSession === true
          ? null
          : (asNonEmptyString(input.sessionId) || callerSessionId);
        const created = supervisor.createObjective({ ...input, directory: dir, sessionId: targetSessionId });
        if (autoStart && input.runImmediately !== false) {
          void supervisor.tick({ awaitTasks: false });
        }
        return created;
      }
      case 'autonomy.list': return { objectives: supervisor.listObjectives({ status: asNonEmptyString(input.status), directory: asNonEmptyString(input.directory), limit: input.limit }) };
      case 'autonomy.get': return supervisor.getObjective(asNonEmptyString(input.objectiveId) || asNonEmptyString(input.id));
      case 'autonomy.addTask': {
        const added = supervisor.addTask(asNonEmptyString(input.objectiveId) || asNonEmptyString(input.id), input);
        if (autoStart) void supervisor.tick({ awaitTasks: false });
        return added;
      }
      case 'autonomy.attachSession': return supervisor.attachSession(
        asNonEmptyString(input.objectiveId) || asNonEmptyString(input.id),
        input.newSession === true ? null : (asNonEmptyString(input.sessionId) || callerSessionId),
      );
      case 'autonomy.replan': {
        const replanned = supervisor.replanObjective(asNonEmptyString(input.objectiveId) || asNonEmptyString(input.id), input);
        if (autoStart) void supervisor.tick({ awaitTasks: false });
        return replanned;
      }
      case 'autonomy.pause': return supervisor.pauseObjective(asNonEmptyString(input.objectiveId) || asNonEmptyString(input.id), asNonEmptyString(input.reason) || 'Paused');
      case 'autonomy.resume': {
        const resumed = supervisor.resumeObjective(asNonEmptyString(input.objectiveId) || asNonEmptyString(input.id));
        if (autoStart && resumed) void supervisor.tick({ awaitTasks: false });
        return resumed;
      }
      case 'autonomy.cancel': return supervisor.cancelObjective(asNonEmptyString(input.objectiveId) || asNonEmptyString(input.id), asNonEmptyString(input.reason) || 'Cancelled');
      case 'autonomy.continue': return await supervisor.continueObjective(asNonEmptyString(input.objectiveId) || asNonEmptyString(input.id), { prompt: asNonEmptyString(input.prompt) || '' });
      case 'autonomy.emergencyStop': {
        const reason = asNonEmptyString(input.reason) || 'Emergency stop via agent control';
        computerUse.emergencyStop(reason);
        return await supervisor.emergencyStopAll(reason);
      }
      case 'autonomy.statusReport': return buildStatusReport({
        store: autonomyStore,
        computerUse,
        objectiveId: asNonEmptyString(input.objectiveId) || asNonEmptyString(input.id),
        sessionId: asNonEmptyString(input.sessionId) || callerSessionId,
        directory: dir,
      });
      case 'autonomy.redirect': return applyOperatorRedirection({
        store: autonomyStore,
        supervisor,
        objectiveId: asNonEmptyString(input.objectiveId) || asNonEmptyString(input.id),
        sessionId: asNonEmptyString(input.sessionId) || callerSessionId,
        directory: dir,
        instruction: input.instruction || input.prompt || input.message,
        mode: input.mode,
      });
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
      case 'autonomy.verify': return await supervisor.verifyObjective(asNonEmptyString(input.objectiveId) || asNonEmptyString(input.id), { autoDetect: input.autoDetect === true });
      case 'memfs.save': return memfsStore.saveMemory({
        ...input,
        scopeId: asNonEmptyString(input.scopeId) ?? dir,
        originClass: asNonEmptyString(input.originClass) || 'agent',
        sessionKind: asNonEmptyString(input.sessionKind) || 'autonomy',
      });
      case 'memfs.search': return { entries: memfsStore.searchMemories({ ...input, query: asNonEmptyString(input.query) || '' }) };
      case 'memfs.history': return { history: memfsStore.listHistory(asNonEmptyString(input.memoryId) || asNonEmptyString(input.id)) };
      case 'memfs.rollback': return memfsStore.rollbackMemory(asNonEmptyString(input.memoryId) || asNonEmptyString(input.id), input.version);
      case 'memfs.curate': return memoryCurator.curateFromEpisode({ ...input, scopeId: asNonEmptyString(input.scopeId) ?? dir });
      case 'memfs.consolidate': return memoryCurator.consolidateMemories({ ...input, scopeId: asNonEmptyString(input.scopeId) ?? dir });
      case 'research.registerSource': {
        const src = researchStore.registerSource(input);
        const stats = input.indexNow !== false && (src.kind === 'directory' || src.kind === 'git' || src.kind === 'file')
          ? await researchIngestor.indexSource(src.id)
          : null;
        return { source: researchStore.getSource(src.id), stats };
      }
      case 'research.listSources': return { sources: researchStore.listSources() };
      case 'research.refreshSource': return await researchIngestor.indexSource(asNonEmptyString(input.sourceId) || asNonEmptyString(input.id));
      case 'research.search': return { results: researchStore.search(isRecord(input) ? input : {}) };
      case 'research.recordFinding': return researchStore.recordFinding(input);
      case 'research.importAnalysis': return researchIngestor.importAnalysisArtifacts(input);
      case 'research.compareBuilds': return researchIngestor.compareBuilds(input.buildHashA, input.buildHashB);
      default: return null;
    }
  };

  const stop = () => {
    compactionBridge.stop();
    supervisor.stop();
    try { autonomyStore.close(); } catch {}
    try { memfsStore.close(); } catch {}
    try { researchStore.close(); } catch {}
    try { computerUseStore.close(); } catch {}
  };

  return {
    supervisor,
    autonomyStore,
    compactionBridge,
    openCodeAdapter,
    memfsStore,
    memoryCurator,
    researchStore,
    researchIngestor,
    computerUseStore,
    computerUse,
    handleControlAction,
    stop,
  };
};
