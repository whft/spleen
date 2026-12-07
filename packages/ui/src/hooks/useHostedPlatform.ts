import React from 'react';
import { create } from 'zustand';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';
import { useIdeStore } from '@/stores/useIdeStore';
import { toast } from '@/components/ui';

export type HostedModelDefinition = {
  id: string;
  displayName: string;
  developerId: string;
  gatewayId: string;
  upstreamModelId: string;
  contextWindow: number | null;
  maxOutputTokens: number | null;
  capabilities: {
    streaming: boolean | null;
    tools: boolean | null;
    vision: boolean | null;
    reasoning: boolean | null;
    structuredOutput: boolean | null;
  };
  access: {
    authenticationRequired: boolean | null;
    entitlementRequired: boolean | null;
    tier: string;
    available: boolean;
  };
  pricing: {
    inputCost: string | null;
    outputCost: string | null;
    currency: string;
    verifiedFree: boolean;
  };
  quotaPolicyId: string | null;
  hourMultiplier: number | null;
  privacy: {
    training: 'yes' | 'no' | 'unknown';
    retention: 'zero' | 'limited' | 'standard' | 'unknown';
  };
  favorite?: boolean;
  lastUsedAt?: number | null;
  stale?: boolean;
  retired?: boolean;
};

type HostedGatewayStatus = {
  id: string;
  name: string;
  baseUrl: string;
  anonymousFreeSupported: boolean;
  hasCredentials: boolean;
  envKey: string | null;
  lastSyncAt: number | null;
  lastError: string | null;
  modelCount: number;
  freeCount: number;
};

type QuotaBucketSnapshot = {
  bucketKey: string;
  provider: string;
  accountScope: string;
  modelScope: string;
  quotaType: string;
  limit: number | null;
  consumed: number;
  reserved: number;
  remaining: number | null;
  resetPolicy: string;
  resetAt: number | null;
  source: string;
  confidence: string;
};

type HourLedgerSnapshot = {
  unitsPerHour: number;
  sessionDurationMs: number;
  dailyLimitUnits: number;
  dailyConsumedUnits: number;
  dailyRemainingUnits: number;
  dailyRemainingHours: number;
  walletUnits: number;
  walletRemainingUnits: number;
  walletRemainingHours: number;
  resetPolicy: string;
  nextResetAt: number | null;
  source: string;
  note: string;
};

export type RoutingConfig = {
  strictZeroSpend: boolean;
  privateZdrOnly: boolean;
  failoverChain: string[];
  specialistModelId: string | null;
};

type OrchestratorConfig = {
  enabled: boolean;
  plannerModelId: string;
  executorModelId: string;
  requirePlanApproval: boolean;
};

type OrchestratorRun = {
  runId: string;
  goal: string;
  plannerModelId: string;
  executorModelId: string;
  plannerSnapshotId: string | null;
  executorSnapshotId: string | null;
  status: string;
  steps: Array<{ stepId: string; title: string; packet: string; acceptance: string; status: string; result: string | null }>;
  createdAt: number;
};

type HostedPlatformState = {
  modelPickerOpen: boolean;
  quotaDrawerOpen: boolean;
  orchestratorOpen: boolean;
  selectedModelId: string;
  groups: {
    no_account_free: HostedModelDefinition[];
    free_daily_api: HostedModelDefinition[];
    hour_metered_unmetered: HostedModelDefinition[];
    connected_paid: HostedModelDefinition[];
  };
  gateways: HostedGatewayStatus[];
  hourLedger: HourLedgerSnapshot | null;
  buckets: QuotaBucketSnapshot[];
  activeSessions: Array<{ session_id: string; model_id: string; gateway_id: string; multiplier: number; expires_at: number }>;
  cooldowns: Array<{ scope_key: string; gateway_id: string; model_id: string | null; reason_code: string; message: string; until_at: number }>;
  routing: RoutingConfig;
  orchestratorConfig: OrchestratorConfig;
  orchestratorRuns: OrchestratorRun[];
  busy: boolean;
  error: string | null;
  setModelPickerOpen: (open: boolean) => void;
  setQuotaDrawerOpen: (open: boolean) => void;
  setOrchestratorOpen: (open: boolean) => void;
  setSelectedModelId: (modelId: string) => void;
  setData: (patch: Partial<HostedPlatformState>) => void;
};

export const useHostedPlatformStore = create<HostedPlatformState>((set) => ({
  modelPickerOpen: false,
  quotaDrawerOpen: false,
  orchestratorOpen: false,
  selectedModelId: 'kilo::kilo-auto/free',
  groups: { no_account_free: [], free_daily_api: [], hour_metered_unmetered: [], connected_paid: [] },
  gateways: [],
  hourLedger: null,
  buckets: [],
  activeSessions: [],
  cooldowns: [],
  routing: { strictZeroSpend: true, privateZdrOnly: false, failoverChain: ['kilo::kilo-auto/free', 'openrouter::openrouter/free'], specialistModelId: 'kilo::kilo-auto/free' },
  orchestratorConfig: { enabled: false, plannerModelId: 'kilo::kilo-auto/free', executorModelId: 'kilo::kilo-auto/free', requirePlanApproval: true },
  orchestratorRuns: [],
  busy: false,
  error: null,
  setModelPickerOpen: (modelPickerOpen) => {
    set({ modelPickerOpen });
    useIdeStore.getState().setModelBrowserOpen(modelPickerOpen);
  },
  setQuotaDrawerOpen: (quotaDrawerOpen) => set({ quotaDrawerOpen }),
  setOrchestratorOpen: (orchestratorOpen) => {
    set({ orchestratorOpen });
    if (orchestratorOpen) {
      useIdeStore.getState().setPlansTab('plans');
      useIdeStore.getState().setActiveSpace('plans');
    }
  },
  setSelectedModelId: (selectedModelId) => set({ selectedModelId }),
  setData: (patch) => set(patch),
}));

let autoSyncAttempted = false;

export async function refreshHostedPlatform() {
  const store = useHostedPlatformStore.getState();
  store.setData({ busy: true, error: null });
  try {
    const resolver = getRuntimeUrlResolver();
    const [catRes, quotaRes, orchRes] = await Promise.all([
      runtimeFetch(resolver.api('/api/hosted-platform/catalog')).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      runtimeFetch(resolver.api('/api/hosted-platform/quota')).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      runtimeFetch(resolver.api('/api/orchestrator/config')).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    const nextGroups = catRes?.groups ?? store.groups;
    const totalHostedModels =
      (nextGroups.no_account_free?.length ?? 0) +
      (nextGroups.free_daily_api?.length ?? 0) +
      (nextGroups.hour_metered_unmetered?.length ?? 0) +
      (nextGroups.connected_paid?.length ?? 0);
    store.setData({
      groups: nextGroups,
      gateways: Array.isArray(catRes?.gateways) ? catRes.gateways : store.gateways,
      routing: catRes?.routing ?? quotaRes?.routing ?? store.routing,
      hourLedger: quotaRes?.hourLedger ?? store.hourLedger,
      buckets: Array.isArray(quotaRes?.buckets) ? quotaRes.buckets : store.buckets,
      activeSessions: Array.isArray(quotaRes?.activeSessions) ? quotaRes.activeSessions : store.activeSessions,
      cooldowns: Array.isArray(quotaRes?.cooldowns) ? quotaRes.cooldowns : store.cooldowns,
      orchestratorConfig: orchRes?.config ?? store.orchestratorConfig,
      orchestratorRuns: Array.isArray(orchRes?.runs) ? orchRes.runs : store.orchestratorRuns,
    });
    if (catRes && totalHostedModels === 0 && !autoSyncAttempted) {
      autoSyncAttempted = true;
      void syncHostedCatalog(undefined, { silent: true });
    }
  } catch (err) {
    store.setData({ error: err instanceof Error ? err.message : 'Failed to load hosted platform state' });
  } finally {
    store.setData({ busy: false });
  }
}

export async function syncHostedCatalog(gatewayId?: string, options?: { silent?: boolean }) {
  const store = useHostedPlatformStore.getState();
  store.setData({ busy: true, error: null });
  try {
    const resolver = getRuntimeUrlResolver();
    const res = await runtimeFetch(resolver.api('/api/hosted-platform/catalog/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(gatewayId ? { gatewayId } : {}),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.catalog) {
      store.setData({ groups: data.catalog.groups, gateways: data.catalog.gateways });
      if (!options?.silent) {
        toast.success(`Synced ${data.catalog.totalModels} hosted models`);
      }
    }
  } finally {
    store.setData({ busy: false });
  }
}

export async function toggleModelFavorite(modelId: string, favorite: boolean) {
  const resolver = getRuntimeUrlResolver();
  await runtimeFetch(resolver.api('/api/hosted-platform/models/favorite'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ modelId, favorite }),
  });
  await refreshHostedPlatform();
}

export async function updateHostedRouting(patch: Partial<RoutingConfig>) {
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api('/api/hosted-platform/routing'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => null);
  if (res.ok && data?.routing) {
    useHostedPlatformStore.getState().setData({ routing: data.routing });
  }
}

export async function clearHostedCooldowns(gatewayId?: string) {
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api('/api/hosted-platform/quota/cooldowns/clear'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gatewayId: gatewayId ?? null, resetIpBuckets: true }),
  });
  if (res.ok) {
    toast.success('Free-tier cooldowns and IP buckets reset');
    await refreshHostedPlatform();
  }
}

export async function updateOrchestratorConfig(patch: Partial<OrchestratorConfig>) {
  const store = useHostedPlatformStore.getState();
  const optimistic = { ...store.orchestratorConfig, ...patch };
  store.setData({ orchestratorConfig: optimistic });
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api('/api/orchestrator/config'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  }).catch(() => null);
  const data = await res?.json().catch(() => null);
  if (res?.ok && data?.config) {
    useHostedPlatformStore.getState().setData({ orchestratorConfig: data.config });
  }
}

export async function createOrchestratorPlan(goal: string, directory?: string) {
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api('/api/orchestrator/runs'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ goal, directory }),
  });
  const data = await res.json().catch(() => null);
  if (res.ok && data?.run) {
    toast.success('Planner generated implementation plan');
    await refreshHostedPlatform();
    return data.run;
  }
  toast.error(data?.error || 'Could not create plan');
  return null;
}

export async function approveOrchestratorPlan(runId: string) {
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api(`/api/orchestrator/runs/${encodeURIComponent(runId)}/approve`), { method: 'POST' });
  if (res.ok) {
    toast.success('Plan approved — Executor active');
    await refreshHostedPlatform();
  }
}

export function useHostedPlatformLifecycle() {
  const modelPickerOpen = useHostedPlatformStore((s) => s.modelPickerOpen);
  const modelBrowserOpen = useIdeStore((s) => s.modelBrowserOpen);
  const quotaDrawerOpen = useHostedPlatformStore((s) => s.quotaDrawerOpen);
  const orchestratorOpen = useHostedPlatformStore((s) => s.orchestratorOpen);

  React.useEffect(() => {
    void refreshHostedPlatform();
  }, []);

  React.useEffect(() => {
    if (modelPickerOpen || modelBrowserOpen || quotaDrawerOpen || orchestratorOpen) {
      void refreshHostedPlatform();
    }
  }, [modelPickerOpen, modelBrowserOpen, quotaDrawerOpen, orchestratorOpen]);
}
