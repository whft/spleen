import React from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { SettingsFieldRow, SettingsSection } from '@/components/sections/shared/SettingsSection';
import { type GatewayClient, useGatewayController } from '@/hooks/useGatewayController';

const CLIENTS: readonly { id: GatewayClient; label: string }[] = [
  { id: 'claude-code', label: 'Claude Code' },
  { id: 'codex', label: 'Codex CLI' },
  { id: 'claude-desktop', label: 'Claude Desktop' },
];

export const GatewaySection: React.FC = () => {
  const { status, models, busy, notice, error, refresh, toggleRunning, togglePaid, runClientAction } =
    useGatewayController();

  const freeModels = models.filter((m) => m.pricingTier === 'free' || m.pricingTier === 'local');
  const cooldowns = status?.cooldowns ?? [];

  return (
    <SettingsSection
      title="OpenCode Zen Model Gateway"
      description="Standalone local inference gateway for Claude Code, Codex CLI, and Claude Desktop."
    >
      <div className="flex flex-col gap-3">
        <SettingsFieldRow
          label={status?.running ? `Running at ${status.url ?? 'http://127.0.0.1:4789'}` : 'Gateway stopped'}
          description="Binds strictly to 127.0.0.1 with bearer authentication."
        >
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => void refresh()} disabled={busy}>
              Refresh
            </Button>
            <Button size="sm" onClick={() => void toggleRunning()} disabled={busy}>
              {status?.running ? 'Stop Gateway' : 'Start Gateway'}
            </Button>
          </div>
        </SettingsFieldRow>

        <SettingsFieldRow
          label="Allow paid models"
          description="Off by default to prevent accidental paid requests. Blocked models return HTTP 403 with zero upstream calls."
        >
          <Switch
            checked={Boolean(status?.paidModelsEnabled)}
            disabled={busy || !status?.running}
            onCheckedChange={(checked) => void togglePaid(checked)}
          />
        </SettingsFieldRow>

        {CLIENTS.map((client) => (
          <SettingsFieldRow
            key={client.id}
            label={`${client.label} one-click setup`}
            description="Saves a SHA-256 verified backup before editing and restores exact original bytes on Undo."
          >
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={busy || !status?.running}
                onClick={() => void runClientAction(client.id, 'setup')}
              >
                Setup
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy || !status?.running}
                onClick={() => void runClientAction(client.id, 'undo')}
              >
                Undo
              </Button>
            </div>
          </SettingsFieldRow>
        ))}

        {notice && <p className="text-xs text-muted-foreground">{notice}</p>}
        {error && <p className="text-xs text-destructive">{error}</p>}

        {models.length > 0 && (
          <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto pe-1">
            <div className="text-xs font-medium text-muted-foreground">
              Free &amp; local models ({freeModels.length} of {status?.modelCounts?.total ?? models.length})
            </div>
            {freeModels.map((model) => (
              <div
                key={model.id}
                className="flex items-center justify-between rounded-md border border-border/60 px-3 py-1.5 text-xs"
              >
                <div className="flex flex-col">
                  <span className="font-medium">{model.name}</span>
                  <span className="text-muted-foreground">{model.id}</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-500 uppercase">
                    {model.pricingTier}
                  </span>
                  <span>{model.source}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="text-xs text-muted-foreground">
          Today: <strong>{status?.usage?.totalRequests ?? 0}</strong> requests ·{' '}
          <strong>{cooldowns.length}</strong> active cooldown(s)
        </div>
      </div>
    </SettingsSection>
  );
};
