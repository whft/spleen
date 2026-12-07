import React from 'react';
import { SpleenLogo } from '@/components/ui/SpleenLogo';
import { SpleenIntelligenceLogo } from '@/components/ui/SpleenIntelligenceLogo';
import { IdeIcon } from './IdeIcon';
import { ProviderIcon } from '@/components/icons/spleen';
import { cn } from '@/lib/utils';
import { useIdeStore } from '@/stores/useIdeStore';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { useDirectoryStore } from '@/stores/useDirectoryStore';
import { filterVisibleProjects } from '@/lib/ide/visibleProjects';
import { isChatDirectoryForHome } from '@/lib/chatDirectories';
import { useGlobalSessionsStore } from '@/stores/useGlobalSessionsStore';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { useInputStore } from '@/sync/input-store';
import { openSession } from '@/lib/router/openSessionFromRoute';
import { createNewSwarm, useSwarmWorkspaceStore } from '@/hooks/useSwarmWorkspace';
import { createOrchestratorPlan, useHostedPlatformStore } from '@/hooks/useHostedPlatform';
import { useMissionHubStore } from '@/hooks/useMissionHub';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { sessionEvents } from '@/lib/sessionEvents';

type LaunchMode = 'chat' | 'swarm' | 'plan' | 'research';

const MODES: ReadonlyArray<{ id: LaunchMode; label: string; placeholder: string }> = [
  { id: 'chat', label: 'Conversation', placeholder: 'Ask Spleen to build, debug, or inspect your workspace…' },
  { id: 'swarm', label: 'Swarm', placeholder: 'Describe a multi-agent task (/swarm)…' },
  { id: 'plan', label: 'Plan', placeholder: 'Describe a goal to generate a step-by-step plan…' },
  { id: 'research', label: 'Research', placeholder: 'Enter a topic for multi-source deep research…' },
];

const STARTER_CHIPS = [
  { mode: 'swarm' as const, label: '/swarm', text: 'Audit TypeScript errors and fix failing unit tests' },
  { mode: 'plan' as const, label: '/plan', text: 'Refactor auth middleware with zero-regression tests' },
  { mode: 'research' as const, label: '@deep-research', text: 'Compare Tauri 2 IPC security best practices' },
];

export const HomeSpace: React.FC = () => {
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);
  const setModelBrowserOpen = useIdeStore((s) => s.setModelBrowserOpen);
  const directory = useEffectiveDirectory() || '';

  const rawProjects = useProjectsStore((s) => s.projects);
  const rawActiveProject = useProjectsStore((s) => s.getActiveProject());
  const homeDirectory = useDirectoryStore((s) => s.homeDirectory);
  const projects = React.useMemo(
    () => filterVisibleProjects(rawProjects, homeDirectory),
    [rawProjects, homeDirectory],
  );
  const activeProject = rawActiveProject && !isChatDirectoryForHome(rawActiveProject.path, homeDirectory)
    ? rawActiveProject
    : null;
  const activeSessions = useGlobalSessionsStore((s) => s.activeSessions);

  const selectedModelId = useHostedPlatformStore((s) => s.selectedModelId);
  const hourLedger = useHostedPlatformStore((s) => s.hourLedger);
  const activeSwarm = useSwarmWorkspaceStore((s) => s.activeSwarm);
  const inbox = useMissionHubStore((s) => s.inbox);

  const [mode, setMode] = React.useState<LaunchMode>('chat');
  const [prompt, setPrompt] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const developerId = selectedModelId.split('::')[0] || 'unknown';
  const shortModel = (selectedModelId.split('::')[1] || selectedModelId).split('/').pop() || selectedModelId;

  const recentSessions = React.useMemo(
    () =>
      [...activeSessions]
        .sort((a, b) => (b.time?.updated ?? b.time?.created ?? 0) - (a.time?.updated ?? a.time?.created ?? 0))
        .slice(0, 6),
    [activeSessions],
  );

  const pendingInboxCount = React.useMemo(
    () => inbox.filter((i) => i.status === 'pending').length,
    [inbox],
  );

  const activeWorkersCount = React.useMemo(() => {
    if (!activeSwarm) return 0;
    return activeSwarm.members.filter((m) => m.status === 'active' || m.status === 'verifying').length;
  }, [activeSwarm]);

  const activeModeMeta = MODES.find((m) => m.id === mode) ?? MODES[0];

  const handleLaunch = async (overrideMode?: LaunchMode, overridePrompt?: string) => {
    const targetMode = overrideMode ?? mode;
    const text = (overridePrompt ?? prompt).trim();
    if (!text || submitting) return;
    setSubmitting(true);
    try {
      if (targetMode === 'chat') {
        setActiveSpace('conversations');
        useSessionUIStore.getState().openNewSessionDraft();
        useInputStore.getState().setPendingInputText(text);
      } else if (targetMode === 'swarm') {
        setActiveSpace('agents');
        await createNewSwarm(text, directory || undefined, ['type-check', 'unit-tests']);
      } else if (targetMode === 'plan') {
        setActiveSpace('plans');
        await createOrchestratorPlan(text, directory || undefined);
      } else {
        useMissionHubStore.getState().setPendingResearchQuery(text);
        setActiveSpace('research');
      }
      setPrompt('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[var(--surface-background)] px-6 py-8">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 my-auto">
        <div className="flex flex-col items-start gap-2">
          <div className="flex items-center gap-2.5">
            <SpleenLogo width={28} height={28} variant="spectral" state="startup" />
            <h1 className="typography-settings-page-title text-foreground">Spleen Workspace</h1>
          </div>
          {activeProject ? (
            <p className="font-mono typography-micro text-muted-foreground">
              {activeProject.path}
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-2 typography-meta text-muted-foreground">
              <span>No active project selected.</span>
              <button
                type="button"
                onClick={() => sessionEvents.requestDirectoryDialog()}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 py-1 typography-micro font-medium text-foreground transition-colors hover:border-[var(--interactive-border-hover)] hover:bg-[var(--surface-subtle)]"
              >
                <IdeIcon name="projects" size={13} className="text-primary" />
                <span>Open folder</span>
              </button>
            </div>
          )}
        </div>

        <div className="spleen-composer-shell flex flex-col gap-3 p-3.5">
          <div className="flex flex-wrap items-center gap-1">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={cn(
                  'group inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 typography-micro font-medium transition-colors',
                  mode === m.id
                    ? 'bg-[var(--interactive-selection)] text-foreground'
                    : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
                )}
              >
                {m.id !== 'chat' ? (
                  <SpleenIntelligenceLogo
                    size={13}
                    variant="auto"
                    active={mode === m.id}
                    state={mode === m.id ? 'active' : 'idle'}
                  />
                ) : null}
                <span>{m.label}</span>
              </button>
            ))}
          </div>

          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleLaunch();
              }
            }}
            rows={2}
            placeholder={activeModeMeta.placeholder}
            className="w-full resize-none bg-transparent typography-markdown text-foreground placeholder:text-muted-foreground focus:outline-none"
          />

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setModelBrowserOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-[var(--surface-background)] px-2.5 py-1 typography-micro text-foreground hover:bg-[var(--surface-subtle)]"
            >
              <ProviderIcon developerId={developerId} modelName={shortModel} size={14} />
              <span className="truncate max-w-[14rem]">{shortModel}</span>
            </button>

            <button
              type="button"
              disabled={!prompt.trim() || submitting}
              onClick={() => void handleLaunch()}
              aria-label="Submit prompt"
              className="spleen-send-circle inline-flex size-8 items-center justify-center disabled:opacity-40"
            >
              <IdeIcon name="arrow-right" size={16} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {STARTER_CHIPS.map((chip) => (
            <button
              key={chip.text}
              type="button"
              onClick={() => {
                setMode(chip.mode);
                setPrompt(chip.text);
              }}
              className="spleen-surface-card inline-flex items-center gap-2 rounded-lg border border-border bg-[var(--surface-elevated)] px-3 py-1.5 typography-micro text-muted-foreground transition-colors hover:border-[var(--interactive-border-hover)] hover:text-foreground"
            >
              <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-primary">
                {chip.label}
              </span>
              <span>{chip.text}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h2 className="typography-ui-label font-medium text-foreground">Recent conversations</h2>
              <button
                type="button"
                onClick={() => {
                  setActiveSpace('conversations');
                  useSessionUIStore.getState().openNewSessionDraft();
                }}
                className="typography-micro text-primary hover:underline"
              >
                Start conversation
              </button>
            </div>
            <div className="spleen-surface-card divide-y divide-border rounded-xl border border-border bg-[var(--surface-elevated)] overflow-hidden">
              {recentSessions.length === 0 ? (
                <div className="px-3.5 py-4 typography-meta text-muted-foreground">
                  No recent sessions yet.
                </div>
              ) : (
                recentSessions.map((session) => (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => {
                      setActiveSpace('conversations');
                      void openSession(session.id, { directory: session.directory ?? null });
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-start transition-colors hover:bg-[var(--surface-subtle)]"
                  >
                    <span className="truncate typography-ui-label text-foreground" dir="auto">
                      {session.title?.trim() || 'Untitled conversation'}
                    </span>
                    <IdeIcon name="arrow-right" size={14} className="text-muted-foreground" />
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="typography-ui-label font-medium text-foreground">Workspace status</h2>
            <div className="spleen-surface-card divide-y divide-border rounded-xl border border-border bg-[var(--surface-elevated)] overflow-hidden">
              <button
                type="button"
                onClick={() => setModelBrowserOpen(true)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-start hover:bg-[var(--surface-subtle)]"
              >
                <span className="typography-ui-label text-muted-foreground">Active model</span>
                <span className="flex items-center gap-2 tabular-nums typography-micro font-medium text-foreground">
                  <span className="truncate max-w-[10rem]">{shortModel}</span>
                  <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-muted-foreground">
                    {hourLedger ? `${hourLedger.dailyRemainingHours.toFixed(1)}h` : 'Ready'}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSpace('agents')}
                className="flex w-full items-center justify-between px-3 py-2 text-start hover:bg-[var(--surface-subtle)]"
              >
                <span className="typography-ui-label text-muted-foreground">Agent Studio</span>
                <span className="tabular-nums typography-micro font-medium text-foreground">
                  {activeWorkersCount > 0 ? `${activeWorkersCount} active` : 'Idle'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSpace('plans')}
                className="flex w-full items-center justify-between px-3 py-2 text-start hover:bg-[var(--surface-subtle)]"
              >
                <span className="typography-ui-label text-muted-foreground">Approvals &amp; plans</span>
                <span className="tabular-nums typography-micro font-medium text-foreground">
                  {pendingInboxCount} pending
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSpace('projects')}
                className="flex w-full items-center justify-between px-3 py-2 text-start hover:bg-[var(--surface-subtle)]"
              >
                <span className="typography-ui-label text-muted-foreground">Projects</span>
                <span className="tabular-nums typography-micro font-medium text-foreground">{projects.length}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
