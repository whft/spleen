export const normalizeCandidateUrl = (value) => {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    parsed.hash = '';
    parsed.search = '';
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
};

const candidateUrlType = (url) => {
  try {
    return new URL(url).protocol === 'https:' ? 'tunnel' : 'lan';
  } catch {
    return 'lan';
  }
};

const isLoopbackCandidateUrl = (url) => {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]';
  } catch {
    return true;
  }
};

export const isLocalOnlyCandidateSet = (candidates) => (
  candidates.length > 0 && candidates.every((candidate) => candidate.type === 'lan')
);

export const resolvePairingServerCandidates = async ({
  origin: requestOrigin,
  preferredServerUrl,
  includeRelay,
  includeDirect,
  lanUrl,
  localOnly,
  getRelayPairingCandidate,
}) => {
  if (localOnly) {
    return lanUrl && !isLoopbackCandidateUrl(lanUrl) ? [{ type: 'lan', url: lanUrl, priority: 10 }] : [];
  }

  const candidates = [];
  if (includeDirect) {
    const preferred = normalizeCandidateUrl(preferredServerUrl);
    const origin = normalizeCandidateUrl(requestOrigin);
    const direct = preferred || origin;
    if (direct) {
      candidates.push({ type: candidateUrlType(direct), url: direct, priority: 10 });
    }
    if (origin && direct && origin !== direct && !isLoopbackCandidateUrl(origin)) {
      candidates.push({ type: candidateUrlType(origin), url: origin, priority: 20 });
    }
  }
  if (includeRelay !== false) {
    try {
      const relay = await getRelayPairingCandidate({ ensureEnabled: includeRelay === true });
      if (relay) candidates.push(relay);
    } catch {
      // A relay enable/status failure must not break direct pairing.
    }
  }
  return candidates;
};
