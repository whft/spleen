import React from 'react';
import { IdeIcon } from './IdeIcon';
import { ProviderIcon } from '@/components/icons/spleen';
import { cn } from '@/lib/utils';
import { useConfigStore } from '@/stores/useConfigStore';
import { updateOrchestratorConfig, useHostedPlatformStore } from '@/hooks/useHostedPlatform';
import { buildUnifiedModelCatalog } from '@/lib/ide/modelCatalog';

interface OrchestratorModelBarProps {
  compact?: boolean;
}

export const OrchestratorTriggerBadge: React.FC = () => {
  const enabled = useHostedPlatformStore((s) => s.orchestratorConfig.enabled);
  if (!enabled) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-[var(--interactive-selection)] px-1.5 py-px text-[10px] font-medium text-primary shrink-0">
      <IdeIcon name="cpu" size={10} />
      <span>Orch</span>
    </span>
  );
};

export const OrchestratorModelBar: React.FC<OrchestratorModelBarProps> = ({ compact = false }) => {
  const config = useHostedPlatformStore((s) => s.orchestratorConfig);
  const groups = useHostedPlatformStore((s) => s.groups);
  const providers = useConfigStore((s) => s.providers);

  const models = React.useMemo(
    () => buildUnifiedModelCatalog(providers, groups).filter((m) => !m.isMedia),
    [providers, groups],
  );

  const plannerEntry = models.find((m) => m.id === config.plannerModelId) ?? models[0] ?? null;
  const executorEntry = models.find((m) => m.id === config.executorModelId) ?? models[0] ?? null;

  return (
    <div
      data-testid="orchestrator-model-bar"
      className={cn(
        'border-b border-border bg-[var(--surface-background)]',
        compact ? 'px-2.5 py-2 space-y-2' : 'px-4 py-3 space-y-2.5',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <IdeIcon name="cpu" size={14} className={config.enabled ? 'text-primary' : 'text-muted-foreground'} />
          <div className="min-w-0">
            <div className="typography-micro font-semibold text-foreground">
              Orchestrator Mode
            </div>
            {!compact ? (
              <div className="typography-micro text-muted-foreground">
                Pair an Orchestrator (Planner) model with any Executor model.
              </div>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={config.enabled}
          aria-label="Toggle Orchestrator Mode"
          onClick={() => void updateOrchestratorConfig({ enabled: !config.enabled })}
          className={cn(
            'shrink-0 rounded-full border px-2.5 py-0.5 typography-micro font-medium transition-colors',
            config.enabled
              ? 'border-[var(--status-success-border)] bg-[var(--status-success-background)] text-[var(--status-success)]'
              : 'border-border bg-[var(--surface-elevated)] text-muted-foreground hover:text-foreground',
          )}
        >
          {config.enabled ? 'On' : 'Off'}
        </button>
      </div>

      {config.enabled ? (
        <div className={cn('grid gap-2', compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2')}>
          <label className="flex items-center gap-2 rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 py-1.5">
            <span className="shrink-0 typography-micro font-medium text-muted-foreground">Orchestrator</span>
            {plannerEntry ? (
              <ProviderIcon developerId={plannerEntry.providerId} modelName={plannerEntry.displayName} size={14} />
            ) : null}
            <select
              aria-label="Orchestrator Model"
              value={config.plannerModelId}
              onChange={(e) => void updateOrchestratorConfig({ plannerModelId: e.target.value })}
              className="min-w-0 flex-1 truncate bg-transparent typography-micro font-medium text-foreground focus:outline-none"
            >
              {models.length === 0 ? (
                <option value={config.plannerModelId}>{config.plannerModelId}</option>
              ) : (
                models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.providerLabel} · {m.displayName}
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="flex items-center gap-2 rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 py-1.5">
            <span className="shrink-0 typography-micro font-medium text-muted-foreground">Executor</span>
            {executorEntry ? (
              <ProviderIcon developerId={executorEntry.providerId} modelName={executorEntry.displayName} size={14} />
            ) : null}
            <select
              aria-label="Executor Model"
              value={config.executorModelId}
              onChange={(e) => void updateOrchestratorConfig({ executorModelId: e.target.value })}
              className="min-w-0 flex-1 truncate bg-transparent typography-micro font-medium text-foreground focus:outline-none"
            >
              {models.length === 0 ? (
                <option value={config.executorModelId}>{config.executorModelId}</option>
              ) : (
                models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.providerLabel} · {m.displayName}
                  </option>
                ))
              )}
            </select>
          </label>
        </div>
      ) : null}
    </div>
  );
};
