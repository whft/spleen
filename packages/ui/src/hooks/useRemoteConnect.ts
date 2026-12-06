import React from 'react';
import QRCode from 'qrcode';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { z } from 'zod';
import { isLoopbackUrl } from '@/lib/browser/url';
import { encodePairingConnectionPayload, normalizePairingConnectionPayload } from '@/lib/connectionPayload';
import { useI18n } from '@/lib/i18n';

export type RemoteDeviceRecord = {
  id: string;
  label: string;
  clientKind: string;
  createdAt?: string | null;
  lastUsedAt?: string | null;
  usesRelay?: boolean;
  localOnly?: boolean;
};

export type PairingTransportInfo = {
  localUrls: string[];
  publicUrl: string | null;
  relayAvailable: boolean;
  relayUrl: string | null;
  relayConfigured: boolean;
};

export type ActivePairingSession = {
  id: string;
  fingerprint: string;
  expiresAt: string;
  pairingUrl: string;
  qrDataUrl: string;
  mode: 'lan' | 'anywhere';
};

export type RelayStatusSnapshot = {
  state: string;
  enabled: boolean;
  relayUrl: string | null;
  connectedClients: number;
  lastError: string | null;
  isPlaceholder: boolean;
};

const isPlaceholderRelay = (url: string | null | undefined): boolean => {
  if (!url) return true;
  return url.includes('.invalid') || url.includes('example');
};

const pairingResponseSchema = z.object({
  pairing: z.object({
    id: z.string().trim().min(1),
    secret: z.string().optional(),
    fingerprint: z.string().nullish(),
    expiresAt: z.string().optional(),
    localOnly: z.boolean().optional(),
  }),
  server: z.object({
    label: z.string().optional(),
    candidates: z.array(z.unknown()),
  }).optional(),
});

const pairingTransportSchema = z.object({ lan: z.string().url().nullish() });

const pairingErrorSchema = z.object({ code: z.literal('pairing-lan-unavailable') });

const retirePairing = (id: string) =>
  runtimeFetch(`/api/client-auth/pairing/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });

export function useRemoteConnect() {
  const { t } = useI18n();
  const [devices, setDevices] = React.useState<RemoteDeviceRecord[]>([]);
  const [transports, setTransports] = React.useState<PairingTransportInfo>({
    localUrls: [],
    publicUrl: null,
    relayAvailable: false,
    relayUrl: null,
    relayConfigured: false,
  });
  const [relay, setRelay] = React.useState<RelayStatusSnapshot>({
    state: 'disabled',
    enabled: false,
    relayUrl: null,
    connectedClients: 0,
    lastError: null,
    isPlaceholder: true,
  });
  const [activePairing, setActivePairing] = React.useState<ActivePairingSession | null>(null);
  const [mode, setMode] = React.useState<'lan' | 'anywhere'>('lan');
  const [deviceLabel, setDeviceLabel] = React.useState('');
  const [customRelayUrl, setCustomRelayUrl] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const refresh = React.useCallback(async () => {
    const [clientsRes, transportsRes, relayRes] = await Promise.all([
      runtimeFetch('/api/client-auth/clients').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      runtimeFetch('/api/client-auth/pairing/transports').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      runtimeFetch('/api/spleen/relay/status').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);

    if (Array.isArray(clientsRes?.clients)) {
      setDevices(clientsRes.clients);
    }

    const relayUrl = relayRes?.relayUrl || relayRes?.effectiveRelayUrl || null;
    const placeholder = isPlaceholderRelay(relayUrl);
    setRelay({
      state: relayRes?.state || 'disabled',
      enabled: Boolean(relayRes?.enabled),
      relayUrl,
      connectedClients: Number(relayRes?.connectedClients || 0),
      lastError: relayRes?.lastError || null,
      isPlaceholder: placeholder,
    });

    const lan = pairingTransportSchema.safeParse(transportsRes).data?.lan;
    const localUrls = lan ? [lan] : [];
    setTransports({
      localUrls,
      publicUrl: transportsRes?.publicUrl || null,
      relayAvailable: Boolean(transportsRes?.relayAvailable) && !placeholder,
      relayUrl,
      relayConfigured: !placeholder,
    });
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const startPairing = React.useCallback(async (selectedMode: 'lan' | 'anywhere') => {
    setBusy(true);
    setError(null);
    let issuedId: string | undefined;
    try {
      const localOnly = selectedMode === 'lan';
      const response = await runtimeFetch('/api/client-auth/pairing/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: deviceLabel.trim() || (localOnly ? 'Mobile (Local Wi-Fi)' : 'Mobile (Remote)'),
          allowedClientKinds: ['mobile', 'desktop'],
          localOnly,
          includeRelay: localOnly ? false : undefined,
          includeDirect: true,
        }),
      });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setError(pairingErrorSchema.safeParse(data).success
          ? t('settings.pairing.lanUnavailable')
          : t('desktopHostSwitcher.error.pairingFailed', { status: response.status }));
        return;
      }

      const created = pairingResponseSchema.safeParse(data);
      if (!created.success) throw new Error('Invalid pairing response');
      const { pairing, server } = created.data;
      issuedId = pairing.id;
      const payload = normalizePairingConnectionPayload({
        v: 2,
        pairingId: pairing.id,
        secret: pairing.secret,
        label: server?.label,
        fingerprint: pairing.fingerprint,
        expiresAt: pairing.expiresAt,
        candidates: server?.candidates,
      });
      const candidates = payload?.candidates.filter((candidate) => candidate.type === 'relay' || !isLoopbackUrl(candidate.url)) ?? [];
      const available = localOnly
        ? pairing.localOnly === true && candidates.length > 0 && candidates.every((candidate) => candidate.type === 'lan')
        : candidates.some((candidate) => candidate.type !== 'lan');
      if (!payload || !available) {
        await retirePairing(issuedId).catch(() => null);
        setError(t(localOnly ? 'settings.pairing.lanUnavailable' : 'settings.pairing.anywhereUnavailable'));
        return;
      }

      const pairingUrl = encodePairingConnectionPayload({ ...payload, candidates });
      const qrDataUrl = await QRCode.toDataURL(pairingUrl, { width: 1024, margin: 2, errorCorrectionLevel: 'L' });
      setActivePairing({
        id: payload.pairingId,
        fingerprint: payload.fingerprint ?? '',
        expiresAt: payload.expiresAt ?? '',
        pairingUrl,
        qrDataUrl,
        mode: selectedMode,
      });
      issuedId = undefined;
      await refresh();
    } catch {
      if (issuedId) await retirePairing(issuedId).catch(() => null);
      setError(t('desktopHostSwitcher.error.pairingInvalidResponse'));
    } finally {
      setBusy(false);
    }
  }, [deviceLabel, refresh, t]);

  const cancelPairing = React.useCallback(async () => {
    if (!activePairing?.id) {
      setActivePairing(null);
      return;
    }
    await retirePairing(activePairing.id).catch(() => null);
    setActivePairing(null);
    await refresh();
  }, [activePairing, refresh]);

  const revokeDevice = React.useCallback(async (clientId: string) => {
    setBusy(true);
    try {
      await runtimeFetch(`/api/client-auth/clients/${encodeURIComponent(clientId)}`, {
        method: 'DELETE',
      });
      await refresh();
    } finally {
      setBusy(false);
    }
  }, [refresh]);

  const enableCustomRelay = React.useCallback(async () => {
    const trimmed = customRelayUrl.trim();
    if (!trimmed.startsWith('ws://') && !trimmed.startsWith('wss://')) {
      setError('Enter a valid self-hosted relay WebSocket URL (wss://your-relay.example/ws).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await runtimeFetch('/api/spleen/relay/enable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relayUrl: trimmed }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || 'Could not enable relay');
      }
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not enable relay');
    } finally {
      setBusy(false);
    }
  }, [customRelayUrl, refresh]);

  return {
    devices,
    transports,
    relay,
    activePairing,
    mode,
    setMode,
    deviceLabel,
    setDeviceLabel,
    customRelayUrl,
    setCustomRelayUrl,
    busy,
    error,
    refresh,
    startPairing,
    cancelPairing,
    revokeDevice,
    enableCustomRelay,
  };
}
