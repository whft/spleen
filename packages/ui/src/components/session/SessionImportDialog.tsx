import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  discoverSessions,
  executeSessionImport,
  previewSelectedSession,
  useSessionImportLifecycle,
  useSessionImportStore,
  type ImportProvider,
} from '@/hooks/useSessionImportDialog';

const PROVIDERS: Array<{ id: ImportProvider; label: string }> = [
  { id: 'all', label: 'All Tools' },
  { id: 'claude', label: 'Claude Code' },
  { id: 'codex', label: 'Codex CLI' },
  { id: 'copilot', label: 'Copilot CLI' },
  { id: 'gemini', label: 'Gemini CLI' },
];

export const SessionImportDialog: React.FC = () => {
  useSessionImportLifecycle();
  const open = useSessionImportStore((s) => s.open);
  const mode = useSessionImportStore((s) => s.mode);
  const provider = useSessionImportStore((s) => s.provider);
  const filePathOrId = useSessionImportStore((s) => s.filePathOrId);
  const discovered = useSessionImportStore((s) => s.discovered);
  const clis = useSessionImportStore((s) => s.clis);
  const preview = useSessionImportStore((s) => s.preview);
  const busy = useSessionImportStore((s) => s.busy);
  const error = useSessionImportStore((s) => s.error);
  const closeDialog = useSessionImportStore((s) => s.closeDialog);
  const setMode = useSessionImportStore((s) => s.setMode);
  const setProvider = useSessionImportStore((s) => s.setProvider);
  const setFilePathOrId = useSessionImportStore((s) => s.setFilePathOrId);
  const setRawText = useSessionImportStore((s) => s.setRawText);

  if (!open) return null;

  const onFilePick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setFilePathOrId(file.name);
    setRawText(text);
    void previewSelectedSession();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div
        role="dialog"
        aria-label="Import or Resume External AI Session"
        className="oc-window-corners oc-modal-shadow bg-background w-full max-w-3xl max-h-[86vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-border/60 px-5 py-3.5">
          <div>
            <h2 className="typography-ui-header font-semibold text-foreground">
              {mode === 'resume' ? 'Resume External AI Session' : 'Import External AI Session'}
            </h2>
            <p className="typography-micro text-muted-foreground">
              Bring conversations from Claude Code, OpenAI Codex CLI, GitHub Copilot CLI, or Google Gemini CLI into Spleen with secrets redacted.
            </p>
          </div>
          <Button size="xs" variant="ghost" onClick={closeDialog}>Close</Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 px-5 py-2.5">
          <div className="flex flex-wrap gap-1.5">
            {PROVIDERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setProvider(item.id)}
                className={`rounded-md px-2.5 py-1 typography-micro font-medium transition-colors ${
                  provider === item.id
                    ? 'oc-selected text-interactive-selection-foreground'
                    : 'oc-tile text-muted-foreground hover:bg-interactive-hover hover:text-foreground'
                }`}
              >
                {item.label}
                {item.id !== 'all' && clis[item.id] ? ' · CLI' : ''}
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            <Button size="xs" variant={mode === 'import' ? 'default' : 'outline'} onClick={() => setMode('import')}>
              Import
            </Button>
            <Button size="xs" variant={mode === 'resume' ? 'default' : 'outline'} onClick={() => setMode('resume')}>
              Resume
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={filePathOrId}
              onChange={(e) => {
                setRawText('');
                setFilePathOrId(e.target.value);
              }}
              placeholder="Paste session ID or transcript path (~/.claude/projects/.../session.jsonl)"
              className="flex-1 min-w-[240px]"
            />
            <label className="inline-flex cursor-pointer items-center rounded-md border border-border/70 bg-background/60 px-3 py-1.5 typography-micro font-medium text-foreground hover:bg-interactive-hover/40">
              Choose .json/.jsonl
              <input type="file" accept=".json,.jsonl" className="hidden" onChange={(e) => void onFilePick(e)} />
            </label>
            <Button size="sm" variant="outline" disabled={busy || !filePathOrId.trim()} onClick={() => void previewSelectedSession()}>
              Dry-Run Preview
            </Button>
          </div>

          {error ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 typography-micro text-destructive flex items-center justify-between gap-2">
              <span>{error}</span>
              {error.includes('Import Anyway') ? (
                <Button size="xs" variant="outline" onClick={() => void executeSessionImport(true)}>Import Anyway</Button>
              ) : null}
            </div>
          ) : null}

          {preview ? (
            <div className="oc-tile rounded-lg p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="oc-tile-inset rounded px-1.5 py-0.5 typography-micro text-primary">{preview.providerLabel}</span>
                  <span className="typography-ui-label font-semibold text-foreground">{preview.title}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="oc-tile-inset rounded px-1.5 py-0.5 typography-micro">{preview.messageCount} messages</span>
                  <span className="oc-tile-inset rounded px-1.5 py-0.5 typography-micro">{preview.toolCallCount} tool calls</span>
                  {preview.model ? <span className="oc-tile-inset rounded px-1.5 py-0.5 typography-micro">{preview.model}</span> : null}
                  {preview.alreadyImported ? <span className="oc-tile-inset rounded px-1.5 py-0.5 typography-micro text-[var(--status-warning)]">Already imported</span> : null}
                </div>
              </div>
              {preview.directory ? (
                <div className="font-mono text-[11px] text-muted-foreground">Project: {preview.directory}</div>
              ) : null}
              {preview.detectedGoal ? (
                <div className="rounded bg-primary/10 px-2.5 py-1.5 typography-micro text-foreground">
                  Detected Goal (will not auto-run): {preview.detectedGoal}
                </div>
              ) : null}
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {preview.sampleMessages.map((msg, idx) => (
                  <div key={`${idx}-${msg.role}`} className="rounded border border-border/40 bg-background/50 px-2.5 py-1.5">
                    <div className="typography-micro font-semibold uppercase text-muted-foreground">{msg.role}</div>
                    <div className="typography-micro text-foreground line-clamp-2">{msg.preview}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="typography-ui-label font-medium text-foreground">
                Discovered Local Sessions ({discovered.length})
              </span>
              <Button size="xs" variant="ghost" disabled={busy} onClick={() => void discoverSessions(provider)}>
                Refresh
              </Button>
            </div>
            {discovered.length === 0 ? (
              <div className="oc-tile rounded-lg p-4 text-center typography-micro text-muted-foreground">
                No local transcripts found in default tool folders. Use "Choose .json/.jsonl" or paste a transcript path above.
              </div>
            ) : (
              <div className="grid gap-1.5 max-h-56 overflow-y-auto">
                {discovered.map((item) => (
                  <button
                    key={`${item.provider}:${item.filePath}`}
                    type="button"
                    onClick={() => {
                      setRawText('');
                      setProvider(item.provider);
                      setFilePathOrId(item.filePath);
                      void previewSelectedSession();
                    }}
                    className={`oc-tile rounded-lg flex items-center justify-between gap-3 px-3 py-2 text-start transition-colors ${
                      filePathOrId === item.filePath ? 'oc-selected' : 'hover:bg-interactive-hover'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="oc-tile-inset rounded px-1.5 py-0.5 typography-micro uppercase">{item.provider}</span>
                        <span className="typography-ui-label font-medium text-foreground truncate">{item.title}</span>
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground truncate">{item.filePath}</div>
                    </div>
                    <span className="typography-micro text-muted-foreground shrink-0">
                      {Math.max(1, Math.round(item.sizeBytes / 1024))} KB
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border/60 px-5 py-3">
          <span className="typography-micro text-muted-foreground">
            Secrets & API keys are automatically redacted. Historical shell commands are never auto-executed.
          </span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button
              size="sm"
              disabled={busy || !filePathOrId.trim()}
              onClick={() => void executeSessionImport(false)}
            >
              {mode === 'resume' ? 'Resume in Spleen' : 'Import into Spleen'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
