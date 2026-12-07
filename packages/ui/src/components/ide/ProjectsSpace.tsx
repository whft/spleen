import React from 'react';
import { IdeIcon, type IdeIconName } from './IdeIcon';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { useIdeStore, type ProjectsTabId } from '@/stores/useIdeStore';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { useDirectoryStore } from '@/stores/useDirectoryStore';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { isChatDirectoryForHome } from '@/lib/chatDirectories';
import { filterVisibleProjects } from '@/lib/ide/visibleProjects';
import { sessionEvents } from '@/lib/sessionEvents';

const FilesView = React.lazy(() => import('@/components/views/FilesView').then((m) => ({ default: m.FilesView })));
const DiffView = React.lazy(() => import('@/components/views/DiffView').then((m) => ({ default: m.DiffView })));
const GitView = React.lazy(() => import('@/components/views/GitView').then((m) => ({ default: m.GitView })));
const TerminalView = React.lazy(() => import('@/components/views/TerminalView').then((m) => ({ default: m.TerminalView })));

const TABS: ReadonlyArray<{ id: ProjectsTabId; label: string; icon: IdeIconName }> = [
  { id: 'files', label: 'Files', icon: 'files' },
  { id: 'diff', label: 'Diffs', icon: 'diffs' },
  { id: 'git', label: 'Git', icon: 'git' },
  { id: 'terminal', label: 'Terminal', icon: 'terminal' },
];

export const ProjectsSpace: React.FC = () => {
  const activeTab = useIdeStore((s) => s.projectsTab);
  const setActiveTab = useIdeStore((s) => s.setProjectsTab);
  const rawProjects = useProjectsStore((s) => s.projects);
  const activeProjectId = useProjectsStore((s) => s.activeProjectId);
  const setActiveProject = useProjectsStore((s) => s.setActiveProject);
  const homeDirectory = useDirectoryStore((s) => s.homeDirectory);
  const directory = useEffectiveDirectory();

  const projects = React.useMemo(
    () => filterVisibleProjects(rawProjects, homeDirectory),
    [rawProjects, homeDirectory],
  );

  const visibleDirectory = React.useMemo(() => {
    if (!directory) return null;
    if (isChatDirectoryForHome(directory, homeDirectory)) return null;
    return directory;
  }, [directory, homeDirectory]);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--surface-background)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[var(--surface-muted)] px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <IdeIcon name="projects" size={15} className="text-primary" />
          {projects.length === 0 ? (
            <button
              type="button"
              onClick={() => sessionEvents.requestDirectoryDialog()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 py-1 typography-micro font-medium text-foreground transition-colors hover:border-[var(--interactive-border-hover)] hover:bg-[var(--surface-subtle)]"
            >
              <IdeIcon name="plus" size={13} className="text-primary" />
              <span>Open folder</span>
            </button>
          ) : (
            <>
              <select
                aria-label="Active Project"
                value={activeProjectId ?? ''}
                onChange={(e) => {
                  if (e.target.value) setActiveProject(e.target.value);
                }}
                className="h-7 max-w-[240px] truncate rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 typography-ui-label text-foreground"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label || p.path}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => sessionEvents.requestDirectoryDialog()}
                aria-label="Add project folder"
                title="Add project folder"
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-border bg-[var(--surface-elevated)] px-2 typography-micro text-muted-foreground transition-colors hover:border-[var(--interactive-border-hover)] hover:text-foreground"
              >
                <IdeIcon name="plus" size={12} />
                <span>Add</span>
              </button>
            </>
          )}
          {visibleDirectory ? (
            <span className="hidden lg:inline max-w-[320px] truncate font-mono typography-micro text-muted-foreground">
              {visibleDirectory}
            </span>
          ) : null}
        </div>

        <div
          className="inline-flex items-center gap-0.5 rounded-lg border border-border/80 bg-[var(--surface-background)] p-0.5"
          role="tablist"
          aria-label="Project Tools"
        >
          {TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 typography-micro font-medium transition-colors',
                  selected
                    ? 'bg-[var(--interactive-selection)] text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <IdeIcon name={tab.icon} size={13} active={selected} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <ErrorBoundary>
          <React.Suspense
            fallback={
              <div className="flex h-full items-center justify-center">
                <Spinner className="size-5" />
              </div>
            }
          >
            {activeTab === 'files' ? <FilesView /> : null}
            {activeTab === 'diff' ? <DiffView /> : null}
            {activeTab === 'git' ? <GitView isActive /> : null}
            {activeTab === 'terminal' ? <TerminalView /> : null}
          </React.Suspense>
        </ErrorBoundary>
      </div>
    </div>
  );
};
