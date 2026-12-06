import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ProviderIcon } from '@/components/icons/spleen';
import {
  postSwarmBoardMessage,
  seekSwarmReplay,
  useSwarmWorkspaceStore,
  type SwarmSnapshot,
} from '@/hooks/useSwarmWorkspace';

type Props = {
  swarm: SwarmSnapshot;
};

function renderHighlightedMessage(text: string): React.ReactNode {
  const parts = text.split(/(@[a-zA-Z0-9_-]+)/g);
  return parts.map((part, idx) =>
    part.startsWith('@') ? (
      <span
        key={`${idx}:${part}`}
        className="rounded bg-[var(--status-info-background)] px-1 py-0.5 font-mono text-[11px] text-[var(--status-info)]"
      >
        {part}
      </span>
    ) : (
      <React.Fragment key={`${idx}:${part}`}>{part}</React.Fragment>
    ),
  );
}

export const SwarmBoardTab: React.FC<Props> = ({ swarm }) => {
  const setActiveTab = useSwarmWorkspaceStore((s) => s.setActiveTab);
  const [search, setSearch] = React.useState('');
  const [actorFilter, setActorFilter] = React.useState('all');
  const [draft, setDraft] = React.useState('');
  const [expandedPosts, setExpandedPosts] = React.useState<Record<number, boolean>>({});
  const [sending, setSending] = React.useState(false);

  const normalized = search.trim().toLowerCase();

  const filteredPosts = React.useMemo(
    () =>
      swarm.boardPosts.filter((post) => {
        if (actorFilter !== 'all' && post.actorHandle !== actorFilter) return false;
        if (!normalized) return true;
        return `${post.actorHandle} ${post.actorRole} ${post.message} ${post.kind}`.toLowerCase().includes(normalized);
      }),
    [swarm.boardPosts, actorFilter, normalized],
  );

  const actorHandles = React.useMemo(
    () => Array.from(new Set(swarm.boardPosts.map((p) => p.actorHandle))),
    [swarm.boardPosts],
  );

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setSending(true);
    try {
      await postSwarmBoardMessage(swarm.swarmId, draft.trim(), 'user');
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-[12rem] flex-1">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Board posts, @mentions, or results..."
            className="h-8 text-xs"
          />
        </div>
        <select
          aria-label="Filter by worker"
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value)}
          className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground"
        >
          <option value="all">All actors ({swarm.boardPosts.length})</option>
          {actorHandles.map((handle) => (
            <option key={handle} value={handle}>
              @{handle}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        {filteredPosts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
            No matching Board posts.
          </div>
        ) : (
          filteredPosts.map((post) => {
            const hasDetails = Boolean(post.diffSummary || post.testOutput);
            const expanded = Boolean(expandedPosts[post.postNumber]);
            return (
              <article
                key={post.eventId}
                className="rounded-lg border border-border bg-[var(--surface-elevated)] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                      #{post.postNumber}
                    </span>
                    <ProviderIcon developerId={post.developerId} size={14} />
                    <span className="truncate font-semibold text-foreground">@{post.actorHandle}</span>
                    <span className="rounded bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {post.actorRole}
                    </span>
                    <span className="rounded bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {post.kind}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="text-[10px] text-muted-foreground tabular-nums">
                      {new Date(post.timestamp).toLocaleTimeString()}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => {
                        void seekSwarmReplay(swarm.swarmId, post.sequenceNumber);
                        setActiveTab('graph');
                      }}
                    >
                      Graph Step
                    </Button>
                  </div>
                </div>

                <div className="mt-2 whitespace-pre-wrap leading-relaxed text-foreground">
                  {renderHighlightedMessage(post.message)}
                </div>

                {hasDetails ? (
                  <div className="mt-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px] text-muted-foreground"
                      onClick={() =>
                        setExpandedPosts((prev) => ({ ...prev, [post.postNumber]: !prev[post.postNumber] }))
                      }
                    >
                      {expanded ? 'Hide diff & test output' : 'Show diff & test output'}
                    </Button>
                    {expanded ? (
                      <div className="mt-1.5 flex flex-col gap-1.5">
                        {post.diffSummary ? (
                          <pre className="overflow-x-auto rounded border border-border bg-background p-2 font-mono text-[11px] text-foreground">
                            {post.diffSummary}
                          </pre>
                        ) : null}
                        {post.testOutput ? (
                          <pre className="overflow-x-auto rounded border border-border bg-background p-2 font-mono text-[11px] text-[var(--status-success)]">
                            {post.testOutput}
                          </pre>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })
        )}
      </div>

      <form onSubmit={(e) => void handleSend(e)} className="flex items-center gap-2 border-t border-border pt-3">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Post to public Board (use @handle to wake a standing_by worker)..."
          className="h-8 flex-1 text-xs"
        />
        <Button type="submit" size="sm" className="h-8 px-3 text-xs" disabled={sending || !draft.trim()}>
          Post
        </Button>
      </form>
    </div>
  );
};
