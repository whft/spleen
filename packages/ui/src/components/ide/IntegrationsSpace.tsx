import React from 'react';
import { cn } from '@/lib/utils';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';
import { useIdeStore, type IntegrationsTabId } from '@/stores/useIdeStore';
import { useIdeSpaceMount } from '@/hooks/useIdeSpaceMount';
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
  { id: 'providers', label: 'Providers & Model Gateway' },
  { id: 'catalog', label: 'Plugins & MCP Catalog' },
  { id: 'bots', label: 'Bots & Remote Pairing' },
];

export const IntegrationsSpace: React.FC = () => {
  const activeTab = useIdeStore((s) => s.integrationsTab);
  const setActiveTab = useIdeStore((s) => s.setIntegrationsTab);
  const [gateway, setGateway] = React.useState<GatewayStatus | null>(null);
  const [busy, setBusy] = React.useState(false);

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

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--surface-background)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[var(--surface-muted)] px-4 py-2">
        <div className="flex items-center gap-1" role="tablist" aria-label="Integrations Tabs">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'rounded-md px-2.5 py-1 typography-micro font-medium transition-colors',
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
          <span className="typography-micro text-muted-foreground tabular-nums">
            Model Gateway: {gateway?.running ? `Running (${gateway.port ?? 'active'})` : 'Stopped'}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void toggleGateway()}
            className="rounded-md border border-border bg-[var(--surface-elevated)] px-2.5 py-1 typography-micro font-medium text-foreground hover:bg-[var(--surface-subtle)] disabled:opacity-40"
          >
            {gateway?.running ? 'Stop Gateway' : 'Start Gateway'}
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {activeTab === 'providers' ? (
          <div className="mx-auto max-w-5xl space-y-6 p-5">
            <ProvidersPage />
            <div className="border-t border-border pt-6">
              <RoutingPage />
            </div>
          </div>
        ) : null}

        {activeTab === 'catalog' ? (
          <div className="relative h-full">
            <IntegrationsCatalogView />
          </div>
        ) : null}

        {activeTab === 'bots' ? (
          <div className="mx-auto max-w-5xl space-y-6 p-5">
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
