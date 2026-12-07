import React from 'react';
import { Input } from '@/components/ui/input';
import { SimpleMarkdownRenderer } from '@/components/chat/MarkdownRenderer';
import { IdeIcon } from './IdeIcon';
import { DeepResearchPlanCard } from './DeepResearchPlanCard';
import {
  buildDefaultResearchSteps,
  deriveResearchPlanTitle,
  type ResearchPlanStep,
} from './deepResearchPlan';
import { cn } from '@/lib/utils';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';
import { useMissionHubStore } from '@/hooks/useMissionHub';
import { useIdeStore } from '@/stores/useIdeStore';
import { useIdeSpaceMount } from '@/hooks/useIdeSpaceMount';
import { useIntervalCallback } from '@/hooks/useLiveTick';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { useInputStore } from '@/sync/input-store';
import { toast } from '@/components/ui';

interface ResearchSource {
  id: string;
  url: string;
  title?: string;
  snippet?: string;
  excerpts?: string[];
}

interface ResearchFinding {
  id: string;
  claim: string;
  confidence?: string;
}

interface PlanDraft {
  query: string;
  title: string;
  steps: ResearchPlanStep[];
  elapsedSeconds: number;
  running: boolean;
}

export const ResearchSpace: React.FC = () => {
  const researchSessions = useMissionHubStore((s) => s.researchSessions);
  const activeReportMarkdown = useMissionHubStore((s) => s.activeReportMarkdown);
  const pendingResearchQuery = useMissionHubStore((s) => s.pendingResearchQuery);
  const setPendingResearchQuery = useMissionHubStore((s) => s.setPendingResearchQuery);
  const startResearch = useMissionHubStore((s) => s.startResearch);
  const loadResearchReport = useMissionHubStore((s) => s.loadResearchReport);
  const refreshAll = useMissionHubStore((s) => s.refreshAll);
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);

  const [query, setQuery] = React.useState('');
  const [selectedSessionId, setSelectedSessionId] = React.useState<string | null>(null);
  const [sources, setSources] = React.useState<ResearchSource[]>([]);
  const [findings, setFindings] = React.useState<ResearchFinding[]>([]);
  const [planDraft, setPlanDraft] = React.useState<PlanDraft | null>(() => {
    const initialQuery = useMissionHubStore.getState().pendingResearchQuery?.trim();
    if (!initialQuery) return null;
    return {
      query: initialQuery,
      title: deriveResearchPlanTitle(initialQuery),
      steps: buildDefaultResearchSteps(initialQuery),
      elapsedSeconds: 4,
      running: false,
    };
  });

  useIdeSpaceMount(() => {
    if (pendingResearchQuery) {
      setPendingResearchQuery(null);
    }
    void refreshAll();
  });

  const openPlanDraft = React.useCallback((rawQuery: string) => {
    const clean = rawQuery.trim();
    if (!clean) return;
    setPlanDraft({
      query: clean,
      title: deriveResearchPlanTitle(clean),
      steps: buildDefaultResearchSteps(clean),
      elapsedSeconds: 4,
      running: false,
    });
  }, []);

  useIntervalCallback(Boolean(planDraft?.running), 1000, () => {
    setPlanDraft((prev) => (prev && prev.running ? { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 } : prev));
  });

  const selectSession = React.useCallback(
    async (sessionId: string) => {
      setPlanDraft(null);
      setSelectedSessionId(sessionId);
      await loadResearchReport(sessionId);
      const resolver = getRuntimeUrlResolver();
      const [srcRes, findRes] = await Promise.all([
        runtimeFetch(resolver.api(`/api/deep-research/sessions/${encodeURIComponent(sessionId)}/sources`))
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        runtimeFetch(resolver.api(`/api/deep-research/sessions/${encodeURIComponent(sessionId)}/findings`))
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      setSources(Array.isArray(srcRes?.sources) ? srcRes.sources : []);
      setFindings(Array.isArray(findRes?.findings) ? findRes.findings : []);
    },
    [loadResearchReport],
  );

  const activeSessionId = selectedSessionId ?? researchSessions[0]?.id ?? null;

  const handlePreparePlan = () => {
    const q = query.trim();
    if (!q) return;
    openPlanDraft(q);
    setQuery('');
  };

  const handleStartPlan = async () => {
    if (!planDraft || planDraft.running) return;
    setPlanDraft((prev) =>
      prev
        ? {
            ...prev,
            running: true,
            steps: prev.steps.map((s, idx) => ({ ...s, status: idx === 0 ? 'running' : 'planned' })),
          }
        : null,
    );
    try {
      const created = await startResearch(planDraft.query);
      setPlanDraft((prev) =>
        prev
          ? {
              ...prev,
              running: false,
              steps: prev.steps.map((s) => ({ ...s, status: 'done' })),
            }
          : null,
      );
      if (created?.id) {
        await selectSession(created.id);
      }
      toast.success('Deep research session ready');
    } catch {
      setPlanDraft((prev) => (prev ? { ...prev, running: false } : null));
      toast.error('Failed to start deep research session');
    }
  };

  const handleSendToConversation = () => {
    const stepLines = planDraft
      ? planDraft.steps.map((s, idx) => `${idx + 1}. ${s.text}`).join('\n')
      : '';
    const content = planDraft
      ? `@deep-research ${planDraft.query}\n\nFollow this research plan:\n${stepLines}`
      : activeReportMarkdown
        ? `Use this research report as context:\n\n${activeReportMarkdown.slice(0, 4000)}`
        : '';
    if (!content) return;
    setActiveSpace('conversations');
    useSessionUIStore.getState().openNewSessionDraft();
    useInputStore.getState().setPendingInputText(content);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--surface-background)]">
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-[var(--surface-muted)] px-4 py-2.5">
        <IdeIcon name="research" size={16} className="text-primary" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handlePreparePlan();
            }
          }}
          placeholder="Ask a deep research question to build an editable plan…"
          className="h-8 min-w-[260px] flex-1 max-w-2xl rounded-lg bg-[var(--surface-elevated)] typography-ui-label"
        />
        <button
          type="button"
          disabled={!query.trim()}
          onClick={handlePreparePlan}
          className="rounded-lg bg-foreground px-3.5 py-1.5 typography-micro font-medium text-background hover:opacity-90 disabled:opacity-40"
        >
          Plan Research
        </button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[240px_1fr_300px]">
        <div className="border-b border-border lg:border-b-0 lg:border-e bg-[var(--surface-muted)] p-2.5 overflow-y-auto space-y-1">
          <div className="px-2 py-1 typography-micro font-medium text-muted-foreground">Research Sessions</div>
          {researchSessions.length === 0 ? (
            <div className="px-2 py-3 typography-micro text-muted-foreground">No research runs yet.</div>
          ) : (
            researchSessions.map((session) => (
              <button
                key={session.id}
                type="button"
                onClick={() => void selectSession(session.id)}
                className={cn(
                  'flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-start transition-colors',
                  !planDraft && (selectedSessionId === session.id || activeSessionId === session.id)
                    ? 'bg-[var(--interactive-selection)] text-foreground'
                    : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
                )}
              >
                <span className="line-clamp-2 typography-ui-label font-medium text-foreground">{session.query}</span>
                <span className="tabular-nums typography-micro text-muted-foreground">
                  {session.sourceCount} sources · {session.findingCount} findings
                </span>
              </button>
            ))
          )}
        </div>

        <div className="flex min-h-0 flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-border bg-[var(--surface-elevated)] px-4 py-2">
            <span className="typography-ui-label font-semibold text-foreground">
              {planDraft ? 'Research Plan' : 'Synthesized Report'}
            </span>
            <div className="flex items-center gap-2">
              {activeReportMarkdown && !planDraft ? (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(activeReportMarkdown);
                    toast.success('Copied report markdown');
                  }}
                  className="rounded-lg border border-border bg-[var(--surface-background)] px-2.5 py-1 typography-micro text-foreground hover:bg-[var(--surface-subtle)]"
                >
                  Copy
                </button>
              ) : null}
              {planDraft || activeReportMarkdown ? (
                <button
                  type="button"
                  onClick={handleSendToConversation}
                  className="rounded-lg bg-primary px-2.5 py-1 typography-micro font-medium text-primary-foreground hover:opacity-90"
                >
                  Run in Chat
                </button>
              ) : null}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            {planDraft ? (
              <DeepResearchPlanCard
                query={planDraft.query}
                title={planDraft.title}
                steps={planDraft.steps}
                elapsedSeconds={planDraft.elapsedSeconds}
                running={planDraft.running}
                onStepsChange={(steps) => setPlanDraft((prev) => (prev ? { ...prev, steps } : null))}
                onStart={() => void handleStartPlan()}
                onCancel={() => setPlanDraft(null)}
              />
            ) : activeReportMarkdown ? (
              <div className="mx-auto max-w-3xl">
                <SimpleMarkdownRenderer content={activeReportMarkdown} />
              </div>
            ) : (
              <div className="mx-auto flex max-w-md flex-col items-center justify-center gap-3 py-16 text-center">
                <IdeIcon name="research" size={28} className="text-muted-foreground" />
                <p className="typography-meta text-muted-foreground">
                  Enter a question above or run <code className="rounded bg-[var(--surface-elevated)] px-1.5 py-0.5 font-mono text-foreground">/research &lt;topic&gt;</code> to review and edit the research plan before starting.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-border lg:border-t-0 lg:border-s bg-[var(--surface-elevated)] p-3 overflow-y-auto space-y-4">
          <div className="space-y-1.5">
            <h3 className="typography-micro font-medium text-muted-foreground">Sources &amp; Citations</h3>
            {sources.length === 0 ? (
              <p className="typography-micro text-muted-foreground">No sources recorded yet.</p>
            ) : (
              <div className="space-y-1.5">
                {sources.map((src) => (
                  <a
                    key={src.id}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-lg border border-border bg-[var(--surface-background)] p-2.5 hover:border-[var(--interactive-border-hover)]"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate typography-micro font-medium text-primary">
                        {src.title || src.url}
                      </span>
                      <IdeIcon name="external" size={12} className="text-muted-foreground" />
                    </div>
                    {src.snippet || src.excerpts?.[0] ? (
                      <p className="mt-1 line-clamp-2 typography-micro text-muted-foreground">
                        {src.snippet || src.excerpts?.[0]}
                      </p>
                    ) : null}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <h3 className="typography-micro font-medium text-muted-foreground">Key Findings</h3>
            {findings.length === 0 ? (
              <p className="typography-micro text-muted-foreground">No findings extracted yet.</p>
            ) : (
              <div className="space-y-1.5">
                {findings.map((finding) => (
                  <div
                    key={finding.id}
                    className="rounded-lg border border-border bg-[var(--surface-background)] p-2.5 typography-micro text-foreground"
                  >
                    {finding.claim}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
