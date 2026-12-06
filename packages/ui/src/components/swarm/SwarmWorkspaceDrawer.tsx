import React from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { Icon } from '@/components/icon/Icon';
import { HiveIcon, SpleenMark } from '@/components/icons/spleen';
import { cn } from '@/lib/utils';
import {
  cancelActiveSwarm,
  createNewSwarm,
  refreshSwarms,
  runSwarmMonitorCheck,
  useSwarmWorkspaceStore,
  type SwarmTabId,
} from '@/hooks/useSwarmWorkspace';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { SwarmOverviewTab } from './SwarmOverviewTab';
import { SwarmBoardTab } from './SwarmBoardTab';
import { SwarmMembersTab } from './SwarmMembersTab';
import { SwarmHiveGraphTab } from './SwarmHiveGraphTab';

const TABS: readonly { id: SwarmTabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'board', label: 'Board' },
  { id: 'members', label: 'Members' },
  { id: 'graph', label: 'Graph' },
];

export const SwarmWorkspaceDrawer: React.FC = () => {
  const open = useSwarmWorkspaceStore((s) => s.open);
  const setOpen = useSwarmWorkspaceStore((s) => s.setOpen);
  const activeTab = useSwarmWorkspaceStore((s) => s.activeTab);
  const setActiveTab = useSwarmWorkspaceStore((s) => s.setActiveTab);
  const swarms = useSwarmWorkspaceStore((s) => s.swarms);
  const activeSwarm = useSwarmWorkspaceStore((s) => s.activeSwarm);
  const setState = useSwarmWorkspaceStore((s) => s.setState);
  const directory = useEffectiveDirectory();

  const [newGoal, setNewGoal] = React.useState('');
  const [showLauncher, setShowLauncher] = React.useState(false);
  const [creating, setCreating] = React.useState(false);

  if (!open) return null;

  const handleLaunch = async () => {
    if (!newGoal.trim()) return;
    setCreating(true);
    try {
      const created = await createNewSwarm(newGoal.trim(), directory || undefined, ['type-check', 'unit-tests']);
      if (created) {
        setNewGoal('');
        setShowLauncher(false);
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <aside
      aria-label="Swarm Workspace"
      className="fixed inset-y-0 end-0 z-40 flex w-[min(96vw,52rem)] flex-col border-s border-border bg-background shadow-2xl"
    >
      <header className="flex flex-col gap-2.5 border-b border-border px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <HiveIcon size={18} className="text-[var(--primary-base)]" />
            <span className="truncate text-sm font-semibold text-foreground">
              {activeSwarm ? activeSwarm.title : 'Spleen Swarm Workspace'}
            </span>
            <span className="rounded bg-[var(--surface-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              Alt+S
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {swarms.length > 1 ? (
              <select
                aria-label="Select swarm"
                value={activeSwarm?.swarmId || ''}
                onChange={(e) => {
                  const found = swarms.find((s) => s.swarmId === e.target.value) ?? null;
                  setState({ activeSwarmId: found?.swarmId ?? null, activeSwarm: found, replayPlaying: false });
                }}
                className="h-7 max-w-[12rem] rounded-md border border-border bg-[var(--surface-elevated)] px-2 text-xs text-foreground"
              >
                {swarms.map((s) => (
                  <option key={s.swarmId} value={s.swarmId}>
                    {s.title}
                  </option>
                ))}
              </select>
            ) : null}
            <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => setShowLauncher((v) => !v)}>
              New Swarm
            </Button>
            {activeSwarm ? (
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => void runSwarmMonitorCheck(activeSwarm.swarmId)}
              >
                Monitor
              </Button>
            ) : null}
            {activeSwarm && activeSwarm.status === 'running' ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-[var(--status-error)]"
                onClick={() => void cancelActiveSwarm(activeSwarm.swarmId)}
              >
                Cancel
              </Button>
            ) : null}
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" aria-label="Refresh swarms" onClick={() => void refreshSwarms()}>
              <Icon name="refresh" className="size-3.5" />
            </Button>
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" aria-label="Close Swarm Workspace" onClick={() => setOpen(false)}>
              <Icon name="close" className="size-4" />
            </Button>
          </div>
        </div>

        <nav className="flex items-center gap-1" aria-label="Swarm workspace tabs">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            const badge =
              tab.id === 'board' && activeSwarm
                ? activeSwarm.boardPosts.length
                : tab.id === 'members' && activeSwarm
                  ? activeSwarm.members.length
                  : null;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'bg-[var(--interactive-selection)] text-foreground'
                    : 'text-muted-foreground hover:bg-[var(--interactive-hover)] hover:text-foreground',
                )}
              >
                <span>{tab.label}</span>
                {badge !== null ? (
                  <span className="rounded bg-background px-1.5 py-0.2 text-[10px] tabular-nums text-muted-foreground">
                    {badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </header>

      <ScrollableOverlay className="min-h-0 flex-1 px-4 py-4">
        {showLauncher || !activeSwarm ? (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-[var(--surface-elevated)] p-4">
            <div className="flex items-center gap-2">
              <SpleenMark size={20} />
              <div className="text-sm font-semibold text-foreground">Launch Multi-Agent Swarm (`/swarm`)</div>
            </div>
            <p className="text-xs text-muted-foreground">
              Creates a persistent event-sourced Swarm with a Coordinator, scoped Workers, an automatic Verifier, and a dormant zero-token Monitor.
            </p>
            <Textarea
              value={newGoal}
              onChange={(e) => setNewGoal(e.target.value)}
              placeholder="Describe the engineering goal to decompose across parallel workers..."
              rows={3}
              className="text-xs"
            />
            <div className="flex items-center justify-end gap-2">
              {activeSwarm ? (
                <Button variant="ghost" size="sm" onClick={() => setShowLauncher(false)}>
                  Back to Active Swarm
                </Button>
              ) : null}
              <Button size="sm" disabled={creating || !newGoal.trim()} onClick={() => void handleLaunch()}>
                {creating ? 'Starting Swarm...' : 'Launch Swarm'}
              </Button>
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'overview' ? <SwarmOverviewTab swarm={activeSwarm} /> : null}
            {activeTab === 'board' ? <SwarmBoardTab swarm={activeSwarm} /> : null}
            {activeTab === 'members' ? <SwarmMembersTab swarm={activeSwarm} /> : null}
            {activeTab === 'graph' ? <SwarmHiveGraphTab swarm={activeSwarm} /> : null}
          </>
        )}
      </ScrollableOverlay>
    </aside>
  );
};
