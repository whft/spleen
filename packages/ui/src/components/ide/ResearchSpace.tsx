import React from 'react';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/icon/Icon';
import { SpleenIntelligenceLogo } from '@/components/ui/SpleenIntelligenceLogo';
import { cn } from '@/lib/utils';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';
import { useMissionHubStore } from '@/hooks/useMissionHub';
import { useIdeStore } from '@/stores/useIdeStore';
import { useIdeSpaceMount } from '@/hooks/useIdeSpaceMount';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { useInputStore } from '@/sync/input-store';
import { toast } from '@/components/ui';

interface ResearchSource {
  id: string;
  url: string;
  title?: string;
  snippet?: string;
}

interface ResearchFinding {
  id: string;
  claim: string;
  confidence?: string;
}

export const ResearchSpace: React.FC = () => {
  const researchSessions = useMissionHubStore((s) => s.researchSessions);
  const activeReportMarkdown = useMissionHubStore((s) => s.activeReportMarkdown);
  const startResearch = useMissionHubStore((s) => s.startResearch);
  const loadResearchReport = useMissionHubStore((s) => s.loadResearchReport);
  const refreshAll = useMissionHubStore((s) => s.refreshAll);
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);

  const [query, setQuery] = React.useState('');
  const [selectedSessionId, setSelectedSessionId] = React.useState<string | null>(null);
  const [sources, setSources] = React.useState<ResearchSource[]>([]);
  const [findings, setFindings] = React.useState<ResearchFinding[]>([]);
  const [busy, setBusy] = React.useState(false);

  useIdeSpaceMount(() => {
    void refreshAll();
  });

  const selectSession = React.useCallback(
    async (sessionId: string) => {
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

  const handleStart = async () => {
    const q = query.trim();
    if (!q || busy) return;
    setBusy(true);
    try {
      await startResearch(q);
      setQuery('');
    } finally {
      setBusy(false);
    }
  };

  const handleSendToConversation = () => {
    if (!activeReportMarkdown) return;
    setActiveSpace('conversations');
    useSessionUIStore.getState().openNewSessionDraft();
    useInputStore.getState().setPendingInputText(
      `Use this research report as context:\n\n${activeReportMarkdown.slice(0, 4000)}`,
    );
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--surface-background)]">
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-[var(--surface-muted)] px-4 py-2">
        <SpleenIntelligenceLogo size={16} variant="auto" active={busy} state={busy ? 'thinking' : 'idle'} />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void handleStart();
            }
          }}
          placeholder="Ask a deep research question (multi-source synthesis with citations)…"
          className="h-7 min-w-[260px] flex-1 max-w-2xl bg-[var(--surface-elevated)] typography-ui-label"
        />
        <button
          type="button"
          disabled={!query.trim() || busy}
          onClick={() => void handleStart()}
          className="rounded-md bg-[#2f81f7] px-3 py-1 typography-micro font-medium text-white hover:bg-[#58a6ff] disabled:opacity-40"
        >
          Run Research
        </button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[240px_1fr_300px]">
        <div className="border-b border-border lg:border-b-0 lg:border-e bg-[var(--surface-muted)] p-2 overflow-y-auto space-y-1">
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
                  'flex w-full flex-col gap-0.5 rounded-md px-2.5 py-2 text-start transition-colors',
                  selectedSessionId === session.id || activeSessionId === session.id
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
            <span className="typography-ui-label font-semibold text-foreground">Synthesized Report</span>
            <div className="flex items-center gap-2">
              {activeReportMarkdown ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(activeReportMarkdown);
                      toast.success('Copied report markdown');
                    }}
                    className="rounded border border-border bg-[var(--surface-background)] px-2 py-0.5 typography-micro text-foreground hover:bg-[var(--surface-subtle)]"
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={handleSendToConversation}
                    className="rounded bg-[#2f81f7] px-2 py-0.5 typography-micro font-medium text-white hover:bg-[#58a6ff]"
                  >
                    Send to Chat
                  </button>
                </>
              ) : null}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            {activeReportMarkdown ? (
              <pre className="whitespace-pre-wrap font-sans typography-markdown leading-relaxed text-foreground">
                {activeReportMarkdown}
              </pre>
            ) : (
              <div className="py-12 text-center typography-meta text-muted-foreground">
                Select a research session or run a new query above.
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-border lg:border-t-0 lg:border-s bg-[var(--surface-elevated)] p-3 overflow-y-auto space-y-4">
          <div className="space-y-1.5">
            <h3 className="typography-micro font-medium text-muted-foreground">Sources &amp; Citations</h3>
            {sources.length === 0 ? (
              <p className="typography-micro text-muted-foreground">No sources recorded for this session.</p>
            ) : (
              <div className="space-y-1.5">
                {sources.map((src) => (
                  <a
                    key={src.id}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-md border border-border bg-[var(--surface-background)] p-2 hover:border-[var(--interactive-border-hover)]"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate typography-micro font-medium text-primary">
                        {src.title || src.url}
                      </span>
                      <Icon name="external-link" className="size-3 shrink-0 text-muted-foreground" />
                    </div>
                    {src.snippet ? (
                      <p className="mt-1 line-clamp-2 typography-micro text-muted-foreground">{src.snippet}</p>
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
                    className="rounded-md border border-border bg-[var(--surface-background)] p-2 typography-micro text-foreground"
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
