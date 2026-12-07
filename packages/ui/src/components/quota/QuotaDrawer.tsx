import React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { Icon } from '@/components/icon/Icon';
import { ProviderIcon } from '@/components/icons/spleen';
import {
  clearHostedCooldowns,
  refreshHostedPlatform,
  updateHostedRouting,
  useHostedPlatformStore,
} from '@/hooks/useHostedPlatform';

function formatCountdown(targetMs: number | null): string {
  if (!targetMs) return 'Reset time unknown';
  const diff = Math.max(0, targetMs - Date.now());
  if (diff === 0) return 'Resetting now';
  const totalMins = Math.floor(diff / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function confidenceLabel(confidence: string): string {
  if (confidence === 'authoritative') return 'Provider Header';
  if (confidence === 'provider_documented') return 'Documented Limit';
  if (confidence === 'local_tracked') return 'Local Tracked';
  return 'Unknown';
}

export const QuotaDrawer: React.FC = () => {
  const open = useHostedPlatformStore((s) => s.quotaDrawerOpen);
  const setOpen = useHostedPlatformStore((s) => s.setQuotaDrawerOpen);
  const selectedModelId = useHostedPlatformStore((s) => s.selectedModelId);
  const hourLedger = useHostedPlatformStore((s) => s.hourLedger);
  const buckets = useHostedPlatformStore((s) => s.buckets);
  const activeSessions = useHostedPlatformStore((s) => s.activeSessions);
  const cooldowns = useHostedPlatformStore((s) => s.cooldowns);
  const routing = useHostedPlatformStore((s) => s.routing);
  const groups = useHostedPlatformStore((s) => s.groups);
  const busy = useHostedPlatformStore((s) => s.busy);

  const freeCandidates = React.useMemo(
    () => [
      ...groups.no_account_free,
      ...groups.free_daily_api,
      ...groups.hour_metered_unmetered,
    ],
    [groups],
  );

  const moveFailover = (index: number, delta: number) => {
    const next = [...routing.failoverChain];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const item = next[index];
    next[index] = next[target];
    next[target] = item;
    void updateHostedRouting({ failoverChain: next });
  };

  const removeFailover = (modelId: string) => {
    void updateHostedRouting({ failoverChain: routing.failoverChain.filter((id) => id !== modelId) });
  };

  const addFailover = (modelId: string) => {
    if (!modelId || routing.failoverChain.includes(modelId)) return;
    void updateHostedRouting({ failoverChain: [...routing.failoverChain, modelId] });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[85vh] w-[min(94vw,46rem)] max-w-none flex-col gap-0 overflow-hidden border-border bg-background p-0">
        <DialogHeader className="border-b border-border px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <DialogTitle className="text-base font-semibold text-foreground">Multi-Clock Usage & Quota</DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Active model: {selectedModelId} · Independent provider clocks, exact integer hour ledger, and free failover policy.
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2">
              {cooldowns.length > 0 ? (
                <Button variant="outline" size="sm" disabled={busy} onClick={() => void clearHostedCooldowns()}>
                  Reset Cooldowns
                </Button>
              ) : null}
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void refreshHostedPlatform()} className="gap-1.5">
                <Icon name="refresh" className="size-3.5" />
                <span>Refresh</span>
              </Button>
            </div>
          </div>
        </DialogHeader>

        <ScrollableOverlay className="min-h-0 flex-1 px-5 py-4">
          <div className="flex flex-col gap-5">
            {hourLedger ? (
              <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border bg-[var(--surface-elevated)] p-3.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Daily Allowance (Spent First)</span>
                    <span className="rounded bg-background px-1.5 py-0.5 text-[10px]">Non-rollover</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                    <span className="text-xl font-semibold text-foreground">
                      {hourLedger.dailyRemainingHours.toFixed(1)}h
                    </span>
                    <span className="text-xs text-muted-foreground">
                      ({hourLedger.dailyRemainingUnits}/{hourLedger.dailyLimitUnits} units)
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    Resets in {formatCountdown(hourLedger.nextResetAt)} ({hourLedger.resetPolicy})
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-[var(--surface-elevated)] p-3.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Bonus Hour Wallet (Spent Second)</span>
                    <span className="rounded bg-background px-1.5 py-0.5 text-[10px]">Persistent</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                    <span className="text-xl font-semibold text-foreground">
                      {hourLedger.walletRemainingHours.toFixed(1)}h
                    </span>
                    <span className="text-xs text-muted-foreground">
                      ({hourLedger.walletRemainingUnits} units · 1h = {hourLedger.unitsPerHour}u)
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">{hourLedger.note}</div>
                </div>
              </section>
            ) : null}

            {activeSessions.length > 0 ? (
              <section className="flex flex-col gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Active 60-Minute Sessions ({activeSessions.length})
                </div>
                <div className="flex flex-col gap-1.5">
                  {activeSessions.map((session) => (
                    <div
                      key={session.session_id}
                      className="flex items-center justify-between rounded-lg border border-border bg-[var(--surface-elevated)] px-3 py-2 text-xs tabular-nums"
                    >
                      <span className="font-medium text-foreground">{session.model_id}</span>
                      <span className="text-muted-foreground">
                        {session.multiplier}x · {formatCountdown(session.expires_at)} remaining
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="flex flex-col gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Provider Rate-Limit & Quota Clocks ({buckets.length})
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {buckets.map((bucket) => (
                  <div key={bucket.bucketKey} className="rounded-lg border border-border bg-[var(--surface-elevated)] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-medium text-foreground">
                        <ProviderIcon developerId={bucket.provider} size={16} />
                        <span>{bucket.provider}</span>
                      </div>
                      <span className="rounded bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {confidenceLabel(bucket.confidence)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between tabular-nums">
                      <span className="font-mono text-sm font-semibold text-foreground">
                        {bucket.remaining === null ? 'Unknown' : bucket.remaining.toLocaleString()}
                        {bucket.limit === null ? '' : ` / ${bucket.limit.toLocaleString()}`}
                      </span>
                      <span className="text-[11px] text-muted-foreground">{bucket.quotaType}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>{bucket.resetPolicy}</span>
                      <span>{formatCountdown(bucket.resetAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {cooldowns.length > 0 ? (
              <section className="flex flex-col gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--status-warning)]">
                  Active Provider Cooldowns ({cooldowns.length})
                </div>
                {cooldowns.map((cd) => (
                  <div
                    key={cd.scope_key}
                    className="flex items-center justify-between rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-background)] px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-foreground">
                      {cd.gateway_id}{cd.model_id ? ` · ${cd.model_id}` : ''} ({cd.reason_code})
                    </span>
                    <span className="text-muted-foreground tabular-nums">{formatCountdown(cd.until_at)}</span>
                  </div>
                ))}
              </section>
            ) : null}

            <section className="flex flex-col gap-3 rounded-lg border border-border bg-[var(--surface-elevated)] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-semibold text-foreground">Automatic Free Failover & Privacy Guardrails</span>
                <div className="flex items-center gap-4 text-xs">
                  <label className="flex items-center gap-2 text-foreground">
                    <Switch
                      checked={routing.strictZeroSpend}
                      onCheckedChange={(strictZeroSpend) => void updateHostedRouting({ strictZeroSpend })}
                    />
                    <span>Strict $0 Default</span>
                  </label>
                  <label className="flex items-center gap-2 text-foreground">
                    <Switch
                      checked={routing.privateZdrOnly}
                      onCheckedChange={(privateZdrOnly) => void updateHostedRouting({ privateZdrOnly })}
                    />
                    <span>Private / ZDR Only</span>
                  </label>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                {routing.failoverChain.map((modelId, idx) => (
                  <div
                    key={modelId}
                    className="flex items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className="font-mono text-[11px] text-muted-foreground">#{idx + 1}</span>
                      <span className="truncate text-foreground">{modelId}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[11px]" disabled={idx === 0} onClick={() => moveFailover(idx, -1)}>
                        Up
                      </Button>
                      <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[11px]" disabled={idx === routing.failoverChain.length - 1} onClick={() => moveFailover(idx, 1)}>
                        Down
                      </Button>
                      <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[11px] text-[var(--status-error)]" onClick={() => removeFailover(modelId)}>
                        Remove
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Add free failover model"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      addFailover(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  className="h-8 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground"
                >
                  <option value="">Add eligible free model to failover chain...</option>
                  {freeCandidates
                    .filter((m) => !routing.failoverChain.includes(m.id))
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.displayName} ({m.gatewayId})
                      </option>
                    ))}
                </select>
              </div>
            </section>
          </div>
        </ScrollableOverlay>
      </DialogContent>
    </Dialog>
  );
};
