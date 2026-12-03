import React from 'react';
import { create } from 'zustand';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { toast } from '@/components/ui';

export type ImportProvider = 'all' | 'claude' | 'codex' | 'copilot' | 'gemini';
export type ImportActionMode = 'import' | 'resume';

export type DiscoveredExternalSession = {
  provider: Exclude<ImportProvider, 'all'>;
  sessionId: string;
  title: string;
  filePath: string;
  sizeBytes: number;
  updatedAt: string;
};

export type ImportPreviewResult = {
  ok: boolean;
  provider: string;
  providerLabel: string;
  externalSessionId: string | null;
  filePath: string | null;
  title: string;
  directory: string | null;
  model: string | null;
  messageCount: number;
  toolCallCount: number;
  detectedGoal: string | null;
  contentHash: string;
  alreadyImported: boolean;
  existingSpleenSessionId: string | null;
  sampleMessages: Array<{ role: string; preview: string; timestamp: string | null }>;
};

type SessionImportStore = {
  open: boolean;
  mode: ImportActionMode;
  provider: ImportProvider;
  filePathOrId: string;
  rawText: string;
  directory: string;
  discovered: DiscoveredExternalSession[];
  clis: Record<string, string | null>;
  preview: ImportPreviewResult | null;
  busy: boolean;
  error: string | null;
  openDialog: (opts?: { mode?: ImportActionMode; provider?: ImportProvider; filePathOrId?: string; directory?: string }) => void;
  closeDialog: () => void;
  setMode: (mode: ImportActionMode) => void;
  setProvider: (provider: ImportProvider) => void;
  setFilePathOrId: (value: string) => void;
  setRawText: (value: string) => void;
  setPreview: (preview: ImportPreviewResult | null) => void;
  setDiscovered: (sessions: DiscoveredExternalSession[], clis: Record<string, string | null>) => void;
  setBusy: (busy: boolean) => void;
  setError: (error: string | null) => void;
};

export const useSessionImportStore = create<SessionImportStore>((set) => ({
  open: false,
  mode: 'import',
  provider: 'all',
  filePathOrId: '',
  rawText: '',
  directory: '',
  discovered: [],
  clis: {},
  preview: null,
  busy: false,
  error: null,
  openDialog: (opts) => set({
    open: true,
    mode: opts?.mode ?? 'import',
    provider: opts?.provider ?? 'all',
    filePathOrId: opts?.filePathOrId ?? '',
    directory: opts?.directory ?? '',
    rawText: '',
    preview: null,
    error: null,
  }),
  closeDialog: () => set({ open: false, preview: null, error: null }),
  setMode: (mode) => set({ mode, error: null }),
  setProvider: (provider) => set({ provider, preview: null, error: null }),
  setFilePathOrId: (filePathOrId) => set({ filePathOrId, error: null }),
  setRawText: (rawText) => set({ rawText, error: null }),
  setPreview: (preview) => set({ preview }),
  setDiscovered: (discovered, clis) => set({ discovered, clis }),
  setBusy: (busy) => set({ busy }),
  setError: (error) => set({ error }),
}));

export async function discoverSessions(provider: ImportProvider = 'all') {
  const store = useSessionImportStore.getState();
  store.setBusy(true);
  store.setError(null);
  try {
    const resolver = getRuntimeUrlResolver();
    const res = await runtimeFetch(resolver.api(`/api/session-import/discover?provider=${encodeURIComponent(provider)}`));
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Failed to discover local sessions');
    }
    store.setDiscovered(Array.isArray(data.sessions) ? data.sessions : [], data.clis || {});
  } catch (err) {
    store.setError(err instanceof Error ? err.message : 'Discovery failed');
  } finally {
    store.setBusy(false);
  }
}

const buildRequestPayload = () => {
  const state = useSessionImportStore.getState();
  const input = state.filePathOrId.trim();
  const looksLikePath = input.includes('/') || input.includes('\\') || input.endsWith('.json') || input.endsWith('.jsonl');
  return {
    provider: state.provider === 'all' ? 'auto' : state.provider,
    filePath: !state.rawText && looksLikePath ? input : undefined,
    sessionId: !state.rawText && !looksLikePath && input ? input : undefined,
    rawText: state.rawText || undefined,
    directory: state.directory || undefined,
  };
};

export async function previewSelectedSession() {
  const store = useSessionImportStore.getState();
  store.setBusy(true);
  store.setError(null);
  try {
    const resolver = getRuntimeUrlResolver();
    const res = await runtimeFetch(resolver.api('/api/session-import/preview'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildRequestPayload()),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Could not preview transcript');
    }
    store.setPreview(data);
  } catch (err) {
    store.setError(err instanceof Error ? err.message : 'Preview failed');
  } finally {
    store.setBusy(false);
  }
}

export async function executeSessionImport(forceDuplicate = false) {
  const store = useSessionImportStore.getState();
  store.setBusy(true);
  store.setError(null);
  try {
    const resolver = getRuntimeUrlResolver();
    const endpoint = store.mode === 'resume' ? '/api/session-import/resume' : '/api/session-import/import';
    const res = await runtimeFetch(resolver.api(endpoint), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...buildRequestPayload(), forceDuplicate }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      if (data?.duplicate) {
        store.setError(`${data.error} Click "Import Anyway" to create another copy.`);
        return;
      }
      throw new Error(data?.error || 'Import failed');
    }
    if (data.spleenSessionId) {
      useSessionUIStore.getState().setCurrentSession(data.spleenSessionId);
    }
    toast.success(data.notice || `Imported ${data.messageCount} messages from ${data.providerLabel}`);
    store.closeDialog();
  } catch (err) {
    store.setError(err instanceof Error ? err.message : 'Import failed');
  } finally {
    store.setBusy(false);
  }
}

export function useSessionImportLifecycle() {
  const open = useSessionImportStore((s) => s.open);
  const provider = useSessionImportStore((s) => s.provider);

  React.useEffect(() => {
    if (!open) return;
    void discoverSessions(provider);
  }, [open, provider]);
}
