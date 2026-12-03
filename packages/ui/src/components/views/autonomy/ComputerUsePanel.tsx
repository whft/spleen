import React from 'react';
import {
  autonomyLabApi,
  type ComputerObservation,
  type ComputerUiaNode,
  type ComputerUseStatus,
} from '@/lib/autonomy/api';

const PERMISSION_KEYS = [
  { key: 'observe_screen', label: 'Observe Screen' },
  { key: 'read_accessibility', label: 'UI Automation Tree' },
  { key: 'control_input', label: 'Pointer & Keyboard' },
  { key: 'clipboard_read', label: 'Clipboard Read' },
  { key: 'clipboard_write', label: 'Clipboard Write' },
  { key: 'external_side_effect', label: 'Consequential Actions' },
] as const;

type ComputerUsePanelProps = {
  status: ComputerUseStatus | null;
  onRefresh: () => Promise<void>;
};

export const ComputerUsePanel: React.FC<ComputerUsePanelProps> = ({ status, onRefresh }) => {
  const [busy, setBusy] = React.useState(false);
  const [panelError, setPanelError] = React.useState<string | null>(null);
  const [observation, setObservation] = React.useState<ComputerObservation | null>(null);
  const [uiaNodes, setUiaNodes] = React.useState<ComputerUiaNode[]>([]);
  const [expandedActionId, setExpandedActionId] = React.useState<string | null>(null);

  const runAction = async (work: () => Promise<void>) => {
    setBusy(true);
    setPanelError(null);
    try {
      await work();
      await onRefresh();
    } catch (error) {
      setPanelError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const permissionDecision = (key: string): string => {
    const match = status?.permissions?.find((p) => p.permission === key && p.scopeKey === 'global');
    return match?.decision ?? 'default';
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="typography-ui-header font-semibold">Computer Use Runtime</h3>
            <p className="typography-micro text-muted-foreground">
              {status?.available
                ? `Native Windows Win32 + IUIAutomation connected · Generation #${status.generation}`
                : 'Native desktop driver inactive (available in Spleen Desktop host; browser DOM/CDP remains active).'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={busy || !status?.available}
              onClick={() => void runAction(async () => {
                const obs = await autonomyLabApi.observeComputer({ includeImage: true, maxWidth: 1024 });
                setObservation(obs);
              })}
              className="rounded-md border border-border bg-background px-2.5 py-1 typography-micro font-medium hover:bg-interactive-hover/50 disabled:opacity-50"
            >
              Capture Screen
            </button>
            <button
              type="button"
              disabled={busy || !status?.available}
              onClick={() => void runAction(async () => {
                const tree = await autonomyLabApi.inspectComputerAccessibility({ maxDepth: 4, maxNodes: 60 });
                setUiaNodes(tree.nodes ?? []);
              })}
              className="rounded-md border border-border bg-background px-2.5 py-1 typography-micro font-medium hover:bg-interactive-hover/50 disabled:opacity-50"
            >
              Inspect UIA Tree
            </button>
            {status?.takeover?.active ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction(async () => { await autonomyLabApi.computerUseReturnControl(); })}
                className="rounded-md bg-primary px-2.5 py-1 typography-micro font-medium text-primary-foreground"
              >
                Return Control
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction(async () => { await autonomyLabApi.computerUseTakeOver(); })}
                className="rounded-md border border-border bg-background px-2.5 py-1 typography-micro font-medium hover:bg-interactive-hover/50"
              >
                Take Over
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction(async () => { await autonomyLabApi.computerUseEmergencyStop(); })}
              className="rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-1 typography-micro font-medium text-destructive hover:bg-destructive/20"
            >
              Emergency Stop
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="rounded-lg border border-border bg-background px-3 py-2">
            <p className="typography-micro text-muted-foreground">Input Control Owner</p>
            <p className="typography-ui-label font-medium">
              {status?.emergencyStopped
                ? 'Emergency Stopped'
                : status?.takeover?.active
                  ? 'User Takeover Active'
                  : status?.lease
                    ? `Agent (${status.lease.ownerSessionId})`
                    : 'Idle (Unleased)'}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-background px-3 py-2">
            <p className="typography-micro text-muted-foreground">Foreground Target</p>
            <p className="truncate typography-ui-label font-medium">
              {observation?.foregroundWindow?.title || 'On-demand capture only'}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-background px-3 py-2">
            <p className="typography-micro text-muted-foreground">Coordinate Space</p>
            <p className="typography-ui-label font-medium">
              {observation
                ? `${observation.originalSize.width}x${observation.originalSize.height} (DPI ${observation.scaleMapping.dpi ?? 96})`
                : 'DPI-aware virtual desktop'}
            </p>
          </div>
        </div>
      </div>

      {panelError ? (
        <div className="rounded-lg border border-[var(--status-error-border)] bg-[var(--status-error-background)] px-3 py-2 typography-micro text-[var(--status-error)]">
          {panelError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-xl border border-border bg-card p-4">
            <h4 className="typography-ui-label font-semibold">Latest Observation Preview</h4>
            {observation?.imageBase64 ? (
              <div className="mt-2 overflow-hidden rounded-lg border border-border bg-background">
                <img
                  src={`data:${observation.mimeType || 'image/png'};base64,${observation.imageBase64}`}
                  alt="Latest desktop observation"
                  className="max-h-72 w-full object-contain"
                />
              </div>
            ) : (
              <p className="mt-2 typography-micro text-muted-foreground">
                No live capture loaded. Spleen captures on demand so idle CPU stays near zero.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <h4 className="typography-ui-label font-semibold">Windows UI Automation Tree ({uiaNodes.length})</h4>
            {uiaNodes.length === 0 ? (
              <p className="mt-1.5 typography-micro text-muted-foreground">
                Click Inspect UIA Tree to enumerate semantic native controls (buttons, inputs, menus) of the active window.
              </p>
            ) : (
              <div className="mt-2 max-h-56 space-y-1 overflow-y-auto">
                {uiaNodes.map((node) => (
                  <div
                    key={node.ref}
                    className="flex items-center justify-between gap-2 rounded border border-border bg-background px-2.5 py-1 typography-micro"
                  >
                    <span className="truncate font-mono">
                      {'  '.repeat(Math.min(node.depth, 5))}
                      [{node.controlType}] {node.name || node.automationId || '(unnamed)'}
                    </span>
                    <span className="shrink-0 text-muted-foreground">
                      {node.patterns.length > 0 ? node.patterns.join(', ') : 'read'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-border bg-card p-4">
            <h4 className="typography-ui-label font-semibold">Scoped Permissions</h4>
            <div className="mt-2 space-y-1.5">
              {PERMISSION_KEYS.map((item) => {
                const dec = permissionDecision(item.key);
                return (
                  <div key={item.key} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5">
                    <span className="typography-micro font-medium">{item.label}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction(async () => { await autonomyLabApi.setComputerUsePermission(item.key, 'allow'); })}
                        className={`rounded px-2 py-0.5 typography-micro ${dec === 'allow' ? 'bg-primary text-primary-foreground' : 'border border-border hover:bg-interactive-hover/50'}`}
                      >
                        Allow
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction(async () => { await autonomyLabApi.setComputerUsePermission(item.key, 'deny'); })}
                        className={`rounded px-2 py-0.5 typography-micro ${dec === 'deny' ? 'bg-destructive text-destructive-foreground' : 'border border-border hover:bg-interactive-hover/50'}`}
                      >
                        Deny
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <h4 className="typography-ui-label font-semibold">Recent Action Traces</h4>
            {(status?.recentActions ?? []).length === 0 ? (
              <p className="mt-1.5 typography-micro text-muted-foreground">No computer-use actions recorded yet.</p>
            ) : (
              <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto">
                {(status?.recentActions ?? []).map((entry) => {
                  const expanded = expandedActionId === entry.actionId;
                  return (
                    <button
                      key={entry.actionId}
                      type="button"
                      onClick={() => setExpandedActionId(expanded ? null : entry.actionId)}
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-start hover:bg-interactive-hover/30"
                    >
                      <div className="flex items-center justify-between gap-2 typography-micro">
                        <span className="truncate font-medium">
                          Computer · {entry.actionKind} · {entry.status}
                        </span>
                        <span className="shrink-0 text-muted-foreground">{entry.riskClass}</span>
                      </div>
                      {expanded ? (
                        <div className="mt-1 space-y-0.5 typography-micro text-muted-foreground">
                          <p>Intent: {entry.intent || entry.actionKind}</p>
                          {entry.errorCode ? <p className="text-destructive">Error: {entry.errorCode}</p> : null}
                        </div>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
