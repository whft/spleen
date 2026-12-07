import React from 'react';
import { IdeIcon, type IdeIconName } from './IdeIcon';
import { SpleenIntelligenceLogo } from '@/components/ui/SpleenIntelligenceLogo';
import { cn } from '@/lib/utils';
import { useIdeStore, type IdeSpaceId } from '@/stores/useIdeStore';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { useDirectoryStore } from '@/stores/useDirectoryStore';
import { filterVisibleProjects } from '@/lib/ide/visibleProjects';
import { useGlobalSessionsStore } from '@/stores/useGlobalSessionsStore';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { openSession } from '@/lib/router/openSessionFromRoute';
import { useSwarmWorkspaceStore } from '@/hooks/useSwarmWorkspace';
import { useMissionHubStore } from '@/hooks/useMissionHub';
import { useUIStore } from '@/stores/useUIStore';
import { sessionEvents } from '@/lib/sessionEvents';

interface NavEntry {
  id: IdeSpaceId;
  label: string;
  icon: IdeIconName;
  shortcut: string;
}

const NAV_ENTRIES: readonly NavEntry[] = [
  { id: 'home', label: 'Home', icon: 'home', shortcut: 'Alt+1' },
  { id: 'bot', label: 'Spleen Bot', icon: 'bots', shortcut: 'Alt+2' },
  { id: 'agents', label: 'Agent Studio', icon: 'tools', shortcut: 'Alt+4' },
  { id: 'plans', label: 'Automations', icon: 'automations', shortcut: 'Alt+5' },
  { id: 'integrations', label: 'Plugins', icon: 'plugins', shortcut: 'Alt+9' },
];

const formatRelativeAge = (timestampMs: number | undefined): string => {
  if (!timestampMs) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return 'now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d`;
};

const projectDisplayName = (path: string, label?: string): string => {
  if (label && label.trim()) return label.trim();
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/, '');
  return normalized.split('/').pop() || path;
};

export const IdeLeftSidebar: React.FC<{ isMobile?: boolean }> = ({ isMobile = false }) => {
  const activeSpace = useIdeStore((s) => s.activeSpace);
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);
  const setSidebarOpen = useUIStore((s) => s.setSidebarOpen);
  const rawProjects = useProjectsStore((s) => s.projects);
  const homeDirectory = useDirectoryStore((s) => s.homeDirectory);
  const projects = React.useMemo(
    () => filterVisibleProjects(rawProjects, homeDirectory),
    [rawProjects, homeDirectory],
  );
  const activeProjectId = useProjectsStore((s) => s.activeProjectId);
  const setActiveProject = useProjectsStore((s) => s.setActiveProject);
  const activeSessions = useGlobalSessionsStore((s) => s.activeSessions);
  const currentSessionId = useSessionUIStore((s) => s.currentSessionId);
  const activeSwarm = useSwarmWorkspaceStore((s) => s.activeSwarm);
  const inbox = useMissionHubStore((s) => s.inbox);

  const [projectsExpanded, setProjectsExpanded] = React.useState(true);
  const [conversationsExpanded, setConversationsExpanded] = React.useState(true);

  const activeWorkersCount = React.useMemo(() => {
    if (!activeSwarm) return 0;
    return activeSwarm.members.filter((m) => m.status === 'active' || m.status === 'verifying').length;
  }, [activeSwarm]);

  const pendingInboxCount = React.useMemo(
    () => inbox.filter((item) => item.status === 'pending').length,
    [inbox],
  );

  const sortedSessions = React.useMemo(
    () =>
      [...activeSessions]
        .sort((a, b) => (b.time?.updated ?? b.time?.created ?? 0) - (a.time?.updated ?? a.time?.created ?? 0))
        .slice(0, 14),
    [activeSessions],
  );

  const handleNavigate = React.useCallback(
    (space: IdeSpaceId) => {
      useUIStore.getState().closeMainSurfaces();
      setActiveSpace(space);
      if (isMobile) setSidebarOpen(false);
    },
    [isMobile, setActiveSpace, setSidebarOpen],
  );

  const handleNewConversation = React.useCallback(() => {
    useUIStore.getState().closeMainSurfaces();
    setActiveSpace('conversations');
    useSessionUIStore.getState().openNewSessionDraft();
    if (isMobile) setSidebarOpen(false);
  }, [isMobile, setActiveSpace, setSidebarOpen]);

  const handleOpenConversation = React.useCallback(
    (sessionId: string, directory?: string) => {
      useUIStore.getState().closeMainSurfaces();
      setActiveSpace('conversations');
      void openSession(sessionId, { directory: directory ?? null });
      if (isMobile) setSidebarOpen(false);
    },
    [isMobile, setActiveSpace, setSidebarOpen],
  );

  const handleOpenProject = React.useCallback(
    (projectId: string) => {
      setActiveProject(projectId);
      handleNavigate('projects');
    },
    [handleNavigate, setActiveProject],
  );

  return (
    <nav
      aria-label="Workspace Navigation"
      className="flex h-full flex-col bg-[var(--surface-muted)] text-foreground select-none"
    >
      <div className="px-2.5 pt-2 pb-1.5">
        <button
          type="button"
          data-testid="ide-new-conversation"
          onClick={handleNewConversation}
          className="spleen-surface-card group flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-border/90 bg-[var(--surface-elevated)] px-2.5 text-start text-[13px] font-medium text-foreground/95 transition-colors hover:border-[var(--interactive-border-hover)] hover:bg-[var(--surface-subtle)]"
        >
          <span className="flex min-w-0 items-center gap-2">
            <IdeIcon name="new-chat" size={15} className="text-muted-foreground group-hover:text-foreground" />
            <span className="truncate">New conversation</span>
          </span>
          <span className="hidden group-hover:inline font-mono text-[10px] text-muted-foreground/75">
            Ctrl N
          </span>
        </button>
      </div>

      <div className="px-2.5 py-1 space-y-0.5">
        {NAV_ENTRIES.map((item) => {
          const active = activeSpace === item.id;
          const badge =
            item.id === 'agents' && activeWorkersCount > 0
              ? String(activeWorkersCount)
              : item.id === 'plans' && pendingInboxCount > 0
                ? String(pendingInboxCount)
                : null;

          return (
            <button
              key={item.id}
              type="button"
              data-testid={`ide-nav-${item.id}`}
              aria-current={active ? 'page' : undefined}
              title={`${item.label} (${item.shortcut})`}
              onClick={() => handleNavigate(item.id)}
              className={cn(
                'group flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 typography-ui-label transition-colors',
                active
                  ? 'bg-[var(--interactive-selection)] font-medium text-foreground'
                  : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
              )}
            >
              {item.id === 'agents' ? (
                <SpleenIntelligenceLogo
                  size={15}
                  variant="auto"
                  active={active || activeWorkersCount > 0}
                  state={activeWorkersCount > 0 ? 'thinking' : active ? 'active' : 'idle'}
                />
              ) : (
                <IdeIcon
                  name={item.icon}
                  size={15}
                  active={active}
                  className={cn(active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground')}
                />
              )}
              <span className="min-w-0 flex-1 truncate text-start">{item.label}</span>
              {badge ? (
                <span className="tabular-nums rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 typography-micro text-primary">
                  {badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mt-1 flex min-h-0 flex-1 flex-col overflow-y-auto px-2.5 pb-2">
        <div className="pt-2 pb-1">
          <div className="flex items-center justify-between px-2 pb-1">
            <button
              type="button"
              onClick={() => setProjectsExpanded((v) => !v)}
              className="text-[11px] font-medium text-muted-foreground/80 hover:text-foreground"
            >
              Projects
            </button>
            <button
              type="button"
              aria-label="Open project folder"
              title="Open project folder"
              onClick={() => sessionEvents.requestDirectoryDialog()}
              className="rounded-md p-0.5 text-muted-foreground/75 hover:bg-[var(--surface-subtle)] hover:text-foreground"
            >
              <IdeIcon name="plus" size={13} />
            </button>
          </div>
          {projectsExpanded ? (
            <div className="space-y-0.5">
              {projects.length === 0 ? (
                <button
                  type="button"
                  onClick={() => sessionEvents.requestDirectoryDialog()}
                  className="flex h-7 w-full items-center gap-2 rounded-lg px-2 text-[12px] text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground"
                >
                  <IdeIcon name="projects" size={14} />
                  <span className="truncate">Open project folder…</span>
                </button>
              ) : (
                projects.slice(0, 8).map((project) => {
                  const isCurrent = project.id === activeProjectId && activeSpace === 'projects';
                  return (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => handleOpenProject(project.id)}
                      className={cn(
                        'flex h-7 w-full items-center gap-2 rounded-lg px-2 typography-ui-label transition-colors',
                        isCurrent
                          ? 'bg-[var(--interactive-selection)] font-medium text-foreground'
                          : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
                      )}
                    >
                      <IdeIcon name="projects" size={14} active={isCurrent} />
                      <span className="min-w-0 flex-1 truncate text-start">
                        {projectDisplayName(project.path, project.label)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          ) : null}
        </div>

        <div className="pt-2 pb-1">
          <div className="flex items-center justify-between px-2 pb-1">
            <button
              type="button"
              onClick={() => setConversationsExpanded((v) => !v)}
              className="text-[11px] font-medium text-muted-foreground/80 hover:text-foreground"
            >
              Conversations
            </button>
            <button
              type="button"
              aria-label="New conversation"
              onClick={handleNewConversation}
              className="rounded-md p-0.5 text-muted-foreground/75 hover:bg-[var(--surface-subtle)] hover:text-foreground"
            >
              <IdeIcon name="plus" size={13} />
            </button>
          </div>
          {conversationsExpanded ? (
            <div className="space-y-0.5">
              {sortedSessions.length === 0 ? (
                <button
                  type="button"
                  onClick={handleNewConversation}
                  className="flex h-7 w-full items-center gap-2 rounded-lg px-2 text-[12px] text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground"
                >
                  <IdeIcon name="chat" size={14} />
                  <span className="truncate">Start first conversation…</span>
                </button>
              ) : (
                sortedSessions.map((session) => {
                  const selected = activeSpace === 'conversations' && currentSessionId === session.id;
                  const title = session.title?.trim() || 'Untitled conversation';
                  const age = formatRelativeAge(session.time?.updated ?? session.time?.created);
                  return (
                    <button
                      key={session.id}
                      type="button"
                      onClick={() => handleOpenConversation(session.id, session.directory)}
                      className={cn(
                        'flex h-7 w-full items-center gap-2 rounded-lg px-2 text-[13px] transition-colors',
                        selected
                          ? 'bg-[var(--interactive-selection)] font-medium text-foreground'
                          : 'text-foreground/78 hover:bg-[var(--surface-subtle)] hover:text-foreground',
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate text-start" dir="auto">
                        {title}
                      </span>
                      {age ? (
                        <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground/65">
                          {age}
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          ) : null}
        </div>
      </div>

      <div className="border-t border-border/80 px-2.5 py-2">
        <button
          type="button"
          data-testid="ide-nav-settings"
          aria-current={activeSpace === 'settings' ? 'page' : undefined}
          onClick={() => handleNavigate('settings')}
          className={cn(
            'flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 typography-ui-label transition-colors',
            activeSpace === 'settings'
              ? 'bg-[var(--interactive-selection)] font-medium text-foreground'
              : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
          )}
        >
          <IdeIcon
            name="settings"
            size={15}
            active={activeSpace === 'settings'}
            className={cn(activeSpace === 'settings' ? 'text-primary' : 'text-muted-foreground')}
          />
          <span className="truncate">Settings</span>
        </button>
      </div>
    </nav>
  );
};
