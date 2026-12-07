export function isLinkLocalIpv4(ip) {
  const trimmed = ip ? String(ip).trim() : '';
  if (!trimmed || trimmed === '0.0.0.0' || trimmed === '127.0.0.1') return true;
  return trimmed.startsWith('169.254.');
}

export function rankLanIpv4(ip) {
  const value = ip ? String(ip) : '';
  if (!value) return 99;
  if (value.startsWith('192.168.')) return 0;
  if (value.startsWith('10.')) return 1;
  const parts = value.split('.').map((n) => Number.parseInt(n, 10));
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return 2;
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return 3;
  return 4;
}

export function selectPreferredLanIpv4Addresses(networkInterfaces) {
  const candidates = [];
  const seen = new Set();
  for (const list of Object.values(networkInterfaces || {})) {
    for (const entry of list || []) {
      if (!entry || entry.family !== 'IPv4' || entry.internal) continue;
      if (isLinkLocalIpv4(entry.address)) continue;
      if (seen.has(entry.address)) continue;
      seen.add(entry.address);
      candidates.push(entry.address);
    }
  }
  candidates.sort((a, b) => rankLanIpv4(a) - rankLanIpv4(b));
  return candidates;
}
