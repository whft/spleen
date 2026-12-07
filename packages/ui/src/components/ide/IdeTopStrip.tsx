import React from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SpleenIntelligenceLogo } from '@/components/ui/SpleenIntelligenceLogo';
import { IdeIcon } from './IdeIcon';
import { cn } from '@/lib/utils';
import { useSwarmWorkspaceStore } from '@/hooks/useSwarmWorkspace';
import { useMissionHubStore } from '@/hooks/useMissionHub';
import { useIdeStore } from '@/stores/useIdeStore';

type Props = {
  buttonClassName: string;
};

export const IdeTopStrip: React.FC<Props> = ({ buttonClassName }) => {
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);
  const workspacePaneOpen = useIdeStore((s) => s.workspacePaneOpen);
  const toggleWorkspacePane = useIdeStore((s) => s.toggleWorkspacePane);

  const activeSwarm = useSwarmWorkspaceStore((s) => s.activeSwarm);
  const botStopReason = useMissionHubStore((s) => s.botStopReason);
  const swarmRunning = activeSwarm?.status === 'running';

  return (
    <div className="flex items-center gap-1.5">
      {swarmRunning ? (
        <button
          type="button"
          data-testid="swarm-workspace-trigger"
          onClick={() => setActiveSpace('agents')}
          className={cn(
            buttonClassName,
            'w-auto gap-1.5 rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 text-[11px] text-primary',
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
            'w-auto gap-1 rounded-lg border border-[var(--status-error-border)] bg-[var(--status-error-background)] px-2.5 text-[11px] text-[var(--status-error)]',
          )}
          aria-label="Computer Emergency Stop Active"
        >
          <IdeIcon name="stop" size={13} />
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
              'w-auto gap-1.5 rounded-lg px-2.5 text-[11px]',
              workspacePaneOpen && 'bg-[var(--interactive-selection)] text-foreground',
            )}
            aria-label="Toggle Split Workspace Pane"
          >
            <IdeIcon name="workspace" size={14} active={workspacePaneOpen} />
            <span className="hidden md:inline">Workspace</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Toggle Split Workspace Pane (Ctrl+Shift+E)</TooltipContent>
      </Tooltip>
    </div>
  );
};
