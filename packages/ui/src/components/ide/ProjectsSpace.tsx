import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { useIdeStore, type ProjectsTabId } from '@/stores/useIdeStore';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';

const FilesView = React.lazy(() => import('@/components/views/FilesView').then((m) => ({ default: m.FilesView })));
const DiffView = React.lazy(() => import('@/components/views/DiffView').then((m) => ({ default: m.DiffView })));
const GitView = React.lazy(() => import('@/components/views/GitView').then((m) => ({ default: m.GitView })));
const TerminalView = React.lazy(() => import('@/components/views/TerminalView').then((m) => ({ default: m.TerminalView })));

const TABS: ReadonlyArray<{ id: ProjectsTabId; label: string }> = [
  { id: 'files', label: 'Files & Editor' },
  { id: 'diff', label: 'Diff Review' },
  { id: 'git', label: 'Git' },
  { id: 'terminal', label: 'Terminal' },
];

export const ProjectsSpace: React.FC = () => {
  const activeTab = useIdeStore((s) => s.projectsTab);
  const setActiveTab = useIdeStore((s) => s.setProjectsTab);
  const projects = useProjectsStore((s) => s.projects);
  const activeProjectId = useProjectsStore((s) => s.activeProjectId);
  const setActiveProject = useProjectsStore((s) => s.setActiveProject);
  const directory = useEffectiveDirectory();

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--surface-background)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[var(--surface-muted)] px-4 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon name="folder-3" className="size-4 shrink-0 text-primary" />
          <select
            aria-label="Active Project"
            value={activeProjectId ?? ''}
            onChange={(e) => {
              if (e.target.value) setActiveProject(e.target.value);
            }}
            className="max-w-[260px] truncate rounded-md border border-border bg-[var(--surface-elevated)] px-2 py-1 typography-ui-label text-foreground"
          >
            {projects.length === 0 ? <option value="">No projects registered</option> : null}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label || p.path}
              </option>
            ))}
          </select>
          {directory ? (
            <span className="hidden lg:inline truncate max-w-[320px] font-mono typography-micro text-muted-foreground">
              {directory}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1" role="tablist" aria-label="Project Tools">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'rounded-md px-2.5 py-1 typography-micro font-medium transition-colors',
                activeTab === tab.id
                  ? 'bg-[var(--interactive-selection)] text-foreground'
                  : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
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
