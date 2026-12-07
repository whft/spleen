import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { useIdeStore } from '@/stores/useIdeStore';
import { useIdeSpaceMount } from '@/hooks/useIdeSpaceMount';
import {
  computerUseApi,
  type ComputerObservation,
  type ComputerUiaNode,
  type ComputerUseStatus,
} from '@/lib/computer-use/api';
import { useMissionHubStore } from '@/hooks/useMissionHub';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';

const BrowserPane = React.lazy(() => import('@/components/browser/BrowserPane').then((m) => ({ default: m.BrowserPane })));

const PERMISSION_KEYS = [
  { key: 'observe_screen', label: 'Observe Screen' },
  { key: 'read_accessibility', label: 'UI Automation Tree' },
  { key: 'control_input', label: 'Pointer & Keyboard' },
  { key: 'clipboard_read', label: 'Clipboard Read' },
  { key: 'clipboard_write', label: 'Clipboard Write' },
  { key: 'external_side_effect', label: 'Consequential Actions' },
] as const;

export const ComputerSpace: React.FC = () => {
  const activeTab = useIdeStore((s) => s.computerTab);
  const setActiveTab = useIdeStore((s) => s.setComputerTab);
  const directory = useEffectiveDirectory() || '';

  const runners = useMissionHubStore((s) => s.runners);
  const emergencyStopRunners = useMissionHubStore((s) => s.emergencyStopRunners);
  const resumeRunners = useMissionHubStore((s) => s.resumeRunners);
  const refreshHub = useMissionHubStore((s) => s.refreshAll);

  const [status, setStatus] = React.useState<ComputerUseStatus | null>(null);
  const [observation, setObservation] = React.useState<ComputerObservation | null>(null);
  const [uiaNodes, setUiaNodes] = React.useState<ComputerUiaNode[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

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

  const permissionDecision = (key: string): string => {
    const match = status?.permissions?.find((p) => p.permission === key && p.scopeKey === 'global');
    return match?.decision ?? 'default';
  };

  const handleEmergencyStop = () =>
    runAction(async () => {
      await Promise.allSettled([
        computerUseApi.emergencyStop('Emergency stop via Computer Space'),
        emergencyStopRunners(),
      ]);
    });

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--surface-background)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[var(--surface-muted)] px-4 py-2">
        <div className="flex items-center gap-1" role="tablist" aria-label="Computer Mode">
          {(
            [
              ['desktop', 'Desktop Control'],
              ['browser', 'Built-in Browser'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => setActiveTab(id)}
              className={cn(
                'rounded-md px-2.5 py-1 typography-micro font-medium transition-colors',
                activeTab === id
                  ? 'bg-[var(--interactive-selection)] text-foreground'
                  : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="typography-micro text-muted-foreground">
            {status?.available ? 'Win32 + UIA Ready' : 'Browser / Runner Mode'}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction(() => computerUseApi.takeOver('User takeover').then(() => undefined))}
            className="rounded-md border border-border bg-[var(--surface-elevated)] px-2.5 py-1 typography-micro text-foreground hover:bg-[var(--surface-subtle)]"
          >
            Takeover
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEmergencyStop()}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--status-error-border)] bg-[var(--status-error-background)] px-2.5 py-1 typography-micro font-medium text-[var(--status-error)]"
          >
            <Icon name="stop" className="size-3" />
            <span>Emergency Stop</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="border-b border-[var(--status-error-border)] bg-[var(--status-error-background)] px-4 py-1.5 typography-micro text-[var(--status-error)]">
          {error}
        </div>
      ) : null}

      {activeTab === 'browser' ? (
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
                tabID="ide-computer-browser"
                ownerSessionId={null}
                showHome
                visible
              />
            </React.Suspense>
          </ErrorBoundary>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_320px]">
          <div className="flex min-h-0 flex-col overflow-y-auto p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="typography-ui-label font-semibold text-foreground">Desktop Snapshot &amp; Action Feed</h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy || !status?.available}
                  onClick={() =>
                    void runAction(async () => {
                      const obs = await computerUseApi.observe({ includeImage: true, maxWidth: 1280 });
                      setObservation(obs);
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md bg-[#2f81f7] px-2.5 py-1 typography-micro font-medium text-white hover:bg-[#58a6ff] disabled:opacity-40"
                >
                  <Icon name="eye" className="size-3.5" />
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
                  className="rounded-md border border-border bg-[var(--surface-elevated)] px-2.5 py-1 typography-micro text-foreground hover:bg-[var(--surface-subtle)] disabled:opacity-40"
                >
                  Inspect UI Tree
                </button>
              </div>
            </div>

            <div className="flex min-h-[260px] items-center justify-center overflow-hidden rounded-lg border border-border bg-[var(--surface-elevated)]">
              {observation?.imageBase64 ? (
                <img
                  src={`data:${observation.mimeType ?? 'image/png'};base64,${observation.imageBase64}`}
                  alt="Desktop snapshot"
                  className="max-h-[420px] w-auto object-contain"
                />
              ) : (
                <div className="p-6 text-center typography-meta text-muted-foreground">
                  {status?.available
                    ? 'Click "Capture Snapshot" to inspect the live desktop surface.'
                    : 'Native desktop driver is inactive in standalone web mode; switch to Built-in Browser or launch Spleen Desktop.'}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <h3 className="typography-micro font-medium text-muted-foreground">Recent Computer Actions</h3>
              <div className="divide-y divide-border rounded-lg border border-border bg-[var(--surface-elevated)]">
                {(status?.recentActions?.length ?? 0) === 0 ? (
                  <div className="px-3 py-3 typography-micro text-muted-foreground">No actions recorded yet.</div>
                ) : (
                  status?.recentActions?.slice(0, 12).map((entry) => (
                    <div key={entry.actionId} className="flex items-center justify-between gap-2 px-3 py-2 typography-micro">
                      <span className="font-mono text-foreground">{entry.actionKind}</span>
                      <span className="text-muted-foreground">{entry.intent || entry.status}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {uiaNodes.length > 0 ? (
              <div className="space-y-1.5">
                <h3 className="typography-micro font-medium text-muted-foreground">UI Automation Elements</h3>
                <div className="max-h-48 overflow-y-auto divide-y divide-border rounded-lg border border-border bg-[var(--surface-elevated)]">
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

          <div className="border-t border-border lg:border-t-0 lg:border-s bg-[var(--surface-elevated)] p-4 overflow-y-auto space-y-5">
            <div className="space-y-2">
              <h3 className="typography-ui-label font-semibold text-foreground">Consent &amp; Permissions</h3>
              <div className="divide-y divide-border rounded-lg border border-border bg-[var(--surface-background)]">
                {PERMISSION_KEYS.map((item) => {
                  const decision = permissionDecision(item.key);
                  return (
                    <div key={item.key} className="flex items-center justify-between gap-2 px-3 py-2">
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
                          'rounded px-2 py-0.5 text-[10px] font-medium',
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
                  className="typography-micro text-primary hover:underline"
                >
                  Resume All
                </button>
              </div>
              <div className="divide-y divide-border rounded-lg border border-border bg-[var(--surface-background)]">
                {runners.length === 0 ? (
                  <div className="px-3 py-3 typography-micro text-muted-foreground">No remote runners connected.</div>
                ) : (
                  runners.map((runner) => (
                    <div key={runner.id} className="flex items-center justify-between px-3 py-2 typography-micro">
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
        </div>
      )}
    </div>
  );
};
