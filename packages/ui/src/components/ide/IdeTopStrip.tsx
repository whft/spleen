import React from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ProviderIcon } from '@/components/icons/spleen';
import { SpleenIntelligenceLogo } from '@/components/ui/SpleenIntelligenceLogo';
import { Icon } from '@/components/icon/Icon';
import { cn } from '@/lib/utils';
import { useHostedPlatformStore } from '@/hooks/useHostedPlatform';
import { useSwarmWorkspaceStore } from '@/hooks/useSwarmWorkspace';
import { useMissionHubStore } from '@/hooks/useMissionHub';
import { useIdeStore, type IdeSpaceId } from '@/stores/useIdeStore';

const SPACE_LABELS = {
  home: 'Home',
  conversations: 'Conversations',
  projects: 'Projects',
  agents: 'Agent Studio',
  plans: 'Plans & Automations',
  computer: 'Computer',
  research: 'Research',
  instructions: 'Instructions Studio',
  integrations: 'Plugins & Providers',
  settings: 'Settings',
} as const satisfies Record<IdeSpaceId, string>;

type Props = {
  buttonClassName: string;
};

export const IdeTopStrip: React.FC<Props> = ({ buttonClassName }) => {
  const activeSpace = useIdeStore((s) => s.activeSpace);
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);
  const setModelBrowserOpen = useIdeStore((s) => s.setModelBrowserOpen);
  const workspacePaneOpen = useIdeStore((s) => s.workspacePaneOpen);
  const toggleWorkspacePane = useIdeStore((s) => s.toggleWorkspacePane);

  const selectedModelId = useHostedPlatformStore((s) => s.selectedModelId);
  const strictZeroSpend = useHostedPlatformStore((s) => s.routing.strictZeroSpend);
  const hourLedger = useHostedPlatformStore((s) => s.hourLedger);
  const setQuotaDrawerOpen = useHostedPlatformStore((s) => s.setQuotaDrawerOpen);

  const activeSwarm = useSwarmWorkspaceStore((s) => s.activeSwarm);
  const botStopReason = useMissionHubStore((s) => s.botStopReason);

  const developerId = selectedModelId.split('::')[0] || 'unknown';
  const shortModel = (selectedModelId.split('::')[1] || selectedModelId).split('/').pop() || selectedModelId;
  const swarmRunning = activeSwarm?.status === 'running';

  return (
    <div className="flex items-center gap-1.5">
      {activeSpace !== 'conversations' ? (
        <span className="hidden sm:inline-flex items-center rounded-md border border-border bg-[var(--surface-elevated)] px-2 py-0.5 typography-micro font-medium text-foreground">
          {SPACE_LABELS[activeSpace]}
        </span>
      ) : null}

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="hosted-model-trigger"
            onClick={() => setModelBrowserOpen(true)}
            className={cn(
              buttonClassName,
              'w-auto max-w-[13rem] gap-1.5 border border-border bg-[var(--surface-elevated)] px-2.5 text-xs hover:bg-[var(--surface-subtle)]',
            )}
            aria-label="Open Model & Provider Browser"
          >
            <ProviderIcon developerId={developerId} size={14} />
            <span className="truncate font-medium text-foreground">{shortModel}</span>
            {strictZeroSpend ? (
              <span className="rounded bg-[var(--status-success-background)] px-1 py-px text-[10px] font-medium text-[var(--status-success)]">
                $0
              </span>
            ) : null}
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Model & Provider Browser (Ctrl+Shift+M)</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="quota-hud-trigger"
            onClick={() => setQuotaDrawerOpen(true)}
            className={cn(buttonClassName, 'w-auto gap-1 px-2 text-[11px] font-mono tabular-nums')}
            aria-label="Open Quota & Usage Clocks"
          >
            <span className="text-muted-foreground">
              {hourLedger ? `${hourLedger.dailyRemainingHours.toFixed(1)}h` : 'Quota'}
            </span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Usage, Quota Clocks & Failover</TooltipContent>
      </Tooltip>

      {swarmRunning ? (
        <button
          type="button"
          data-testid="swarm-workspace-trigger"
          onClick={() => setActiveSpace('agents')}
          className={cn(
            buttonClassName,
            'w-auto gap-1.5 border border-border bg-[var(--surface-elevated)] px-2 text-[11px] text-primary',
          )}
          aria-label="Open Active Swarm in Agent Studio"
        >
          <SpleenIntelligenceLogo size={14} variant="auto" active state="thinking" />
          <span>Swarm</span>
        </button>
      ) : null}

      {botStopReason ? (
        <button
          type="button"
          onClick={() => setActiveSpace('computer')}
          className={cn(
            buttonClassName,
            'w-auto gap-1 border border-[var(--status-error-border)] bg-[var(--status-error-background)] px-2 text-[11px] text-[var(--status-error)]',
          )}
          aria-label="Computer Emergency Stop Active"
        >
          <Icon name="stop" className="size-3" />
          <span>Stopped</span>
        </button>
      ) : null}

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="ide-split-pane-toggle"
            aria-pressed={workspacePaneOpen}
            onClick={toggleWorkspacePane}
            className={cn(
              buttonClassName,
              'w-auto gap-1.5 px-2 text-[11px]',
              workspacePaneOpen && 'bg-[var(--interactive-selection)] text-foreground',
            )}
            aria-label="Toggle Split Workspace Pane"
          >
            <Icon name="layout-right" className="size-3.5" />
            <span className="hidden md:inline">Workspace</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Toggle Split Workspace Pane (Ctrl+Shift+E)</TooltipContent>
      </Tooltip>
    </div>
  );
};
