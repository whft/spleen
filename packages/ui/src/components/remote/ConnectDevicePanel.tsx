import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SettingsSection } from '@/components/sections/shared/SettingsSection';
import { useRemoteConnect } from '@/hooks/useRemoteConnect';

export const ConnectDevicePanel: React.FC = () => {
  const remote = useRemoteConnect();
  const [showGuide, setShowGuide] = React.useState(true);
  const [copied, setCopied] = React.useState(false);

  const copyLink = async () => {
    if (!remote.activePairing?.pairingUrl) return;
    try {
      await navigator.clipboard.writeText(remote.activePairing.pairingUrl);
      setCopied(true);
    } catch {
      return;
    }
  };

  return (
    <SettingsSection
      title="Connect a Device (Phone & Remote Access)"
      description="Pair Spleen Mobile (Android/iOS) or a browser PWA with your desktop workspace using single-use expiring QR credentials. Desktop and phone share the same authoritative runtime state."
    >
      <div className="space-y-4">
        {showGuide ? (
          <div className="oc-tile rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="oc-tile-inset rounded px-1.5 py-0.5 typography-micro font-medium text-primary">Quick Walkthrough</span>
                <span className="typography-ui-label font-medium text-foreground">How Remote Access Works</span>
              </div>
              <Button size="xs" variant="ghost" onClick={() => setShowGuide(false)}>Hide</Button>
            </div>
            <div className="grid gap-2 sm:grid-cols-4">
              <div className="rounded-md border border-border/50 bg-background/40 p-2">
                <div className="typography-micro font-medium text-foreground">1. Pick Transport</div>
                <div className="typography-micro text-muted-foreground">Use Same Wi-Fi for instant direct LAN, or a self-hosted Private Relay for anywhere access.</div>
              </div>
              <div className="rounded-md border border-border/50 bg-background/40 p-2">
                <div className="typography-micro font-medium text-foreground">2. Open Spleen Mobile</div>
                <div className="typography-micro text-muted-foreground">Install the Spleen Android APK / iOS build or open the pairing URL in your phone browser (PWA).</div>
              </div>
              <div className="rounded-md border border-border/50 bg-background/40 p-2">
                <div className="typography-micro font-medium text-foreground">
                  3. Scan Single-Use QR {remote.activePairing ? '✓' : ''}
                </div>
                <div className="typography-micro text-muted-foreground">Expires in 10 minutes. Verify the 8-character fingerprint matches on your phone.</div>
              </div>
              <div className="rounded-md border border-border/50 bg-background/40 p-2">
                <div className="typography-micro font-medium text-foreground">
                  4. Live Sync {remote.devices.length > 0 ? '✓ Paired' : ''}
                </div>
                <div className="typography-micro text-muted-foreground">Monitor goals, approve actions, or revoke any device instantly below.</div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex justify-end">
            <Button size="xs" variant="ghost" onClick={() => setShowGuide(true)}>Show Remote Access Guide</Button>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => remote.setMode('lan')}
            className={`oc-tile rounded-lg p-3 text-start transition-colors ${remote.mode === 'lan' ? 'oc-selected' : 'hover:bg-interactive-hover'}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="typography-ui-label font-semibold text-foreground">Local Network (Same Wi-Fi)</span>
              <span className="oc-tile-inset rounded px-1.5 py-0.5 typography-micro text-primary">Ready Out-of-Box</span>
            </div>
            <p className="mt-1 typography-micro text-muted-foreground">
              Direct encrypted LAN connection between your phone and this PC. Zero external relay or cloud dependency.
            </p>
            {remote.transports.localUrls.length > 0 ? (
              <div className="mt-2 font-mono text-[11px] text-muted-foreground truncate">
                {remote.transports.localUrls[0]}
              </div>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => remote.setMode('anywhere')}
            className={`oc-tile rounded-lg p-3 text-start transition-colors ${remote.mode === 'anywhere' ? 'oc-selected' : 'hover:bg-interactive-hover'}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="typography-ui-label font-semibold text-foreground">Access from Anywhere</span>
              <span className="oc-tile-inset rounded px-1.5 py-0.5 typography-micro text-muted-foreground">
                {remote.relay.enabled && !remote.relay.isPlaceholder ? remote.relay.state : 'Self-Hosted Relay'}
              </span>
            </div>
            <p className="mt-1 typography-micro text-muted-foreground">
              End-to-end encrypted blind-courier Private Relay (or Tailscale / Cloudflare Tunnel). Requires your own relay URL (`SPLEEN_RELAY_URL`).
            </p>
          </button>
        </div>

        {remote.mode === 'anywhere' && remote.relay.isPlaceholder ? (
          <div className="oc-tile rounded-lg p-3 space-y-2 bg-[var(--status-warning-background)]">
            <div className="typography-ui-label font-medium text-foreground">
              Configure Your Private Relay Endpoint
            </div>
            <p className="typography-micro text-muted-foreground">
              Spleen does not route your traffic through third-party relays. Enter your self-hosted Private Relay WebSocket URL (`wss://...`) or use a Tailscale / Cloudflare Tunnel URL below.
            </p>
            <div className="flex flex-wrap gap-2">
              <Input
                value={remote.customRelayUrl}
                onChange={(e) => remote.setCustomRelayUrl(e.target.value)}
                placeholder="wss://relay.yourdomain.com/ws"
                className="flex-1 min-w-[220px]"
              />
              <Button size="sm" disabled={remote.busy} onClick={() => void remote.enableCustomRelay()}>
                Connect Relay
              </Button>
            </div>
          </div>
        ) : null}

        <div className="oc-tile rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={remote.deviceLabel}
              onChange={(e) => remote.setDeviceLabel(e.target.value)}
              placeholder="Device name (e.g. Pixel 9, iPhone 16)"
              className="flex-1 min-w-[200px]"
            />
            <Button
              size="sm"
              disabled={remote.busy}
              onClick={() => void remote.startPairing(remote.mode)}
            >
              {remote.activePairing ? 'Regenerate QR Code' : 'Generate Pairing QR Code'}
            </Button>
            {remote.activePairing ? (
              <Button size="sm" variant="outline" onClick={() => void remote.cancelPairing()}>
                Cancel
              </Button>
            ) : null}
          </div>

          {remote.error ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 typography-micro text-destructive">
              {remote.error}
            </div>
          ) : null}

          {remote.activePairing ? (
            <div className="flex flex-col items-start gap-4 rounded-lg border border-border/60 bg-background/50 p-3 sm:flex-row sm:items-center">
              {remote.activePairing.qrDataUrl ? (
                <img
                  src={remote.activePairing.qrDataUrl}
                  alt="Spleen Device Pairing QR Code"
                  className="h-[168px] w-[168px] rounded-lg border border-border bg-white p-1.5"
                />
              ) : null}
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="oc-tile-inset rounded px-1.5 py-0.5 typography-micro text-primary">Single-Use · 10 min TTL</span>
                  <span className="oc-tile-inset rounded px-1.5 py-0.5 typography-micro font-mono">Fingerprint: {remote.activePairing.fingerprint}</span>
                </div>
                <p className="typography-micro text-muted-foreground">
                  Scan this QR code with Spleen Mobile or copy the pairing link to open in your phone browser. Your computer must stay awake and running while agents execute remotely.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="xs" variant="outline" onClick={() => void copyLink()}>
                    {copied ? 'Link Copied' : 'Copy Pairing Link'}
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => void remote.refresh()}>
                    Check Connection
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="oc-tile rounded-lg p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="typography-ui-label font-semibold text-foreground">
              Connected Devices ({remote.devices.length})
            </span>
            <Button size="xs" variant="ghost" onClick={() => void remote.refresh()}>Refresh</Button>
          </div>
          {remote.devices.length === 0 ? (
            <p className="typography-micro text-muted-foreground">
              No remote devices paired yet. Generate a QR code above to connect your phone.
            </p>
          ) : (
            <div className="space-y-2">
              {remote.devices.map((device) => (
                <div
                  key={device.id}
                  className="oc-tile-inset flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="typography-ui-label font-medium text-foreground">{device.label}</span>
                      <span className="oc-tile rounded px-1.5 py-0.5 typography-micro text-muted-foreground">{device.clientKind || 'mobile'}</span>
                      <span className="oc-tile rounded px-1.5 py-0.5 typography-micro text-muted-foreground">
                        {device.usesRelay ? 'Private Relay' : 'Direct LAN'}
                      </span>
                    </div>
                    <div className="typography-micro text-muted-foreground">
                      {device.lastUsedAt ? `Last active: ${new Date(device.lastUsedAt).toLocaleString()}` : 'Paired and ready'}
                    </div>
                  </div>
                  <Button
                    size="xs"
                    variant="destructive"
                    disabled={remote.busy}
                    onClick={() => void remote.revokeDevice(device.id)}
                  >
                    Revoke Access
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SettingsSection>
  );
};
