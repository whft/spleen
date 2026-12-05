import React, { act } from 'react';
import { expect, spyOn, test } from 'bun:test';
import { Window } from 'happy-dom';
import { createRoot } from 'react-dom/client';
import { parseConnectionPayload } from '@/apps/mobileQrScan';
import { I18nProvider } from '@/lib/i18n';
import { useRemoteConnect } from './useRemoteConnect';

const sessionsPath = '/api/client-auth/pairing/sessions';
const lan = { type: 'lan', url: 'http://192.168.1.20:2606', priority: 10 };
const relay = {
  type: 'relay',
  relayUrl: 'wss://relay.example.net/ws',
  serverId: 'srv-fixture',
  hostEncPubJwk: { kty: 'EC', crv: 'P-256', x: 'xxxx', y: 'yyyy' },
  priority: 30,
};
const session = {
  id: 'pair-fixture',
  secret: 'fixture-only',
  fingerprint: 'ABCD-1234',
  expiresAt: '2099-01-01T00:00:00.000Z',
};

const runPairing = async (mode: 'lan' | 'anywhere', post: () => Response) => {
  const dom = new Window({ url: 'http://localhost:5180' });
  const globals = {
    window: dom, document: dom.document, localStorage: dom.localStorage,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const originals = new Map(Object.keys(globals).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for (const [name, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }

  const requests: unknown[] = [];
  const retired: string[] = [];
  const fetch = spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), dom.location.href);
    if (url.pathname === sessionsPath && init?.method === 'POST') {
      requests.push(JSON.parse(String(init.body)));
      return post();
    }
    if (url.pathname.startsWith(sessionsPath) && init?.method === 'DELETE') {
      retired.push(url.pathname.split('/').at(-1) ?? '');
      return Response.json({ cancelled: true });
    }
    if (url.pathname === '/api/client-auth/pairing/transports') {
      return Response.json({ local: 'http://127.0.0.1:2606', lan: lan.url, relayAvailable: true });
    }
    return Response.json({});
  });

  const root = createRoot(document.createElement('div'));
  let observed: ReturnType<typeof useRemoteConnect> | undefined;
  const read = () => {
    if (!observed) throw new Error('Pairing hook did not render');
    return observed;
  };
  function Probe() {
    observed = useRemoteConnect();
    return null;
  }

  try {
    await act(async () => root.render(<I18nProvider><Probe /></I18nProvider>));
    await act(async () => read().startPairing(mode));
    return { ...read(), requests, retired };
  } finally {
    await act(async () => root.unmount());
    fetch.mockRestore();
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
    await dom.happyDOM.close();
  }
};

const created = (candidates: unknown[], localOnly: boolean) =>
  Response.json({ pairing: { ...session, localOnly }, server: { label: 'Home PC', candidates } }, { status: 201 });

test('Same Wi-Fi requests only LAN and encodes the server-issued candidates for Mobile', async () => {
  const result = await runPairing('lan', () => created([lan], true));
  expect(result.requests).toMatchObject([{ localOnly: true, includeRelay: false, includeDirect: true }]);
  expect(result.error).toBeNull();
  expect(result.activePairing?.qrDataUrl.startsWith('data:image/png;base64,')).toBe(true);
  expect(parseConnectionPayload(result.activePairing?.pairingUrl ?? '')).toEqual({
    pairing: {
      v: 2, pairingId: session.id, secret: session.secret, fingerprint: session.fingerprint, expiresAt: session.expiresAt,
      label: 'Home PC', candidates: [lan],
    },
  });
});

test('Anywhere keeps a usable relay candidate returned by the host', async () => {
  const result = await runPairing('anywhere', () => created(
    [lan, { type: 'lan', url: 'http://localhost:2606' }, relay],
    false,
  ));
  expect(result.requests).toMatchObject([{ localOnly: false, includeDirect: true }]);
  expect(result.requests[0]).not.toHaveProperty('includeRelay');
  expect(parseConnectionPayload(result.activePairing?.pairingUrl ?? '')).toMatchObject({
    pairing: { candidates: [lan, relay] },
  });
});

test('takes back unusable sessions rather than offering a dead or overbroad QR', async () => {
  for (const { mode, candidates, localOnly } of [
    { mode: 'anywhere', candidates: [lan], localOnly: true },
    { mode: 'lan', candidates: [{ type: 'lan', url: 'http://127.0.0.1:2606' }], localOnly: true },
    { mode: 'lan', candidates: [lan, relay], localOnly: false },
    { mode: 'lan', candidates: [], localOnly: true },
  ] as const) {
    const result = await runPairing(mode, () => created([...candidates], localOnly));
    expect(result.activePairing).toBeNull();
    expect(result.error).toBeTruthy();
    expect(result.retired).toEqual([session.id]);
  }
});

test('shows the host LAN-unavailable error without manufacturing a QR', async () => {
  const result = await runPairing('lan', () => Response.json({ code: 'pairing-lan-unavailable' }, { status: 409 }));
  expect(result.activePairing).toBeNull();
  expect(result.error).toContain('LAN');
  expect(result.retired).toEqual([]);
});
