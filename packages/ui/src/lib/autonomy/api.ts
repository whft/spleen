import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';

const apiFetch = (path: string, init?: RequestInit) => runtimeFetch(getRuntimeUrlResolver().api(path), init);

export type ResearchSourceKind = 'directory' | 'git' | 'file' | 'url';

export type AutonomyObjective = {
  id: string;
  title: string;
  description: string;
  directory: string;
  mode: 'finite' | 'ongoing';
  status: 'active' | 'paused' | 'waiting' | 'blocked' | 'completed' | 'failed' | 'cancelled';
  priority: number;
  loopPhase: string;
  sessionId: string | null;
  turnsUsed: number;
  failureStreak: number;
  stagnationStreak?: number;
  useWorktrees?: boolean;
  waitingUntil?: number | null;
  waitingReason?: string | null;
  nextReviewAt?: number | null;
  lastError: string | null;
  verificationCommands: string[];
  acceptanceCriteria: string[];
  budget: { maxTurns?: number | null; maxRuntimeMs?: number | null; maxParallel?: number; reviewIntervalMs?: number };
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
};

export type AutonomyCheckpoint = {
  id: string;
  kind: string;
  summary: string;
  nextAction: string | null;
  compactionEpoch: number;
  createdAt: number;
};

export type AutonomyObjectiveDetail = AutonomyObjective & {
  tasks: Array<{
    id: string;
    title: string;
    role: string;
    kind: string;
    status: string;
    dependsOn: string[];
    result: string | null;
    error: string | null;
    attempts: number;
    maxAttempts: number;
    providerWaits?: number;
    sessionId?: string | null;
    worktreePath?: string | null;
    nextRetryAt?: number | null;
  }>;
  decisions: Array<{ id: string; kind: string; summary: string; createdAt: number }>;
  verifications: Array<{ id: string; status: string; summary: string; gitDiffSummary: string; createdAt: number }>;
  checkpoints?: AutonomyCheckpoint[];
};

export type ProviderCooldownItem = {
  scopeKey: string;
  providerID: string;
  modelID: string | null;
  errorType: string | null;
  reason: string | null;
  resetAt: number;
  remainingMs: number;
  waits: number;
};

export type ActiveModelFailover = {
  sessionID: string;
  originalProviderID: string;
  originalModelID: string;
  activeProviderID: string;
  activeModelID: string;
  restoreAfter: number;
};

export type FreeZenModelItem = {
  providerID: string;
  id: string;
  name: string;
  contextLimit: number;
};

export type CoordinatorOverview = {
  lanes: Record<string, { limit: number; active: number; queued: number }>;
  activeSessions: Array<{ sessionId: string; owner: string | null; epoch: number }>;
  parkedSessions: Array<{ sessionId: string; providerID: string; resetAt: number; reason: string }>;
  cooldowns: ProviderCooldownItem[];
  activeFailovers: ActiveModelFailover[];
  freeZenModels?: FreeZenModelItem[];
};

export type ResearchSource = {
  id: string;
  name: string;
  kind: string;
  location: string;
  branch: string | null;
  commitSha: string | null;
  buildHash: string | null;
  buildVersion: string | null;
  status: string;
  docCount: number;
  lastIndexedAt: number | null;
  lastError: string | null;
};

export type ResearchSearchHit = {
  chunkId: string;
  title: string;
  excerpt: string;
  score: number;
  untrustedEvidence: boolean;
  citation: { sourceName: string; pathOrUrl: string; commitSha: string | null; buildHash: string | null };
};

export type MemFsEntry = {
  id: string;
  tier: 'working' | 'episodic' | 'semantic' | 'procedural' | 'artifact';
  scope: 'global' | 'project' | 'team' | 'agent';
  scopeId: string;
  title: string;
  body: string;
  tags: string[];
  confidence: number;
  importance?: number;
  originClass?: 'owner' | 'agent' | 'untrusted' | 'system';
  recallCount?: number;
  verificationStatus: 'unverified' | 'verified' | 'contradicted' | 'stale';
  version: number;
  updatedAt: number;
};

export type DiagnosticSubsystems = {
  status?: string;
  running?: boolean;
  connected?: boolean;
  coordinator?: boolean;
  activeCount?: number;
  pendingCount?: number;
  taskCount?: number;
  guildCount?: number;
  counts?: Record<string, number>;
};

export type DiagnosticsOverview = {
  timestamp: string;
  uptimeSec: number;
  memoryMb: number;
  autonomy: {
    running: boolean;
    workerId: string;
    inFlightTasks?: number;
    waitingProviderObjectives?: number;
    totalObjectives: number;
    counts: Record<string, number>;
  };
  coordinator?: CoordinatorOverview | null;
  research: { sources: number; findings: number };
  memfs: { total: number; verified: number; contradicted: number };
  recovery: DiagnosticSubsystems | null;
  scheduler: DiagnosticSubsystems | null;
  discordGateway: DiagnosticSubsystems | null;
};

export type CreateObjectiveInput = {
  title: string;
  description?: string;
  directory?: string;
  sessionId?: string;
  mode?: 'finite' | 'ongoing';
  useWorktrees?: boolean;
  priority?: number;
  verificationCommands?: string[];
  acceptanceCriteria?: string[];
  budget?: { maxTurns?: number | null; maxRuntimeMs?: number | null; maxParallel?: number; reviewIntervalMs?: number };
};

export type AutonomySessionSummary = {
  id: string;
  title: string;
  directory: string;
  updatedAt: number;
};

export type ActiveTeamSummary = {
  id: string;
  name: string;
  status: string;
  directory?: string;
  memberCount?: number;
  members?: Array<{ id: string; name: string; role: string; status?: string }>;
};

export type SaveMemoryInput = {
  id?: string;
  tier: 'working' | 'episodic' | 'semantic' | 'procedural' | 'artifact';
  scope: 'global' | 'project' | 'team' | 'agent';
  scopeId?: string;
  title: string;
  body: string;
  tags?: string[];
  confidence?: number;
  verificationStatus?: 'unverified' | 'verified' | 'contradicted' | 'stale';
};

export type ObjectiveActionResult = {
  ok?: boolean;
  id?: string;
  status?: string;
  outcome?: string;
};

export type EmergencyStopResult = {
  ok?: boolean;
  stoppedIds?: string[];
};

export type ResearchActionResult = {
  ok?: boolean;
  id?: string;
  source?: ResearchSource;
  indexedDocuments?: number;
};

export type ComputerUseActionEntry = {
  actionId: string;
  actionKind: string;
  intent?: string | null;
  riskClass: string;
  status: string;
  errorCode?: string | null;
  createdAt: number;
};

export type ComputerUseStatus = {
  available: boolean;
  generation: number;
  emergencyStopped: boolean;
  emergencyStopReason?: string | null;
  takeover: { active: boolean; by?: string | null; since?: number | null; reason?: string | null };
  lease: { ownerSessionId: string; objectiveId?: string | null; leaseUntil: number; generation: number } | null;
  permissions: Array<{ scopeKey: string; permission: string; decision: string; updatedAt: number }>;
  recentActions: ComputerUseActionEntry[];
  environments: Array<{ id: string; available: boolean; semanticLayer: string }>;
};

export type ComputerObservation = {
  observationId: string;
  environmentId: string;
  capturedAt: number;
  originalSize: { width: number; height: number };
  transmittedSize: { width: number; height: number };
  scaleMapping: { scaleX: number; scaleY: number; dpi?: number; dpiScale?: number };
  foregroundWindow?: { hwnd?: number; title?: string } | null;
  imageBase64?: string | null;
  mimeType?: string;
};

export type ComputerUiaNode = {
  ref: string;
  depth: number;
  name: string;
  automationId: string;
  controlType: string;
  enabled: boolean;
  patterns: string[];
  value?: string | null;
};

export type ConsolidateMemoriesResult = {
  promoted: string[];
};

const readJson = async <T,>(response: Response): Promise<T> => {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const rawError = payload?.error;
    const errMessage = rawError ? String(rawError).trim() : `Request failed (${response.status})`;
    throw new Error(errMessage || `Request failed (${response.status})`);
  }
  return payload;
};

export const autonomyLabApi = {
  listObjectives: async (): Promise<AutonomyObjective[]> => {
    const res = await readJson<{ objectives: AutonomyObjective[] }>(await apiFetch('/api/autonomy/objectives'));
    return res.objectives ?? [];
  },
  getObjective: async (id: string): Promise<AutonomyObjectiveDetail> => (
    readJson<AutonomyObjectiveDetail>(await apiFetch(`/api/autonomy/objectives/${encodeURIComponent(id)}`))
  ),
  createObjective: async (payload: CreateObjectiveInput): Promise<AutonomyObjectiveDetail> => (
    readJson<AutonomyObjectiveDetail>(await apiFetch('/api/autonomy/objectives', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }))
  ),
  actionObjective: async (id: string, action: 'pause' | 'resume' | 'cancel' | 'verify' | 'run-now'): Promise<ObjectiveActionResult> => (
    readJson<ObjectiveActionResult>(await apiFetch(`/api/autonomy/objectives/${encodeURIComponent(id)}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }))
  ),
  continueObjective: async (id: string, note = ''): Promise<ObjectiveActionResult> => (
    readJson<ObjectiveActionResult>(await apiFetch(`/api/autonomy/objectives/${encodeURIComponent(id)}/continue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note }),
    }))
  ),
  attachSession: async (id: string, sessionId: string | null): Promise<AutonomyObjective> => (
    readJson<AutonomyObjective>(await apiFetch(`/api/autonomy/objectives/${encodeURIComponent(id)}/attach-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    }))
  ),
  updateObjective: async (id: string, patch: { verificationCommands?: string[]; mode?: 'finite' | 'ongoing'; useWorktrees?: boolean; budget?: { reviewIntervalMs?: number; maxTurns?: number | null; maxParallel?: number } }): Promise<AutonomyObjective> => (
    readJson<AutonomyObjective>(await apiFetch(`/api/autonomy/objectives/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }))
  ),
  getCoordinator: async (): Promise<CoordinatorOverview> => (
    readJson<CoordinatorOverview>(await apiFetch('/api/autonomy/coordinator'))
  ),
  clearCooldowns: async (providerID = ''): Promise<{ ok: boolean }> => (
    readJson<{ ok: boolean }>(await apiFetch('/api/autonomy/cooldowns/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ providerID }),
    }))
  ),
  listSessions: async (): Promise<AutonomySessionSummary[]> => {
    const res = await readJson<{ sessions: AutonomySessionSummary[] }>(await apiFetch('/api/autonomy/sessions'));
    return res.sessions ?? [];
  },
  listTeams: async (): Promise<ActiveTeamSummary[]> => {
    const res = await readJson<{ teams: ActiveTeamSummary[] }>(await apiFetch('/api/teams'));
    return res.teams ?? [];
  },
  stopTeam: async (id: string): Promise<ObjectiveActionResult> => (
    readJson<ObjectiveActionResult>(await apiFetch(`/api/teams/${encodeURIComponent(id)}/stop`, { method: 'POST' }))
  ),
  runControlCommand: async (payload: { command: string; argument?: string; sessionId?: string | null; directory?: string }): Promise<{ ok: boolean; message?: string; error?: string }> => (
    readJson<{ ok: boolean; message?: string; error?: string }>(await apiFetch('/api/autonomy/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }))
  ),
  computerUseTakeOver: async (reason = 'User took control'): Promise<{ active: boolean }> => (
    readJson<{ active: boolean }>(await apiFetch('/api/computer-use/takeover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    }))
  ),
  computerUseReturnControl: async (): Promise<{ ok: boolean }> => (
    readJson<{ ok: boolean }>(await apiFetch('/api/computer-use/return-control', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }))
  ),
  computerUseEmergencyStop: async (reason = 'Emergency stop via UI'): Promise<{ ok: boolean }> => (
    readJson<{ ok: boolean }>(await apiFetch('/api/computer-use/emergency-stop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    }))
  ),
  getComputerUseStatus: async (): Promise<ComputerUseStatus> => (
    readJson<ComputerUseStatus>(await apiFetch('/api/computer-use/status'))
  ),
  observeComputer: async (payload: { includeImage?: boolean; maxWidth?: number } = {}): Promise<ComputerObservation> => (
    readJson<ComputerObservation>(await apiFetch('/api/computer-use/observe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }))
  ),
  inspectComputerAccessibility: async (payload: { hwnd?: number; maxDepth?: number; maxNodes?: number } = {}): Promise<{ ok: boolean; nodeCount: number; nodes: ComputerUiaNode[] }> => (
    readJson<{ ok: boolean; nodeCount: number; nodes: ComputerUiaNode[] }>(await apiFetch('/api/computer-use/accessibility', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }))
  ),
  setComputerUsePermission: async (permission: string, decision: 'allow' | 'deny', scopeKey = 'global'): Promise<{ scopeKey: string; permission: string; decision: string }> => (
    readJson<{ scopeKey: string; permission: string; decision: string }>(await apiFetch('/api/computer-use/permissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scopeKey, permission, decision }),
    }))
  ),
  emergencyStop: async (): Promise<EmergencyStopResult> => (
    readJson<EmergencyStopResult>(await apiFetch('/api/autonomy/emergency-stop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }))
  ),
  listSources: async (): Promise<ResearchSource[]> => {
    const res = await readJson<{ sources: ResearchSource[] }>(await apiFetch('/api/research/sources'));
    return res.sources ?? [];
  },
  registerSource: async (payload: { name: string; kind: ResearchSourceKind; location: string; offlineOnly?: boolean }): Promise<ResearchActionResult> => (
    readJson<ResearchActionResult>(await apiFetch('/api/research/sources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }))
  ),
  refreshSource: async (id: string): Promise<ResearchActionResult> => (
    readJson<ResearchActionResult>(await apiFetch(`/api/research/sources/${encodeURIComponent(id)}/refresh`, { method: 'POST' }))
  ),
  searchResearch: async (query: string): Promise<ResearchSearchHit[]> => {
    const res = await readJson<{ results: ResearchSearchHit[] }>(
      await apiFetch(`/api/research/search?query=${encodeURIComponent(query)}`),
    );
    return res.results ?? [];
  },
  listMemories: async (query?: string, tier?: string): Promise<MemFsEntry[]> => {
    const params = new URLSearchParams();
    if (query?.trim()) params.set('query', query.trim());
    if (tier && tier !== 'all') params.set('tier', tier);
    const res = await readJson<{ entries: MemFsEntry[] }>(await apiFetch(`/api/memory-v2?${params.toString()}`));
    return res.entries ?? [];
  },
  consolidateMemories: async (scopeId = ''): Promise<ConsolidateMemoriesResult> => (
    readJson<ConsolidateMemoriesResult>(await apiFetch('/api/memory-v2/consolidate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scopeId }),
    }))
  ),
  saveMemory: async (payload: SaveMemoryInput): Promise<MemFsEntry> => (
    readJson<MemFsEntry>(await apiFetch('/api/memory-v2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }))
  ),
  rollbackMemory: async (id: string, version: number): Promise<MemFsEntry> => (
    readJson<MemFsEntry>(await apiFetch(`/api/memory-v2/${encodeURIComponent(id)}/rollback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version }),
    }))
  ),
  getDiagnostics: async (): Promise<DiagnosticsOverview> => (
    readJson<DiagnosticsOverview>(await apiFetch('/api/diagnostics/overview'))
  ),
};
