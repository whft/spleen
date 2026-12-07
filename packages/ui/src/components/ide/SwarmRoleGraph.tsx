import React from 'react';
import { SpleenIntelligenceLogo } from '@/components/ui/SpleenIntelligenceLogo';
import { cn } from '@/lib/utils';
import type { SwarmSnapshot, SwarmMemberRecord } from '@/hooks/useSwarmWorkspace';

interface SwarmRoleGraphProps {
  swarm: SwarmSnapshot;
  selectedMemberId: string | null;
  onSelectMember: (id: string) => void;
}

const statusBadgeClass = (status: SwarmMemberRecord['status']): string => {
  switch (status) {
    case 'active':
    case 'verifying':
      return 'text-[#59A5F5] border-[#224675] bg-[#122136]';
    case 'verified':
      return 'text-[#45C8AE] border-[#215C4E] bg-[#112924]';
    case 'paused':
      return 'text-[#E3B341] border-[#5E491B] bg-[#29200E]';
    case 'failed':
    case 'killed':
      return 'text-[#F85149] border-[#6B2429] bg-[#2E1619]';
    default:
      return 'text-[#9898A0] border-[#27272C] bg-[#17171A]';
  }
};

const statusLabel = (status: SwarmMemberRecord['status']): string => {
  switch (status) {
    case 'active':
      return 'Working';
    case 'verifying':
      return 'Verifying';
    case 'standing_by':
      return 'Sleeping';
    case 'verified':
      return 'Done';
    case 'paused':
      return 'Paused';
    case 'failed':
      return 'Failed';
    case 'killed':
      return 'Killed';
    default:
      return status;
  }
};

export const SwarmRoleGraph: React.FC<SwarmRoleGraphProps> = ({
  swarm,
  selectedMemberId,
  onSelectMember,
}) => {
  const coordinators = swarm.members.filter((m) => m.role === 'coordinator' || m.role === 'monitor');
  const verifiers = swarm.members.filter((m) => m.role === 'verifier');
  const workers = swarm.members.filter(
    (m) => m.role !== 'coordinator' && m.role !== 'monitor' && m.role !== 'verifier',
  );

  const renderNode = (member: SwarmMemberRecord) => {
    const selected = member.memberId === selectedMemberId;
    const badgeClass = statusBadgeClass(member.status);
    const label = statusLabel(member.status);
    const aiState =
      member.status === 'active' || member.status === 'verifying'
        ? 'thinking'
        : member.status === 'verified'
          ? 'complete'
          : 'idle';
    return (
      <button
        key={member.memberId}
        type="button"
        onClick={() => onSelectMember(member.memberId)}
        className={cn(
          'flex w-full flex-col gap-1 rounded-lg border px-2.5 py-2 text-start transition-colors',
          selected
            ? 'border-primary bg-[var(--interactive-selection)]'
            : 'border-border bg-[var(--surface-background)] hover:bg-[var(--surface-subtle)]',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-mono typography-micro font-semibold text-foreground">
            <SpleenIntelligenceLogo
              size={13}
              variant="auto"
              active={aiState !== 'idle'}
              state={aiState}
            />
            <span className="truncate">@{member.handle}</span>
          </span>
          <span className={cn('rounded border px-1.5 py-px text-[10px] font-medium', badgeClass)}>
            {label}
          </span>
        </div>
        <span className="truncate typography-micro text-muted-foreground">
          {member.modelId ? member.modelId.split('/').pop() : member.role}
        </span>
      </button>
    );
  };

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3">
      <div className="flex items-center justify-between">
        <span className="typography-micro font-medium text-muted-foreground">Role Topology</span>
        <span className="tabular-nums typography-micro text-muted-foreground">
          {swarm.members.length} agents
        </span>
      </div>

      <div className="space-y-1.5">
        <span className="typography-micro text-muted-foreground">Coordinator</span>
        <div className="space-y-1.5">
          {coordinators.length > 0 ? coordinators.map(renderNode) : (
            <div className="rounded-lg border border-border px-2.5 py-2 typography-micro text-muted-foreground">
              No coordinator
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-center">
        <svg width="24" height="18" viewBox="0 0 24 18" aria-hidden="true" className="text-muted-foreground">
          <path d="M12 0V15M12 15L7 10M12 15L17 10" stroke="currentColor" strokeWidth="1.5" fill="none" />
        </svg>
      </div>

      <div className="space-y-1.5">
        <span className="typography-micro text-muted-foreground">Workers</span>
        <div className="space-y-1.5">
          {workers.length > 0 ? workers.map(renderNode) : (
            <div className="rounded-lg border border-border px-2.5 py-2 typography-micro text-muted-foreground">
              No workers assigned
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-center">
        <svg width="24" height="18" viewBox="0 0 24 18" aria-hidden="true" className="text-muted-foreground">
          <path d="M12 0V15M12 15L7 10M12 15L17 10" stroke="currentColor" strokeWidth="1.5" fill="none" />
        </svg>
      </div>

      <div className="space-y-1.5">
        <span className="typography-micro text-muted-foreground">Verifier</span>
        <div className="space-y-1.5">
          {verifiers.length > 0 ? verifiers.map(renderNode) : (
            <div className="rounded-lg border border-border px-2.5 py-2 typography-micro text-muted-foreground">
              Pending verifier
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
