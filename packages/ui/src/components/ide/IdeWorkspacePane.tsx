import React from 'react';
import { IdeIcon, type IdeIconName } from './IdeIcon';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { useIdeStore, type WorkspacePaneTabId } from '@/stores/useIdeStore';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import type { SpleenPluginId } from '@/lib/ide/spleenPlugins';

const DiffView = React.lazy(() => import('@/components/views/DiffView').then((m) => ({ default: m.DiffView })));
const FilesView = React.lazy(() => import('@/components/views/FilesView').then((m) => ({ default: m.FilesView })));
const GitView = React.lazy(() => import('@/components/views/GitView').then((m) => ({ default: m.GitView })));
const TerminalView = React.lazy(() => import('@/components/views/TerminalView').then((m) => ({ default: m.TerminalView })));
const BrowserPane = React.lazy(() => import('@/components/browser/BrowserPane').then((m) => ({ default: m.BrowserPane })));
const DiscordPanel = React.lazy(() => import('@/components/discord/DiscordPanel').then((m) => ({ default: m.DiscordPanel })));
const UnknownCheatsPanel = React.lazy(() => import('@/components/unknowncheats/UnknownCheatsPanel').then((m) => ({ default: m.UnknownCheatsPanel })));
const SwarmBoardPane = React.lazy(() => import('./SwarmBoardPane').then((m) => ({ default: m.SwarmBoardPane })));

const PANE_TABS: ReadonlyArray<{
  id: WorkspacePaneTabId;
  label: string;
  icon: IdeIconName;
  pluginId?: SpleenPluginId;
}> = [
  { id: 'diffs', label: 'Diffs', icon: 'diffs' },
  { id: 'files', label: 'Files', icon: 'files' },
  { id: 'git', label: 'Git', icon: 'git' },
  { id: 'terminal', label: 'Terminal', icon: 'terminal' },
  { id: 'browser', label: 'Browser', icon: 'browser', pluginId: 'browser' },
  { id: 'discord', label: 'Discord', icon: 'discord', pluginId: 'discord' },
  { id: 'unknowncheats', label: 'UC Reader', icon: 'unknowncheats', pluginId: 'unknowncheats' },
  { id: 'swarm', label: 'Swarm', icon: 'tools', pluginId: 'swarm' },
];

export const IdeWorkspacePane: React.FC = () => {
  const open = useIdeStore((s) => s.workspacePaneOpen);
  const activeTab = useIdeStore((s) => s.workspacePaneTab);
  const disabledPluginIds = useIdeStore((s) => s.disabledPluginIds);
  const openWorkspacePaneTab = useIdeStore((s) => s.openWorkspacePaneTab);
  const setWorkspacePaneOpen = useIdeStore((s) => s.setWorkspacePaneOpen);
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);
  const setProjectsTab = useIdeStore((s) => s.setProjectsTab);
  const setComputerTab = useIdeStore((s) => s.setComputerTab);
  const directory = useEffectiveDirectory() || '';

  const visibleTabs = React.useMemo(
    () => PANE_TABS.filter((tab) => !tab.pluginId || !disabledPluginIds.includes(tab.pluginId)),
    [disabledPluginIds],
  );

  if (!open) return null;

  const canExpand = activeTab !== 'discord' && activeTab !== 'unknowncheats';

  const handleExpandToFullSpace = () => {
    if (!canExpand) return;
    if (activeTab === 'browser') {
      setComputerTab('browser');
      setActiveSpace('computer');
      return;
    }
    if (activeTab === 'swarm') {
      setActiveSpace('agents');
      return;
    }
    setProjectsTab(activeTab === 'diffs' ? 'diff' : activeTab);
    setActiveSpace('projects');
  };

  return (
    <aside
      aria-label="Workspace Inspector"
      data-testid="ide-workspace-pane"
      className="flex h-full w-[44%] min-w-[340px] max-w-[780px] shrink-0 flex-col border-s border-border bg-[var(--surface-elevated)]"
    >
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-2.5">
        <div
          className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Workspace Tabs"
        >
          {visibleTabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                title={tab.label}
                data-testid={`ide-pane-tab-${tab.id}`}
                aria-selected={selected}
                aria-label={tab.label}
                onClick={() => openWorkspacePaneTab(tab.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 typography-micro font-medium transition-colors',
                  selected
                    ? 'bg-[var(--interactive-selection)] text-foreground'
                    : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
                )}
              >
                <IdeIcon name={tab.icon} size={14} active={selected} />
                {selected ? <span className="whitespace-nowrap">{tab.label}</span> : null}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1 ps-2">
          {canExpand ? (
            <button
              type="button"
              onClick={handleExpandToFullSpace}
              title="Open in full space"
              aria-label="Open in full space"
              className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground"
            >
              <IdeIcon name="external" size={14} />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setWorkspacePaneOpen(false)}
            title="Close workspace pane"
            aria-label="Close workspace pane"
            className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground"
          >
            <IdeIcon name="close" size={14} />
          </button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden bg-[var(--surface-background)]">
        <ErrorBoundary>
          <React.Suspense
            fallback={
              <div className="flex h-full items-center justify-center">
                <Spinner className="size-5" />
              </div>
            }
          >
            {activeTab === 'diffs' ? <DiffView /> : null}
            {activeTab === 'files' ? <FilesView /> : null}
            {activeTab === 'git' ? <GitView isActive /> : null}
            {activeTab === 'terminal' ? <TerminalView /> : null}
            {activeTab === 'browser' ? (
              <BrowserPane
                initialUrl="about:blank"
                directory={directory}
                siteDirectory={directory}
                tabID="ide-split-browser"
                ownerSessionId={null}
                showHome
                visible
              />
            ) : null}
            {activeTab === 'discord' ? <DiscordPanel visible /> : null}
            {activeTab === 'unknowncheats' ? <UnknownCheatsPanel /> : null}
            {activeTab === 'swarm' ? <SwarmBoardPane compact /> : null}
          </React.Suspense>
        </ErrorBoundary>
      </div>
    </aside>
  );
};
