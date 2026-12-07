import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nProvider } from '@/lib/i18n';
import { ModelProviderBrowser } from '@/components/ide/ModelProviderBrowser';
import { QuotaDrawer } from '@/components/quota/QuotaDrawer';
import { SwarmRoleGraph } from '@/components/ide/SwarmRoleGraph';
import { SwarmBoardPane } from '@/components/ide/SwarmBoardPane';
import { IdeLeftSidebar } from '@/components/ide/IdeLeftSidebar';
import { useIdeStore } from '@/stores/useIdeStore';
import { useHostedPlatformStore } from '@/hooks/useHostedPlatform';
import { useSwarmWorkspaceStore, type SwarmSnapshot } from '@/hooks/useSwarmWorkspace';
import { useInstructionsInspectorStore } from '@/hooks/useInstructionsInspector';

const browser = new Window({ url: 'http://localhost/' });
Object.assign(globalThis, {
  window: browser,
  document: browser.document,
  navigator: browser.navigator,
  HTMLElement: browser.HTMLElement,
  Element: browser.Element,
  SVGElement: browser.SVGElement,
  Node: browser.Node,
  getComputedStyle: browser.getComputedStyle.bind(browser),
  IS_REACT_ACT_ENVIRONMENT: true,
});

const SAMPLE_SWARM: SwarmSnapshot = {
  swarmId: 'sw-smoke-1',
  title: 'Smoke Swarm',
  goal: 'Verify Hexagon Hive and Replay rendering',
  verificationCriteria: ['type-check'],
  directory: 'C:/repo',
  status: 'running',
  sequenceCount: 3,
  currentSequence: 3,
  isReplay: false,
  groups: [
    {
      groupId: 'grp-1',
      name: 'Core Auth',
      objective: 'Refactor auth',
      memberIds: ['w-1'],
      tasksTotal: 2,
      tasksDone: 2,
      verified: true,
      status: 'completed',
      latestEvent: 3,
    },
  ],
  members: [
    {
      memberId: 'coord',
      handle: 'coordinator',
      role: 'coordinator',
      groupId: null,
      modelId: 'kilo::kilo-auto/free',
      developerId: 'kilo',
      status: 'active',
      pauseReason: null,
      objective: 'Coordinate',
      ownedPaths: [],
      forbiddenPaths: [],
      dependencies: [],
      instructionSnapshotId: null,
      instructionLayerCount: 2,
      activeToolCall: null,
      latestActivity: 'Coordinating',
      heartbeatAt: Date.now(),
    },
    {
      memberId: 'w-1',
      handle: 'worker-1',
      role: 'worker',
      groupId: 'grp-1',
      modelId: 'kilo::kilo-auto/free',
      developerId: 'kilo',
      status: 'verified',
      pauseReason: null,
      objective: 'Implement auth',
      ownedPaths: ['src/auth'],
      forbiddenPaths: [],
      dependencies: [],
      instructionSnapshotId: null,
      instructionLayerCount: 3,
      activeToolCall: null,
      latestActivity: 'Verified',
      heartbeatAt: Date.now(),
    },
  ],
  boardPosts: [
    {
      postNumber: 1,
      eventId: 'evt-1',
      sequenceNumber: 3,
      timestamp: Date.now(),
      actorId: 'coord',
      actorHandle: 'coordinator',
      actorRole: 'coordinator',
      modelId: 'kilo::kilo-auto/free',
      developerId: 'kilo',
      message: 'Checking in with @worker-1',
      mentions: ['worker-1'],
      kind: 'update',
      diffSummary: null,
      testOutput: null,
    },
  ],
  openApprovals: [],
  unresolvedDependencies: [],
  artifacts: [],
  recentArcs: [
    {
      eventId: 'evt-1',
      sequenceNumber: 3,
      fromActorId: 'coord',
      fromHandle: 'coordinator',
      toHandle: 'worker-1',
      timestamp: Date.now(),
      summary: 'Checking in with @worker-1',
    },
  ],
  counters: { active: 1, standing_by: 0, verifying: 0, completed: 1, paused: 0, blocked: 0, failedOrKilled: 0 },
  bottlenecks: [],
};

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  useHostedPlatformStore.setState({ modelPickerOpen: false, quotaDrawerOpen: false, orchestratorOpen: false });
  useSwarmWorkspaceStore.setState({ open: false, activeTab: 'overview', activeSwarm: SAMPLE_SWARM });
  useInstructionsInspectorStore.setState({ open: false, tree: null });
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe('Spleen v3 IDE UI components', () => {
  test('mount IdeLeftSidebar, ModelProviderBrowser, QuotaDrawer, and Swarm views cleanly without update loops', async () => {
    useIdeStore.setState({ activeSpace: 'home', modelBrowserOpen: false });
    useSwarmWorkspaceStore.setState({ activeSwarm: SAMPLE_SWARM });
    await act(async () => {
      root.render(
        <I18nProvider>
          <IdeLeftSidebar />
          <ModelProviderBrowser />
          <QuotaDrawer />
          <SwarmRoleGraph swarm={SAMPLE_SWARM} selectedMemberId="w-1" onSelectMember={() => undefined} />
          <SwarmBoardPane />
        </I18nProvider>,
      );
    });

    expect(host.textContent).toContain('New Conversation');
    expect(host.textContent).toContain('Role Topology');
    expect(host.textContent).toContain('@worker-1');
  });
});
