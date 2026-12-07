import React from 'react';
import { create } from 'zustand';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';
import { useIdeStore } from '@/stores/useIdeStore';
import { toast } from '@/components/ui';

type InspectorMode = 'edit' | 'preview' | 'compare';

type InstructionTreeData = {
  workspaceDir: string;
  agentsDir: string;
  shared: Array<{ id: string; label: string; path: string; exists: boolean }>;
  customOverrides: Array<{ name: string; path: string }>;
  roles: Array<{ role: string; path: string; exists: boolean }>;
  skills: Array<{ name: string; path: string }>;
};

type EffectivePreviewData = {
  activeLayerCount: number;
  layers: Array<{ layer: string; label: string; path: string; mode: string; priority: number; content: string }>;
  disabledLayers: Array<{ layer: string; label: string; path: string; skippedReason: string | null }>;
  conflicts: Array<{ layer: string; winnerPath: string; supersededPaths: string[] }>;
  imports: Array<{ sourcePath: string; spec: string; path: string; bytes: number }>;
  errors: Array<{ path: string; message: string }>;
  effectiveText: string;
  contentHash: string;
  tokenEstimate: number;
  contextBudgetWarning: string | null;
  providerSystemPromptNote: string;
};

type CompareResultData = {
  left: { label: string; contentHash: string; tokenEstimate: number; layerCount: number; effectiveText: string };
  right: { label: string; contentHash: string; tokenEstimate: number; layerCount: number; effectiveText: string };
  tokenDelta: number;
  addedLines: string[];
  removedLines: string[];
  addedSources: string[];
  removedSources: string[];
};

type InstructionsInspectorStore = {
  open: boolean;
  mode: InspectorMode;
  workspaceDir: string;
  contextProviderId: string;
  contextModelId: string;
  contextRole: string;
  tree: InstructionTreeData | null;
  selectedPath: string;
  editorContent: string;
  loadedMtimeMs: number | null;
  dirty: boolean;
  effectivePreview: EffectivePreviewData | null;
  compareModelA: string;
  compareModelB: string;
  compareResult: CompareResultData | null;
  activeLayerCount: number;
  busy: boolean;
  error: string | null;
  openInspector: (opts?: { workspaceDir?: string; providerId?: string; modelId?: string; role?: string; mode?: InspectorMode }) => void;
  closeInspector: () => void;
  setMode: (mode: InspectorMode) => void;
  setEditorContent: (content: string) => void;
  setState: (patch: Partial<InstructionsInspectorStore>) => void;
};

export const useInstructionsInspectorStore = create<InstructionsInspectorStore>((set) => ({
  open: false,
  mode: 'edit',
  workspaceDir: '',
  contextProviderId: 'kilo',
  contextModelId: 'kilo::kilo-auto/free',
  contextRole: 'worker',
  tree: null,
  selectedPath: '',
  editorContent: '',
  loadedMtimeMs: null,
  dirty: false,
  effectivePreview: null,
  compareModelA: 'kilo::kilo-auto/free',
  compareModelB: 'openrouter::openrouter/free',
  compareResult: null,
  activeLayerCount: 0,
  busy: false,
  error: null,
  openInspector: (opts) => {
    set((s) => ({
      open: true,
      mode: opts?.mode ?? s.mode,
      workspaceDir: opts?.workspaceDir ?? s.workspaceDir,
      contextProviderId: opts?.providerId ?? s.contextProviderId,
      contextModelId: opts?.modelId ?? s.contextModelId,
      contextRole: opts?.role ?? s.contextRole,
      error: null,
    }));
    useIdeStore.getState().setActiveSpace('instructions');
  },
  closeInspector: () => set({ open: false }),
  setMode: (mode) => set({ mode }),
  setEditorContent: (editorContent) => set({ editorContent, dirty: true }),
  setState: (patch) => set(patch),
}));

async function loadInstructionTree(workspaceDir?: string) {
  const store = useInstructionsInspectorStore.getState();
  const ws = workspaceDir || store.workspaceDir || '';
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api(`/api/instructions/tree${ws ? `?workspaceDir=${encodeURIComponent(ws)}` : ''}`));
  const data = await res.json().catch(() => null);
  if (res.ok && data?.ok) {
    store.setState({ tree: data, workspaceDir: data.workspaceDir });
    if (!store.selectedPath && data.shared?.[1]?.path) {
      await openInstructionFile(data.shared[1].path, data.workspaceDir);
    }
  }
}

export async function openInstructionFile(filePath: string, workspaceDir?: string) {
  const store = useInstructionsInspectorStore.getState();
  const ws = workspaceDir || store.workspaceDir || '';
  store.setState({ busy: true, error: null, selectedPath: filePath });
  try {
    const resolver = getRuntimeUrlResolver();
    const res = await runtimeFetch(resolver.api(`/api/instructions/file?path=${encodeURIComponent(filePath)}&workspaceDir=${encodeURIComponent(ws)}`));
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Could not read instruction file');
    }
    store.setState({ editorContent: data.content, loadedMtimeMs: data.mtimeMs, dirty: false });
  } catch (err) {
    store.setState({ error: err instanceof Error ? err.message : 'Read failed' });
  } finally {
    store.setState({ busy: false });
  }
}

export async function saveInstructionFile() {
  const store = useInstructionsInspectorStore.getState();
  if (!store.selectedPath) return;
  store.setState({ busy: true, error: null });
  try {
    const resolver = getRuntimeUrlResolver();
    const res = await runtimeFetch(resolver.api('/api/instructions/file'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: store.selectedPath,
        workspaceDir: store.workspaceDir,
        content: store.editorContent,
        expectedMtimeMs: store.loadedMtimeMs,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Save failed');
    }
    store.setState({ loadedMtimeMs: data.mtimeMs, dirty: false });
    toast.success('Instruction file saved atomically');
    await loadInstructionTree(store.workspaceDir);
    await refreshEffectivePreview();
  } catch (err) {
    store.setState({ error: err instanceof Error ? err.message : 'Save failed' });
  } finally {
    store.setState({ busy: false });
  }
}

export async function refreshEffectivePreview() {
  const store = useInstructionsInspectorStore.getState();
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api('/api/instructions/resolve'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      workspaceDir: store.workspaceDir || undefined,
      providerId: store.contextProviderId || undefined,
      modelId: store.contextModelId || undefined,
      role: store.contextRole || undefined,
    }),
  });
  const data = await res.json().catch(() => null);
  if (res.ok && data?.ok) {
    store.setState({ effectivePreview: data, activeLayerCount: data.activeLayerCount });
  }
}

export async function runInstructionCompare() {
  const store = useInstructionsInspectorStore.getState();
  const resolver = getRuntimeUrlResolver();
  const res = await runtimeFetch(resolver.api('/api/instructions/compare'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      left: { workspaceDir: store.workspaceDir || undefined, modelId: store.compareModelA, providerId: store.compareModelA.split('::')[0], role: store.contextRole, label: store.compareModelA },
      right: { workspaceDir: store.workspaceDir || undefined, modelId: store.compareModelB, providerId: store.compareModelB.split('::')[0], role: store.contextRole, label: store.compareModelB },
    }),
  });
  const data = await res.json().catch(() => null);
  if (res.ok && data?.ok) {
    store.setState({ compareResult: data });
  }
}

export function useInstructionsInspectorLifecycle() {
  const open = useInstructionsInspectorStore((s) => s.open);
  const mode = useInstructionsInspectorStore((s) => s.mode);
  const contextModelId = useInstructionsInspectorStore((s) => s.contextModelId);
  const contextRole = useInstructionsInspectorStore((s) => s.contextRole);

  React.useEffect(() => {
    void refreshEffectivePreview();
  }, [contextModelId, contextRole]);

  React.useEffect(() => {
    if (!open) return;
    void loadInstructionTree();
    void refreshEffectivePreview();
    if (mode === 'compare') {
      void runInstructionCompare();
    }
  }, [open, mode]);
}
