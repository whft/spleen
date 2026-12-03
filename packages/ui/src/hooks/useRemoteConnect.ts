import React from 'react';
import QRCode from 'qrcode';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';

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

export function useRemoteConnect() {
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
    const resolver = getRuntimeUrlResolver();
    const [clientsRes, transportsRes, relayRes] = await Promise.all([
      runtimeFetch(resolver.api('/api/client-auth/clients')).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      runtimeFetch(resolver.api('/api/client-auth/pairing/transports')).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      runtimeFetch(resolver.api('/api/spleen/relay/status')).then((r) => (r.ok ? r.json() : null)).catch(() => null),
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

    const localUrls: string[] = [];
    if (Array.isArray(transportsRes?.localUrls)) {
      for (const u of transportsRes.localUrls) {
        if (u) localUrls.push(String(u));
      }
    }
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
    try {
      const resolver = getRuntimeUrlResolver();
      const response = await runtimeFetch(resolver.api('/api/client-auth/pairing/sessions'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: deviceLabel.trim() || (selectedMode === 'lan' ? 'Mobile (Local Wi-Fi)' : 'Mobile (Remote)'),
          allowedClientKinds: ['mobile', 'desktop'],
          localOnly: selectedMode === 'lan',
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        throw new Error(data?.error || 'Could not create pairing session');
      }
      const pairingObj = data.pairing || data.session || data;
      const pairingUrl = String(
        pairingObj.pairingUrl
        || pairingObj.url
        || pairingObj.deepLink
        || data.pairingUrl
        || data.url
        || data.deepLink
        || (pairingObj.secret ? `spleen://pair?id=${encodeURIComponent(String(pairingObj.id || ''))}&secret=${encodeURIComponent(String(pairingObj.secret))}` : '')
      );
      const qrDataUrl = pairingUrl
        ? await QRCode.toDataURL(pairingUrl, { width: 220, margin: 1, color: { dark: '#0B1020', light: '#FFFFFF' } })
        : '';
      setActivePairing({
        id: String(pairingObj.id || data.id || ''),
        fingerprint: String(pairingObj.fingerprint || data.fingerprint || ''),
        expiresAt: String(pairingObj.expiresAt || data.expiresAt || ''),
        pairingUrl,
        qrDataUrl,
        mode: selectedMode,
      });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create pairing session');
    } finally {
      setBusy(false);
    }
  }, [deviceLabel, refresh]);

  const cancelPairing = React.useCallback(async () => {
    if (!activePairing?.id) {
      setActivePairing(null);
      return;
    }
    const resolver = getRuntimeUrlResolver();
    await runtimeFetch(resolver.api(`/api/client-auth/pairing/sessions/${encodeURIComponent(activePairing.id)}`), {
      method: 'DELETE',
    }).catch(() => null);
    setActivePairing(null);
    await refresh();
  }, [activePairing, refresh]);

  const revokeDevice = React.useCallback(async (clientId: string) => {
    setBusy(true);
    try {
      const resolver = getRuntimeUrlResolver();
      await runtimeFetch(resolver.api(`/api/client-auth/clients/${encodeURIComponent(clientId)}`), {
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
      const resolver = getRuntimeUrlResolver();
      const res = await runtimeFetch(resolver.api('/api/spleen/relay/enable'), {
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
