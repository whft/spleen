import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { useIdeStore, type WorkspacePaneTabId } from '@/stores/useIdeStore';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';

const DiffView = React.lazy(() => import('@/components/views/DiffView').then((m) => ({ default: m.DiffView })));
const FilesView = React.lazy(() => import('@/components/views/FilesView').then((m) => ({ default: m.FilesView })));
const GitView = React.lazy(() => import('@/components/views/GitView').then((m) => ({ default: m.GitView })));
const TerminalView = React.lazy(() => import('@/components/views/TerminalView').then((m) => ({ default: m.TerminalView })));
const BrowserPane = React.lazy(() => import('@/components/browser/BrowserPane').then((m) => ({ default: m.BrowserPane })));
const SwarmBoardPane = React.lazy(() => import('./SwarmBoardPane').then((m) => ({ default: m.SwarmBoardPane })));

const PANE_TABS: ReadonlyArray<{ id: WorkspacePaneTabId; label: string }> = [
  { id: 'diffs', label: 'Diffs' },
  { id: 'files', label: 'Files' },
  { id: 'git', label: 'Git' },
  { id: 'terminal', label: 'Terminal' },
  { id: 'browser', label: 'Browser' },
  { id: 'swarm', label: 'Swarm' },
];

export const IdeWorkspacePane: React.FC = () => {
  const open = useIdeStore((s) => s.workspacePaneOpen);
  const activeTab = useIdeStore((s) => s.workspacePaneTab);
  const openWorkspacePaneTab = useIdeStore((s) => s.openWorkspacePaneTab);
  const setWorkspacePaneOpen = useIdeStore((s) => s.setWorkspacePaneOpen);
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);
  const setProjectsTab = useIdeStore((s) => s.setProjectsTab);
  const setComputerTab = useIdeStore((s) => s.setComputerTab);
  const directory = useEffectiveDirectory() || '';

  if (!open) return null;

  const handleExpandToFullSpace = () => {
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
      className="flex h-full w-[44%] min-w-[340px] max-w-[760px] shrink-0 flex-col border-s border-border bg-[var(--surface-elevated)]"
    >
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-border px-2">
        <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Workspace Tabs">
          {PANE_TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => openWorkspacePaneTab(tab.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 typography-micro font-medium transition-colors',
                  selected
                    ? 'bg-[var(--interactive-selection)] text-foreground'
                    : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1 ps-2">
          <button
            type="button"
            onClick={handleExpandToFullSpace}
            title="Open in full space"
            aria-label="Open in full space"
            className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground"
          >
            <Icon name="external-link" className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setWorkspacePaneOpen(false)}
            title="Close workspace pane"
            aria-label="Close workspace pane"
            className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground"
          >
            <Icon name="close" className="size-3.5" />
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
            {activeTab === 'swarm' ? <SwarmBoardPane compact /> : null}
          </React.Suspense>
        </ErrorBoundary>
      </div>
    </aside>
  );
};
