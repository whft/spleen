import React from 'react';
import { Input } from '@/components/ui/input';
import { IdeIcon } from './IdeIcon';
import { SpleenIntelligenceLogo } from '@/components/ui/SpleenIntelligenceLogo';
import { toast } from '@/components/ui';
import { cn } from '@/lib/utils';
import { useIdeStore, type PlansTabId } from '@/stores/useIdeStore';
import { useIdeSpaceMount } from '@/hooks/useIdeSpaceMount';
import {
  approveOrchestratorPlan,
  createOrchestratorPlan,
  refreshHostedPlatform,
  useHostedPlatformStore,
} from '@/hooks/useHostedPlatform';
import { useMissionHubStore } from '@/hooks/useMissionHub';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { ScheduledTasksView } from '@/components/session/ScheduledTasksDialog';
import { GoalElapsedTimer } from '@/components/chat/GoalElapsedTimer';

const TABS: ReadonlyArray<{ id: PlansTabId; label: string }> = [
  { id: 'plans', label: 'Visual Plans' },
  { id: 'workflows', label: 'Workflows & Inbox' },
  { id: 'automations', label: 'Schedules & Runs' },
];

export const PlansAutomationsSpace: React.FC = () => {
  const activeTab = useIdeStore((s) => s.plansTab);
  const setActiveTab = useIdeStore((s) => s.setPlansTab);
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);
  const directory = useEffectiveDirectory();

  const orchestratorRuns = useHostedPlatformStore((s) => s.orchestratorRuns);
  const runs = useMissionHubStore((s) => s.runs);
  const inbox = useMissionHubStore((s) => s.inbox);
  const artifacts = useMissionHubStore((s) => s.artifacts);
  const refreshAll = useMissionHubStore((s) => s.refreshAll);
  const startWorkflow = useMissionHubStore((s) => s.startWorkflow);
  const advanceWorkflow = useMissionHubStore((s) => s.advanceWorkflow);
  const stopWorkflow = useMissionHubStore((s) => s.stopWorkflow);
  const resolveInbox = useMissionHubStore((s) => s.resolveInbox);

  const [goalInput, setGoalInput] = React.useState('');
  const [creating, setCreating] = React.useState(false);
  const runStartTimesRef = React.useRef<Map<string, number>>(new Map());

  useIdeSpaceMount(() => {
    void refreshHostedPlatform();
    void refreshAll();
  });

  const handleCreatePlan = async () => {
    const goal = goalInput.trim();
    if (!goal || creating) return;
    setCreating(true);
    try {
      await createOrchestratorPlan(goal, directory || undefined);
      setGoalInput('');
      setActiveTab('plans');
      toast.success('Execution plan created');
    } catch {
      toast.error('Unable to create plan — verify runtime connection');
    } finally {
      setCreating(false);
    }
  };

  const handleStartWorkflow = async () => {
    const title = goalInput.trim();
    if (!title || creating) return;
    setCreating(true);
    try {
      await startWorkflow(title);
      setGoalInput('');
      setActiveTab('workflows');
      toast.success('Workflow started');
    } catch {
      toast.error('Unable to start workflow — verify runtime connection');
    } finally {
      setCreating(false);
    }
  };

  const pendingInboxCount = inbox.filter((i) => i.status === 'pending').length;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--surface-background)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[var(--surface-muted)] px-4 py-2.5">
        <div className="flex flex-1 flex-wrap items-center gap-2 min-w-0">
          <SpleenIntelligenceLogo size={16} variant="auto" active={creating} state={creating ? 'thinking' : 'idle'} />
          <Input
            value={goalInput}
            onChange={(e) => setGoalInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleCreatePlan();
              }
            }}
            placeholder="Describe a goal or loop in plain language to generate steps…"
            className="h-8 min-w-[240px] flex-1 max-w-lg rounded-lg bg-[var(--surface-elevated)] typography-ui-label"
          />
          <button
            type="button"
            disabled={!goalInput.trim() || creating}
            onClick={() => void handleCreatePlan()}
            className="rounded-lg bg-primary px-3 py-1.5 typography-micro font-medium text-primary-foreground hover:opacity-90 disabled:opacity-40"
          >
            Create Plan
          </button>
          <button
            type="button"
            disabled={!goalInput.trim() || creating}
            onClick={() => void handleStartWorkflow()}
            className="rounded-lg border border-border bg-[var(--surface-elevated)] px-3 py-1.5 typography-micro font-medium text-foreground hover:bg-[var(--surface-subtle)] disabled:opacity-40"
          >
            Start Workflow
          </button>
        </div>

        <div className="flex items-center gap-1" role="tablist" aria-label="Plans and Automations Tabs">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 typography-micro font-medium transition-colors',
                activeTab === tab.id
                  ? 'bg-[var(--interactive-selection)] text-foreground'
                  : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
              )}
            >
              <span>{tab.label}</span>
              {tab.id === 'workflows' && pendingInboxCount > 0 ? (
                <span className="tabular-nums rounded-md bg-[var(--surface-subtle)] px-1.5 text-[10px] text-primary">
                  {pendingInboxCount}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {activeTab === 'plans' ? (
          <div className="mx-auto max-w-4xl space-y-4 p-6">
            {orchestratorRuns.length === 0 ? (
              <div className="rounded-2xl border border-border bg-[var(--surface-elevated)] p-6 text-center typography-meta text-muted-foreground">
                No plans generated yet. Enter a goal above or run <code className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-foreground">/plan</code> in chat to create a step-by-step execution plan.
              </div>
            ) : (
              orchestratorRuns.map((run) => (
                <div key={run.runId} className="spleen-surface-card rounded-xl border border-border bg-[var(--surface-elevated)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-1">
                      <h3 className="typography-ui-label font-semibold text-foreground">{run.goal}</h3>
                      <div className="flex flex-wrap items-center gap-1.5 typography-micro text-muted-foreground">
                        <span className="rounded-md bg-[var(--surface-background)] px-1.5 py-0.5 text-foreground">{run.status}</span>
                        <span>{run.plannerModelId.split('/').pop()}</span>
                      </div>
                    </div>
                    {run.status === 'pending_approval' || run.status === 'draft' ? (
                      <button
                        type="button"
                        onClick={() => void approveOrchestratorPlan(run.runId)}
                        className="rounded-lg bg-primary px-3 py-1.5 typography-micro font-medium text-primary-foreground hover:opacity-90"
                      >
                        Approve &amp; Execute
                      </button>
                    ) : null}
                  </div>
                  <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-[var(--surface-background)]">
                    {run.steps.map((step, index) => (
                      <div key={step.stepId} className="flex items-start gap-3 px-3.5 py-2.5">
                        <span className="tabular-nums mt-0.5 rounded-md bg-[var(--surface-elevated)] px-1.5 py-px font-mono text-[10px] text-muted-foreground">
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="typography-ui-label font-medium text-foreground">{step.title}</span>
                            <span className="typography-micro text-muted-foreground">{step.status}</span>
                          </div>
                          <p className="typography-micro text-muted-foreground">{step.packet}</p>
                          {step.result ? (
                            <p className="typography-micro text-[var(--status-success)]">{step.result}</p>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}

        {activeTab === 'workflows' ? (
          <div className="mx-auto max-w-4xl space-y-5 p-6">
            {inbox.length > 0 ? (
              <div className="space-y-2">
                <h2 className="typography-ui-label font-semibold text-foreground">Approval Inbox</h2>
                <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-[var(--surface-elevated)]">
                  {inbox.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="typography-ui-label font-medium text-foreground">{item.title}</div>
                        <div className="typography-micro text-muted-foreground">{item.details}</div>
                      </div>
                      {item.status === 'pending' ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void resolveInbox(item.id, 'approve')}
                            className="rounded-xl bg-[var(--status-success)] px-3 py-1 typography-micro font-medium text-[var(--status-success-foreground)]"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void resolveInbox(item.id, 'reject')}
                            className="rounded-xl border border-border bg-[var(--surface-background)] px-3 py-1 typography-micro text-foreground"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="typography-micro text-muted-foreground">{item.status}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="space-y-2">
              <h2 className="typography-ui-label font-semibold text-foreground">Workflow Runs</h2>
              {runs.length === 0 ? (
                <div className="rounded-2xl border border-border bg-[var(--surface-elevated)] p-6 text-center typography-meta text-muted-foreground">
                  No active workflow runs.
                </div>
              ) : (
                <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-[var(--surface-elevated)]">
                  {runs.map((run) => {
                    const isDone = run.status === 'completed' || run.status === 'done' || run.currentStage === 'done';
                    const isStopped = run.status === 'stopped' || run.status === 'cancelled';
                    const timerStatus = isDone ? 'complete' : isStopped ? 'paused' : 'active';
                    let startedAt = run.createdAt ?? runStartTimesRef.current.get(run.id);
                    if (!startedAt) {
                      startedAt = Date.now();
                      runStartTimesRef.current.set(run.id, startedAt);
                    }
                    return (
                      <div key={run.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="typography-ui-label font-medium text-foreground">{run.title}</span>
                            <GoalElapsedTimer createdAt={startedAt} updatedAt={run.updatedAt} status={timerStatus} compact />
                          </div>
                          <div className="flex flex-wrap items-center gap-2 tabular-nums typography-micro text-muted-foreground">
                            <span className="rounded-md bg-[var(--surface-background)] px-1.5 py-0.5 text-foreground">{run.currentStage}</span>
                            <span>{run.status}</span>
                            <span>{run.stepsUsed}/{run.maxSteps} steps</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void advanceWorkflow(run.id)}
                            className="inline-flex items-center gap-1 rounded-xl border border-border bg-[var(--surface-background)] px-2.5 py-1 typography-micro text-foreground hover:bg-[var(--surface-subtle)]"
                          >
                            <IdeIcon name="play" size={12} />
                            <span>Advance</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void stopWorkflow(run.id)}
                            className="inline-flex items-center gap-1 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-background)] px-2.5 py-1 typography-micro text-[var(--status-error)]"
                          >
                            <IdeIcon name="stop" size={12} />
                            <span>Stop</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {artifacts.length > 0 ? (
              <div className="space-y-2">
                <h2 className="typography-ui-label font-semibold text-foreground">Run Artifacts</h2>
                <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-[var(--surface-elevated)]">
                  {artifacts.map((art) => (
                    <div key={art.id} className="flex items-center justify-between px-4 py-2.5 typography-micro">
                      <span className="text-foreground">{art.title}</span>
                      <span className="text-muted-foreground">{art.stage} · {art.kind}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'automations' ? (
          <div className="h-full">
            <ScheduledTasksView layout="page" onLeave={() => setActiveSpace('conversations')} />
          </div>
        ) : null}
      </div>
    </div>
  );
};
