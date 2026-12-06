import React from 'react';
import { Button } from '@/components/ui/button';
import { SwarmBeeIcon } from '@/components/icons/spleen';
import { cn } from '@/lib/utils';
import {
  seekSwarmReplay,
  useSwarmWorkspaceStore,
  type SwarmSnapshot,
} from '@/hooks/useSwarmWorkspace';

type Props = {
  swarm: SwarmSnapshot;
};

export const SwarmOverviewTab: React.FC<Props> = ({ swarm }) => {
  const setActiveTab = useSwarmWorkspaceStore((s) => s.setActiveTab);
  const setSelectedMemberId = useSwarmWorkspaceStore((s) => s.setSelectedMemberId);

  const counterItems = [
    { label: 'Active', value: swarm.counters.active, tone: 'text-[var(--primary-base)]' },
    { label: 'Standing By', value: swarm.counters.standing_by, tone: 'text-[var(--status-info)]' },
    { label: 'Verifying', value: swarm.counters.verifying, tone: 'text-[var(--status-warning)]' },
    { label: 'Completed', value: swarm.counters.completed, tone: 'text-[var(--status-success)]' },
    { label: 'Paused', value: swarm.counters.paused, tone: 'text-[var(--status-warning)]' },
    { label: 'Blocked', value: swarm.counters.blocked, tone: 'text-[var(--status-error)]' },
  ];

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-lg border border-border bg-[var(--surface-elevated)] p-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Swarm Goal</div>
            <div className="mt-1 text-sm font-medium text-foreground">{swarm.goal}</div>
          </div>
          <span className="shrink-0 rounded bg-background px-2 py-0.5 text-[11px] font-medium text-foreground">
            {swarm.status}
          </span>
        </div>

        {swarm.verificationCriteria.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {swarm.verificationCriteria.map((criterion) => (
              <span
                key={criterion}
                className="rounded border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground"
              >
                {criterion}
              </span>
            ))}
          </div>
        ) : null}
      </section>

      <section className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {counterItems.map((item) => (
          <div
            key={item.label}
            className="rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 py-2 text-center tabular-nums"
          >
            <div className={cn('text-lg font-semibold leading-tight', item.tone)}>{item.value}</div>
            <div className="mt-0.5 text-[10px] text-muted-foreground">{item.label}</div>
          </div>
        ))}
      </section>

      {swarm.bottlenecks.length > 0 ? (
        <section className="rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-background)] p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--status-warning)]">
            Active Bottlenecks
          </div>
          <ul className="mt-1.5 flex flex-col gap-1 text-xs text-foreground">
            {swarm.bottlenecks.map((item, idx) => (
              <li key={`${idx}:${item}`}>• {item}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Outcome Threads ({swarm.groups.length})
          </span>
          <Button variant="ghost" size="sm" className="h-6 px-2 text-[11px]" onClick={() => setActiveTab('graph')}>
            Open Hexagon Hive
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {swarm.groups.map((group) => {
            const pct = group.tasksTotal > 0 ? Math.round((group.tasksDone / group.tasksTotal) * 100) : 0;
            return (
              <div key={group.groupId} className="rounded-lg border border-border bg-[var(--surface-elevated)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-foreground">{group.name}</span>
                  <span
                    className={cn(
                      'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums',
                      group.verified
                        ? 'bg-[var(--status-success-background)] text-[var(--status-success)]'
                        : 'bg-background text-muted-foreground',
                    )}
                  >
                    {group.tasksDone} of {group.tasksTotal} done
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">{group.objective}</p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-background">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: group.verified ? 'var(--status-success)' : 'var(--primary-base)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Swarm Roster ({swarm.members.length})
        </div>
        <div className="flex flex-wrap gap-1.5">
          {swarm.members.map((member) => (
            <button
              key={member.memberId}
              type="button"
              onClick={() => {
                setSelectedMemberId(member.memberId);
                setActiveTab('members');
              }}
              className="flex items-center gap-2 rounded-md border border-border bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs hover:bg-[var(--interactive-hover)]"
            >
              <SwarmBeeIcon state={member.status} size={15} />
              <span className="font-medium text-foreground">@{member.handle}</span>
              <span className="text-[10px] text-muted-foreground">{member.status}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Progress Artifacts ({swarm.artifacts.length})
        </div>
        {swarm.artifacts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
            Verification reports, diffs, and screenshots recorded by the swarm will appear here.
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {swarm.artifacts.map((art) => (
              <div
                key={art.artifactId}
                className="flex items-center justify-between gap-2 rounded-md border border-border bg-[var(--surface-elevated)] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-foreground">{art.title}</div>
                  <div className="truncate text-[11px] text-muted-foreground">{art.summary}</div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 shrink-0 px-2 text-[11px] tabular-nums"
                  onClick={() => {
                    void seekSwarmReplay(swarm.swarmId, art.sequenceNumber);
                    setActiveTab('graph');
                  }}
                >
                  Step #{art.sequenceNumber}
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
