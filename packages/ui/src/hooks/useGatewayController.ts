import React from 'react';
import { z } from 'zod';
import { runtimeFetch } from '@/lib/runtime-fetch';

const gatewayModelSchema = z.object({
  id: z.string(),
  name: z.string(),
  source: z.string(),
  provider: z.string(),
  pricingTier: z.enum(['free', 'paid', 'local', 'unknown']),
  supportsTools: z.boolean(),
  supportsReasoning: z.boolean(),
  supportsVision: z.boolean(),
  recommendedApi: z.string(),
});

const gatewayCooldownSchema = z.object({
  modelId: z.string(),
  reason: z.string(),
  remainingMs: z.number(),
  offline: z.boolean(),
});

const gatewayStatusSchema = z.object({
  running: z.boolean(),
  managed: z.boolean().optional(),
  url: z.string().optional(),
  lastError: z.string().nullable().optional(),
  paidModelsEnabled: z.boolean().optional(),
  freeZenFailoverEnabled: z.boolean().optional(),
  modelCounts: z
    .object({
      total: z.number(),
      free: z.number(),
      paid: z.number(),
      local: z.number(),
    })
    .optional(),
  cooldowns: z.array(gatewayCooldownSchema).optional(),
  usage: z
    .object({
      totalRequests: z.number(),
      totalInputTokens: z.number(),
      totalOutputTokens: z.number(),
    })
    .optional(),
});

const gatewayModelsResponseSchema = z.object({
  models: z.array(gatewayModelSchema).default([]),
});

const actionResponseSchema = z.object({
  error: z.string().optional(),
  targetPath: z.string().optional(),
});

type GatewayModel = z.infer<typeof gatewayModelSchema>;
type GatewayStatus = z.infer<typeof gatewayStatusSchema>;
export type GatewayClient = 'claude-code' | 'codex' | 'claude-desktop';

const CLIENT_LABELS = {
  'claude-code': 'Claude Code',
  codex: 'Codex CLI',
  'claude-desktop': 'Claude Desktop',
} satisfies Record<GatewayClient, string>;

export function useGatewayController() {
  const [status, setStatus] = React.useState<GatewayStatus | null>(null);
  const [models, setModels] = React.useState<GatewayModel[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const refresh = React.useCallback(async () => {
    try {
      const res = await runtimeFetch('/api/model-gateway/status');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const nextStatus = gatewayStatusSchema.parse(await res.json());
      setStatus(nextStatus);
      setError(nextStatus.lastError ?? null);
      if (nextStatus.running) {
        const modelsRes = await runtimeFetch('/api/model-gateway/models');
        if (modelsRes.ok) {
          const parsed = gatewayModelsResponseSchema.parse(await modelsRes.json());
          setModels(parsed.models);
        }
      } else {
        setModels([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const toggleRunning = React.useCallback(async () => {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const wasRunning = Boolean(status?.running);
      const res = await runtimeFetch(
        wasRunning ? '/api/model-gateway/stop' : '/api/model-gateway/start',
        { method: 'POST' },
      );
      const parsed = actionResponseSchema.safeParse(await res.json().catch(() => ({})));
      if (!res.ok) throw new Error((parsed.success ? parsed.data.error : null) || `HTTP ${res.status}`);
      setNotice(wasRunning ? 'Gateway stopped.' : 'Gateway started.');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [refresh, status?.running]);

  const togglePaid = React.useCallback(
    async (enabled: boolean) => {
      setBusy(true);
      setError(null);
      try {
        const res = await runtimeFetch('/api/model-gateway/config', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ paidModelsEnabled: enabled }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const runClientAction = React.useCallback(
    async (client: GatewayClient, action: 'setup' | 'undo') => {
      setBusy(true);
      setNotice(null);
      setError(null);
      try {
        const res = await runtimeFetch(`/api/model-gateway/${action}/${client}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({}),
        });
        const parsed = actionResponseSchema.safeParse(await res.json().catch(() => ({})));
        if (!res.ok) throw new Error((parsed.success ? parsed.data.error : null) || `HTTP ${res.status}`);
        const targetPath = parsed.success ? parsed.data.targetPath : undefined;
        setNotice(
          action === 'setup'
            ? `${CLIENT_LABELS[client]} configured (${targetPath ?? 'done'}).`
            : `${CLIENT_LABELS[client]} restored to exact original settings.`,
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  return {
    status,
    models,
    busy,
    notice,
    error,
    refresh,
    toggleRunning,
    togglePaid,
    runClientAction,
  };
}
