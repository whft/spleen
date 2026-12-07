import React from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SpleenIntelligenceLogo } from '@/components/ui/SpleenIntelligenceLogo';
import { IdeIcon, type IdeIconName } from './IdeIcon';
import { cn } from '@/lib/utils';
import { useIdeStore, type WorkspacePaneTabId } from '@/stores/useIdeStore';
import type { SpleenPluginId } from '@/lib/ide/spleenPlugins';

interface DockEntry {
  id: WorkspacePaneTabId;
  label: string;
  icon: IdeIconName;
  pluginId?: SpleenPluginId;
}

const CORE_DOCK_ENTRIES: readonly DockEntry[] = [
  { id: 'diffs', label: 'Diffs', icon: 'diffs' },
  { id: 'files', label: 'Files', icon: 'files' },
  { id: 'git', label: 'Git', icon: 'git' },
  { id: 'terminal', label: 'Terminal', icon: 'terminal' },
];

const READER_DOCK_ENTRIES: readonly DockEntry[] = [
  { id: 'browser', label: 'Browser', icon: 'browser', pluginId: 'browser' },
  { id: 'discord', label: 'Discord Reader', icon: 'discord', pluginId: 'discord' },
  { id: 'unknowncheats', label: 'UnknownCheats Reader', icon: 'unknowncheats', pluginId: 'unknowncheats' },
  { id: 'swarm', label: 'Swarm Board', icon: 'tools', pluginId: 'swarm' },
];

export const IdeRightDock: React.FC = () => {
  const open = useIdeStore((s) => s.workspacePaneOpen);
  const activeTab = useIdeStore((s) => s.workspacePaneTab);
  const disabledPluginIds = useIdeStore((s) => s.disabledPluginIds);
  const openWorkspacePaneTab = useIdeStore((s) => s.openWorkspacePaneTab);
  const setWorkspacePaneOpen = useIdeStore((s) => s.setWorkspacePaneOpen);

  const visibleReaders = React.useMemo(
    () => READER_DOCK_ENTRIES.filter((entry) => !entry.pluginId || !disabledPluginIds.includes(entry.pluginId)),
    [disabledPluginIds],
  );

  const handleDockClick = (id: WorkspacePaneTabId) => {
    if (open && activeTab === id) {
      setWorkspacePaneOpen(false);
      return;
    }
    openWorkspacePaneTab(id);
  };

  const renderDockButton = (entry: DockEntry) => {
    const selected = open && activeTab === entry.id;
    return (
      <Tooltip key={entry.id}>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid={`ide-dock-${entry.id}`}
            aria-label={entry.label}
            aria-pressed={selected}
            onClick={() => handleDockClick(entry.id)}
            className={cn(
              'flex size-7 items-center justify-center rounded-lg transition-colors',
              selected
                ? 'bg-[var(--interactive-selection)] text-foreground ring-1 ring-border'
                : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
            )}
          >
            {entry.id === 'swarm' ? (
              <SpleenIntelligenceLogo size={16} variant="auto" active={selected} state={selected ? 'active' : 'idle'} />
            ) : (
              <IdeIcon name={entry.icon} size={16} active={selected} />
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent side="left">{entry.label}</TooltipContent>
      </Tooltip>
    );
  };

  return (
    <aside
      aria-label="Workspace Tools and Readers Dock"
      data-testid="ide-right-dock"
      className="flex w-10 shrink-0 flex-col items-center gap-1.5 border-s border-border bg-[var(--surface-muted)] py-2.5"
    >
      {CORE_DOCK_ENTRIES.map(renderDockButton)}
      {visibleReaders.length > 0 ? <div className="my-1 h-px w-5 bg-border" /> : null}
      {visibleReaders.map(renderDockButton)}
    </aside>
  );
};
