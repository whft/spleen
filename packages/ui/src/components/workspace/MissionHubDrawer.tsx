import React from 'react';
import { SpleenMark } from '@/components/icons/spleen';
import { useMissionHubStore, type MissionHubTab } from '@/hooks/useMissionHub';
import { cn } from '@/lib/utils';

const TABS: readonly { id: MissionHubTab; label: string }[] = [
  { id: 'workflows', label: 'Mission Control' },
  { id: 'research', label: 'Deep Research' },
  { id: 'desktop', label: 'Bot Desktop' },
];

export const MissionHubDrawer: React.FC = () => {
  const open = useMissionHubStore((s) => s.open);
  const activeTab = useMissionHubStore((s) => s.activeTab);
  const loading = useMissionHubStore((s) => s.loading);
  const error = useMissionHubStore((s) => s.error);
  const runs = useMissionHubStore((s) => s.runs);
  const inbox = useMissionHubStore((s) => s.inbox);
  const artifacts = useMissionHubStore((s) => s.artifacts);
  const researchSessions = useMissionHubStore((s) => s.researchSessions);
  const activeReportMarkdown = useMissionHubStore((s) => s.activeReportMarkdown);
  const runners = useMissionHubStore((s) => s.runners);
  const botStopReason = useMissionHubStore((s) => s.botStopReason);

  const setOpen = useMissionHubStore((s) => s.setOpen);
  const setActiveTab = useMissionHubStore((s) => s.setActiveTab);
  const refreshAll = useMissionHubStore((s) => s.refreshAll);
  const startWorkflow = useMissionHubStore((s) => s.startWorkflow);
  const advanceWorkflow = useMissionHubStore((s) => s.advanceWorkflow);
  const stopWorkflow = useMissionHubStore((s) => s.stopWorkflow);
  const resolveInbox = useMissionHubStore((s) => s.resolveInbox);
  const startResearch = useMissionHubStore((s) => s.startResearch);
  const loadResearchReport = useMissionHubStore((s) => s.loadResearchReport);
  const emergencyStopRunners = useMissionHubStore((s) => s.emergencyStopRunners);
  const resumeRunners = useMissionHubStore((s) => s.resumeRunners);

  const [workflowTitle, setWorkflowTitle] = React.useState('');
  const [researchQuery, setResearchQuery] = React.useState('');

  if (!open) return null;

  const pendingInbox = inbox.filter((item) => item.status === 'pending');

  return (
    <div
      data-testid="mission-hub-drawer"
      className="fixed inset-y-0 inset-e-0 z-50 flex w-full max-w-[30rem] flex-col border-s border-border bg-[var(--surface-background)] text-foreground shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <SpleenMark size={18} />
          <span className="text-sm font-semibold tracking-tight">Mission Hub</span>
          {pendingInbox.length > 0 ? (
            <span className="rounded-full bg-[var(--status-warning)]/20 px-1.5 py-0.5 font-mono text-[10px] text-[var(--status-warning)]">
              {pendingInbox.length} pending
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void refreshAll()}
            className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-interactive-hover hover:text-foreground"
          >
            {loading ? 'Syncing...' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close Mission Hub"
            className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-interactive-hover hover:text-foreground"
          >
            Close
          </button>
        </div>
      </div>

      <div className="flex border-b border-border px-3 pt-2">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'border-b-2 px-3 py-2 text-xs font-medium transition-colors',
              activeTab === tab.id
                ? 'border-[var(--primary-base)] text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        {error ? (
          <div className="rounded-lg border border-[var(--status-error)]/40 bg-[var(--status-error)]/10 px-3 py-2 text-[var(--status-error)]">
            {error}
          </div>
        ) : null}

        {activeTab === 'workflows' ? (
          <div className="space-y-4">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = workflowTitle.trim();
                if (!trimmed) return;
                setWorkflowTitle('');
                void startWorkflow(trimmed);
              }}
            >
              <input
                type="text"
                value={workflowTitle}
                onChange={(e) => setWorkflowTitle(e.target.value)}
                placeholder="Start bounded workflow (plan -> build -> review)..."
                className="flex-1 rounded-md border border-border bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground"
              />
              <button
                type="submit"
                className="rounded-md bg-[var(--primary-base)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
              >
                Start
              </button>
            </form>

            <section className="space-y-2">
              <h3 className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Active &amp; Recent Runs ({runs.length})
              </h3>
              {runs.length === 0 ? (
                <p className="rounded-lg border border-border bg-[var(--surface-elevated)] p-3 text-muted-foreground">
                  No workflow runs yet. Start one above to run bounded plan, build, and review stages.
                </p>
              ) : (
                runs.map((run) => (
                  <div key={run.id} className="space-y-2 rounded-lg border border-border bg-[var(--surface-elevated)] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-foreground">{run.title}</span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {run.currentStage} · {run.status} · {run.stepsUsed}/{run.maxSteps}
                      </span>
                    </div>
                    {run.status === 'running' ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void advanceWorkflow(run.id)}
                          className="rounded border border-border px-2 py-1 text-[11px] hover:bg-interactive-hover"
                        >
                          Advance Stage
                        </button>
                        <button
                          type="button"
                          onClick={() => void stopWorkflow(run.id)}
                          className="rounded border border-[var(--status-error)]/40 px-2 py-1 text-[11px] text-[var(--status-error)] hover:bg-[var(--status-error)]/10"
                        >
                          Stop
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </section>

            <section className="space-y-2">
              <h3 className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Agent Inbox ({pendingInbox.length} pending) · Artifacts ({artifacts.length})
              </h3>
              {pendingInbox.length === 0 ? (
                <p className="rounded-lg border border-border bg-[var(--surface-elevated)] p-3 text-muted-foreground">
                  Inbox clear. Approval gates and step-budget alerts appear here.
                </p>
              ) : (
                pendingInbox.map((item) => (
                  <div key={item.id} className="space-y-2 rounded-lg border border-[var(--status-warning)]/40 bg-[var(--surface-elevated)] p-3">
                    <div className="font-medium text-foreground">{item.title}</div>
                    {item.details ? <p className="text-muted-foreground">{item.details}</p> : null}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void resolveInbox(item.id, 'approve')}
                        className="rounded bg-[var(--status-success)] px-2.5 py-1 text-[11px] font-medium text-black"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void resolveInbox(item.id, 'reject')}
                        className="rounded border border-[var(--status-error)]/40 px-2.5 py-1 text-[11px] text-[var(--status-error)]"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>
        ) : null}

        {activeTab === 'research' ? (
          <div className="space-y-4">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = researchQuery.trim();
                if (!trimmed) return;
                setResearchQuery('');
                void startResearch(trimmed);
              }}
            >
              <input
                type="text"
                value={researchQuery}
                onChange={(e) => setResearchQuery(e.target.value)}
                placeholder="Start grounded Deep Research session..."
                className="flex-1 rounded-md border border-border bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground"
              />
              <button
                type="submit"
                className="rounded-md bg-[var(--primary-base)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
              >
                Create
              </button>
            </form>

            {researchSessions.length === 0 ? (
              <p className="rounded-lg border border-border bg-[var(--surface-elevated)] p-3 text-muted-foreground">
                No Deep Research sessions active. Create one to collect deduplicated URLs and citation-verified findings.
              </p>
            ) : (
              <div className="space-y-2">
                {researchSessions.map((session) => (
                  <div key={session.id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-[var(--surface-elevated)] p-3">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-foreground">{session.query}</div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {session.sourceCount} sources · {session.findingCount} findings
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadResearchReport(session.id)}
                      className="rounded border border-border px-2 py-1 text-[11px] hover:bg-interactive-hover"
                    >
                      Report
                    </button>
                  </div>
                ))}
              </div>
            )}

            {activeReportMarkdown ? (
              <pre className="whitespace-pre-wrap rounded-lg border border-border bg-[var(--surface-elevated)] p-3 font-mono text-[11px] text-foreground">
                {activeReportMarkdown}
              </pre>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'desktop' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-border bg-[var(--surface-elevated)] p-3">
              <div>
                <div className="font-medium text-foreground">Bot Desktop Runners</div>
                <div className="font-mono text-[10px] text-muted-foreground">
                  {botStopReason ? `Emergency stopped: ${botStopReason}` : `${runners.length} registered runner(s)`}
                </div>
              </div>
              {botStopReason ? (
                <button
                  type="button"
                  onClick={() => void resumeRunners()}
                  className="rounded bg-[var(--status-success)] px-2.5 py-1 text-[11px] font-medium text-black"
                >
                  Resume
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void emergencyStopRunners()}
                  className="rounded border border-[var(--status-error)]/40 px-2.5 py-1 text-[11px] text-[var(--status-error)] hover:bg-[var(--status-error)]/10"
                >
                  Emergency Stop
                </button>
              )}
            </div>

            {runners.length === 0 ? (
              <p className="rounded-lg border border-border bg-[var(--surface-elevated)] p-3 text-muted-foreground">
                No isolated Bot Desktop runners connected. Configure bots in Settings -&gt; Bots and connect an isolated runner to enable watch-only streaming and expiring input takeover leases.
              </p>
            ) : (
              runners.map((runner) => (
                <div key={runner.id} className="space-y-1 rounded-lg border border-border bg-[var(--surface-elevated)] p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-foreground">{runner.label}</span>
                    <span className={cn('font-mono text-[10px]', runner.online ? 'text-[var(--status-success)]' : 'text-muted-foreground')}>
                      {runner.online ? 'online' : 'offline'}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground">
                    owner: {runner.ownerBotId} · projects: {runner.allowedProjects.length}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};
