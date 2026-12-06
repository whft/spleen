import React from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { HiveIcon, ProviderIcon } from '@/components/icons/spleen';
import { cn } from '@/lib/utils';
import { useHostedPlatformStore } from '@/hooks/useHostedPlatform';
import { useSwarmWorkspaceStore } from '@/hooks/useSwarmWorkspace';
import { useInstructionsInspectorStore } from '@/hooks/useInstructionsInspector';
import { useMissionHubStore } from '@/hooks/useMissionHub';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';

type Props = {
  buttonClassName: string;
};

export const PlatformHeaderControls: React.FC<Props> = ({ buttonClassName }) => {
  const selectedModelId = useHostedPlatformStore((s) => s.selectedModelId);
  const hourLedger = useHostedPlatformStore((s) => s.hourLedger);
  const orchestratorEnabled = useHostedPlatformStore((s) => s.orchestratorConfig.enabled);
  const setModelPickerOpen = useHostedPlatformStore((s) => s.setModelPickerOpen);
  const setQuotaDrawerOpen = useHostedPlatformStore((s) => s.setQuotaDrawerOpen);
  const setOrchestratorOpen = useHostedPlatformStore((s) => s.setOrchestratorOpen);

  const swarmOpen = useSwarmWorkspaceStore((s) => s.open);
  const toggleSwarmOpen = useSwarmWorkspaceStore((s) => s.toggleOpen);
  const activeSwarm = useSwarmWorkspaceStore((s) => s.activeSwarm);

  const activeLayerCount = useInstructionsInspectorStore((s) => s.activeLayerCount);
  const openInspector = useInstructionsInspectorStore((s) => s.openInspector);
  const missionOpen = useMissionHubStore((s) => s.open);
  const setMissionOpen = useMissionHubStore((s) => s.setOpen);
  const directory = useEffectiveDirectory();

  const developerId = selectedModelId.split('::')[0] || 'unknown';
  const shortModel = (selectedModelId.split('::')[1] || selectedModelId).split('/').pop() || selectedModelId;
  const swarmRunning = activeSwarm?.status === 'running';

  return (
    <div className="flex items-center gap-1">
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="hosted-model-trigger"
            onClick={() => setModelPickerOpen(true)}
            className={cn(buttonClassName, 'w-auto max-w-[11rem] gap-1.5 px-2 text-xs')}
            aria-label="Open Hosted Model Selector"
          >
            <ProviderIcon developerId={developerId} size={14} />
            <span className="truncate font-medium text-foreground">{shortModel}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Hosted Model Selector (/model)</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="quota-hud-trigger"
            onClick={() => setQuotaDrawerOpen(true)}
            className={cn(buttonClassName, 'w-auto gap-1 px-2 text-[11px] font-mono tabular-nums')}
            aria-label="Open Multi-Clock Quota Drawer"
          >
            <span className="text-muted-foreground">
              {hourLedger ? `${hourLedger.dailyRemainingHours.toFixed(1)}h` : 'Quota'}
            </span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Usage, Quota Clocks & Free Failover</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="agents-rules-trigger"
            onClick={() =>
              openInspector({
                workspaceDir: directory || undefined,
                modelId: selectedModelId,
                providerId: developerId,
                mode: 'edit',
              })
            }
            className={cn(buttonClassName, 'w-auto gap-1 px-2 text-[11px] tabular-nums')}
            aria-label="Open AGENTS.md Instruction Inspector"
          >
            <span className="text-muted-foreground">AGENTS.md · {activeLayerCount}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">4-Layer AGENTS.md Rules Inspector (/agents)</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="orchestrator-trigger"
            onClick={() => setOrchestratorOpen(true)}
            className={cn(
              buttonClassName,
              'w-auto gap-1 px-2 text-[11px]',
              orchestratorEnabled && 'oc-selected text-interactive-selection-foreground',
            )}
            aria-label="Open Planner / Executor Orchestrator"
          >
            <span>Plan</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Planner / Executor Orchestrator (/plan)</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="swarm-workspace-trigger"
            aria-pressed={swarmOpen}
            onClick={toggleSwarmOpen}
            className={cn(
              buttonClassName,
              'relative w-auto gap-1.5 px-2 text-xs',
              swarmOpen && 'oc-selected text-interactive-selection-foreground',
            )}
            aria-label="Toggle Swarm Workspace"
          >
            <HiveIcon size={15} />
            <span className="hidden sm:inline">Swarm</span>
            {swarmRunning ? (
              <span className="size-1.5 rounded-full bg-[var(--status-success)]" />
            ) : null}
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Swarm Workspace &amp; Hexagon Hive (Alt+S)</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="mission-hub-trigger"
            aria-pressed={missionOpen}
            onClick={() => setMissionOpen(!missionOpen)}
            className={cn(
              buttonClassName,
              'w-auto gap-1 px-2 text-xs',
              missionOpen && 'oc-selected text-interactive-selection-foreground',
            )}
            aria-label="Toggle Mission Hub"
          >
            <span className="hidden sm:inline">Mission</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Mission Control, Deep Research &amp; Bot Desktop (/mission)</TooltipContent>
      </Tooltip>
    </div>
  );
};
