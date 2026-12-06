import React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { Icon } from '@/components/icon/Icon';
import { ProviderIcon, SpleenMark } from '@/components/icons/spleen';
import { cn } from '@/lib/utils';
import {
  syncHostedCatalog,
  toggleModelFavorite,
  updateHostedRouting,
  useHostedPlatformStore,
  type HostedModelDefinition,
} from '@/hooks/useHostedPlatform';
import { useInstructionsInspectorStore } from '@/hooks/useInstructionsInspector';

type GroupSpec = {
  key: 'no_account_free' | 'free_daily_api' | 'hour_metered_unmetered' | 'connected_paid';
  title: string;
  subtitle: string;
};

const GROUPS: readonly GroupSpec[] = [
  { key: 'no_account_free', title: 'No-Account Hosted Free', subtitle: 'Zero-setup hosted free endpoints' },
  { key: 'free_daily_api', title: 'Free Daily-Reset APIs', subtitle: 'Free API tiers with daily or per-minute reset clocks' },
  { key: 'hour_metered_unmetered', title: 'Hour-Metered & Unmetered Access', subtitle: '60-minute metered sessions or 0x unmetered models' },
  { key: 'connected_paid', title: 'Connected / Paid Models', subtitle: 'Explicitly enabled billed gateways' },
];

const EMPTY_OVERRIDES: ReadonlyArray<{ name: string; path: string }> = [];

function formatContextWindow(tokens: number | null): string {
  if (!tokens || tokens <= 0) return 'Context unknown';
  if (tokens >= 1000000) return `${(tokens / 1000000).toFixed(1)}M ctx`;
  return `${Math.round(tokens / 1000)}K ctx`;
}

function matchesFilter(
  model: HostedModelDefinition,
  query: string,
  onlyTools: boolean,
  onlyVision: boolean,
  onlyReasoning: boolean,
  onlyZdr: boolean,
): boolean {
  if (onlyTools && !model.capabilities.tools) return false;
  if (onlyVision && !model.capabilities.vision) return false;
  if (onlyReasoning && !model.capabilities.reasoning) return false;
  if (onlyZdr && (model.privacy.retention !== 'zero' || model.privacy.training !== 'no')) return false;
  if (!query) return true;
  const hay = `${model.displayName} ${model.developerId} ${model.gatewayId} ${model.upstreamModelId}`.toLowerCase();
  return hay.includes(query);
}

export const HostedModelSelector: React.FC = () => {
  const open = useHostedPlatformStore((s) => s.modelPickerOpen);
  const setOpen = useHostedPlatformStore((s) => s.setModelPickerOpen);
  const selectedModelId = useHostedPlatformStore((s) => s.selectedModelId);
  const setSelectedModelId = useHostedPlatformStore((s) => s.setSelectedModelId);
  const groups = useHostedPlatformStore((s) => s.groups);
  const gateways = useHostedPlatformStore((s) => s.gateways);
  const routing = useHostedPlatformStore((s) => s.routing);
  const busy = useHostedPlatformStore((s) => s.busy);
  const openInspector = useInstructionsInspectorStore((s) => s.openInspector);
  const instructionTree = useInstructionsInspectorStore((s) => s.tree);
  const customOverrides = instructionTree?.customOverrides ?? EMPTY_OVERRIDES;

  const [query, setQuery] = React.useState('');
  const [onlyTools, setOnlyTools] = React.useState(false);
  const [onlyVision, setOnlyVision] = React.useState(false);
  const [onlyReasoning, setOnlyReasoning] = React.useState(false);
  const [onlyZdr, setOnlyZdr] = React.useState(false);

  const normalizedQuery = query.trim().toLowerCase();

  const allModels = React.useMemo(
    () => [
      ...groups.no_account_free,
      ...groups.free_daily_api,
      ...groups.hour_metered_unmetered,
      ...groups.connected_paid,
    ],
    [groups],
  );

  const favorites = React.useMemo(
    () => allModels.filter((m) => Boolean(m.favorite) && matchesFilter(m, normalizedQuery, onlyTools, onlyVision, onlyReasoning, onlyZdr || routing.privateZdrOnly)),
    [allModels, normalizedQuery, onlyTools, onlyVision, onlyReasoning, onlyZdr, routing.privateZdrOnly],
  );

  const recents = React.useMemo(
    () => allModels
      .filter((m) => Boolean(m.lastUsedAt) && matchesFilter(m, normalizedQuery, onlyTools, onlyVision, onlyReasoning, onlyZdr || routing.privateZdrOnly))
      .sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0))
      .slice(0, 4),
    [allModels, normalizedQuery, onlyTools, onlyVision, onlyReasoning, onlyZdr, routing.privateZdrOnly],
  );

  const hasCustomOverride = React.useCallback((model: HostedModelDefinition) => {
    const slug = model.id.replace(/[^a-zA-Z0-9._-]+/g, '-').toLowerCase();
    return customOverrides.some((item) => item.name.toLowerCase().includes(slug) || item.name.toLowerCase().startsWith(`${model.gatewayId.toLowerCase()}.`));
  }, [customOverrides]);

  const renderModelRow = (model: HostedModelDefinition, keyPrefix: string) => {
    const isSelected = model.id === selectedModelId;
    const isZdr = model.privacy.retention === 'zero' && model.privacy.training === 'no';
    const overridePresent = hasCustomOverride(model);
    const unavailable = !model.access.available;

    return (
      <div
        key={`${keyPrefix}:${model.id}`}
        className={cn(
          'group flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 transition-colors',
          isSelected
            ? 'border-[var(--primary-base)] bg-[var(--interactive-selection)]'
            : 'border-transparent bg-[var(--surface-elevated)]/60 hover:border-border hover:bg-[var(--interactive-hover)]',
          unavailable && 'opacity-70',
        )}
      >
        <button
          type="button"
          onClick={() => {
            setSelectedModelId(model.id);
            setOpen(false);
          }}
          className="flex min-w-0 flex-1 items-center gap-3 text-start"
        >
          <div className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-background">
            <ProviderIcon developerId={model.developerId} size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-sm font-medium text-foreground">{model.displayName}</span>
              <span className="rounded bg-background px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                via {model.gatewayId}
              </span>
              {model.pricing.verifiedFree ? (
                <span className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--status-success)] bg-[var(--status-success-background)]">
                  $0 Free
                </span>
              ) : null}
              {model.hourMultiplier !== null ? (
                <span className="rounded px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-[var(--status-info)] bg-[var(--status-info-background)]">
                  {model.hourMultiplier}x
                </span>
              ) : null}
              {isZdr ? (
                <span className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--status-info)] bg-[var(--status-info-background)]">
                  ZDR
                </span>
              ) : null}
              {model.stale ? (
                <span className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--status-warning)] bg-[var(--status-warning-background)]">
                  Cached
                </span>
              ) : null}
              {overridePresent ? (
                <span className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--primary-base)] bg-[var(--interactive-selection)]">
                  AGENTS.md
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
              <span>{formatContextWindow(model.contextWindow)}</span>
              {model.capabilities.tools ? <span>Tools</span> : null}
              {model.capabilities.vision ? <span>Vision</span> : null}
              {model.capabilities.reasoning ? <span>Reasoning</span> : null}
              {unavailable ? <span className="text-[var(--status-warning)]">Requires API key</span> : null}
            </div>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title="Edit model AGENTS.md override"
            aria-label={`Edit AGENTS.md rules for ${model.displayName}`}
            onClick={() => {
              setOpen(false);
              openInspector({ providerId: model.gatewayId, modelId: model.id, mode: 'edit' });
            }}
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground"
          >
            <Icon name="file-text" className="size-3.5" />
          </button>
          <button
            type="button"
            title={model.favorite ? 'Remove favorite' : 'Favorite model'}
            aria-label={model.favorite ? `Unfavorite ${model.displayName}` : `Favorite ${model.displayName}`}
            onClick={() => void toggleModelFavorite(model.id, !model.favorite)}
            className={cn(
              'flex size-7 items-center justify-center rounded-md hover:bg-background',
              model.favorite ? 'text-[var(--status-warning)]' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon name="star" className="size-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[85vh] w-[min(94vw,48rem)] max-w-none flex-col gap-0 overflow-hidden border-border bg-background p-0">
        <DialogHeader className="border-b border-border px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <SpleenMark size={22} />
              <div>
                <DialogTitle className="text-base font-semibold text-foreground">Hosted Model Catalog</DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Hosted cloud models prioritizing genuinely free inference and strict zero-spend safety.
                </DialogDescription>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void syncHostedCatalog()}
              className="gap-1.5"
            >
              <Icon name="refresh" className={cn('size-3.5', busy && 'animate-spin')} />
              <span>{busy ? 'Syncing...' : 'Sync Live Catalog'}</span>
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="min-w-[14rem] flex-1">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search models, developers, or gateways..."
                className="h-8 text-xs"
              />
            </div>
            <Button
              variant={onlyTools ? 'default' : 'outline'}
              size="sm"
              className="h-8 px-2.5 text-xs"
              onClick={() => setOnlyTools((v) => !v)}
            >
              Tools
            </Button>
            <Button
              variant={onlyVision ? 'default' : 'outline'}
              size="sm"
              className="h-8 px-2.5 text-xs"
              onClick={() => setOnlyVision((v) => !v)}
            >
              Vision
            </Button>
            <Button
              variant={onlyReasoning ? 'default' : 'outline'}
              size="sm"
              className="h-8 px-2.5 text-xs"
              onClick={() => setOnlyReasoning((v) => !v)}
            >
              Reasoning
            </Button>
            <Button
              variant={onlyZdr || routing.privateZdrOnly ? 'default' : 'outline'}
              size="sm"
              className="h-8 px-2.5 text-xs"
              onClick={() => setOnlyZdr((v) => !v)}
            >
              ZDR Only
            </Button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-[var(--surface-elevated)] px-3 py-2 text-xs">
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-foreground">
                <Switch
                  checked={routing.strictZeroSpend}
                  onCheckedChange={(checked) => void updateHostedRouting({ strictZeroSpend: checked })}
                />
                <span>Strict Zero-Spend</span>
              </label>
              <label className="flex items-center gap-2 text-foreground">
                <Switch
                  checked={routing.privateZdrOnly}
                  onCheckedChange={(checked) => void updateHostedRouting({ privateZdrOnly: checked })}
                />
                <span>Private / ZDR Policy</span>
              </label>
            </div>
            <span className="text-muted-foreground tabular-nums">
              {gateways.length} gateways · {allModels.length} models
            </span>
          </div>
        </DialogHeader>

        <ScrollableOverlay className="min-h-0 flex-1 px-5 py-4">
          <div className="flex flex-col gap-5">
            {favorites.length > 0 ? (
              <section className="flex flex-col gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Favorites</div>
                <div className="flex flex-col gap-1.5">
                  {favorites.map((model) => renderModelRow(model, 'fav'))}
                </div>
              </section>
            ) : null}

            {recents.length > 0 ? (
              <section className="flex flex-col gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Recently Used</div>
                <div className="flex flex-col gap-1.5">
                  {recents.map((model) => renderModelRow(model, 'recent'))}
                </div>
              </section>
            ) : null}

            {GROUPS.map((group) => {
              const items = groups[group.key].filter((m) =>
                matchesFilter(m, normalizedQuery, onlyTools, onlyVision, onlyReasoning, onlyZdr || routing.privateZdrOnly),
              );
              return (
                <section key={group.key} className="flex flex-col gap-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {group.title}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{group.subtitle}</span>
                  </div>
                  {items.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground">
                      No matching models in this group.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {items.map((model) => renderModelRow(model, group.key))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </ScrollableOverlay>
      </DialogContent>
    </Dialog>
  );
};
