import React from 'react';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Spinner } from '@/components/ui/spinner';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ProviderIcon } from '@/components/icons/spleen';
import { BotSprite } from '@/components/bots/BotSprite';
import { IdeIcon } from './IdeIcon';
import { cn } from '@/lib/utils';
import { useIdeStore } from '@/stores/useIdeStore';
import { useIdeSpaceMount } from '@/hooks/useIdeSpaceMount';
import { useIntervalCallback } from '@/hooks/useLiveTick';
import { useBotsStore } from '@/stores/useBotsStore';
import { useConfigStore } from '@/stores/useConfigStore';
import { useHostedPlatformStore } from '@/hooks/useHostedPlatform';
import { useMissionHubStore } from '@/hooks/useMissionHub';
import { useDirectoryStore } from '@/stores/useDirectoryStore';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { useInputStore } from '@/sync/input-store';
import { createBotId, newBotDraft, type BotProfile } from '@/lib/bots/profile';
import { buildUnifiedModelCatalog } from '@/lib/ide/modelCatalog';
import {
  computerUseApi,
  type ComputerObservation,
  type ComputerUiaNode,
  type ComputerUseStatus,
} from '@/lib/computer-use/api';
import { toast } from '@/components/ui';

const BrowserPane = React.lazy(() => import('@/components/browser/BrowserPane').then((m) => ({ default: m.BrowserPane })));

type BotComputerTab = 'desktop' | 'browser' | 'permissions';

const PERMISSION_KEYS = [
  { key: 'observe_screen', label: 'Observe Screen' },
  { key: 'read_accessibility', label: 'UI Automation Tree' },
  { key: 'control_input', label: 'Pointer & Keyboard' },
  { key: 'clipboard_read', label: 'Clipboard Read' },
  { key: 'clipboard_write', label: 'Clipboard Write' },
  { key: 'external_side_effect', label: 'Consequential Actions' },
] as const;

const QUICK_BOT_TASKS = [
  'Capture the desktop, inspect active windows, and summarize what is on screen.',
  'Open localhost in my built-in browser and verify layout and interactive states.',
  'Inspect the focused application UI tree and locate actionable controls.',
] as const;

const DEFAULT_BOT_MODEL_KEY = 'spleen.bot.defaultModel';

const readStoredBotModel = (): string => {
  try {
    return globalThis.localStorage?.getItem(DEFAULT_BOT_MODEL_KEY) ?? '';
  } catch {
    return '';
  }
};

export const SpleenBotSpace: React.FC<{ initialComputerTab?: BotComputerTab }> = ({
  initialComputerTab = 'desktop',
}) => {
  const directory = useDirectoryStore((s) => s.currentDirectory) || '';
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);
  const computerTab = useIdeStore((s) => s.computerTab);
  const setComputerTab = useIdeStore((s) => s.setComputerTab);

  const profiles = useBotsStore((s) => s.profiles);
  const saveBot = useBotsStore((s) => s.save);
  const providers = useConfigStore((s) => s.providers);
  const setProvider = useConfigStore((s) => s.setProvider);
  const setModel = useConfigStore((s) => s.setModel);
  const groups = useHostedPlatformStore((s) => s.groups);
  const selectedHostedModelId = useHostedPlatformStore((s) => s.selectedModelId);

  const runners = useMissionHubStore((s) => s.runners);
  const emergencyStopRunners = useMissionHubStore((s) => s.emergencyStopRunners);
  const resumeRunners = useMissionHubStore((s) => s.resumeRunners);
  const refreshHub = useMissionHubStore((s) => s.refreshAll);

  const [panelTab, setPanelTab] = React.useState<BotComputerTab>(() =>
    computerTab === 'browser' ? 'browser' : initialComputerTab,
  );
  const [selectedBotId, setSelectedBotId] = React.useState<string>('default');
  const [fallbackModelId, setFallbackModelId] = React.useState<string>(readStoredBotModel);
  const [instructionsOpen, setInstructionsOpen] = React.useState(false);
  const [instructionsDraft, setInstructionsDraft] = React.useState(
    'You are Spleen Bot. Operate your dedicated computer carefully, capture snapshots before acting, and confirm consequential actions.',
  );
  const [taskInput, setTaskInput] = React.useState('');
  const [autoPoll, setAutoPoll] = React.useState(false);

  const [status, setStatus] = React.useState<ComputerUseStatus | null>(null);
  const [observation, setObservation] = React.useState<ComputerObservation | null>(null);
  const [uiaNodes, setUiaNodes] = React.useState<ComputerUiaNode[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const unifiedModels = React.useMemo(
    () => buildUnifiedModelCatalog(providers, groups).filter((m) => !m.isMedia),
    [providers, groups],
  );

  const activeBot: BotProfile | null = React.useMemo(
    () => profiles.find((p) => p.id === selectedBotId) ?? profiles[0] ?? null,
    [profiles, selectedBotId],
  );

  const activeModelId = React.useMemo(() => {
    if (activeBot?.model) {
      return `${activeBot.model.providerID}::${activeBot.model.modelID}`;
    }
    if (fallbackModelId) return fallbackModelId;
    return selectedHostedModelId || unifiedModels[0]?.id || '';
  }, [activeBot, fallbackModelId, selectedHostedModelId, unifiedModels]);

  const activeModelEntry = React.useMemo(
    () => unifiedModels.find((m) => m.id === activeModelId) ?? unifiedModels[0] ?? null,
    [unifiedModels, activeModelId],
  );

  const loadStatus = React.useCallback(async () => {
    try {
      const next = await computerUseApi.getStatus();
      setStatus(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useIdeSpaceMount(() => {
    void loadStatus();
    void refreshHub();
  });

  useIntervalCallback(Boolean(autoPoll && panelTab === 'desktop' && status?.available), 3000, () => {
    void computerUseApi
      .observe({ includeImage: true, maxWidth: 1280 })
      .then((obs) => setObservation(obs))
      .catch(() => undefined);
  });

  const runAction = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleModelChange = async (nextId: string) => {
    const entry = unifiedModels.find((m) => m.id === nextId);
    if (!entry) return;
    setFallbackModelId(entry.id);
    try {
      globalThis.localStorage?.setItem(DEFAULT_BOT_MODEL_KEY, entry.id);
    } catch {
      void 0;
    }
    if (providers.some((p) => p.id === entry.providerId)) {
      setProvider(entry.providerId);
      setModel(entry.modelId);
    }
    if (activeBot) {
      await saveBot({
        ...activeBot,
        model: { providerID: entry.providerId, modelID: entry.modelId, variant: activeBot.model?.variant ?? null },
      });
    }
    toast.success(`Spleen Bot model set to ${entry.displayName}`);
  };

  const handleCreateProfile = async () => {
    const draft = newBotDraft(createBotId(), Date.now(), profiles.length);
    const created: BotProfile = {
      ...draft,
      name: `Spleen Bot ${profiles.length + 1}`,
      instructions: instructionsDraft,
      model: activeModelEntry
        ? { providerID: activeModelEntry.providerId, modelID: activeModelEntry.modelId, variant: null }
        : null,
    };
    const ok = await saveBot(created);
    if (ok) {
      setSelectedBotId(created.id);
      toast.success(`Created ${created.name}`);
    }
  };

  const handleSaveInstructions = async () => {
    if (!activeBot) {
      await handleCreateProfile();
      return;
    }
    const ok = await saveBot({ ...activeBot, instructions: instructionsDraft });
    if (ok) {
      setInstructionsOpen(false);
      toast.success('Bot instructions saved');
    }
  };

  const handleSendBotTask = (overridePrompt?: string) => {
    const text = (overridePrompt ?? taskInput).trim();
    if (!text) return;
    if (activeModelEntry && providers.some((p) => p.id === activeModelEntry.providerId)) {
      setProvider(activeModelEntry.providerId);
      setModel(activeModelEntry.modelId);
    }
    setActiveSpace('conversations');
    useSessionUIStore.getState().openNewSessionDraft();
    useInputStore.getState().setPendingInputText(`@computer-use ${text}`);
    setTaskInput('');
  };

  const handleEmergencyStop = () =>
    runAction(async () => {
      setAutoPoll(false);
      await Promise.allSettled([
        computerUseApi.emergencyStop('Emergency stop via Spleen Bot'),
        emergencyStopRunners(),
      ]);
      toast.info('Computer & runners stopped');
    });

  const permissionDecision = (key: string): string => {
    const match = status?.permissions?.find((p) => p.permission === key && p.scopeKey === 'global');
    return match?.decision ?? 'default';
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--surface-background)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[var(--surface-muted)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="flex items-center gap-2">
            {activeBot ? (
              <BotSprite sprite={activeBot.sprite} label="" className="size-7" />
            ) : (
              <div className="flex size-7 items-center justify-center rounded-lg border border-border bg-[var(--surface-elevated)] text-primary">
                <IdeIcon name="bots" size={16} />
              </div>
            )}
            <select
              aria-label="Active Spleen Bot Profile"
              value={activeBot?.id ?? 'default'}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedBotId(nextId);
                const nextBot = profiles.find((p) => p.id === nextId);
                if (nextBot?.instructions) setInstructionsDraft(nextBot.instructions);
              }}
              className="h-8 max-w-[180px] truncate rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 typography-ui-label font-medium text-foreground"
            >
              {profiles.length === 0 ? (
                <option value="default">Spleen Bot</option>
              ) : (
                profiles.map((bot) => (
                  <option key={bot.id} value={bot.id}>
                    {bot.name}
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              onClick={() => void handleCreateProfile()}
              title="New Spleen Bot profile"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-[var(--surface-elevated)] px-2 typography-micro text-muted-foreground hover:text-foreground"
            >
              <IdeIcon name="plus" size={13} />
              <span>New</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-border bg-[var(--surface-elevated)] px-2 py-1">
            {activeModelEntry ? (
              <ProviderIcon developerId={activeModelEntry.providerId} modelName={activeModelEntry.displayName} size={14} />
            ) : (
              <IdeIcon name="models" size={14} className="text-muted-foreground" />
            )}
            <select
              aria-label="Spleen Bot Model"
              value={activeModelEntry?.id ?? ''}
              onChange={(e) => void handleModelChange(e.target.value)}
              className="max-w-[220px] truncate bg-transparent typography-micro font-medium text-foreground focus:outline-none"
            >
              {unifiedModels.length === 0 ? (
                <option value="">Default workspace model</option>
              ) : (
                unifiedModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.providerLabel} · {m.displayName}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-border/80 bg-[var(--surface-background)] p-0.5" role="tablist" aria-label="Spleen Bot Computer Tabs">
            {(
              [
                ['desktop', 'Desktop', 'computer'],
                ['browser', 'Browser', 'browser'],
                ['permissions', 'Safety', 'shield'],
              ] as const
            ).map(([id, label, icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={panelTab === id}
                onClick={() => {
                  setPanelTab(id);
                  if (id === 'desktop' || id === 'browser') {
                    setComputerTab(id);
                  }
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 typography-micro font-medium transition-colors',
                  panelTab === id
                    ? 'bg-[var(--interactive-selection)] text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <IdeIcon name={icon} size={13} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction(() => computerUseApi.takeOver('User takeover').then(() => undefined))}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 typography-micro font-medium text-foreground hover:bg-[var(--surface-subtle)]"
          >
            <IdeIcon name="hand" size={13} />
            <span>Takeover</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEmergencyStop()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--status-error-border)] bg-[var(--status-error-background)] px-2.5 typography-micro font-medium text-[var(--status-error)]"
          >
            <IdeIcon name="stop" size={12} />
            <span>Stop</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="border-b border-[var(--status-error-border)] bg-[var(--status-error-background)] px-4 py-1.5 typography-micro text-[var(--status-error)]">
          {error}
        </div>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-1 xl:grid-cols-[360px_1fr]">
        <aside className="flex min-h-0 flex-col border-b border-border xl:border-b-0 xl:border-e bg-[var(--surface-muted)]">
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="spleen-surface-card rounded-xl border border-border bg-[var(--surface-elevated)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <IdeIcon name="bots" size={15} className="text-primary" />
                  <span className="typography-ui-label font-semibold text-foreground">
                    {activeBot?.name ?? 'Spleen Bot'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setInstructionsOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 typography-micro text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground"
                >
                  <IdeIcon name="pencil" size={12} />
                  <span>{instructionsOpen ? 'Close' : 'Persona'}</span>
                </button>
              </div>
              {instructionsOpen ? (
                <div className="space-y-2">
                  <Textarea
                    value={instructionsDraft}
                    onChange={(e) => setInstructionsDraft(e.target.value)}
                    rows={4}
                    className="bg-[var(--surface-background)] typography-micro"
                    placeholder="Define how Spleen Bot operates its computer…"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveInstructions()}
                    className="w-full rounded-lg bg-primary py-1.5 typography-micro font-medium text-primary-foreground hover:opacity-90"
                  >
                    Save Persona
                  </button>
                </div>
              ) : (
                <p className="line-clamp-3 typography-micro text-muted-foreground leading-relaxed">
                  {instructionsDraft}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="typography-micro font-medium text-muted-foreground">Quick Computer Actions</span>
              <div className="space-y-1.5">
                {QUICK_BOT_TASKS.map((promptText) => (
                  <button
                    key={promptText}
                    type="button"
                    onClick={() => handleSendBotTask(promptText)}
                    className="spleen-surface-card flex w-full items-start gap-2 rounded-xl border border-border bg-[var(--surface-elevated)] px-3 py-2 text-start typography-micro text-foreground transition-colors hover:border-[var(--interactive-border-hover)] hover:bg-[var(--surface-subtle)]"
                  >
                    <IdeIcon name="sparkles" size={13} className="mt-0.5 text-primary" />
                    <span className="flex-1 leading-relaxed">{promptText}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="typography-micro font-medium text-muted-foreground">Recent Computer Actions</span>
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-[var(--surface-elevated)]">
                {(status?.recentActions?.length ?? 0) === 0 ? (
                  <div className="px-3 py-3 typography-micro text-muted-foreground">
                    No actions recorded yet.
                  </div>
                ) : (
                  status?.recentActions?.slice(0, 8).map((entry) => (
                    <div key={entry.actionId} className="flex items-center justify-between gap-2 px-3 py-2 typography-micro">
                      <span className="font-mono text-foreground">{entry.actionKind}</span>
                      <span className="truncate text-muted-foreground">{entry.intent || entry.status}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="border-t border-border bg-[var(--surface-elevated)] p-3 space-y-2">
            <div className="spleen-composer-shell flex items-center gap-2 px-3 py-2">
              <Input
                value={taskInput}
                onChange={(e) => setTaskInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSendBotTask();
                  }
                }}
                placeholder="Tell Spleen Bot what to do on its computer…"
                className="h-7 border-0 bg-transparent px-0 typography-ui-label focus-visible:ring-0"
              />
              <button
                type="button"
                disabled={!taskInput.trim()}
                onClick={() => handleSendBotTask()}
                aria-label="Run Spleen Bot task"
                className="spleen-send-circle inline-flex size-7 shrink-0 items-center justify-center disabled:opacity-40"
              >
                <IdeIcon name="send" size={14} />
              </button>
            </div>
          </div>
        </aside>

        <section className="flex min-h-0 flex-col overflow-hidden bg-[var(--surface-background)] p-4">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-[var(--surface-elevated)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[var(--surface-muted)] px-4 py-2">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'size-2 rounded-full',
                    status?.available || panelTab === 'browser' ? 'bg-[var(--status-success)]' : 'bg-muted-foreground',
                  )}
                />
                <span className="typography-micro font-medium text-foreground">
                  {panelTab === 'browser'
                    ? 'Spleen Bot Browser'
                    : panelTab === 'permissions'
                      ? 'Computer Safety & Runners'
                      : status?.available
                        ? 'Spleen Bot Desktop (Win32 + UIA)'
                        : 'Spleen Bot Desktop'}
                </span>
              </div>

              {panelTab === 'desktop' ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!status?.available}
                    onClick={() => setAutoPoll((v) => !v)}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 typography-micro font-medium transition-colors disabled:opacity-40',
                      autoPoll
                        ? 'border-[var(--status-success-border)] bg-[var(--status-success-background)] text-[var(--status-success)]'
                        : 'border-border bg-[var(--surface-elevated)] text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {autoPoll ? 'Live View On' : 'Live View'}
                  </button>
                  <button
                    type="button"
                    disabled={busy || !status?.available}
                    onClick={() =>
                      void runAction(async () => {
                        const obs = await computerUseApi.observe({ includeImage: true, maxWidth: 1280 });
                        setObservation(obs);
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1 typography-micro font-medium text-primary-foreground hover:opacity-90 disabled:opacity-40"
                  >
                    <IdeIcon name="camera" size={13} />
                    <span>Capture Snapshot</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || !status?.available}
                    onClick={() =>
                      void runAction(async () => {
                        const res = await computerUseApi.inspectAccessibility({ maxNodes: 40 });
                        setUiaNodes(res.nodes ?? []);
                      })
                    }
                    className="rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 py-1 typography-micro text-foreground hover:bg-[var(--surface-subtle)] disabled:opacity-40"
                  >
                    Inspect UI Tree
                  </button>
                </div>
              ) : null}
            </div>

            {panelTab === 'browser' ? (
              <div className="relative min-h-0 flex-1 overflow-hidden">
                <ErrorBoundary>
                  <React.Suspense
                    fallback={
                      <div className="flex h-full items-center justify-center">
                        <Spinner className="size-5" />
                      </div>
                    }
                  >
                    <BrowserPane
                      initialUrl="about:blank"
                      directory={directory}
                      siteDirectory={directory}
                      tabID="spleen-bot-browser"
                      ownerSessionId={null}
                      showHome
                      visible
                    />
                  </React.Suspense>
                </ErrorBoundary>
              </div>
            ) : panelTab === 'permissions' ? (
              <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-5">
                <div className="space-y-2">
                  <h3 className="typography-ui-label font-semibold text-foreground">Consent &amp; Permissions</h3>
                  <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-[var(--surface-background)]">
                    {PERMISSION_KEYS.map((item) => {
                      const decision = permissionDecision(item.key);
                      return (
                        <div key={item.key} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                          <span className="typography-micro text-foreground">{item.label}</span>
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(async () => {
                                await computerUseApi.setPermission(
                                  item.key,
                                  decision === 'allow' ? 'deny' : 'allow',
                                );
                              })
                            }
                            className={cn(
                              'rounded-md px-2.5 py-0.5 text-[11px] font-medium',
                              decision === 'allow'
                                ? 'bg-[var(--status-success-background)] text-[var(--status-success)]'
                                : 'bg-[var(--surface-elevated)] text-muted-foreground',
                            )}
                          >
                            {decision === 'allow' ? 'Allowed' : 'Ask / Deny'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="typography-ui-label font-semibold text-foreground">Bot Runners</h3>
                    <button
                      type="button"
                      onClick={() => void resumeRunners()}
                      className="typography-micro font-medium text-primary hover:underline"
                    >
                      Resume All
                    </button>
                  </div>
                  <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-[var(--surface-background)]">
                    {runners.length === 0 ? (
                      <div className="px-3.5 py-3 typography-micro text-muted-foreground">
                        No remote runners connected.
                      </div>
                    ) : (
                      runners.map((runner) => (
                        <div key={runner.id} className="flex items-center justify-between px-3.5 py-2.5 typography-micro">
                          <span className="truncate text-foreground">{runner.label}</span>
                          <span className={runner.online ? 'text-[var(--status-success)]' : 'text-muted-foreground'}>
                            {runner.online ? 'Online' : 'Offline'}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 space-y-4">
                <div className="flex min-h-[340px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-border bg-[var(--surface-background)]">
                  {observation?.imageBase64 ? (
                    <img
                      src={`data:${observation.mimeType ?? 'image/png'};base64,${observation.imageBase64}`}
                      alt="Spleen Bot desktop snapshot"
                      className="max-h-full w-auto object-contain"
                    />
                  ) : (
                    <div className="flex max-w-md flex-col items-center gap-3 p-6 text-center">
                      <IdeIcon name="computer" size={28} className="text-muted-foreground" />
                      <p className="typography-meta text-muted-foreground">
                        {status?.available
                          ? 'Capture a live desktop snapshot to watch Spleen Bot work, or switch to Built-in Browser.'
                          : 'Native desktop driver is inactive in standalone web mode. Switch to Browser or launch Spleen Desktop.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setPanelTab('browser')}
                        className="rounded-lg border border-border bg-[var(--surface-elevated)] px-3 py-1.5 typography-micro font-medium text-foreground hover:bg-[var(--surface-subtle)]"
                      >
                        Open Built-in Browser
                      </button>
                    </div>
                  )}
                </div>

                {uiaNodes.length > 0 ? (
                  <div className="space-y-1.5">
                    <h3 className="typography-micro font-medium text-muted-foreground">UI Automation Elements</h3>
                    <div className="max-h-44 overflow-y-auto divide-y divide-border rounded-xl border border-border bg-[var(--surface-background)]">
                      {uiaNodes.map((node, idx) => (
                        <div key={`${node.name}-${idx}`} className="flex items-center justify-between px-3 py-1.5 typography-micro">
                          <span className="truncate text-foreground">{node.name || '(unnamed)'}</span>
                          <span className="font-mono text-muted-foreground">{node.controlType}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
