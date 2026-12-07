import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { IdeIcon } from './IdeIcon';
import { ProviderIcon } from '@/components/icons/spleen';
import { resolveProviderKey } from '@/components/icons/spleen/providerKey';
import { cn } from '@/lib/utils';
import {
  useHostedPlatformStore,
  syncHostedCatalog,
  toggleModelFavorite,
  updateHostedRouting,
  type HostedModelDefinition,
} from '@/hooks/useHostedPlatform';
import { useConfigStore } from '@/stores/useConfigStore';
import { useIdeStore } from '@/stores/useIdeStore';

type FilterMode = 'all' | 'free' | 'reasoning' | 'vision' | 'tools' | 'favorites' | 'media';

const KNOWN_PROVIDER_KEYS = new Set([
  'anthropic', 'google', 'google-vertex', 'openai', 'deepseek', 'nvidia', 'meta',
  'liquidai', 'xai', 'cohere', 'perplexity', 'together', 'fireworks', 'ollama',
  'lmstudio', 'upstage', 'reflection', 'minimax', 'qwen', 'alibaba', 'moonshot',
  'zai', 'mistral', 'openrouter', 'groq', 'cloudflare', 'opencode', 'kilo', 'github-copilot',
]);

const NON_CHAT_MEDIA_PATTERN = /\b(lyria|clip|imagen|whisper|tts|audio-preview|music|embedding|embed|rerank|moderation|dall-e|sora|veo)\b/i;

const isNonChatMediaModel = (m: HostedModelDefinition): boolean =>
  NON_CHAT_MEDIA_PATTERN.test(`${m.displayName} ${m.upstreamModelId}`);

const formatContextWindow = (tokens: number | null): string => {
  if (!tokens) return '—';
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(tokens % 1_000_000 === 0 ? 0 : 1)}M ctx`;
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}K ctx`;
  return `${tokens} ctx`;
};

const TIER_SECTIONS: ReadonlyArray<{
  key: keyof ReturnType<typeof useHostedPlatformStore.getState>['groups'];
  label: string;
}> = [
  { key: 'no_account_free', label: 'Free — No Account Required' },
  { key: 'free_daily_api', label: 'Free Daily API' },
  { key: 'hour_metered_unmetered', label: 'Metered & Workspace' },
  { key: 'connected_paid', label: 'Connected Paid' },
];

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

  const localModels = React.useMemo<HostedModelDefinition[]>(() => {
    const seen = new Set<string>();
    const list: HostedModelDefinition[] = [];
    for (const p of providers) {
      const models = p.models;
      for (const m of models) {
        const id = `${p.id}::${m.id}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const capReasoning = Boolean((m.variants && m.variants.length > 0) || m.capabilities?.output?.includes('reasoning'));
        const capVision = Boolean(m.capabilities?.input?.includes('image'));
        const capTools = Boolean(m.capabilities?.tools);
        const baseCost = m.cost?.[0];
        list.push({
          id,
          displayName: m.name || m.id,
          developerId: p.id,
          gatewayId: p.id,
          upstreamModelId: m.id,
          contextWindow: m.limit?.context ?? null,
          maxOutputTokens: m.limit?.output ?? null,
          capabilities: {
            streaming: true,
            tools: capTools,
            vision: capVision,
            reasoning: capReasoning,
            structuredOutput: null,
          },
          access: {
            authenticationRequired: false,
            entitlementRequired: false,
            tier: 'local',
            available: true,
          },
          pricing: {
            inputCost: baseCost !== undefined ? String(baseCost.input) : null,
            outputCost: baseCost !== undefined ? String(baseCost.output) : null,
            currency: 'USD',
            verifiedFree: baseCost !== undefined && baseCost.input === 0 && baseCost.output === 0,
          },
          quotaPolicyId: null,
          hourMultiplier: null,
          privacy: { training: 'unknown', retention: 'unknown' },
        });
      }
    }
    return list;
  }, [providers]);

  const matchesFilter = React.useCallback(
    (m: HostedModelDefinition): boolean => {
      const media = isNonChatMediaModel(m);
      const needle = query.trim().toLowerCase();
      if (filter === 'media') {
        if (!media) return false;
      } else if (media && !needle) {
        return false;
      }
      if (needle) {
        const hay = `${m.displayName} ${m.developerId} ${m.upstreamModelId}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      if (filter === 'free') return m.pricing.verifiedFree || m.access.tier === 'free';
      if (filter === 'reasoning') return Boolean(m.capabilities.reasoning);
      if (filter === 'vision') return Boolean(m.capabilities.vision);
      if (filter === 'tools') return Boolean(m.capabilities.tools);
      if (filter === 'favorites') return Boolean(m.favorite);
      return true;
    },
    [filter, query],
  );

  const filteredLocalModels = React.useMemo(
    () => localModels.filter(matchesFilter),
    [localModels, matchesFilter],
  );

  const totalVisibleModels = React.useMemo(() => {
    let count = filteredLocalModels.length;
    for (const section of TIER_SECTIONS) {
      count += (groups[section.key] ?? []).filter(matchesFilter).length;
    }
    return count;
  }, [filteredLocalModels, groups, matchesFilter]);

  const selectModel = (model: HostedModelDefinition, blocked: boolean) => {
    if (blocked) return;
    setSelectedModelId(model.id);
    if (providers.some((p) => p.id === model.developerId)) {
      setProvider(model.developerId);
      setModel(model.upstreamModelId);
    }
    setOpen(false);
  };

  const openIntegrations = () => {
    setOpen(false);
    setIntegrationsTab('providers');
    setActiveSpace('integrations');
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        data-testid="model-provider-browser"
        className="flex max-h-[84vh] w-full max-w-3xl flex-col gap-0 overflow-hidden rounded-2xl border border-border bg-[var(--surface-elevated)] p-0"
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

        <div className="min-h-[220px] flex-1 overflow-y-auto px-4 py-3 space-y-4">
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
                      Sync Free Catalog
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

          {filteredLocalModels.length > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="typography-micro font-medium text-foreground">Connected &amp; Local Providers</h3>
                <span className="tabular-nums typography-micro text-muted-foreground">
                  {filteredLocalModels.length}
                </span>
              </div>
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-[var(--surface-background)]">
                {filteredLocalModels.slice(0, 30).map((model) => {
                  const isSelected = selectedModelId === model.id;
                  const providerLabel = resolveProviderKey(model.developerId, model.displayName, KNOWN_PROVIDER_KEYS);
                  return (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => selectModel(model, false)}
                      className={cn(
                        'flex w-full items-center gap-2.5 px-3 py-2.5 text-start transition-colors',
                        isSelected ? 'bg-[var(--interactive-selection)]' : 'hover:bg-[var(--surface-subtle)]',
                      )}
                    >
                      <ProviderIcon developerId={model.developerId} modelName={model.displayName} size={16} />
                      <span className="min-w-0 flex-1 truncate typography-ui-label font-medium text-foreground">
                        {model.displayName}
                      </span>
                      <span className="rounded-md bg-[var(--status-success-background)] px-1.5 py-px text-[10px] font-medium text-[var(--status-success)]">
                        Ready
                      </span>
                      <span className="typography-micro text-muted-foreground">
                        {providerLabel === 'unknown' ? model.developerId : providerLabel}
                      </span>
                      <span className="tabular-nums typography-micro text-muted-foreground">
                        {formatContextWindow(model.contextWindow)}
                      </span>
                      {isSelected ? <IdeIcon name="check" size={15} className="text-primary" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {TIER_SECTIONS.map((section) => {
            const items = (groups[section.key] ?? []).filter(matchesFilter);
            if (items.length === 0) return null;
            return (
              <div key={section.key} className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <h3 className="typography-micro font-medium text-muted-foreground">{section.label}</h3>
                  <span className="tabular-nums typography-micro text-muted-foreground">{items.length}</span>
                </div>
                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-[var(--surface-background)]">
                  {items.map((model) => {
                    const isSelected = selectedModelId === model.id;
                    const isFree = model.pricing.verifiedFree || model.access.tier === 'free';
                    const blockedByZeroSpend = routing.strictZeroSpend && !isFree;
                    const blockedByAuth = !model.access.available;
                    const blocked = blockedByZeroSpend || blockedByAuth;
                    const resolvedDev = resolveProviderKey(model.developerId, model.displayName, KNOWN_PROVIDER_KEYS);
                    return (
                      <div
                        key={model.id}
                        className={cn(
                          'flex items-center gap-3 px-3 py-2.5 transition-colors',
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
                          <ProviderIcon developerId={model.developerId} modelName={model.displayName} size={16} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate typography-ui-label font-medium text-foreground">
                                {model.displayName}
                              </span>
                              <span className="typography-micro text-muted-foreground">
                                {resolvedDev === 'unknown' ? model.developerId : resolvedDev}
                              </span>
                              {isFree ? (
                                <span className="rounded-md bg-[var(--status-success-background)] px-1.5 py-px text-[10px] font-medium text-[var(--status-success)]">
                                  Free
                                </span>
                              ) : (
                                <span className="rounded-md bg-[var(--status-warning-background)] px-1.5 py-px text-[10px] font-medium text-[var(--status-warning)]">
                                  {blockedByZeroSpend ? 'Blocked ($0 mode)' : 'Paid'}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 typography-micro text-muted-foreground tabular-nums">
                              <span>{formatContextWindow(model.contextWindow)}</span>
                              {model.capabilities.reasoning ? <span>CoT</span> : null}
                              {model.capabilities.vision ? <span>Vision</span> : null}
                              {model.capabilities.tools ? <span>Tools</span> : null}
                            </div>
                          </div>
                        </button>
                        {blockedByAuth ? (
                          <button
                            type="button"
                            onClick={openIntegrations}
                            className="rounded-lg border border-border px-2 py-0.5 typography-micro text-primary hover:bg-[var(--surface-subtle)]"
                          >
                            Auth
                          </button>
                        ) : null}
                        <button
                          type="button"
                          aria-label={model.favorite ? 'Remove favorite' : 'Favorite model'}
                          onClick={() => void toggleModelFavorite(model.id, !model.favorite)}
                          className={cn(
                            'rounded-lg p-1 hover:bg-[var(--surface-subtle)]',
                            model.favorite ? 'text-[var(--status-warning)]' : 'text-muted-foreground',
                          )}
                        >
                          <IdeIcon name="star" size={14} active={Boolean(model.favorite)} />
                        </button>
                        {isSelected ? <IdeIcon name="check" size={15} className="text-primary" /> : null}
                      </div>
                    );
                  })}
                </div>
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
