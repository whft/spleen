import React from 'react';
import { create } from 'zustand';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';
import { toast } from '@/components/ui';
import { startReplayInterval } from '@/lib/timing/replayInterval';
import type { SwarmMemberVisualState } from '@/components/icons/spleen';

export type SwarmTabId = 'overview' | 'board' | 'members' | 'graph';

export type SwarmMemberRecord = {
  memberId: string;
  handle: string;
  role: string;
  groupId: string | null;
  modelId: string | null;
  developerId: string;
  status: SwarmMemberVisualState;
  pauseReason: string | null;
  objective: string;
  ownedPaths: string[];
  forbiddenPaths: string[];
  dependencies: string[];
  instructionSnapshotId: string | null;
  instructionLayerCount: number;
  activeToolCall: string | null;
  latestActivity: string;
  heartbeatAt: number;
};

export type SwarmGroupRecord = {
  groupId: string;
  name: string;
  objective: string;
  memberIds: string[];
  tasksTotal: number;
  tasksDone: number;
  verified: boolean;
  status: string;
  latestEvent: number;
};

export type SwarmBoardPost = {
  postNumber: number;
  eventId: string;
  sequenceNumber: number;
  timestamp: number;
  actorId: string;
  actorHandle: string;
  actorRole: string;
  modelId: string | null;
  developerId: string;
  message: string;
  mentions: string[];
  kind: string;
  diffSummary: string | null;
  testOutput: string | null;
};

export type SwarmArcRecord = {
  eventId: string;
  sequenceNumber: number;
  fromActorId: string;
  fromHandle: string;
  toHandle: string;
  timestamp: number;
  summary: string;
};

export type SwarmApprovalRecord = {
  approvalId: string;
  memberId: string;
  memberHandle: string;
  operation: string;
  summary: string;
  status: string;
  requestedAt: number;
};

export type SwarmSnapshot = {
  swarmId: string;
  title: string;
  goal: string;
  verificationCriteria: string[];
  directory: string;
  status: string;
  sequenceCount: number;
  currentSequence: number;
  isReplay: boolean;
  groups: SwarmGroupRecord[];
  members: SwarmMemberRecord[];
  boardPosts: SwarmBoardPost[];
  openApprovals: SwarmApprovalRecord[];
  unresolvedDependencies: Array<{ id: string; fromMemberId: string; fromHandle: string; toHandle: string; resolved: boolean }>;
  artifacts: Array<{ artifactId: string; sequenceNumber: number; title: string; kind: string; summary: string; timestamp: number }>;
  recentArcs: SwarmArcRecord[];
  counters: { active: number; standing_by: number; verifying: number; completed: number; paused: number; blocked: number; failedOrKilled: number };
  bottlenecks: string[];
};

type SwarmWorkspaceStore = {
  open: boolean;
  activeTab: SwarmTabId;
  swarms: SwarmSnapshot[];
  activeSwarmId: string | null;
  activeSwarm: SwarmSnapshot | null;
  selectedMemberId: string | null;
  focusedApprovalId: string | null;
  replayPlaying: boolean;
  agentTreeOpen: boolean;
  busy: boolean;
  setOpen: (open: boolean) => void;
  toggleOpen: () => void;
  setActiveTab: (tab: SwarmTabId) => void;
  setSelectedMemberId: (id: string | null) => void;
  setFocusedApprovalId: (id: string | null) => void;
  setReplayPlaying: (playing: boolean) => void;
  toggleAgentTree: () => void;
  setState: (patch: Partial<SwarmWorkspaceStore>) => void;
};

export const useSwarmWorkspaceStore = create<SwarmWorkspaceStore>((set) => ({
  open: false,
  activeTab: 'overview',
  swarms: [],
  activeSwarmId: null,
  activeSwarm: null,
  selectedMemberId: null,
  focusedApprovalId: null,
  replayPlaying: false,
  agentTreeOpen: true,
  busy: false,
  setOpen: (open) => set({ open }),
  toggleOpen: () => set((s) => ({ open: !s.open })),
  setActiveTab: (activeTab) => set({ activeTab }),
  setSelectedMemberId: (selectedMemberId) => set({ selectedMemberId }),
  setFocusedApprovalId: (focusedApprovalId) => set({ focusedApprovalId }),
  setReplayPlaying: (replayPlaying) => set({ replayPlaying }),
  toggleAgentTree: () => set((s) => ({ agentTreeOpen: !s.agentTreeOpen })),
  setState: (patch) => set(patch),
}));

export async function refreshSwarms() {
  const store = useSwarmWorkspaceStore.getState();
  store.setState({ busy: true });
  try {
    const resolver = getRuntimeUrlResolver();
    const res = await runtimeFetch(resolver.api('/api/swarm'));
    const data = await res.json().catch(() => null);
    if (res.ok && Array.isArray(data?.swarms)) {
      const swarms: SwarmSnapshot[] = data.swarms;
      const chosenId = store.activeSwarmId && swarms.some((s) => s.swarmId === store.activeSwarmId)
        ? store.activeSwarmId
        : (swarms[0]?.swarmId ?? null);
      const chosen = swarms.find((s) => s.swarmId === chosenId) ?? null;
      store.setState({
        swarms,
        activeSwarmId: chosenId,
        activeSwarm: store.activeSwarm?.isReplay ? store.activeSwarm : chosen,
      });
    }
  } finally {
    store.setState({ busy: false });
  }
}

export async function createNewSwarm(goal: string, directory?: string, verificationCriteria: string[] = []) {
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api('/api/swarm'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ goal, directory, verificationCriteria }),
  });
  const data = await res.json().catch(() => null);
  if (res.ok && data?.swarm) {
    useSwarmWorkspaceStore.getState().setState({
      open: true,
      activeTab: 'overview',
      activeSwarmId: data.swarm.swarmId,
      activeSwarm: data.swarm,
    });
    toast.success(`Swarm started: ${data.swarm.title}`);
    await refreshSwarms();
    return data.swarm;
  }
  toast.error(data?.error || 'Could not create swarm');
  return null;
}

export async function postSwarmBoardMessage(swarmId: string, message: string, actorId = 'user') {
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api(`/api/swarm/${encodeURIComponent(swarmId)}/board`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ actorId, message }),
  });
  const data = await res.json().catch(() => null);
  if (res.ok && data?.swarm) {
    useSwarmWorkspaceStore.getState().setState({ activeSwarm: data.swarm });
  }
}

export async function steerSwarmWorker(swarmId: string, memberId: string, message: string) {
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api(`/api/swarm/${encodeURIComponent(swarmId)}/members/${encodeURIComponent(memberId)}/steer`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  const data = await res.json().catch(() => null);
  if (res.ok && data?.swarm) {
    useSwarmWorkspaceStore.getState().setState({ activeSwarm: data.swarm });
    toast.success('Private steering sent');
  }
}

export async function transitionSwarmMember(swarmId: string, memberId: string, toStatus: string) {
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api(`/api/swarm/${encodeURIComponent(swarmId)}/members/${encodeURIComponent(memberId)}/state`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ toStatus }),
  });
  const data = await res.json().catch(() => null);
  if (res.ok && data?.swarm) {
    useSwarmWorkspaceStore.getState().setState({ activeSwarm: data.swarm });
  } else {
    toast.error(data?.error || 'State transition failed');
  }
}

export async function resolveSwarmApproval(swarmId: string, approvalId: string, approved: boolean) {
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api(`/api/swarm/${encodeURIComponent(swarmId)}/approvals/${encodeURIComponent(approvalId)}`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ approved }),
  });
  const data = await res.json().catch(() => null);
  if (res.ok && data?.swarm) {
    useSwarmWorkspaceStore.getState().setState({ activeSwarm: data.swarm, focusedApprovalId: null });
    toast.success(approved ? 'Operation approved' : 'Operation denied');
  }
}

export async function seekSwarmReplay(swarmId: string, sequenceNumber: number) {
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api(`/api/swarm/${encodeURIComponent(swarmId)}/replay/${sequenceNumber}`));
  const data = await res.json().catch(() => null);
  if (res.ok && data?.swarm) {
    useSwarmWorkspaceStore.getState().setState({ activeSwarm: data.swarm });
  }
}

export async function returnSwarmToLive(swarmId: string) {
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api(`/api/swarm/${encodeURIComponent(swarmId)}`));
  const data = await res.json().catch(() => null);
  if (res.ok && data?.swarm) {
    useSwarmWorkspaceStore.getState().setState({ activeSwarm: data.swarm, replayPlaying: false });
  }
}

export async function cancelActiveSwarm(swarmId: string) {
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api(`/api/swarm/${encodeURIComponent(swarmId)}/cancel`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: 'Cancelled from Swarm Workspace' }),
  });
  const data = await res.json().catch(() => null);
  if (res.ok && data?.swarm) {
    useSwarmWorkspaceStore.getState().setState({ activeSwarm: data.swarm });
    toast.success('Swarm cancelled');
  }
}

export async function switchSwarmMemberModel(swarmId: string, memberId: string, modelId: string) {
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api(`/api/swarm/${encodeURIComponent(swarmId)}/members/${encodeURIComponent(memberId)}/model`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ modelId }),
  });
  const data = await res.json().catch(() => null);
  if (res.ok && data?.swarm) {
    useSwarmWorkspaceStore.getState().setState({ activeSwarm: data.swarm });
    toast.success('Member model updated');
  } else {
    toast.error(data?.error || 'Could not switch member model');
  }
}

export async function runSwarmMonitorCheck(swarmId: string) {
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api(`/api/swarm/${encodeURIComponent(swarmId)}/monitor-check`), { method: 'POST' });
  const data = await res.json().catch(() => null);
  if (res.ok && data?.report) {
    toast.success(`Monitor check: ${data.report.stalledCount} stalled`);
    await refreshSwarms();
  }
}

export function useSwarmWorkspaceLifecycle() {
  const open = useSwarmWorkspaceStore((s) => s.open);
  const replayPlaying = useSwarmWorkspaceStore((s) => s.replayPlaying);

  React.useEffect(() => {
    if (open) {
      void refreshSwarms();
    }
  }, [open]);

  React.useEffect(() => {
    if (!replayPlaying) return;
    return startReplayInterval(() => {
      const state = useSwarmWorkspaceStore.getState();
      const swarm = state.activeSwarm;
      if (!swarm) {
        state.setReplayPlaying(false);
        return;
      }
      const nextSeq = swarm.currentSequence + 1;
      if (nextSeq > swarm.sequenceCount) {
        state.setReplayPlaying(false);
        return;
      }
      void seekSwarmReplay(swarm.swarmId, nextSeq);
    }, 900);
  }, [replayPlaying]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        useSwarmWorkspaceStore.getState().toggleOpen();
        return;
      }
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'j') {
        const swarm = useSwarmWorkspaceStore.getState().activeSwarm;
        const first = swarm?.openApprovals?.[0];
        if (first) {
          event.preventDefault();
          useSwarmWorkspaceStore.getState().setState({ open: true, activeTab: 'members', focusedApprovalId: first.approvalId });
        }
        return;
      }
      if (event.ctrlKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === 'k') {
        const state = useSwarmWorkspaceStore.getState();
        if (state.open && state.activeSwarm && state.focusedApprovalId) {
          event.preventDefault();
          void resolveSwarmApproval(state.activeSwarm.swarmId, state.focusedApprovalId, true);
        }
        return;
      }
      if (event.ctrlKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === 'o') {
        const state = useSwarmWorkspaceStore.getState();
        if (state.open) {
          event.preventDefault();
          state.toggleAgentTree();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
