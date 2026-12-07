import React from 'react';
import { Input } from '@/components/ui/input';
import { IdeIcon } from './IdeIcon';
import { PixelBeeSprite } from '@/components/swarm/PixelBeeSprite';
import { formatSwarmHandle, memberBeeState } from './swarmBeeState';
import { cn } from '@/lib/utils';
import {
  cancelActiveSwarm,
  refreshSwarms,
  returnSwarmToLive,
  runSwarmMonitorCheck,
  seekSwarmReplay,
  steerSwarmWorker,
  transitionSwarmMember,
  useSwarmWorkspaceStore,
} from '@/hooks/useSwarmWorkspace';
import { useIdeStore } from '@/stores/useIdeStore';
import { useIdeSpaceMount } from '@/hooks/useIdeSpaceMount';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { useInputStore } from '@/sync/input-store';
import { SwarmRoleGraph } from './SwarmRoleGraph';
import { SwarmBoardPane } from './SwarmBoardPane';

export const AgentStudioSpace: React.FC = () => {
  const swarms = useSwarmWorkspaceStore((s) => s.swarms);
  const activeSwarm = useSwarmWorkspaceStore((s) => s.activeSwarm);
  const selectedMemberId = useSwarmWorkspaceStore((s) => s.selectedMemberId);
  const setSelectedMemberId = useSwarmWorkspaceStore((s) => s.setSelectedMemberId);
  const setState = useSwarmWorkspaceStore((s) => s.setState);
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);

  const [steerText, setSteerText] = React.useState('');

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

  const handleOpenSwarmCommand = () => {
    setActiveSpace('conversations');
    useSessionUIStore.getState().openNewSessionDraft();
    useInputStore.getState().setPendingInputText('/swarm ');
  };

  const handleSteer = async () => {
    if (!activeSwarm || !selectedMember || !steerText.trim()) return;
    await steerSwarmWorker(activeSwarm.swarmId, selectedMember.memberId, steerText.trim());
    setSteerText('');
  };

  if (!activeSwarm) {
    return (
      <div className="flex h-full flex-col overflow-y-auto bg-[var(--surface-background)] p-8">
        <div className="mx-auto flex w-full max-w-2xl flex-col items-center justify-center gap-5 my-auto text-center">
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-[var(--surface-elevated)] px-5 py-3">
            <PixelBeeSprite state="messaging" size={28} />
            <PixelBeeSprite state="coding" size={32} />
            <PixelBeeSprite state="testing" size={28} />
          </div>
          <div className="space-y-1.5">
            <h2 className="typography-ui-header font-semibold text-foreground">Agent Swarms</h2>
            <p className="max-w-md typography-meta text-muted-foreground">
              Type <code className="rounded bg-[var(--surface-elevated)] px-1.5 py-0.5 font-mono text-[#58a6ff]">/swarm &lt;task&gt;</code> in any conversation to spawn a coordinator, parallel worker bees, and verifier on a live shared board.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenSwarmCommand}
            className="inline-flex items-center gap-2 rounded-full bg-foreground px-4 py-2 typography-ui-label font-medium text-background transition-opacity hover:opacity-90"
          >
            <PixelBeeSprite state="coding" size={16} />
            <span>Start /swarm in chat</span>
          </button>

          {swarms.length > 0 ? (
            <div className="w-full space-y-2 pt-4 text-start">
              <div className="typography-micro font-medium text-muted-foreground">Recent Swarms</div>
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-[var(--surface-elevated)]">
                {swarms.map((swarm) => (
                  <button
                    key={swarm.swarmId}
                    type="button"
                    onClick={() => setState({ activeSwarmId: swarm.swarmId, activeSwarm: swarm })}
                    className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-start hover:bg-[var(--surface-subtle)]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PixelBeeSprite state={swarm.status === 'running' ? 'coding' : 'complete'} size={18} />
                      <div className="min-w-0">
                        <div className="truncate typography-ui-label font-medium text-foreground">{swarm.title}</div>
                        <div className="truncate typography-micro text-muted-foreground">{swarm.goal}</div>
                      </div>
                    </div>
                    <span className="shrink-0 typography-micro text-muted-foreground">
                      {swarm.members.length} bees
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--surface-background)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[var(--surface-muted)] px-4 py-2.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <PixelBeeSprite state={activeSwarm.status === 'running' ? 'coding' : 'complete'} size={22} />
            {swarms.length > 1 ? (
              <select
                aria-label="Active Swarm"
                value={activeSwarm.swarmId}
                onChange={(e) => {
                  const found = swarms.find((s) => s.swarmId === e.target.value) ?? null;
                  setState({ activeSwarmId: found?.swarmId ?? null, activeSwarm: found });
                }}
                className="h-7 max-w-[220px] truncate rounded-lg border border-border bg-[var(--surface-elevated)] px-2 typography-ui-label font-medium text-foreground"
              >
                {swarms.map((s) => (
                  <option key={s.swarmId} value={s.swarmId}>
                    {s.title}
                  </option>
                ))}
              </select>
            ) : (
              <span className="truncate typography-ui-label font-semibold text-foreground">
                {activeSwarm.title}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {activeSwarm.groups.map((grp) => (
              <span
                key={grp.groupId}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 typography-micro tabular-nums',
                  grp.verified
                    ? 'border-[var(--status-success-border)] bg-[var(--status-success-background)] text-[var(--status-success)]'
                    : 'border-border bg-[var(--surface-elevated)] text-muted-foreground',
                )}
              >
                <span>{grp.name}</span>
                <span>{grp.tasksDone}/{grp.tasksTotal}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleOpenSwarmCommand}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 py-1 typography-micro font-medium text-foreground hover:bg-[var(--surface-subtle)]"
          >
            <PixelBeeSprite state="coding" size={14} />
            <span>/swarm</span>
          </button>
          {activeSwarm.isReplay ? (
            <button
              type="button"
              onClick={() => void returnSwarmToLive(activeSwarm.swarmId)}
              className="rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 py-1 typography-micro text-primary"
            >
              Return Live
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void runSwarmMonitorCheck(activeSwarm.swarmId)}
            className="rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 py-1 typography-micro text-muted-foreground hover:text-foreground"
          >
            Monitor
          </button>
          {activeSwarm.status === 'running' ? (
            <button
              type="button"
              onClick={() => void cancelActiveSwarm(activeSwarm.swarmId)}
              className="rounded-lg border border-[var(--status-error-border)] bg-[var(--status-error-background)] px-2.5 py-1 typography-micro text-[var(--status-error)]"
            >
              Cancel
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[248px_1fr_280px]">
        <div className="border-b border-border lg:border-b-0 lg:border-e bg-[var(--surface-muted)] min-h-0 overflow-hidden">
          <SwarmRoleGraph
            swarm={activeSwarm}
            selectedMemberId={selectedMember?.memberId ?? null}
            onSelectMember={setSelectedMemberId}
          />
        </div>

        <div className="min-h-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-border bg-[var(--surface-elevated)] px-3 py-1.5">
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
                <div className="flex items-center gap-2 min-w-0">
                  <PixelBeeSprite state={memberBeeState(selectedMember)} size={22} className="shrink-0" />
                  <span className="truncate font-mono typography-ui-label font-semibold text-foreground">
                    {formatSwarmHandle(selectedMember.handle)}
                  </span>
                </div>
                <span className="typography-micro text-muted-foreground">{selectedMember.role}</span>
              </div>
              <p className="typography-micro text-muted-foreground">{selectedMember.objective || 'No objective set.'}</p>

              <div className="flex flex-wrap gap-1.5">
                {selectedMember.status === 'paused' ? (
                  <button
                    type="button"
                    onClick={() => void transitionSwarmMember(activeSwarm.swarmId, selectedMember.memberId, 'active')}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-[var(--surface-background)] px-2.5 py-1 typography-micro text-foreground hover:bg-[var(--surface-subtle)]"
                  >
                    <IdeIcon name="play" size={12} />
                    <span>Resume</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void transitionSwarmMember(activeSwarm.swarmId, selectedMember.memberId, 'paused')}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-[var(--surface-background)] px-2.5 py-1 typography-micro text-foreground hover:bg-[var(--surface-subtle)]"
                  >
                    <IdeIcon name="pause" size={12} />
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
                  className="h-8 bg-[var(--surface-background)] typography-micro"
                />
                <button
                  type="button"
                  disabled={!steerText.trim()}
                  onClick={() => void handleSteer()}
                  className="w-full rounded-lg border border-border bg-[var(--surface-background)] py-1.5 typography-micro font-medium text-foreground hover:bg-[var(--surface-subtle)] disabled:opacity-40"
                >
                  Send Steering
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
