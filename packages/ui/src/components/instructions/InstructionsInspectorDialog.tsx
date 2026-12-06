import React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { ProviderIcon, SpleenMark, SwarmBeeIcon } from '@/components/icons/spleen';
import { cn } from '@/lib/utils';
import {
  openInstructionFile,
  refreshEffectivePreview,
  runInstructionCompare,
  saveInstructionFile,
  useInstructionsInspectorStore,
  type InspectorMode,
} from '@/hooks/useInstructionsInspector';
import { useHostedPlatformStore } from '@/hooks/useHostedPlatform';

const STARTER_TEMPLATE = `---
mode: append
enabled: true
priority: 10
---

# Custom Instructions

- Keep changes focused, minimal, and verified by tests.
- Follow existing workspace architecture and conventions.
`;

const MODES: readonly { id: InspectorMode; label: string }[] = [
  { id: 'edit', label: 'Edit' },
  { id: 'preview', label: 'Effective Preview' },
  { id: 'compare', label: 'Compare' },
];

export const InstructionsInspectorDialog: React.FC = () => {
  const open = useInstructionsInspectorStore((s) => s.open);
  const closeInspector = useInstructionsInspectorStore((s) => s.closeInspector);
  const mode = useInstructionsInspectorStore((s) => s.mode);
  const setMode = useInstructionsInspectorStore((s) => s.setMode);
  const tree = useInstructionsInspectorStore((s) => s.tree);
  const selectedPath = useInstructionsInspectorStore((s) => s.selectedPath);
  const editorContent = useInstructionsInspectorStore((s) => s.editorContent);
  const setEditorContent = useInstructionsInspectorStore((s) => s.setEditorContent);
  const dirty = useInstructionsInspectorStore((s) => s.dirty);
  const effectivePreview = useInstructionsInspectorStore((s) => s.effectivePreview);
  const contextProviderId = useInstructionsInspectorStore((s) => s.contextProviderId);
  const contextModelId = useInstructionsInspectorStore((s) => s.contextModelId);
  const contextRole = useInstructionsInspectorStore((s) => s.contextRole);
  const compareModelA = useInstructionsInspectorStore((s) => s.compareModelA);
  const compareModelB = useInstructionsInspectorStore((s) => s.compareModelB);
  const compareResult = useInstructionsInspectorStore((s) => s.compareResult);
  const busy = useInstructionsInspectorStore((s) => s.busy);
  const error = useInstructionsInspectorStore((s) => s.error);
  const setState = useInstructionsInspectorStore((s) => s.setState);

  const gateways = useHostedPlatformStore((s) => s.gateways);
  const groups = useHostedPlatformStore((s) => s.groups);

  const allModels = React.useMemo(
    () => [
      ...groups.no_account_free,
      ...groups.free_daily_api,
      ...groups.hour_metered_unmetered,
      ...groups.connected_paid,
    ],
    [groups],
  );

  const openProviderOverride = (gatewayId: string) => {
    if (!tree) return;
    const slug = gatewayId.replace(/[^a-zA-Z0-9._-]+/g, '-');
    const target = `${tree.agentsDir}/${slug}.AGENTS.md`;
    setState({ contextProviderId: gatewayId, mode: 'edit' });
    void openInstructionFile(target, tree.workspaceDir);
  };

  const openModelOverride = (modelId: string, gatewayId: string) => {
    if (!tree) return;
    const slug = modelId.replace(/[^a-zA-Z0-9._-]+/g, '-');
    const target = `${tree.agentsDir}/${slug}.AGENTS.md`;
    setState({ contextProviderId: gatewayId, contextModelId: modelId, mode: 'edit' });
    void openInstructionFile(target, tree.workspaceDir);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) closeInspector(); }}>
      <DialogContent className="flex h-[84vh] w-[min(96vw,64rem)] max-w-none flex-col gap-0 overflow-hidden border-border bg-background p-0">
        <DialogHeader className="border-b border-border px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <SpleenMark size={20} />
              <div>
                <DialogTitle className="text-base font-semibold text-foreground">AGENTS.md Instruction Inspector</DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  4-layer deterministic cascade: Global → Workspace/Directory → Provider → Model → Role.
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-border bg-[var(--surface-elevated)] p-0.5">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={cn(
                    'rounded-md px-3 py-1 text-xs font-medium transition-colors',
                    mode === m.id
                      ? 'bg-[var(--interactive-selection)] text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <aside className="flex w-64 shrink-0 flex-col border-e border-border bg-[var(--surface-subtle)]">
            <ScrollableOverlay className="min-h-0 flex-1 p-3">
              <div className="flex flex-col gap-4 text-xs">
                <section className="flex flex-col gap-1">
                  <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Shared Layers
                  </div>
                  {(tree?.shared ?? []).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setMode('edit');
                        void openInstructionFile(item.path, tree?.workspaceDir);
                      }}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-start transition-colors',
                        selectedPath === item.path
                          ? 'bg-[var(--interactive-selection)] text-foreground'
                          : 'text-muted-foreground hover:bg-[var(--interactive-hover)] hover:text-foreground',
                      )}
                    >
                      <span className="truncate">{item.label}</span>
                      <span
                        className={cn(
                          'size-1.5 shrink-0 rounded-full',
                          item.exists ? 'bg-[var(--status-success)]' : 'bg-border',
                        )}
                      />
                    </button>
                  ))}
                </section>

                <section className="flex flex-col gap-1">
                  <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    By Provider
                  </div>
                  {gateways.slice(0, 8).map((gw) => (
                    <button
                      key={gw.id}
                      type="button"
                      onClick={() => openProviderOverride(gw.id)}
                      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-start text-muted-foreground hover:bg-[var(--interactive-hover)] hover:text-foreground"
                    >
                      <ProviderIcon developerId={gw.id} size={14} />
                      <span className="truncate">{gw.name}</span>
                    </button>
                  ))}
                </section>

                <section className="flex flex-col gap-1">
                  <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    By Role
                  </div>
                  {(tree?.roles ?? []).map((roleItem) => (
                    <button
                      key={roleItem.role}
                      type="button"
                      onClick={() => {
                        setState({ contextRole: roleItem.role, mode: 'edit' });
                        void openInstructionFile(roleItem.path, tree?.workspaceDir);
                      }}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-start transition-colors',
                        selectedPath === roleItem.path
                          ? 'bg-[var(--interactive-selection)] text-foreground'
                          : 'text-muted-foreground hover:bg-[var(--interactive-hover)] hover:text-foreground',
                      )}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <SwarmBeeIcon state="active" size={13} />
                        <span className="capitalize">{roleItem.role}</span>
                      </span>
                      <span
                        className={cn(
                          'size-1.5 shrink-0 rounded-full',
                          roleItem.exists ? 'bg-[var(--status-success)]' : 'bg-border',
                        )}
                      />
                    </button>
                  ))}
                </section>

                <section className="flex flex-col gap-1">
                  <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    By Model (Quick Overrides)
                  </div>
                  {allModels.slice(0, 8).map((model) => (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => openModelOverride(model.id, model.gatewayId)}
                      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-start text-muted-foreground hover:bg-[var(--interactive-hover)] hover:text-foreground"
                    >
                      <ProviderIcon developerId={model.developerId} size={14} />
                      <span className="truncate">{model.displayName}</span>
                    </button>
                  ))}
                </section>

                {(tree?.skills?.length ?? 0) > 0 ? (
                  <section className="flex flex-col gap-1">
                    <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Detected Skills ({tree?.skills.length})
                    </div>
                    {(tree?.skills ?? []).map((skill) => (
                      <div key={skill.path} className="truncate px-2 py-1 text-[11px] text-muted-foreground">
                        {skill.name}
                      </div>
                    ))}
                  </section>
                ) : null}
              </div>
            </ScrollableOverlay>
          </aside>

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {error ? (
              <div className="border-b border-[var(--status-error-border)] bg-[var(--status-error-background)] px-4 py-2 text-xs text-[var(--status-error)]">
                {error}
              </div>
            ) : null}

            {mode === 'edit' ? (
              <div className="flex min-h-0 flex-1 flex-col p-4">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs text-foreground">
                      {selectedPath || 'Select an instruction file on the start rail'}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Supports YAML frontmatter (`appliesTo`, `mode: append|override`, `enabled`, `priority`) and safe `@./path` imports.
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {!editorContent.trim() ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs"
                        onClick={() => setEditorContent(STARTER_TEMPLATE)}
                      >
                        Insert Template
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      className="h-7 px-3 text-xs"
                      disabled={busy || !selectedPath || !dirty}
                      onClick={() => void saveInstructionFile()}
                    >
                      {busy ? 'Saving...' : 'Save Atomically'}
                    </Button>
                  </div>
                </div>
                <Textarea
                  value={editorContent}
                  onChange={(e) => setEditorContent(e.target.value)}
                  placeholder="Write markdown instructions for this layer..."
                  className="min-h-0 flex-1 resize-none font-mono text-xs leading-relaxed"
                />
              </div>
            ) : null}

            {mode === 'preview' ? (
              <ScrollableOverlay className="min-h-0 flex-1 p-4">
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-[var(--surface-elevated)] p-3 text-xs">
                    <select
                      aria-label="Preview model"
                      value={contextModelId}
                      onChange={(e) => {
                        const modelId = e.target.value;
                        setState({ contextModelId: modelId, contextProviderId: modelId.split('::')[0] || contextProviderId });
                        void refreshEffectivePreview();
                      }}
                      className="h-8 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground"
                    >
                      <option value={contextModelId}>{contextModelId}</option>
                      {allModels
                        .filter((m) => m.id !== contextModelId)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.displayName} ({m.gatewayId})
                          </option>
                        ))}
                    </select>
                    <select
                      aria-label="Preview role"
                      value={contextRole}
                      onChange={(e) => {
                        setState({ contextRole: e.target.value });
                        void refreshEffectivePreview();
                      }}
                      className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground"
                    >
                      {['planner', 'executor', 'coordinator', 'worker', 'verifier', 'researcher'].map((r) => (
                        <option key={r} value={r}>
                          Role: {r}
                        </option>
                      ))}
                    </select>
                    <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" onClick={() => void refreshEffectivePreview()}>
                      Re-Resolve
                    </Button>
                  </div>

                  {effectivePreview ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                        <span className="font-medium text-foreground">
                          {effectivePreview.activeLayerCount} active layers · ~{effectivePreview.tokenEstimate} tokens
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          sha256:{effectivePreview.contentHash.slice(0, 12)}
                        </span>
                      </div>

                      <div className="rounded-md border border-border bg-[var(--surface-elevated)] px-3 py-2 text-[11px] text-muted-foreground">
                        {effectivePreview.providerSystemPromptNote}
                      </div>

                      {effectivePreview.contextBudgetWarning ? (
                        <div className="rounded-md border border-[var(--status-warning-border)] bg-[var(--status-warning-background)] px-3 py-2 text-xs text-[var(--status-warning)]">
                          {effectivePreview.contextBudgetWarning}
                        </div>
                      ) : null}

                      <div className="flex flex-wrap gap-1.5">
                        {effectivePreview.layers.map((layer, idx) => (
                          <span
                            key={`${idx}:${layer.path}`}
                            className="rounded-md border border-border bg-[var(--surface-elevated)] px-2 py-1 text-[11px] text-foreground"
                          >
                            {idx + 1}. {layer.label} ({layer.mode})
                          </span>
                        ))}
                      </div>

                      {effectivePreview.errors.length > 0 ? (
                        <div className="rounded-md border border-[var(--status-error-border)] bg-[var(--status-error-background)] p-2.5 text-xs text-[var(--status-error)]">
                          {effectivePreview.errors.map((err, idx) => (
                            <div key={idx}>{err.path}: {err.message}</div>
                          ))}
                        </div>
                      ) : null}

                      <pre className="whitespace-pre-wrap rounded-lg border border-border bg-[var(--surface-elevated)] p-3 font-mono text-xs leading-relaxed text-foreground">
                        {effectivePreview.effectiveText || '(No active instruction content resolved for this context.)'}
                      </pre>
                    </>
                  ) : null}
                </div>
              </ScrollableOverlay>
            ) : null}

            {mode === 'compare' ? (
              <ScrollableOverlay className="min-h-0 flex-1 p-4">
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-[var(--surface-elevated)] p-3 text-xs">
                    <select
                      aria-label="Compare model A"
                      value={compareModelA}
                      onChange={(e) => setState({ compareModelA: e.target.value })}
                      className="h-8 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground"
                    >
                      <option value={compareModelA}>{compareModelA}</option>
                      {allModels
                        .filter((m) => m.id !== compareModelA)
                        .map((m) => (
                          <option key={`a:${m.id}`} value={m.id}>
                            {m.displayName} ({m.gatewayId})
                          </option>
                        ))}
                    </select>
                    <span className="text-muted-foreground">vs</span>
                    <select
                      aria-label="Compare model B"
                      value={compareModelB}
                      onChange={(e) => setState({ compareModelB: e.target.value })}
                      className="h-8 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground"
                    >
                      <option value={compareModelB}>{compareModelB}</option>
                      {allModels
                        .filter((m) => m.id !== compareModelB)
                        .map((m) => (
                          <option key={`b:${m.id}`} value={m.id}>
                            {m.displayName} ({m.gatewayId})
                          </option>
                        ))}
                    </select>
                    <Button size="sm" className="h-8 px-3 text-xs" onClick={() => void runInstructionCompare()}>
                      Compare
                    </Button>
                  </div>

                  {compareResult ? (
                    <>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="rounded-lg border border-border bg-[var(--surface-elevated)] p-3 text-xs tabular-nums">
                          <div className="font-semibold text-foreground">{compareResult.left.label}</div>
                          <div className="mt-1 text-muted-foreground">
                            {compareResult.left.layerCount} layers · ~{compareResult.left.tokenEstimate} tokens
                          </div>
                        </div>
                        <div className="rounded-lg border border-border bg-[var(--surface-elevated)] p-3 text-xs tabular-nums">
                          <div className="font-semibold text-foreground">{compareResult.right.label}</div>
                          <div className="mt-1 text-muted-foreground">
                            {compareResult.right.layerCount} layers · ~{compareResult.right.tokenEstimate} tokens (delta {compareResult.tokenDelta >= 0 ? `+${compareResult.tokenDelta}` : compareResult.tokenDelta})
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="rounded-lg border border-border bg-[var(--surface-elevated)] p-3">
                          <div className="mb-1.5 text-[11px] font-semibold text-[var(--status-error)]">
                            Removed Lines ({compareResult.removedLines.length})
                          </div>
                          <pre className="max-h-60 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-muted-foreground">
                            {compareResult.removedLines.length > 0 ? compareResult.removedLines.join('\n') : 'None'}
                          </pre>
                        </div>
                        <div className="rounded-lg border border-border bg-[var(--surface-elevated)] p-3">
                          <div className="mb-1.5 text-[11px] font-semibold text-[var(--status-success)]">
                            Added Lines ({compareResult.addedLines.length})
                          </div>
                          <pre className="max-h-60 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-foreground">
                            {compareResult.addedLines.length > 0 ? compareResult.addedLines.join('\n') : 'None'}
                          </pre>
                        </div>
                      </div>
                    </>
                  ) : null}
                </div>
              </ScrollableOverlay>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
