import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Icon } from '@/components/icon/Icon';
import { IdeIcon } from '@/components/ide/IdeIcon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useIdeStore, type IdeSpaceId } from '@/stores/useIdeStore';
import { useUIStore } from '@/stores/useUIStore';

const getSpaceHeaderTitle = (space: IdeSpaceId): string => {
  switch (space) {
    case 'home': return 'Home';
    case 'conversations': return 'Conversations';
    case 'projects': return 'Projects';
    case 'agents': return 'Agent Studio';
    case 'plans': return 'Automations';
    case 'research': return 'Deep Research';
    case 'bot': return 'Spleen Bot';
    case 'computer': return 'Spleen Bot · Computer';
    case 'integrations': return 'Plugins';
    case 'instructions': return 'Instructions';
    case 'settings': return 'Settings';
    default: return 'Spleen';
  }
};

export const HeaderHistoryNav: React.FC<{ buttonClassName: string }> = ({ buttonClassName }) => {
  const canGoBack = useIdeStore((s) => s.historyIndex > 0);
  const canGoForward = useIdeStore((s) => s.historyIndex < s.history.length - 1);
  const goBack = useIdeStore((s) => s.goBack);
  const goForward = useIdeStore((s) => s.goForward);

  return (
    <div className="app-region-no-drag me-2 flex shrink-0 items-center gap-0.5">
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={goBack}
            disabled={!canGoBack}
            aria-label="Back"
            className={buttonClassName}
          >
            <ArrowLeft className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Back</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={goForward}
            disabled={!canGoForward}
            aria-label="Forward"
            className={buttonClassName}
          >
            <ArrowRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">Forward</TooltipContent>
      </Tooltip>
    </div>
  );
};

export const HeaderSpaceLabel: React.FC = () => {
  const activeSpace = useIdeStore((s) => s.activeSpace);
  return (
    <div className="me-3 flex min-w-0 items-center px-1 text-start">
      <span className="truncate text-[0.8125rem] font-medium leading-tight text-foreground max-w-full">
        {getSpaceHeaderTitle(activeSpace)}
      </span>
    </div>
  );
};

const HeaderCommandSearchButton: React.FC = () => {
  const setCommandPaletteOpen = useUIStore((s) => s.setCommandPaletteOpen);
  return (
    <button
      type="button"
      onClick={() => setCommandPaletteOpen(true)}
      aria-label="Search commands and conversations (Ctrl+K)"
      className="app-region-no-drag hidden sm:inline-flex h-7 items-center gap-2 rounded-lg border border-border/80 bg-[var(--surface-background)] px-2.5 text-[12px] text-muted-foreground transition-colors hover:border-[var(--interactive-border-hover)] hover:text-foreground"
    >
      <IdeIcon name="search" size={13} />
      <span>Search</span>
      <kbd className="rounded bg-[var(--surface-subtle)] px-1 py-px font-mono text-[10px] text-muted-foreground">
        Ctrl K
      </kbd>
    </button>
  );
};

interface HeaderRightActionsProps {
  isVSCode: boolean;
  hasSurfaceHeader: boolean;
  showMiniChat: boolean;
  isNewSessionDraftOpen: boolean;
  onOpenMiniChat: () => void;
  newMiniChatLabel: string;
  openMiniChatLabel: string;
  newMiniChatAria: string;
  openMiniChatAria: string;
  newMiniChatShortcut?: string;
  workStatusToggleActive: boolean;
  workStatusAria: string;
  workStatusTooltip: string;
  onToggleWorkStatus: () => void;
  buttonClassName: string;
  children?: React.ReactNode;
}

export const HeaderRightActions: React.FC<HeaderRightActionsProps> = ({
  isVSCode,
  hasSurfaceHeader,
  showMiniChat,
  isNewSessionDraftOpen,
  onOpenMiniChat,
  newMiniChatLabel,
  openMiniChatLabel,
  newMiniChatAria,
  openMiniChatAria,
  newMiniChatShortcut,
  workStatusToggleActive,
  workStatusAria,
  workStatusTooltip,
  onToggleWorkStatus,
  buttonClassName,
  children,
}) => {
  const activeSpace = useIdeStore((s) => s.activeSpace);
  const inConversations = activeSpace === 'conversations' && !hasSurfaceHeader;

  return (
    <>
      {!isVSCode ? <HeaderCommandSearchButton /> : null}
      {children}
      {showMiniChat && inConversations ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={isNewSessionDraftOpen ? newMiniChatAria : openMiniChatAria}
              onClick={onOpenMiniChat}
              className={buttonClassName}
            >
              <Icon name="picture-in-picture-2" className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {isNewSessionDraftOpen ? `${newMiniChatLabel}${newMiniChatShortcut ? ` (${newMiniChatShortcut})` : ''}` : openMiniChatLabel}
          </TooltipContent>
        </Tooltip>
      ) : null}
      {!isVSCode && inConversations ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              data-work-status-toggle="true"
              aria-pressed={workStatusToggleActive}
              aria-label={workStatusAria}
              onClick={onToggleWorkStatus}
              className={cn(
                buttonClassName,
                workStatusToggleActive && 'oc-selected text-interactive-selection-foreground hover:text-interactive-selection-foreground',
              )}
            >
              <Icon name="panel-card" className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">{workStatusTooltip}</TooltipContent>
        </Tooltip>
      ) : null}
    </>
  );
};
