import React from 'react';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { IdeIcon } from './IdeIcon';
import { cn } from '@/lib/utils';
import type { ResearchPlanStep } from './deepResearchPlan';

interface DeepResearchPlanCardProps {
  query: string;
  title: string;
  steps: readonly ResearchPlanStep[];
  elapsedSeconds: number;
  running: boolean;
  onStepsChange: (steps: ResearchPlanStep[]) => void;
  onStart: () => void;
  onCancel: () => void;
}

export const DeepResearchPlanCard: React.FC<DeepResearchPlanCardProps> = ({
  query,
  title,
  steps,
  elapsedSeconds,
  running,
  onStepsChange,
  onStart,
  onCancel,
}) => {
  const [editing, setEditing] = React.useState(false);

  const updateStepText = (id: string, text: string) => {
    onStepsChange(steps.map((step) => (step.id === id ? { ...step, text } : step)));
  };

  const addStep = () => {
    onStepsChange([
      ...steps,
      { id: `step-${Date.now()}`, text: 'Verify additional edge cases and primary references.', status: 'planned' },
    ]);
  };

  const removeStep = (id: string) => {
    if (steps.length <= 1) return;
    onStepsChange(steps.filter((step) => step.id !== id));
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <div className="flex justify-end">
        <div
          className="inline-flex max-w-full items-center gap-2.5 rounded-full border border-[#9a4d22]/55 bg-[#6b3416] px-4 py-2 text-[#fde6d2] shadow-sm dark:bg-[#5c2c12]"
          data-testid="deep-research-query-pill"
        >
          <IdeIcon name="research" size={16} className="text-[#7dd3fc]" />
          <span className="typography-ui-label text-[#f6c8a8]">Deep research</span>
          <span className="truncate typography-ui-label font-medium text-[#fff4eb]">{query}</span>
        </div>
      </div>

      <div className="typography-ui-label text-muted-foreground tabular-nums">
        Worked for {elapsedSeconds}s
      </div>

      <div
        data-testid="deep-research-plan-card"
        className="spleen-surface-card rounded-2xl border border-border bg-[var(--surface-elevated)] p-5 space-y-4"
      >
        <h2 className="typography-ui-header font-semibold text-foreground">{title}</h2>

        <div className="space-y-3">
          {steps.map((step) => (
            <div key={step.id} className="flex items-start gap-3">
              <div className="mt-0.5 shrink-0">
                {step.status === 'done' ? (
                  <IdeIcon name="check-circle" size={16} className="text-[var(--status-success)]" />
                ) : step.status === 'running' ? (
                  <Spinner className="size-4 text-primary" />
                ) : (
                  <IdeIcon name="circle-dashed" size={16} className="text-muted-foreground/75" />
                )}
              </div>
              {editing ? (
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <Input
                    value={step.text}
                    onChange={(e) => updateStepText(step.id, e.target.value)}
                    className="h-8 flex-1 rounded-lg bg-[var(--surface-background)] typography-ui-label"
                  />
                  {steps.length > 1 ? (
                    <button
                      type="button"
                      aria-label="Remove step"
                      onClick={() => removeStep(step.id)}
                      className="rounded-md p-1.5 text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground"
                    >
                      <IdeIcon name="trash" size={13} />
                    </button>
                  ) : null}
                </div>
              ) : (
                <p
                  className={cn(
                    'flex-1 typography-ui-label leading-relaxed',
                    step.status === 'done' ? 'text-muted-foreground' : 'text-foreground/90',
                  )}
                >
                  {step.text}
                </p>
              )}
            </div>
          ))}
          {editing ? (
            <button
              type="button"
              onClick={addStep}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 typography-micro text-primary hover:bg-[var(--surface-subtle)]"
            >
              <IdeIcon name="plus" size={13} />
              <span>Add step</span>
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button
            type="button"
            disabled={running}
            onClick={() => setEditing((v) => !v)}
            className="rounded-full border border-border bg-[var(--surface-background)] px-4 py-1.5 typography-ui-label font-medium text-foreground transition-colors hover:bg-[var(--surface-subtle)] disabled:opacity-40"
          >
            {editing ? 'Done' : 'Edit'}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-full border border-border bg-[var(--surface-background)] px-4 py-1.5 typography-ui-label font-medium text-foreground transition-colors hover:bg-[var(--surface-subtle)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => {
                setEditing(false);
                onStart();
              }}
              className="rounded-full bg-foreground px-5 py-1.5 typography-ui-label font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {running ? 'Running…' : 'Start'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
