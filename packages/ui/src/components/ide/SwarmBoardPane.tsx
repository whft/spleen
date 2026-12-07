import React from 'react';
import { Input } from '@/components/ui/input';
import { IdeIcon } from './IdeIcon';
import { PixelBeeSprite } from '@/components/swarm/PixelBeeSprite';
import { formatSwarmHandle, memberBeeState } from './swarmBeeState';
import { cn } from '@/lib/utils';
import {
  postSwarmBoardMessage,
  resolveSwarmApproval,
  useSwarmWorkspaceStore,
} from '@/hooks/useSwarmWorkspace';

export const SwarmBoardPane: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const activeSwarm = useSwarmWorkspaceStore((s) => s.activeSwarm);
  const [message, setMessage] = React.useState('');
  const [sending, setSending] = React.useState(false);

  if (!activeSwarm) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center typography-meta text-muted-foreground">
        No active swarm. Run <code className="mx-1 font-mono text-primary">/swarm &lt;task&gt;</code> to launch workers.
      </div>
    );
  }

  const handleSend = async () => {
    const text = message.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await postSwarmBoardMessage(activeSwarm.swarmId, text, 'user');
      setMessage('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--surface-background)]">
      {activeSwarm.openApprovals.length > 0 ? (
        <div className="space-y-1.5 border-b border-border bg-[var(--surface-elevated)] px-3 py-2">
          {activeSwarm.openApprovals.map((approval) => (
            <div
              key={approval.approvalId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--status-warning-border)] bg-[var(--status-warning-background)] px-2.5 py-1.5"
            >
              <div className="min-w-0 flex-1">
                <span className="font-mono typography-micro font-semibold text-foreground">
                  @{approval.memberHandle.replace(/^@+/, '')}
                </span>{' '}
                <span className="typography-micro text-foreground">{approval.summary}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void resolveSwarmApproval(activeSwarm.swarmId, approval.approvalId, true)}
                  className="rounded bg-[var(--status-success)] px-2 py-0.5 typography-micro font-medium text-[#0b0c0e]"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => void resolveSwarmApproval(activeSwarm.swarmId, approval.approvalId, false)}
                  className="rounded border border-border bg-[var(--surface-background)] px-2 py-0.5 typography-micro text-foreground"
                >
                  Deny
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div className={cn('min-h-0 flex-1 overflow-y-auto divide-y divide-border', compact ? 'px-3 py-2' : 'px-4 py-3')}>
        {activeSwarm.boardPosts.length === 0 ? (
          <div className="py-8 text-center typography-meta text-muted-foreground">
            Waiting for coordinator and workers to post to the board…
          </div>
        ) : (
          activeSwarm.boardPosts.map((post) => {
            const member = activeSwarm.members.find((m) => m.memberId === post.actorId || m.handle === post.actorHandle);
            const beeState = member
              ? memberBeeState(member)
              : post.actorRole === 'verifier'
                ? 'reviewing'
                : 'messaging';
            return (
              <div key={post.eventId} className="py-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {post.actorRole === 'user' ? (
                      <span className="inline-flex size-5 items-center justify-center rounded-md bg-[var(--interactive-selection)] typography-micro font-semibold text-foreground">
                        U
                      </span>
                    ) : (
                      <PixelBeeSprite state={beeState} size={18} className="shrink-0" />
                    )}
                    <span className="font-mono typography-micro font-semibold text-primary">
                      {formatSwarmHandle(post.actorHandle)}
                    </span>
                    <span className="typography-micro text-muted-foreground">{post.actorRole}</span>
                    {post.modelId ? (
                      <span className="rounded bg-[var(--surface-elevated)] px-1.5 py-px font-mono text-[10px] text-muted-foreground">
                        {post.modelId.split('/').pop()}
                      </span>
                    ) : null}
                  </div>
                  <span className="tabular-nums typography-micro text-muted-foreground">
                    #{post.postNumber}
                  </span>
                </div>

                <p className="whitespace-pre-wrap typography-ui-label text-foreground">{post.message}</p>

                {post.diffSummary ? (
                  <pre className="overflow-x-auto rounded-md border border-border bg-[var(--surface-elevated)] p-2 font-mono typography-micro text-[var(--status-success)]">
                    {post.diffSummary}
                  </pre>
                ) : null}
                {post.testOutput ? (
                  <pre className="overflow-x-auto rounded-md border border-border bg-[var(--surface-elevated)] p-2 font-mono typography-micro text-muted-foreground">
                    {post.testOutput}
                  </pre>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-border bg-[var(--surface-elevated)] px-3 py-2">
        <Input
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void handleSend();
            }
          }}
          placeholder="Post to swarm board (@worker, @verifier)…"
          className="h-8 flex-1 bg-[var(--surface-background)] typography-ui-label"
        />
        <button
          type="button"
          disabled={!message.trim() || sending}
          onClick={() => void handleSend()}
          aria-label="Send board message"
          className="spleen-send-circle inline-flex size-8 shrink-0 items-center justify-center disabled:opacity-40"
        >
          <IdeIcon name="send" size={16} />
        </button>
      </div>
    </div>
  );
};
