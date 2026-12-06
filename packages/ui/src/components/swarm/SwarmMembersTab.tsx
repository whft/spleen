import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ProviderIcon, SwarmBeeIcon } from '@/components/icons/spleen';
import { cn } from '@/lib/utils';
import {
  resolveSwarmApproval,
  steerSwarmWorker,
  switchSwarmMemberModel,
  transitionSwarmMember,
  useSwarmWorkspaceStore,
  type SwarmMemberRecord,
  type SwarmSnapshot,
} from '@/hooks/useSwarmWorkspace';
import { useHostedPlatformStore } from '@/hooks/useHostedPlatform';
import { useInstructionsInspectorStore } from '@/hooks/useInstructionsInspector';

type Props = {
  swarm: SwarmSnapshot;
};

const GROUP_BUCKETS = [
  { id: 'coordinator', label: 'Coordinator', match: (m: SwarmMemberRecord) => m.role === 'coordinator' },
  { id: 'active', label: 'Active', match: (m: SwarmMemberRecord) => m.role !== 'coordinator' && m.status === 'active' },
  { id: 'standing_by', label: 'Standing By', match: (m: SwarmMemberRecord) => m.role !== 'coordinator' && m.status === 'standing_by' },
  { id: 'verifying', label: 'Verifying', match: (m: SwarmMemberRecord) => m.role !== 'coordinator' && m.status === 'verifying' },
  { id: 'paused', label: 'Paused', match: (m: SwarmMemberRecord) => m.role !== 'coordinator' && m.status === 'paused' },
  { id: 'terminal', label: 'Verified / Retired / Failed', match: (m: SwarmMemberRecord) => m.role !== 'coordinator' && (m.status === 'verified' || m.status === 'retired' || m.status === 'killed' || m.status === 'failed') },
] as const;

export const SwarmMembersTab: React.FC<Props> = ({ swarm }) => {
  const selectedMemberId = useSwarmWorkspaceStore((s) => s.selectedMemberId);
  const focusedApprovalId = useSwarmWorkspaceStore((s) => s.focusedApprovalId);
  const setFocusedApprovalId = useSwarmWorkspaceStore((s) => s.setFocusedApprovalId);
  const openInspector = useInstructionsInspectorStore((s) => s.openInspector);
  const groups = useHostedPlatformStore((s) => s.groups);
  const [steerDrafts, setSteerDrafts] = React.useState<Record<string, string>>({});

  const selectableModels = React.useMemo(
    () => [
      ...groups.no_account_free,
      ...groups.free_daily_api,
      ...groups.hour_metered_unmetered,
    ],
    [groups],
  );

  const sendSteer = async (memberId: string) => {
    const text = (steerDrafts[memberId] || '').trim();
    if (!text) return;
    await steerSwarmWorker(swarm.swarmId, memberId, text);
    setSteerDrafts((prev) => ({ ...prev, [memberId]: '' }));
  };

  return (
    <div className="flex flex-col gap-4">
      {swarm.openApprovals.length > 0 ? (
        <section className="flex flex-col gap-2 rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-background)] p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--status-warning)]">
            <span>Pending Tool Approvals ({swarm.openApprovals.length})</span>
            <span className="font-mono text-[10px]">Alt+J focus · Ctrl+K approve focused</span>
          </div>
          {swarm.openApprovals.map((approval) => {
            const focused = focusedApprovalId === approval.approvalId;
            return (
              <div
                key={approval.approvalId}
                onClick={() => setFocusedApprovalId(approval.approvalId)}
                className={cn(
                  'flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background px-3 py-2 text-xs',
                  focused ? 'border-[var(--primary-base)] ring-1 ring-[var(--primary-base)]' : 'border-border',
                )}
              >
                <div className="min-w-0">
                  <div className="font-medium text-foreground">
                    @{approval.memberHandle} · {approval.operation}
                  </div>
                  <div className="text-[11px] text-muted-foreground">{approval.summary}</div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    size="sm"
                    className="h-7 px-2.5 text-xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      void resolveSwarmApproval(swarm.swarmId, approval.approvalId, true);
                    }}
                  >
                    Approve{focused ? ' (Ctrl+K)' : ''}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      void resolveSwarmApproval(swarm.swarmId, approval.approvalId, false);
                    }}
                  >
                    Deny
                  </Button>
                </div>
              </div>
            );
          })}
        </section>
      ) : null}

      {GROUP_BUCKETS.map((bucket) => {
        const members = swarm.members.filter(bucket.match);
        if (members.length === 0) return null;
        return (
          <section key={bucket.id} className="flex flex-col gap-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {bucket.label} ({members.length})
            </div>
            <div className="flex flex-col gap-2">
              {members.map((member) => {
                const isSelected = selectedMemberId === member.memberId;
                const isTerminal = member.status === 'retired' || member.status === 'killed';
                const canSwitchModel = member.role !== 'monitor' && !isTerminal && (member.status === 'standing_by' || member.status === 'paused' || member.status === 'active');

                return (
                  <div
                    key={member.memberId}
                    className={cn(
                      'flex flex-col gap-2.5 rounded-lg border bg-[var(--surface-elevated)] p-3 text-xs',
                      isSelected ? 'border-[var(--primary-base)]' : 'border-border',
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <SwarmBeeIcon state={member.status} size={20} />
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-foreground">@{member.handle}</span>
                            <span className="rounded bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              {member.role}
                            </span>
                            <span className="rounded bg-background px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                              {member.status}
                            </span>
                            {member.modelId ? (
                              <span className="inline-flex items-center gap-1 rounded bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                <ProviderIcon developerId={member.developerId} size={14} />
                                {member.modelId}
                              </span>
                            ) : (
                              <span className="rounded bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                Zero-token deterministic
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-[11px] text-muted-foreground">{member.objective}</div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-6 px-2 text-[11px]"
                          onClick={() =>
                            openInspector({
                              workspaceDir: swarm.directory,
                              modelId: member.modelId || undefined,
                              providerId: member.modelId ? member.modelId.split('::')[0] : undefined,
                              role: member.role,
                              mode: 'preview',
                            })
                          }
                        >
                          Rules · {member.instructionLayerCount}
                        </Button>
                        {!isTerminal && member.status !== 'paused' && member.role !== 'monitor' ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-[11px]"
                            onClick={() => void transitionSwarmMember(swarm.swarmId, member.memberId, 'paused')}
                          >
                            Pause
                          </Button>
                        ) : null}
                        {member.status === 'paused' ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-[11px]"
                            onClick={() => void transitionSwarmMember(swarm.swarmId, member.memberId, 'active')}
                          >
                            Resume
                          </Button>
                        ) : null}
                        {!isTerminal && member.role !== 'coordinator' ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-[11px] text-[var(--status-error)]"
                            onClick={() => void transitionSwarmMember(swarm.swarmId, member.memberId, 'retired')}
                          >
                            Retire
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    {member.ownedPaths.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1 text-[11px]">
                        <span className="text-muted-foreground">Owned:</span>
                        {member.ownedPaths.map((p) => (
                          <span key={p} className="rounded bg-background px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                            {p}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <div className="text-[11px] text-muted-foreground">
                      Activity: <span className="text-foreground">{member.latestActivity}</span>
                    </div>

                    {canSwitchModel && selectableModels.length > 0 ? (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-muted-foreground">Model:</span>
                        <select
                          aria-label={`Switch model for ${member.handle}`}
                          value={member.modelId || ''}
                          onChange={(e) => {
                            if (e.target.value) {
                              void switchSwarmMemberModel(swarm.swarmId, member.memberId, e.target.value);
                            }
                          }}
                          className="h-7 flex-1 rounded border border-border bg-background px-2 text-[11px] text-foreground"
                        >
                          {member.modelId ? <option value={member.modelId}>{member.modelId}</option> : null}
                          {selectableModels
                            .filter((m) => m.id !== member.modelId)
                            .map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.displayName} ({m.gatewayId})
                              </option>
                            ))}
                        </select>
                      </div>
                    ) : null}

                    {!isTerminal && member.role !== 'monitor' ? (
                      <div className="flex items-center gap-1.5">
                        <Input
                          value={steerDrafts[member.memberId] || ''}
                          onChange={(e) =>
                            setSteerDrafts((prev) => ({ ...prev, [member.memberId]: e.target.value }))
                          }
                          placeholder={`Private steering to @${member.handle}...`}
                          className="h-7 flex-1 text-xs"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2.5 text-[11px]"
                          disabled={!(steerDrafts[member.memberId] || '').trim()}
                          onClick={() => void sendSteer(member.memberId)}
                        >
                          Steer
                        </Button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
};
