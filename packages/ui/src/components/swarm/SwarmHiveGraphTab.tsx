import React from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/icon/Icon';
import { SpleenMark, SwarmBeeIcon } from '@/components/icons/spleen';
import {
  returnSwarmToLive,
  seekSwarmReplay,
  useSwarmWorkspaceStore,
  type SwarmGroupRecord,
  type SwarmMemberRecord,
  type SwarmSnapshot,
} from '@/hooks/useSwarmWorkspace';

type Props = {
  swarm: SwarmSnapshot;
};

type Point = { x: number; y: number };

function hexPoints(cx: number, cy: number, radius: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function groupBorderColor(group: SwarmGroupRecord): string {
  if (group.verified || (group.tasksTotal > 0 && group.tasksDone >= group.tasksTotal)) {
    return 'var(--status-success)';
  }
  if (group.status === 'blocked' || group.status === 'paused') {
    return 'var(--status-warning)';
  }
  return 'var(--primary-base)';
}

export const SwarmHiveGraphTab: React.FC<Props> = ({ swarm }) => {
  const replayPlaying = useSwarmWorkspaceStore((s) => s.replayPlaying);
  const setReplayPlaying = useSwarmWorkspaceStore((s) => s.setReplayPlaying);
  const selectedMemberId = useSwarmWorkspaceStore((s) => s.selectedMemberId);
  const setSelectedMemberId = useSwarmWorkspaceStore((s) => s.setSelectedMemberId);
  const setActiveTab = useSwarmWorkspaceStore((s) => s.setActiveTab);

  const [zoom, setZoom] = React.useState(1);
  const [pan, setPan] = React.useState<Point>({ x: 0, y: 0 });
  const dragStartRef = React.useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const centerX = 360;
  const centerY = 210;
  const ringRadius = 148;

  const layout = React.useMemo(() => {
    const groupPositions = new Map<string, Point>();
    const memberPositions = new Map<string, Point>();
    const handleToPoint = new Map<string, Point>();

    const coordinator = swarm.members.find((m) => m.role === 'coordinator');
    if (coordinator) {
      memberPositions.set(coordinator.memberId, { x: centerX, y: centerY });
      handleToPoint.set(coordinator.handle.toLowerCase(), { x: centerX, y: centerY });
    }

    const totalGroups = Math.max(swarm.groups.length, 1);
    swarm.groups.forEach((group, idx) => {
      const angle = (Math.PI * 2 * idx) / totalGroups - Math.PI / 2;
      const gx = centerX + ringRadius * Math.cos(angle);
      const gy = centerY + ringRadius * Math.sin(angle);
      groupPositions.set(group.groupId, { x: gx, y: gy });

      const groupMembers = swarm.members.filter((m) => m.groupId === group.groupId && m.role !== 'coordinator');
      groupMembers.forEach((member, mIdx) => {
        const subAngle = angle + (mIdx - (groupMembers.length - 1) / 2) * 0.55;
        const mx = gx + 34 * Math.cos(subAngle);
        const my = gy + 34 * Math.sin(subAngle);
        memberPositions.set(member.memberId, { x: mx, y: my });
        handleToPoint.set(member.handle.toLowerCase(), { x: mx, y: my });
      });
    });

    const ungrouped = swarm.members.filter(
      (m) => m.role !== 'coordinator' && (!m.groupId || !groupPositions.has(m.groupId)),
    );
    ungrouped.forEach((member, idx) => {
      const mx = 100 + idx * 110;
      const my = 385;
      memberPositions.set(member.memberId, { x: mx, y: my });
      handleToPoint.set(member.handle.toLowerCase(), { x: mx, y: my });
    });

    return { groupPositions, memberPositions, handleToPoint };
  }, [swarm.groups, swarm.members]);

  const selectedMember: SwarmMemberRecord | null = React.useMemo(
    () => swarm.members.find((m) => m.memberId === selectedMemberId) ?? null,
    [swarm.members, selectedMemberId],
  );

  const matchingPost = React.useMemo(() => {
    const exact = swarm.boardPosts.find((p) => p.sequenceNumber === swarm.currentSequence);
    if (exact) return exact;
    return swarm.boardPosts.length > 0 ? swarm.boardPosts[swarm.boardPosts.length - 1] : null;
  }, [swarm.boardPosts, swarm.currentSequence]);

  const stepTo = (seq: number) => {
    const clamped = Math.max(1, Math.min(swarm.sequenceCount, seq));
    void seekSwarmReplay(swarm.swarmId, clamped);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-foreground">Hexagon Hive Topology</span>
          <span className="rounded bg-[var(--surface-elevated)] px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
            {swarm.isReplay ? `Replay · Step ${swarm.currentSequence} of ${swarm.sequenceCount}` : `Live · ${swarm.sequenceCount} events`}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" className="h-7 w-7 p-0" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}>
            <Icon name="zoom-out" className="size-3.5" />
          </Button>
          <Button variant="outline" size="sm" className="h-7 w-7 p-0" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}>
            <Icon name="zoom-in" className="size-3.5" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 px-2 text-[11px]"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
          >
            Fit
          </Button>
        </div>
      </div>

      <div
        className="relative h-[22rem] w-full overflow-hidden rounded-xl border border-border bg-[var(--surface-subtle)] select-none"
        onPointerDown={(e) => {
          dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
        }}
        onPointerMove={(e) => {
          if (!dragStartRef.current) return;
          const dx = e.clientX - dragStartRef.current.x;
          const dy = e.clientY - dragStartRef.current.y;
          setPan({ x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy });
        }}
        onPointerUp={() => {
          dragStartRef.current = null;
        }}
        onPointerLeave={() => {
          dragStartRef.current = null;
        }}
      >
        <svg viewBox="0 0 720 420" className="h-full w-full">
          <defs>
            <marker id="hive-dep-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--status-warning)" />
            </marker>
            <marker id="hive-msg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--status-info)" />
            </marker>
          </defs>

          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {swarm.groups.map((group) => {
              const pos = layout.groupPositions.get(group.groupId);
              if (!pos) return null;
              return (
                <line
                  key={`spoke:${group.groupId}`}
                  x1={centerX}
                  y1={centerY}
                  x2={pos.x}
                  y2={pos.y}
                  stroke="var(--border-interactive-default)"
                  strokeWidth="1.25"
                  strokeOpacity="0.6"
                />
              );
            })}

            {swarm.unresolvedDependencies.map((dep) => {
              const fromPt = layout.memberPositions.get(dep.fromMemberId) ?? layout.handleToPoint.get(dep.fromHandle.toLowerCase());
              const toPt = layout.handleToPoint.get(dep.toHandle.toLowerCase());
              if (!fromPt || !toPt) return null;
              return (
                <line
                  key={dep.id}
                  x1={fromPt.x}
                  y1={fromPt.y}
                  x2={toPt.x}
                  y2={toPt.y}
                  stroke="var(--status-warning)"
                  strokeWidth="1.6"
                  strokeDasharray="5 4"
                  markerEnd="url(#hive-dep-arrow)"
                />
              );
            })}

            {swarm.recentArcs.slice(-6).map((arc) => {
              const fromPt = layout.handleToPoint.get(arc.fromHandle.toLowerCase()) ?? { x: centerX, y: centerY };
              const toPt = layout.handleToPoint.get(arc.toHandle.toLowerCase());
              if (!toPt) return null;
              const mx = (fromPt.x + toPt.x) / 2;
              const my = (fromPt.y + toPt.y) / 2 - 28;
              const pathD = `M ${fromPt.x} ${fromPt.y} Q ${mx} ${my} ${toPt.x} ${toPt.y}`;
              return (
                <g key={arc.eventId}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke="var(--status-info)"
                    strokeWidth="2"
                    strokeOpacity="0.85"
                    markerEnd="url(#hive-msg-arrow)"
                  />
                  <circle r="3.5" fill="var(--status-info)">
                    <animateMotion dur="2.2s" repeatCount="indefinite" path={pathD} />
                  </circle>
                </g>
              );
            })}

            <g>
              <polygon
                points={hexPoints(centerX, centerY, 54)}
                fill="var(--surface-elevated)"
                stroke="var(--primary-base)"
                strokeWidth="2"
              />
              <foreignObject x={centerX - 14} y={centerY - 26} width="28" height="28">
                <div className="flex h-full w-full items-center justify-center">
                  <SpleenMark size={24} />
                </div>
              </foreignObject>
              <text
                x={centerX}
                y={centerY + 18}
                textAnchor="middle"
                fill="var(--surface-foreground)"
                fontSize="11"
                fontWeight="600"
              >
                Coordinator
              </text>
              <text
                x={centerX}
                y={centerY + 32}
                textAnchor="middle"
                fill="var(--surface-mutedForeground)"
                fontSize="9.5"
              >
                {swarm.members.length} members
              </text>
            </g>

            {swarm.groups.map((group) => {
              const pos = layout.groupPositions.get(group.groupId);
              if (!pos) return null;
              const strokeColor = groupBorderColor(group);
              return (
                <g key={group.groupId}>
                  <polygon
                    points={hexPoints(pos.x, pos.y, 58)}
                    fill="var(--surface-elevated)"
                    stroke={strokeColor}
                    strokeWidth={group.verified ? '2.4' : '1.75'}
                  />
                  <text
                    x={pos.x}
                    y={pos.y - 12}
                    textAnchor="middle"
                    fill="var(--surface-foreground)"
                    fontSize="10.5"
                    fontWeight="600"
                  >
                    {group.name.slice(0, 16)}
                  </text>
                  <text
                    x={pos.x}
                    y={pos.y + 4}
                    textAnchor="middle"
                    fill={group.verified ? 'var(--status-success)' : 'var(--surface-mutedForeground)'}
                    fontSize="10"
                    fontWeight="500"
                  >
                    {group.tasksDone} of {group.tasksTotal} done
                  </text>
                </g>
              );
            })}

            {swarm.members
              .filter((m) => m.role !== 'coordinator')
              .map((member) => {
                const pos = layout.memberPositions.get(member.memberId);
                if (!pos) return null;
                const selected = selectedMemberId === member.memberId;
                return (
                  <g
                    key={member.memberId}
                    onClick={() => setSelectedMemberId(member.memberId)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={selected ? 18 : 15}
                      fill="var(--surface-background)"
                      stroke={selected ? 'var(--primary-base)' : 'var(--border-interactive-default)'}
                      strokeWidth={selected ? '2' : '1.25'}
                    />
                    <foreignObject x={pos.x - 10} y={pos.y - 10} width="20" height="20">
                      <div className="flex h-full w-full items-center justify-center">
                        <SwarmBeeIcon state={member.status} size={17} />
                      </div>
                    </foreignObject>
                    <text
                      x={pos.x}
                      y={pos.y + 27}
                      textAnchor="middle"
                      fill="var(--surface-foreground)"
                      fontSize="9.5"
                      fontWeight="500"
                    >
                      @{member.handle}
                    </text>
                  </g>
                );
              })}
          </g>
        </svg>

        <div className="pointer-events-none absolute bottom-2 start-2 flex flex-wrap items-center gap-3 rounded-md border border-border bg-background/85 px-2.5 py-1 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className="inline-block size-2 rounded-full" style={{ backgroundColor: 'var(--status-success)' }} />
            Verified group
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block size-2 rounded-full" style={{ backgroundColor: 'var(--status-info)' }} />
            Board @mention arc
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block size-2 rounded-full" style={{ backgroundColor: 'var(--status-warning)' }} />
            Unresolved dependency
          </span>
        </div>
      </div>

      <section className="flex flex-col gap-2 rounded-lg border border-border bg-[var(--surface-elevated)] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={swarm.currentSequence <= 1}
              onClick={() => stepTo(swarm.currentSequence - 1)}
            >
              Previous
            </Button>
            <Button
              variant={replayPlaying ? 'default' : 'outline'}
              size="sm"
              className="h-7 gap-1 px-2.5 text-xs"
              onClick={() => {
                if (!replayPlaying && swarm.currentSequence >= swarm.sequenceCount) {
                  stepTo(1);
                }
                setReplayPlaying(!replayPlaying);
              }}
            >
              <Icon name={replayPlaying ? 'pause' : 'play'} className="size-3" />
              <span>{replayPlaying ? 'Pause' : 'Play'}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={swarm.currentSequence >= swarm.sequenceCount}
              onClick={() => stepTo(swarm.currentSequence + 1)}
            >
              Next
            </Button>
          </div>

          <div className="flex items-center gap-2 text-xs tabular-nums">
            <span className="text-muted-foreground">
              Step {swarm.currentSequence} of {swarm.sequenceCount}
            </span>
            <Button
              variant={swarm.isReplay ? 'default' : 'outline'}
              size="sm"
              className="h-7 px-2.5 text-xs"
              disabled={!swarm.isReplay}
              onClick={() => void returnSwarmToLive(swarm.swarmId)}
            >
              Live
            </Button>
          </div>
        </div>

        <input
          type="range"
          aria-label="Swarm replay timeline"
          min={1}
          max={Math.max(1, swarm.sequenceCount)}
          value={Math.min(swarm.currentSequence, Math.max(1, swarm.sequenceCount))}
          onChange={(e) => stepTo(Number(e.target.value))}
          className="h-1.5 w-full accent-[var(--primary-base)]"
        />

        {matchingPost ? (
          <div className="rounded-md border border-border bg-background px-3 py-2 text-xs">
            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>
                Board #{matchingPost.postNumber} · <strong className="text-foreground">@{matchingPost.actorHandle}</strong> ({matchingPost.kind})
              </span>
              <span className="tabular-nums">Seq #{matchingPost.sequenceNumber}</span>
            </div>
            <div className="mt-1 text-foreground">{matchingPost.message}</div>
          </div>
        ) : null}
      </section>

      {selectedMember ? (
        <section className="flex items-center justify-between gap-3 rounded-lg border border-border bg-[var(--surface-elevated)] px-3 py-2.5 text-xs">
          <div className="flex items-center gap-2.5">
            <SwarmBeeIcon state={selectedMember.status} size={18} />
            <div>
              <div className="font-semibold text-foreground">
                @{selectedMember.handle} · {selectedMember.role} ({selectedMember.status})
              </div>
              <div className="text-[11px] text-muted-foreground">{selectedMember.latestActivity}</div>
            </div>
          </div>
          <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs" onClick={() => setActiveTab('members')}>
            Inspect in Members
          </Button>
        </section>
      ) : null}
    </div>
  );
};
