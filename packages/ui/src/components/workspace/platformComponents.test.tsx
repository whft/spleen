import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nProvider } from '@/lib/i18n';
import { HostedModelSelector } from '@/components/models/HostedModelSelector';
import { QuotaDrawer } from '@/components/quota/QuotaDrawer';
import { SwarmOverviewTab } from '@/components/swarm/SwarmOverviewTab';
import { SwarmBoardTab } from '@/components/swarm/SwarmBoardTab';
import { SwarmMembersTab } from '@/components/swarm/SwarmMembersTab';
import { SwarmHiveGraphTab } from '@/components/swarm/SwarmHiveGraphTab';
import { InstructionsInspectorDialog } from '@/components/instructions/InstructionsInspectorDialog';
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

describe('Spleen platform UI components', () => {
  test('mount HostedModelSelector, QuotaDrawer, Inspector, and all 4 Swarm tabs cleanly without update loops', async () => {
    await act(async () => {
      root.render(
        <I18nProvider>
          <HostedModelSelector />
          <QuotaDrawer />
          <InstructionsInspectorDialog />
          <SwarmOverviewTab swarm={SAMPLE_SWARM} />
          <SwarmBoardTab swarm={SAMPLE_SWARM} />
          <SwarmMembersTab swarm={SAMPLE_SWARM} />
          <SwarmHiveGraphTab swarm={SAMPLE_SWARM} />
        </I18nProvider>,
      );
    });

    expect(host.textContent).toContain('Verify Hexagon Hive and Replay rendering');
    expect(host.textContent).toContain('Hexagon Hive Topology');
    expect(host.textContent).toContain('2 of 2 done');
    expect(host.textContent).toContain('Step 3 of 3');
    expect(host.textContent).toContain('@worker-1');
    expect(host.querySelectorAll('polygon').length).toBeGreaterThanOrEqual(2);
  });
});
