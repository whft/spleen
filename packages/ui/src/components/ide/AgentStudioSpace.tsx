import React from 'react';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/icon/Icon';
import { SpleenIntelligenceLogo } from '@/components/ui/SpleenIntelligenceLogo';
import {
  cancelActiveSwarm,
  createNewSwarm,
  refreshSwarms,
  returnSwarmToLive,
  runSwarmMonitorCheck,
  seekSwarmReplay,
  steerSwarmWorker,
  transitionSwarmMember,
  useSwarmWorkspaceStore,
} from '@/hooks/useSwarmWorkspace';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { useIdeSpaceMount } from '@/hooks/useIdeSpaceMount';
import { SwarmRoleGraph } from './SwarmRoleGraph';
import { SwarmBoardPane } from './SwarmBoardPane';

export const AgentStudioSpace: React.FC = () => {
  const directory = useEffectiveDirectory();
  const swarms = useSwarmWorkspaceStore((s) => s.swarms);
  const activeSwarm = useSwarmWorkspaceStore((s) => s.activeSwarm);
  const selectedMemberId = useSwarmWorkspaceStore((s) => s.selectedMemberId);
  const setSelectedMemberId = useSwarmWorkspaceStore((s) => s.setSelectedMemberId);
  const setState = useSwarmWorkspaceStore((s) => s.setState);

  const [newTask, setNewTask] = React.useState('');
  const [steerText, setSteerText] = React.useState('');
  const [launching, setLaunching] = React.useState(false);

  useIdeSpaceMount(() => {
    void refreshSwarms();
  });

  const selectedMember = React.useMemo(() => {
    if (!activeSwarm) return null;
    return (
      activeSwarm.members.find((m) => m.memberId === selectedMemberId) ??
      activeSwarm.members[0] ??
      null
    );
  }, [activeSwarm, selectedMemberId]);

  const handleLaunchSwarm = async () => {
    const goal = newTask.trim();
    if (!goal || launching) return;
    setLaunching(true);
    try {
      await createNewSwarm(goal, directory || undefined, ['type-check', 'unit-tests']);
      setNewTask('');
    } finally {
      setLaunching(false);
    }
  };

  const handleSteer = async () => {
    if (!activeSwarm || !selectedMember || !steerText.trim()) return;
    await steerSwarmWorker(activeSwarm.swarmId, selectedMember.memberId, steerText.trim());
    setSteerText('');
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--surface-background)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[var(--surface-muted)] px-4 py-2">
        <div className="flex flex-1 flex-wrap items-center gap-2 min-w-0">
          <select
            aria-label="Active Swarm"
            value={activeSwarm?.swarmId ?? ''}
            onChange={(e) => {
              const found = swarms.find((s) => s.swarmId === e.target.value) ?? null;
              setState({ activeSwarmId: found?.swarmId ?? null, activeSwarm: found });
            }}
            className="max-w-[220px] truncate rounded-md border border-border bg-[var(--surface-elevated)] px-2 py-1 typography-ui-label text-foreground"
          >
            {swarms.length === 0 ? <option value="">No swarms</option> : null}
            {swarms.map((s) => (
              <option key={s.swarmId} value={s.swarmId}>
                {s.title}
              </option>
            ))}
          </select>

          <div className="flex min-w-[220px] flex-1 max-w-md items-center gap-1.5">
            <Input
              value={newTask}
              onChange={(e) => setNewTask(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleLaunchSwarm();
                }
              }}
              placeholder="/swarm <task> — split into workers…"
              className="h-7 bg-[var(--surface-elevated)] typography-ui-label"
            />
            <button
              type="button"
              disabled={!newTask.trim() || launching}
              onClick={() => void handleLaunchSwarm()}
              className="rounded-md bg-[#2f81f7] px-2.5 py-1 typography-micro font-medium text-white hover:bg-[#58a6ff] disabled:opacity-40"
            >
              Launch
            </button>
          </div>
        </div>

        {activeSwarm ? (
          <div className="flex items-center gap-1.5">
            {activeSwarm.isReplay ? (
              <button
                type="button"
                onClick={() => void returnSwarmToLive(activeSwarm.swarmId)}
                className="rounded-md border border-border bg-[var(--surface-elevated)] px-2 py-1 typography-micro text-primary"
              >
                Return Live
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void runSwarmMonitorCheck(activeSwarm.swarmId)}
              className="rounded-md border border-border bg-[var(--surface-elevated)] px-2 py-1 typography-micro text-muted-foreground hover:text-foreground"
            >
              Monitor
            </button>
            {activeSwarm.status === 'running' ? (
              <button
                type="button"
                onClick={() => void cancelActiveSwarm(activeSwarm.swarmId)}
                className="rounded-md border border-[var(--status-error-border)] bg-[var(--status-error-background)] px-2 py-1 typography-micro text-[var(--status-error)]"
              >
                Cancel
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {!activeSwarm ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <SpleenIntelligenceLogo size={36} variant="spectral" />
          <h2 className="typography-ui-header font-semibold text-foreground">Agent Studio</h2>
          <p className="max-w-md typography-meta text-muted-foreground">
            Launch a swarm above or type <code className="font-mono text-primary">/swarm &lt;task&gt;</code> in a conversation to spawn Coordinator, Workers, and Verifier agents on a live shared board.
          </p>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[240px_1fr_280px]">
          <div className="border-b border-border lg:border-b-0 lg:border-e bg-[var(--surface-muted)] min-h-0 overflow-hidden">
            <SwarmRoleGraph
              swarm={activeSwarm}
              selectedMemberId={selectedMember?.memberId ?? null}
              onSelectMember={setSelectedMemberId}
            />
          </div>

          <div className="min-h-0 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-border bg-[var(--surface-elevated)] px-3 py-1.5">
              <span className="truncate typography-micro font-medium text-foreground">{activeSwarm.goal}</span>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="range"
                  aria-label="Swarm replay sequence"
                  min={1}
                  max={Math.max(1, activeSwarm.sequenceCount)}
                  value={activeSwarm.currentSequence}
                  onChange={(e) => void seekSwarmReplay(activeSwarm.swarmId, Number(e.target.value))}
                  className="w-24 accent-[#58a6ff]"
                />
                <span className="tabular-nums typography-micro text-muted-foreground">
                  {activeSwarm.currentSequence}/{activeSwarm.sequenceCount}
                </span>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              <SwarmBoardPane />
            </div>
          </div>

          <div className="border-t border-border lg:border-t-0 lg:border-s bg-[var(--surface-elevated)] p-3 overflow-y-auto space-y-3">
            {selectedMember ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono typography-ui-label font-semibold text-foreground">
                    @{selectedMember.handle}
                  </span>
                  <span className="typography-micro text-muted-foreground">{selectedMember.role}</span>
                </div>
                <p className="typography-micro text-muted-foreground">{selectedMember.objective || 'No objective set.'}</p>

                <div className="flex flex-wrap gap-1.5">
                  {selectedMember.status === 'paused' ? (
                    <button
                      type="button"
                      onClick={() => void transitionSwarmMember(activeSwarm.swarmId, selectedMember.memberId, 'active')}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-[var(--surface-background)] px-2 py-1 typography-micro text-foreground hover:bg-[var(--surface-subtle)]"
                    >
                      <Icon name="play" className="size-3" />
                      <span>Resume</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void transitionSwarmMember(activeSwarm.swarmId, selectedMember.memberId, 'paused')}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-[var(--surface-background)] px-2 py-1 typography-micro text-foreground hover:bg-[var(--surface-subtle)]"
                    >
                      <Icon name="pause" className="size-3" />
                      <span>Pause</span>
                    </button>
                  )}
                </div>

                {selectedMember.ownedPaths.length > 0 ? (
                  <div className="space-y-1">
                    <span className="typography-micro font-medium text-muted-foreground">Owned Paths</span>
                    <div className="space-y-0.5 font-mono typography-micro text-foreground">
                      {selectedMember.ownedPaths.map((p) => (
                        <div key={p} className="truncate">{p}</div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="space-y-1.5 pt-2 border-t border-border">
                  <span className="typography-micro font-medium text-muted-foreground">Redirect Worker</span>
                  <Input
                    value={steerText}
                    onChange={(e) => setSteerText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleSteer();
                      }
                    }}
                    placeholder="Private steering instruction…"
                    className="h-7 bg-[var(--surface-background)] typography-micro"
                  />
                  <button
                    type="button"
                    disabled={!steerText.trim()}
                    onClick={() => void handleSteer()}
                    className="w-full rounded-md border border-border bg-[var(--surface-background)] py-1 typography-micro font-medium text-foreground hover:bg-[var(--surface-subtle)] disabled:opacity-40"
                  >
                    Send Steering
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
