import React from 'react';
import { cn } from '@/lib/utils';
import {
  openInstructionFile,
  refreshEffectivePreview,
  runInstructionCompare,
  saveInstructionFile,
  useInstructionsInspectorStore,
} from '@/hooks/useInstructionsInspector';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { useIdeSpaceMount } from '@/hooks/useIdeSpaceMount';
import { useIdeStore } from '@/stores/useIdeStore';
import { lintInstructions } from './instructionsLinter';

type EditorMode = 'edit' | 'split' | 'preview';
type RightTab = 'effective' | 'diagnostics' | 'compare';

export const InstructionsStudioSpace: React.FC<{ workspaceDir?: string }> = ({ workspaceDir }) => {
  const effectiveDirectory = useEffectiveDirectory();
  const directory = workspaceDir ?? effectiveDirectory;
  const workspacePaneOpen = useIdeStore((s) => s.workspacePaneOpen);
  const tree = useInstructionsInspectorStore((s) => s.tree);
  const selectedPath = useInstructionsInspectorStore((s) => s.selectedPath);
  const editorContent = useInstructionsInspectorStore((s) => s.editorContent);
  const dirty = useInstructionsInspectorStore((s) => s.dirty);
  const busy = useInstructionsInspectorStore((s) => s.busy);
  const error = useInstructionsInspectorStore((s) => s.error);
  const contextRole = useInstructionsInspectorStore((s) => s.contextRole);
  const contextModelId = useInstructionsInspectorStore((s) => s.contextModelId);
  const effectivePreview = useInstructionsInspectorStore((s) => s.effectivePreview);
  const compareResult = useInstructionsInspectorStore((s) => s.compareResult);
  const setEditorContent = useInstructionsInspectorStore((s) => s.setEditorContent);
  const setState = useInstructionsInspectorStore((s) => s.setState);

  const [editorMode, setEditorMode] = React.useState<EditorMode>('edit');
  const [rightTab, setRightTab] = React.useState<RightTab>('effective');

  useIdeSpaceMount(() => {
    setState({ workspaceDir: directory || '', open: true });
    void refreshEffectivePreview();
  });

  const diagnostics = React.useMemo(
    () =>
      lintInstructions({
        editorContent,
        effectiveText: effectivePreview?.effectiveText ?? '',
        conflicts: effectivePreview?.conflicts,
        tokenEstimate: effectivePreview?.tokenEstimate,
        contextBudgetWarning: effectivePreview?.contextBudgetWarning,
      }),
    [editorContent, effectivePreview],
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--surface-background)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[var(--surface-muted)] px-4 py-2">
        <div className="flex items-center gap-2">
          <span className="typography-ui-label font-semibold text-foreground">Instructions Studio</span>
          <select
            aria-label="Target Role"
            value={contextRole}
            onChange={(e) => {
              setState({ contextRole: e.target.value });
              void refreshEffectivePreview();
            }}
            className="rounded-md border border-border bg-[var(--surface-elevated)] px-2 py-1 typography-micro text-foreground"
          >
            <option value="coordinator">Coordinator</option>
            <option value="worker">Worker</option>
            <option value="verifier">Verifier</option>
            <option value="planner">Planner</option>
          </select>
          <span className="hidden md:inline font-mono typography-micro text-muted-foreground">
            {contextModelId.split('/').pop()}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-md border border-border bg-[var(--surface-elevated)] p-0.5">
            {(['edit', 'split', 'preview'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setEditorMode(m)}
                className={cn(
                  'rounded px-2 py-0.5 typography-micro capitalize',
                  editorMode === m ? 'bg-[var(--interactive-selection)] text-foreground' : 'text-muted-foreground',
                )}
              >
                {m}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!dirty || busy || !selectedPath}
            onClick={() => void saveInstructionFile()}
            className="rounded-md bg-[#2f81f7] px-3 py-1 typography-micro font-medium text-white hover:bg-[#58a6ff] disabled:opacity-40"
          >
            {dirty ? 'Save Layer' : 'Saved'}
          </button>
        </div>
      </div>

      {error ? (
        <div className="border-b border-[var(--status-error-border)] bg-[var(--status-error-background)] px-4 py-1.5 typography-micro text-[var(--status-error)]">
          {error}
        </div>
      ) : null}

      <div
        className={cn(
          'grid min-h-0 flex-1',
          workspacePaneOpen
            ? 'grid-cols-1 lg:grid-cols-[180px_1fr] lg:grid-rows-[1fr_200px]'
            : 'grid-cols-1 lg:grid-cols-[220px_1fr_320px]',
        )}
      >
        <div className="border-b border-border lg:border-b-0 lg:border-e bg-[var(--surface-muted)] p-2.5 overflow-y-auto space-y-4">
          <div className="space-y-1">
            <div className="px-2 typography-micro font-medium text-muted-foreground">Shared Layers</div>
            {(tree?.shared ?? []).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void openInstructionFile(item.path, tree?.workspaceDir)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-start typography-micro transition-colors',
                  selectedPath === item.path
                    ? 'bg-[var(--interactive-selection)] text-foreground'
                    : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
                )}
              >
                <span className="truncate">{item.label}</span>
                {!item.exists ? <span className="text-[10px] text-muted-foreground">new</span> : null}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <div className="px-2 typography-micro font-medium text-muted-foreground">Agent Role Prompts</div>
            {(tree?.roles ?? []).map((item) => (
              <button
                key={item.role}
                type="button"
                onClick={() => void openInstructionFile(item.path, tree?.workspaceDir)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-start typography-micro transition-colors',
                  selectedPath === item.path
                    ? 'bg-[var(--interactive-selection)] text-foreground'
                    : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
                )}
              >
                <span className="truncate capitalize">{item.role}</span>
                {!item.exists ? <span className="text-[10px] text-muted-foreground">new</span> : null}
              </button>
            ))}
          </div>
        </div>

        <div className="flex min-h-0 flex-col overflow-hidden">
          <div className="border-b border-border bg-[var(--surface-elevated)] px-3 py-1.5 font-mono typography-micro text-muted-foreground truncate">
            {selectedPath || 'Select an instruction layer on the left to edit'}
          </div>
          <div className={cn('grid min-h-0 flex-1 overflow-hidden', editorMode === 'split' ? 'grid-cols-2 divide-x divide-border' : 'grid-cols-1')}>
            {editorMode !== 'preview' ? (
              <textarea
                aria-label="Instruction Markdown Editor"
                value={editorContent}
                onChange={(e) => setEditorContent(e.target.value)}
                className="h-full w-full resize-none bg-[var(--surface-background)] p-4 font-mono typography-code text-foreground focus:outline-none"
                placeholder="# Workspace Instructions&#10;Write clear, scoped rules in Markdown…"
              />
            ) : null}
            {editorMode !== 'edit' ? (
              <div className="h-full overflow-y-auto bg-[var(--surface-background)] p-4">
                <pre className="whitespace-pre-wrap font-sans typography-markdown text-foreground">
                  {editorContent || 'Empty layer.'}
                </pre>
              </div>
            ) : null}
          </div>
        </div>

        <div
          className={cn(
            'flex min-h-0 flex-col border-t border-border bg-[var(--surface-elevated)] overflow-hidden',
            workspacePaneOpen ? 'lg:col-span-2' : 'lg:border-t-0 lg:border-s',
          )}
        >
          <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
            {(
              [
                ['effective', 'Combined'],
                ['diagnostics', `Linter (${diagnostics.length})`],
                ['compare', 'Compare'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setRightTab(id);
                  if (id === 'compare') void runInstructionCompare();
                }}
                className={cn(
                  'rounded-md px-2 py-1 typography-micro font-medium transition-colors',
                  rightTab === id
                    ? 'bg-[var(--interactive-selection)] text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-3">
            {rightTab === 'effective' ? (
              <>
                <div className="flex items-center justify-between typography-micro text-muted-foreground tabular-nums">
                  <span>{effectivePreview?.activeLayerCount ?? 0} active layers</span>
                  <span>~{effectivePreview?.tokenEstimate ?? 0} tokens</span>
                </div>
                <pre className="whitespace-pre-wrap rounded-md border border-border bg-[var(--surface-background)] p-3 font-mono typography-micro text-foreground">
                  {effectivePreview?.effectiveText || 'Loading combined prompt…'}
                </pre>
              </>
            ) : null}

            {rightTab === 'diagnostics' ? (
              diagnostics.length === 0 ? (
                <div className="rounded-md border border-[var(--status-success-border)] bg-[var(--status-success-background)] p-3 typography-micro text-[var(--status-success)]">
                  No conflicts, undefined variables, or budget issues detected.
                </div>
              ) : (
                <div className="space-y-2">
                  {diagnostics.map((d, idx) => (
                    <div
                      key={`${d.code}-${idx}`}
                      className={cn(
                        'rounded-md border p-2.5 typography-micro',
                        d.severity === 'error'
                          ? 'border-[var(--status-error-border)] bg-[var(--status-error-background)] text-[var(--status-error)]'
                          : 'border-[var(--status-warning-border)] bg-[var(--status-warning-background)] text-[var(--status-warning)]',
                      )}
                    >
                      {d.message}
                    </div>
                  ))}
                </div>
              )
            ) : null}

            {rightTab === 'compare' ? (
              compareResult ? (
                <div className="space-y-2 typography-micro">
                  <div className="rounded-md border border-border bg-[var(--surface-background)] p-2 tabular-nums">
                    Token delta: {compareResult.tokenDelta > 0 ? `+${compareResult.tokenDelta}` : compareResult.tokenDelta}
                  </div>
                  {compareResult.addedLines.length > 0 ? (
                    <pre className="whitespace-pre-wrap rounded-md border border-border bg-[var(--surface-background)] p-2 font-mono text-[var(--status-success)]">
                      {compareResult.addedLines.map((l) => `+ ${l}`).join('\n')}
                    </pre>
                  ) : null}
                  {compareResult.removedLines.length > 0 ? (
                    <pre className="whitespace-pre-wrap rounded-md border border-border bg-[var(--surface-background)] p-2 font-mono text-[var(--status-error)]">
                      {compareResult.removedLines.map((l) => `- ${l}`).join('\n')}
                    </pre>
                  ) : null}
                </div>
              ) : (
                <div className="typography-micro text-muted-foreground">Computing model comparison…</div>
              )
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};
