import React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { ProviderIcon, SpleenMark } from '@/components/icons/spleen';
import {
  approveOrchestratorPlan,
  createOrchestratorPlan,
  updateOrchestratorConfig,
  useHostedPlatformStore,
} from '@/hooks/useHostedPlatform';
import { useInstructionsInspectorStore } from '@/hooks/useInstructionsInspector';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';

export const OrchestratorDialog: React.FC = () => {
  const open = useHostedPlatformStore((s) => s.orchestratorOpen);
  const setOpen = useHostedPlatformStore((s) => s.setOrchestratorOpen);
  const groups = useHostedPlatformStore((s) => s.groups);
  const config = useHostedPlatformStore((s) => s.orchestratorConfig);
  const runs = useHostedPlatformStore((s) => s.orchestratorRuns);
  const openInspector = useInstructionsInspectorStore((s) => s.openInspector);
  const directory = useEffectiveDirectory();

  const [goal, setGoal] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const availableModels = React.useMemo(
    () => [
      ...groups.no_account_free,
      ...groups.free_daily_api,
      ...groups.hour_metered_unmetered,
      ...groups.connected_paid,
    ],
    [groups],
  );

  const handleGeneratePlan = async () => {
    if (!goal.trim()) return;
    setSubmitting(true);
    try {
      const created = await createOrchestratorPlan(goal.trim(), directory || undefined);
      if (created) {
        setGoal('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[85vh] w-[min(94vw,44rem)] max-w-none flex-col gap-0 overflow-hidden border-border bg-background p-0">
        <DialogHeader className="border-b border-border px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <SpleenMark size={22} />
              <div>
                <DialogTitle className="text-base font-semibold text-foreground">Planner / Executor Orchestrator</DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Separate planning and execution models with approval-gated task packets and per-role instruction snapshots.
                </DialogDescription>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-foreground">
              <Switch
                checked={config.enabled}
                onCheckedChange={(enabled) => void updateOrchestratorConfig({ enabled })}
              />
              <span>{config.enabled ? 'Orchestrator Active' : 'Direct Mode'}</span>
            </label>
          </div>
        </DialogHeader>

        <ScrollableOverlay className="min-h-0 flex-1 px-5 py-4">
          <div className="flex flex-col gap-5">
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-2 rounded-lg border border-border bg-[var(--surface-elevated)] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">Planner Model</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => {
                      setOpen(false);
                      openInspector({ modelId: config.plannerModelId, role: 'planner', mode: 'preview' });
                    }}
                  >
                    Planner Rules
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <ProviderIcon developerId={config.plannerModelId.split('::')[0] || 'unknown'} size={16} />
                  <select
                    aria-label="Planner model"
                    value={config.plannerModelId}
                    onChange={(e) => void updateOrchestratorConfig({ plannerModelId: e.target.value })}
                    className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground"
                  >
                    {availableModels.map((m) => (
                      <option key={`plan:${m.id}`} value={m.id}>
                        {m.displayName} ({m.gatewayId})
                      </option>
                    ))}
                    {availableModels.length === 0 ? (
                      <option value={config.plannerModelId}>{config.plannerModelId}</option>
                    ) : null}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-2 rounded-lg border border-border bg-[var(--surface-elevated)] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">Executor Model</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => {
                      setOpen(false);
                      openInspector({ modelId: config.executorModelId, role: 'executor', mode: 'preview' });
                    }}
                  >
                    Executor Rules
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <ProviderIcon developerId={config.executorModelId.split('::')[0] || 'unknown'} size={16} />
                  <select
                    aria-label="Executor model"
                    value={config.executorModelId}
                    onChange={(e) => void updateOrchestratorConfig({ executorModelId: e.target.value })}
                    className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground"
                  >
                    {availableModels.map((m) => (
                      <option key={`exec:${m.id}`} value={m.id}>
                        {m.displayName} ({m.gatewayId})
                      </option>
                    ))}
                    {availableModels.length === 0 ? (
                      <option value={config.executorModelId}>{config.executorModelId}</option>
                    ) : null}
                  </select>
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-2.5 rounded-lg border border-border bg-[var(--surface-elevated)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">Create Approval-Gated Plan (`/plan`)</span>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Switch
                    checked={config.requirePlanApproval}
                    onCheckedChange={(requirePlanApproval) => void updateOrchestratorConfig({ requirePlanApproval })}
                  />
                  <span>Require approval before execution</span>
                </label>
              </div>
              <Textarea
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="Describe the engineering goal for the Planner to decompose into bounded Executor packets..."
                rows={3}
                className="text-xs"
              />
              <div className="flex justify-end">
                <Button size="sm" disabled={submitting || !goal.trim()} onClick={() => void handleGeneratePlan()}>
                  {submitting ? 'Generating Plan...' : 'Generate Plan'}
                </Button>
              </div>
            </section>

            <section className="flex flex-col gap-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Recent Orchestrator Plans ({runs.length})
              </div>
              {runs.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
                  No plans yet. Enter a goal above or run `/plan &lt;goal&gt;` from chat.
                </div>
              ) : (
                runs.map((run) => (
                  <div key={run.runId} className="flex flex-col gap-2.5 rounded-lg border border-border bg-[var(--surface-elevated)] p-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-foreground">{run.goal}</div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          Planner: {run.plannerModelId} · Executor: {run.executorModelId}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded bg-background px-2 py-0.5 text-[11px] font-medium text-foreground">
                          {run.status}
                        </span>
                        {run.status === 'awaiting_approval' ? (
                          <Button size="sm" className="h-7 px-2.5 text-xs" onClick={() => void approveOrchestratorPlan(run.runId)}>
                            Approve & Execute
                          </Button>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {run.steps.map((step, idx) => (
                        <div key={step.stepId} className="rounded border border-border bg-background/70 px-2.5 py-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2 font-medium text-foreground">
                            <span>{idx + 1}. {step.title}</span>
                            <span className="text-[11px] text-muted-foreground">{step.status}</span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-muted-foreground">{step.acceptance}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>
        </ScrollableOverlay>
      </DialogContent>
    </Dialog>
  );
};
