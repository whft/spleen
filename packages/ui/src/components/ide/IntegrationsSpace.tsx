import React from 'react';
import { cn } from '@/lib/utils';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';
import { useIdeStore, type IntegrationsTabId } from '@/stores/useIdeStore';
import { useIdeSpaceMount } from '@/hooks/useIdeSpaceMount';
import { useHostedPlatformStore, updateHostedRouting } from '@/hooks/useHostedPlatform';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { useInputStore } from '@/sync/input-store';
import { SPLEEN_BUILTIN_PLUGINS, type SpleenPluginCategory, type SpleenPluginDefinition } from '@/lib/ide/spleenPlugins';
import { IdeIcon } from './IdeIcon';
import { SpleenIntelligenceLogo } from '@/components/ui/SpleenIntelligenceLogo';
import { Input } from '@/components/ui/input';
import { ProvidersPage } from '@/components/sections/providers/ProvidersPage';
import { RoutingPage } from '@/components/sections/routing/RoutingPage';
import { IntegrationsCatalogView } from '@/components/views/IntegrationsCatalogView';
import { BotsPage } from '@/components/sections/bots/BotsPage';
import { RemoteInstancesPage } from '@/components/sections/remote-instances/RemoteInstancesPage';
import { toast } from '@/components/ui';

interface GatewayStatus {
  running?: boolean;
  port?: number;
  url?: string;
  modelCount?: number;
}

const TABS: ReadonlyArray<{ id: IntegrationsTabId; label: string }> = [
  { id: 'plugins', label: 'Plugins & Capabilities' },
  { id: 'providers', label: 'Providers & Zero-Spend' },
  { id: 'mcp', label: 'MCP, Bots & Remote' },
];

const CATEGORIES: ReadonlyArray<'All' | SpleenPluginCategory> = [
  'All',
  'Research',
  'Automation',
  'Readers',
  'Workspace',
  'Engineering',
];

export const IntegrationsSpace: React.FC = () => {
  const activeTab = useIdeStore((s) => s.integrationsTab);
  const setActiveTab = useIdeStore((s) => s.setIntegrationsTab);
  const setActiveSpace = useIdeStore((s) => s.setActiveSpace);
  const openWorkspacePaneTab = useIdeStore((s) => s.openWorkspacePaneTab);
  const setModelBrowserOpen = useIdeStore((s) => s.setModelBrowserOpen);
  const disabledPluginIds = useIdeStore((s) => s.disabledPluginIds);
  const togglePlugin = useIdeStore((s) => s.togglePlugin);

  const strictZeroSpend = useHostedPlatformStore((s) => s.routing.strictZeroSpend);
  const hourLedger = useHostedPlatformStore((s) => s.hourLedger);
  const setQuotaDrawerOpen = useHostedPlatformStore((s) => s.setQuotaDrawerOpen);

  const [gateway, setGateway] = React.useState<GatewayStatus | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [pluginQuery, setPluginQuery] = React.useState('');
  const [category, setCategory] = React.useState<'All' | SpleenPluginCategory>('All');

  const loadGateway = React.useCallback(async () => {
    try {
      const res = await runtimeFetch(getRuntimeUrlResolver().api('/api/model-gateway/status'));
      if (res.ok) {
        const data = await res.json();
        setGateway(data);
      }
    } catch {
      return;
    }
  }, []);

  useIdeSpaceMount(() => {
    void loadGateway();
  });

  const toggleGateway = async () => {
    setBusy(true);
    try {
      const endpoint = gateway?.running ? '/api/model-gateway/stop' : '/api/model-gateway/start';
      const res = await runtimeFetch(getRuntimeUrlResolver().api(endpoint), { method: 'POST' });
      if (res.ok) {
        toast.success(gateway?.running ? 'Model Gateway stopped' : 'Model Gateway started');
        await loadGateway();
      }
    } finally {
      setBusy(false);
    }
  };

  const filteredPlugins = React.useMemo(() => {
    const q = pluginQuery.trim().toLowerCase();
    return SPLEEN_BUILTIN_PLUGINS.filter((plugin) => {
      if (category !== 'All' && plugin.category !== category) return false;
      if (!q) return true;
      const hay = `${plugin.displayName} ${plugin.mention} ${plugin.shortDescription} ${plugin.longDescription} ${plugin.category}`.toLowerCase();
      return hay.includes(q);
    });
  }, [category, pluginQuery]);

  const openPluginTarget = (plugin: SpleenPluginDefinition) => {
    if (plugin.openTarget.kind === 'space') {
      setActiveSpace(plugin.openTarget.space);
      return;
    }
    if (plugin.openTarget.kind === 'pane') {
      openWorkspacePaneTab(plugin.openTarget.tab);
      return;
    }
    setActiveTab(plugin.openTarget.tab);
  };

  const tryPluginPrompt = (plugin: SpleenPluginDefinition) => {
    setActiveSpace('conversations');
    useSessionUIStore.getState().openNewSessionDraft();
    useInputStore.getState().setPendingInputText(`@${plugin.mention} ${plugin.defaultPrompt}`);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--surface-background)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[var(--surface-muted)] px-4 py-2.5">
        <div className="flex items-center gap-1" role="tablist" aria-label="Plugins and Integrations Tabs">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              data-testid={`integrations-tab-${tab.id}`}
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'rounded-lg px-2.5 py-1.5 typography-micro font-medium transition-colors',
                activeTab === tab.id
                  ? 'bg-[var(--interactive-selection)] text-foreground'
                  : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setModelBrowserOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 py-1.5 typography-micro font-medium text-foreground hover:bg-[var(--surface-subtle)]"
          >
            <IdeIcon name="models" size={14} />
            <span>Models</span>
          </button>
          <button
            type="button"
            onClick={() => setQuotaDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-[var(--surface-elevated)] px-2.5 py-1.5 typography-micro font-medium text-foreground hover:bg-[var(--surface-subtle)] tabular-nums"
          >
            <IdeIcon name="quota" size={14} />
            <span>{hourLedger ? `${hourLedger.dailyRemainingHours.toFixed(1)}h Quota` : 'Quota'}</span>
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {activeTab === 'plugins' ? (
          <div className="mx-auto max-w-5xl space-y-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative min-w-[240px] flex-1 max-w-md">
                <IdeIcon name="search" size={14} className="pointer-events-none absolute start-3 top-2.5 text-muted-foreground" />
                <Input
                  value={pluginQuery}
                  onChange={(e) => setPluginQuery(e.target.value)}
                  placeholder="Search plugins, @mentions, or capabilities…"
                  className="h-9 rounded-lg bg-[var(--surface-elevated)] ps-9 typography-ui-label"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {CATEGORIES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCategory(item)}
                    className={cn(
                      'rounded-lg px-2.5 py-1 typography-micro font-medium transition-colors',
                      category === item
                        ? 'bg-[var(--interactive-selection)] text-foreground'
                        : 'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
                    )}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredPlugins.map((plugin) => {
                const enabled = !disabledPluginIds.includes(plugin.id);
                return (
                  <div
                    key={plugin.id}
                    data-testid={`plugin-card-${plugin.id}`}
                    className={cn(
                      'spleen-surface-card flex flex-col justify-between gap-4 rounded-xl border border-border bg-[var(--surface-elevated)] p-4 transition-colors hover:border-[var(--interactive-border-hover)]',
                      !enabled && 'opacity-70',
                    )}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-[var(--surface-background)] text-foreground">
                            {plugin.id === 'swarm' ? (
                              <SpleenIntelligenceLogo size={20} variant="auto" active={enabled} state={enabled ? 'active' : 'idle'} />
                            ) : (
                              <IdeIcon name={plugin.icon} size={20} active={enabled} />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="typography-ui-label font-semibold text-foreground truncate">
                                {plugin.displayName}
                              </h3>
                              <span className="rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[11px] text-primary">
                                @{plugin.mention}
                              </span>
                            </div>
                            <p className="typography-micro text-muted-foreground truncate">
                              {plugin.shortDescription}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={`Toggle ${plugin.displayName}`}
                          onClick={() => togglePlugin(plugin.id)}
                          className={cn(
                            'shrink-0 rounded-full border px-2.5 py-1 typography-micro font-medium transition-colors',
                            enabled
                              ? 'border-[var(--status-success-border)] bg-[var(--status-success-background)] text-[var(--status-success)]'
                              : 'border-border bg-[var(--surface-background)] text-muted-foreground',
                          )}
                        >
                          {enabled ? 'Enabled' : 'Disabled'}
                        </button>
                      </div>

                      <p className="typography-micro text-muted-foreground leading-relaxed">
                        {plugin.longDescription}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md border border-border bg-[var(--surface-background)] px-2 py-0.5 typography-micro text-muted-foreground">
                          {plugin.category}
                        </span>
                        {plugin.capabilities.map((cap) => (
                          <span
                            key={cap}
                            className="rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 typography-micro text-foreground/85"
                          >
                            {cap}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-3">
                      <button
                        type="button"
                        disabled={!enabled}
                        onClick={() => tryPluginPrompt(plugin)}
                        className="rounded-lg border border-border bg-[var(--surface-background)] px-3 py-1.5 typography-micro font-medium text-foreground transition-colors hover:border-[var(--interactive-border-hover)] hover:bg-[var(--surface-subtle)] disabled:opacity-40"
                      >
                        Insert @{plugin.mention}
                      </button>
                      <button
                        type="button"
                        disabled={!enabled}
                        onClick={() => openPluginTarget(plugin)}
                        className="shrink-0 rounded-lg bg-primary px-3 py-1.5 typography-micro font-medium text-primary-foreground hover:opacity-90 disabled:opacity-40"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {activeTab === 'providers' ? (
          <div className="mx-auto max-w-5xl space-y-6 p-6">
            <div className="spleen-surface-card flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-[var(--surface-elevated)] p-4">
              <div className="space-y-1">
                <h2 className="typography-ui-label font-semibold text-foreground">Zero-Spend Guard &amp; Model Gateway</h2>
                <div className="flex flex-wrap items-center gap-2 typography-micro text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--surface-background)] px-2 py-0.5 text-foreground">
                    <span className={cn('size-1.5 rounded-full', gateway?.running ? 'bg-[var(--status-success)]' : 'bg-muted-foreground')} />
                    <span>{gateway?.running ? `Gateway running on port ${gateway.port ?? 'active'}` : 'Gateway stopped'}</span>
                  </span>
                  <span>Keep strict $0 protection enabled or configure custom endpoints below.</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void updateHostedRouting({ strictZeroSpend: !strictZeroSpend })}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 typography-micro font-medium transition-colors',
                    strictZeroSpend
                      ? 'border-[var(--status-success-border)] bg-[var(--status-success-background)] text-[var(--status-success)]'
                      : 'border-border bg-[var(--surface-background)] text-muted-foreground hover:text-foreground',
                  )}
                >
                  <IdeIcon name="shield" size={14} />
                  <span>Zero-Spend {strictZeroSpend ? 'On' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void toggleGateway()}
                  className="rounded-lg border border-border bg-[var(--surface-background)] px-3 py-1.5 typography-micro font-medium text-foreground hover:bg-[var(--surface-subtle)] disabled:opacity-40"
                >
                  {gateway?.running ? 'Stop Gateway' : 'Start Gateway'}
                </button>
              </div>
            </div>

            <ProvidersPage />
            <div className="border-t border-border pt-6">
              <RoutingPage />
            </div>
          </div>
        ) : null}

        {activeTab === 'mcp' ? (
          <div className="mx-auto max-w-5xl space-y-6 p-6">
            <div className="overflow-hidden rounded-2xl border border-border bg-[var(--surface-elevated)]">
              <IntegrationsCatalogView />
            </div>
            <BotsPage />
            <div className="border-t border-border pt-6">
              <RemoteInstancesPage />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
