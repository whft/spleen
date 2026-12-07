import { create } from 'zustand';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';
import { useIdeStore } from '@/stores/useIdeStore';

type MissionHubTab = 'workflows' | 'research' | 'desktop';

interface MissionRunRecord {
  id: string;
  title: string;
  currentStage: string;
  status: string;
  stepsUsed: number;
  maxSteps: number;
  stopReason: string | null;
  createdAt?: number;
  updatedAt?: number;
}

interface MissionInboxItem {
  id: string;
  runId: string;
  kind: string;
  title: string;
  details: string;
  status: string;
}

interface MissionArtifact {
  id: string;
  runId: string;
  stage: string;
  kind: string;
  title: string;
}

interface ResearchSessionSummary {
  id: string;
  query: string;
  sourceCount: number;
  findingCount: number;
}

interface BotRunnerSummary {
  id: string;
  label: string;
  kind: string;
  ownerBotId: string;
  online: boolean;
  allowedProjects: string[];
}

interface MissionHubState {
  open: boolean;
  activeTab: MissionHubTab;
  loading: boolean;
  error: string | null;
  runs: MissionRunRecord[];
  inbox: MissionInboxItem[];
  artifacts: MissionArtifact[];
  researchSessions: ResearchSessionSummary[];
  activeReportMarkdown: string | null;
  pendingResearchQuery: string | null;
  runners: BotRunnerSummary[];
  botStopReason: string | null;
  setOpen: (open: boolean, tab?: MissionHubTab) => void;
  setActiveTab: (tab: MissionHubTab) => void;
  setPendingResearchQuery: (query: string | null) => void;
  refreshAll: () => Promise<void>;
  startWorkflow: (title: string) => Promise<void>;
  advanceWorkflow: (runId: string) => Promise<void>;
  stopWorkflow: (runId: string) => Promise<void>;
  resolveInbox: (itemId: string, decision: 'approve' | 'reject') => Promise<void>;
  startResearch: (query: string) => Promise<{ id: string; query: string; createdAt: number }>;
  loadResearchReport: (sessionId: string) => Promise<void>;
  emergencyStopRunners: () => Promise<void>;
  resumeRunners: () => Promise<void>;
}

const resolveUrl = (apiPath: string): string => getRuntimeUrlResolver().api(apiPath);

async function apiJson<T>(apiPath: string, init?: RequestInit): Promise<T> {
  const res = await runtimeFetch(resolveUrl(apiPath), {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers || {}) },
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const rawError = payload?.error;
    const message = rawError?.message || rawError || `HTTP ${res.status}`;
    throw new Error(String(message));
  }
  return payload;
}

export const useMissionHubStore = create<MissionHubState>((set, get) => ({
  open: false,
  activeTab: 'workflows',
  loading: false,
  error: null,
  runs: [],
  inbox: [],
  artifacts: [],
  researchSessions: [],
  activeReportMarkdown: null,
  pendingResearchQuery: null,
  runners: [],
  botStopReason: null,

  setOpen: (open, tab) => {
    set((state) => ({ open, activeTab: tab ?? state.activeTab }));
    if (open) {
      const targetTab = tab ?? get().activeTab;
      if (targetTab === 'research') {
        useIdeStore.getState().setActiveSpace('research');
      } else if (targetTab === 'desktop') {
        useIdeStore.getState().setActiveSpace('computer');
      } else {
        useIdeStore.getState().setActiveSpace('plans');
      }
      void get().refreshAll();
    }
  },

  setActiveTab: (activeTab) => set({ activeTab }),
  setPendingResearchQuery: (pendingResearchQuery) => set({ pendingResearchQuery }),

  refreshAll: async () => {
    set({ loading: true, error: null });
    try {
      const [runsRes, inboxRes, artRes, researchRes, runnersRes] = await Promise.all([
        apiJson<{ runs: MissionRunRecord[] }>('/api/mission-control/runs'),
        apiJson<{ items: MissionInboxItem[] }>('/api/mission-control/inbox'),
        apiJson<{ artifacts: MissionArtifact[] }>('/api/mission-control/artifacts'),
        apiJson<{ sessions: ResearchSessionSummary[] }>('/api/deep-research/sessions'),
        apiJson<{ runners: BotRunnerSummary[]; stop: { reason?: string } | null }>('/api/bot-runner/status'),
      ]);
      set({
        runs: runsRes.runs || [],
        inbox: inboxRes.items || [],
        artifacts: artRes.artifacts || [],
        researchSessions: researchRes.sessions || [],
        runners: runnersRes.runners || [],
        botStopReason: runnersRes.stop?.reason || null,
        loading: false,
      });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to load Mission Hub state',
      });
    }
  },

  startWorkflow: async (title) => {
    await apiJson('/api/mission-control/runs', { method: 'POST', body: JSON.stringify({ title }) });
    await get().refreshAll();
  },

  advanceWorkflow: async (runId) => {
    await apiJson(`/api/mission-control/runs/${encodeURIComponent(runId)}/advance`, {
      method: 'POST',
      body: JSON.stringify({ summary: 'Stage advanced from Mission Hub' }),
    });
    await get().refreshAll();
  },

  stopWorkflow: async (runId) => {
    await apiJson(`/api/mission-control/runs/${encodeURIComponent(runId)}/stop`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'operator_stop' }),
    });
    await get().refreshAll();
  },

  resolveInbox: async (itemId, decision) => {
    await apiJson(`/api/mission-control/inbox/${encodeURIComponent(itemId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
    await get().refreshAll();
  },

  startResearch: async (query) => {
    const created = await apiJson<{ id: string; query: string; createdAt: number }>('/api/deep-research/sessions', {
      method: 'POST',
      body: JSON.stringify({ query }),
    });
    await get().refreshAll();
    return created;
  },

  loadResearchReport: async (sessionId) => {
    const report = await apiJson<{ markdown: string }>(`/api/deep-research/sessions/${encodeURIComponent(sessionId)}/report`);
    set({ activeReportMarkdown: report.markdown });
  },

  emergencyStopRunners: async () => {
    await apiJson('/api/bot-runner/emergency-stop', {
      method: 'POST',
      body: JSON.stringify({ reason: 'Stopped from Mission Hub' }),
    });
    await get().refreshAll();
  },

  resumeRunners: async () => {
    await apiJson('/api/bot-runner/resume', { method: 'POST', body: JSON.stringify({}) });
    await get().refreshAll();
  },
}));
