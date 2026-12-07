import { describe, expect, it } from 'vitest';
import { isLinkLocalIpv4, rankLanIpv4, selectPreferredLanIpv4Addresses } from './lan-addresses.js';

describe('lan-addresses', () => {
  it('filters out APIPA 169.254.x.x link-local and loopback addresses', () => {
    expect(isLinkLocalIpv4('169.254.83.107')).toBe(true);
    expect(isLinkLocalIpv4('127.0.0.1')).toBe(true);
    expect(isLinkLocalIpv4('0.0.0.0')).toBe(true);
    expect(isLinkLocalIpv4('192.168.1.42')).toBe(false);
    expect(isLinkLocalIpv4('100.88.12.5')).toBe(false);
  });

  it('prefers RFC1918 LAN IPs over CGNAT and skips APIPA', () => {
    const picked = selectPreferredLanIpv4Addresses({
      'vEthernet (Default Switch)': [
        { family: 'IPv4', internal: false, address: '169.254.83.107' },
      ],
      Tailscale: [
        { family: 'IPv4', internal: false, address: '100.90.1.12' },
      ],
      'Wi-Fi': [
        { family: 'IPv4', internal: false, address: '192.168.1.24' },
      ],
      Loopback: [
        { family: 'IPv4', internal: true, address: '127.0.0.1' },
      ],
    });

    expect(picked).toEqual(['192.168.1.24', '100.90.1.12']);
    expect(rankLanIpv4('192.168.1.24')).toBeLessThan(rankLanIpv4('10.0.0.5'));
    expect(rankLanIpv4('10.0.0.5')).toBeLessThan(rankLanIpv4('172.16.0.10'));
    expect(rankLanIpv4('172.16.0.10')).toBeLessThan(rankLanIpv4('100.90.1.12'));
  });
});
