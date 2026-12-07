import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { IdeIcon } from './IdeIcon';
import { OrchestratorModelBar } from './OrchestratorModelBar';
import { ProviderIcon } from '@/components/icons/spleen';
import { cn } from '@/lib/utils';
import {
  useHostedPlatformStore,
  syncHostedCatalog,
  toggleModelFavorite,
  updateHostedRouting,
} from '@/hooks/useHostedPlatform';
import { useConfigStore } from '@/stores/useConfigStore';
import { useIdeStore } from '@/stores/useIdeStore';
import {
  buildUnifiedModelCatalog,
  groupModelsByProvider,
  type UnifiedModelEntry,
} from '@/lib/ide/modelCatalog';

type FilterMode = 'all' | 'free' | 'reasoning' | 'vision' | 'tools' | 'favorites' | 'media';

const formatContextWindow = (tokens: number | null): string => {
  if (!tokens) return '—';
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(tokens % 1_000_000 === 0 ? 0 : 1)}M ctx`;
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}K ctx`;
  return `${tokens} ctx`;
};

export const ModelProviderBrowser: React.FC = () => {
  const open = useIdeStore((s) => s.modelBrowserOpen);
  const setOpen = useIdeStore((s) => s.setModelBrowserOpen);
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);
  const setIntegrationsTab = useIdeStore((s) => s.setIntegrationsTab);

  const selectedModelId = useHostedPlatformStore((s) => s.selectedModelId);
  const setSelectedModelId = useHostedPlatformStore((s) => s.setSelectedModelId);
  const groups = useHostedPlatformStore((s) => s.groups);
  const routing = useHostedPlatformStore((s) => s.routing);
  const busy = useHostedPlatformStore((s) => s.busy);
  const providers = useConfigStore((s) => s.providers);
  const setProvider = useConfigStore((s) => s.setProvider);
  const setModel = useConfigStore((s) => s.setModel);

  const [query, setQuery] = React.useState('');
  const [filter, setFilter] = React.useState<FilterMode>('all');
  const [collapsedProviders, setCollapsedProviders] = React.useState<Record<string, boolean>>({});

  const allModels = React.useMemo(
    () => buildUnifiedModelCatalog(providers, groups),
    [providers, groups],
  );

  const matchesFilter = React.useCallback(
    (m: UnifiedModelEntry): boolean => {
      const needle = query.trim().toLowerCase();
      if (filter === 'media') {
        if (!m.isMedia) return false;
      } else if (m.isMedia && !needle) {
        return false;
      }
      if (needle) {
        const hay = `${m.displayName} ${m.providerLabel} ${m.providerId} ${m.modelId}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      if (filter === 'free') return m.isFree;
      if (filter === 'reasoning') return m.reasoning;
      if (filter === 'vision') return m.vision;
      if (filter === 'tools') return m.tools;
      if (filter === 'favorites') return m.favorite;
      return true;
    },
    [filter, query],
  );

  const providerGroups = React.useMemo(
    () => groupModelsByProvider(allModels.filter(matchesFilter)),
    [allModels, matchesFilter],
  );

  const totalVisibleModels = React.useMemo(
    () => providerGroups.reduce((sum, g) => sum + g.models.length, 0),
    [providerGroups],
  );

  const selectModel = (model: UnifiedModelEntry, blocked: boolean) => {
    if (blocked) return;
    setSelectedModelId(model.id);
    if (providers.some((p) => p.id === model.providerId)) {
      setProvider(model.providerId);
      setModel(model.modelId);
    }
    setOpen(false);
  };

  const openIntegrations = () => {
    setOpen(false);
    setIntegrationsTab('providers');
    setActiveSpace('integrations');
  };

  const toggleProviderCollapse = (providerId: string) => {
    setCollapsedProviders((prev) => ({ ...prev, [providerId]: !prev[providerId] }));
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        data-testid="model-provider-browser"
        className="flex max-h-[86vh] w-full max-w-3xl flex-col gap-0 overflow-hidden rounded-2xl border border-border bg-[var(--surface-elevated)] p-0"
      >
        <DialogHeader className="border-b border-border px-4 py-3">
          <div className="flex items-center justify-between gap-3 pe-6">
            <DialogTitle className="typography-ui-header font-semibold text-foreground">
              Models &amp; Providers
            </DialogTitle>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void updateHostedRouting({ strictZeroSpend: !routing.strictZeroSpend })}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 typography-micro font-medium transition-colors',
                  routing.strictZeroSpend
                    ? 'border-[var(--status-success-border)] bg-[var(--status-success-background)] text-[var(--status-success)]'
                    : 'border-border bg-[var(--surface-background)] text-muted-foreground hover:text-foreground',
                )}
              >
                <IdeIcon name="shield" size={14} />
                <span>Zero-Spend {routing.strictZeroSpend ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void syncHostedCatalog()}
                className="inline-flex items-center gap-1 rounded-xl border border-border bg-[var(--surface-background)] px-2.5 py-1 typography-micro text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                <IdeIcon name="refresh" size={14} />
                <span>Sync</span>
              </button>
            </div>
          </div>
        </DialogHeader>

        <OrchestratorModelBar />

        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-[var(--surface-background)] px-4 py-2.5">
          <div className="relative min-w-[200px] flex-1">
            <IdeIcon name="search" size={14} className="pointer-events-none absolute start-2.5 top-2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search models, providers, or capabilities…"
              className="h-8 rounded-lg bg-[var(--surface-elevated)] ps-8 typography-ui-label"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ['all', 'Chat'],
                ['free', 'Free'],
                ['reasoning', 'Reasoning'],
                ['vision', 'Vision'],
                ['tools', 'Tools'],
                ['favorites', 'Favorites'],
                ['media', 'Media'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={cn(
                  'rounded-lg px-2.5 py-1 typography-micro font-medium transition-colors',
                  filter === id
                    ? 'bg-[var(--interactive-selection)] text-foreground'
                    : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-[220px] flex-1 overflow-y-auto px-4 py-3 space-y-3">
          {totalVisibleModels === 0 ? (
            <div className="flex min-h-[190px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-[var(--surface-background)] px-6 py-8 text-center">
              {busy ? (
                <>
                  <Spinner className="size-4" />
                  <p className="typography-ui-label text-muted-foreground">
                    Syncing models from configured gateways...
                  </p>
                </>
              ) : query.trim().length > 0 || filter !== 'all' ? (
                <>
                  <p className="typography-ui-label text-muted-foreground">
                    No models match the active filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setFilter('all');
                    }}
                    className="rounded-xl border border-border bg-[var(--surface-elevated)] px-3 py-1.5 typography-micro font-medium text-foreground hover:bg-[var(--surface-subtle)]"
                  >
                    Reset filter
                  </button>
                </>
              ) : (
                <>
                  <p className="typography-ui-label text-muted-foreground">
                    No models cached yet.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => void syncHostedCatalog()}
                      className="rounded-xl bg-primary px-3 py-1.5 typography-micro font-medium text-primary-foreground hover:opacity-90"
                    >
                      Sync Catalog
                    </button>
                    <button
                      type="button"
                      onClick={openIntegrations}
                      className="rounded-xl border border-border bg-[var(--surface-elevated)] px-3 py-1.5 typography-micro font-medium text-foreground hover:bg-[var(--surface-subtle)]"
                    >
                      Open Providers
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : null}

          {providerGroups.map((group) => {
            const collapsed = Boolean(collapsedProviders[group.providerId]);
            return (
              <div key={group.providerId} className="overflow-hidden rounded-xl border border-border bg-[var(--surface-background)]">
                <button
                  type="button"
                  onClick={() => toggleProviderCollapse(group.providerId)}
                  className="flex w-full items-center justify-between gap-2 bg-[var(--surface-muted)] px-3.5 py-2 text-start hover:bg-[var(--surface-subtle)]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <IdeIcon name={collapsed ? 'chevron-right' : 'chevron-down'} size={13} className="text-muted-foreground" />
                    <ProviderIcon developerId={group.providerId} modelName={group.providerLabel} size={16} />
                    <span className="truncate typography-ui-label font-semibold text-foreground">
                      {group.providerLabel}
                    </span>
                    {group.freeCount > 0 ? (
                      <span className="rounded-md bg-[var(--status-success-background)] px-1.5 py-px text-[10px] font-medium text-[var(--status-success)]">
                        {group.freeCount} free
                      </span>
                    ) : null}
                  </div>
                  <span className="tabular-nums typography-micro text-muted-foreground">
                    {group.models.length}
                  </span>
                </button>

                {!collapsed ? (
                  <div className="divide-y divide-border">
                    {group.models.map((model) => {
                      const isSelected = selectedModelId === model.id;
                      const blockedByZeroSpend = routing.strictZeroSpend && !model.isFree;
                      const blockedByAuth = !model.isAvailable;
                      const blocked = blockedByZeroSpend || blockedByAuth;
                      return (
                        <div
                          key={model.id}
                          className={cn(
                            'flex items-center gap-3 px-3.5 py-2 transition-colors',
                            isSelected ? 'bg-[var(--interactive-selection)]' : 'hover:bg-[var(--surface-subtle)]',
                            blocked && 'opacity-65',
                          )}
                        >
                          <button
                            type="button"
                            disabled={blocked}
                            onClick={() => selectModel(model, blocked)}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-start disabled:cursor-not-allowed"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="truncate typography-ui-label font-medium text-foreground">
                                  {model.displayName}
                                </span>
                                {model.isFree ? (
                                  <span className="rounded-md bg-[var(--status-success-background)] px-1.5 py-px text-[10px] font-medium text-[var(--status-success)]">
                                    Free
                                  </span>
                                ) : (
                                  <span className="rounded-md bg-[var(--status-warning-background)] px-1.5 py-px text-[10px] font-medium text-[var(--status-warning)]">
                                    {blockedByZeroSpend ? '$0 Guard' : 'Paid'}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 typography-micro text-muted-foreground tabular-nums">
                                <span>{formatContextWindow(model.contextWindow)}</span>
                                {model.reasoning ? <span>Reasoning</span> : null}
                                {model.vision ? <span>Vision</span> : null}
                                {model.tools ? <span>Tools</span> : null}
                              </div>
                            </div>
                          </button>

                          {blockedByAuth ? (
                            <button
                              type="button"
                              onClick={openIntegrations}
                              className="rounded-lg border border-border px-2 py-0.5 typography-micro text-primary hover:bg-[var(--surface-subtle)]"
                            >
                              Connect
                            </button>
                          ) : null}

                          {!model.isLocalProvider ? (
                            <button
                              type="button"
                              aria-label={model.favorite ? 'Remove favorite' : 'Favorite model'}
                              onClick={() => void toggleModelFavorite(model.id, !model.favorite)}
                              className={cn(
                                'rounded-lg p-1 hover:bg-[var(--surface-subtle)]',
                                model.favorite ? 'text-[var(--status-warning)]' : 'text-muted-foreground',
                              )}
                            >
                              <IdeIcon name="star" size={14} active={model.favorite} />
                            </button>
                          ) : null}

                          {isSelected ? <IdeIcon name="check" size={15} className="text-primary" /> : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-[var(--surface-background)] px-4 py-2.5">
          <span className="typography-micro text-muted-foreground">
            API keys, proxy endpoints, and failover chains are configured in Plugins &amp; Providers.
          </span>
          <button
            type="button"
            onClick={openIntegrations}
            className="typography-micro font-medium text-primary hover:underline"
          >
            Configure providers
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
