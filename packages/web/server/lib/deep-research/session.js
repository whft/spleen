const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'ref',
]);

const HARD_MAX_SOURCES = 100;

export function canonicalizeSourceUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error(`Invalid source URL: '${rawUrl}'`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported source URL protocol: '${parsed.protocol}'`);
  }
  for (const key of [...parsed.searchParams.keys()]) {
    if (TRACKING_PARAMS.has(key.toLowerCase())) {
      parsed.searchParams.delete(key);
    }
  }
  parsed.hash = '';
  const normalized = parsed.toString();
  return normalized.endsWith('/') && parsed.pathname !== '/' ? normalized.slice(0, -1) : normalized;
}

export function createDeepResearchSession({ query, maxSources = 25, now = () => Date.now() }) {
  if (!query || !String(query).trim()) {
    throw new Error('Deep Research query is required.');
  }
  const sourceCap = Math.max(1, Math.min(Number(maxSources) || 25, HARD_MAX_SOURCES));
  const sourcesByUrl = new Map();
  const sourcesById = new Map();
  const findings = [];
  let nextCitationNumber = 1;

  function recordSource({ url, title = '', excerpt = '' }) {
    const canonicalUrl = canonicalizeSourceUrl(url);
    const existing = sourcesByUrl.get(canonicalUrl);
    if (existing) {
      if (excerpt && !existing.excerpts.includes(excerpt)) {
        existing.excerpts.push(excerpt);
      }
      return { ...existing, deduplicated: true };
    }
    if (sourcesByUrl.size >= sourceCap) {
      throw new Error(`Source cap (${sourceCap}) reached for Deep Research session.`);
    }
    const citationNumber = nextCitationNumber++;
    const source = {
      id: `src_${citationNumber}`,
      citationNumber,
      url: canonicalUrl,
      title: String(title || canonicalUrl).trim(),
      excerpts: excerpt ? [excerpt] : [],
      retrievedAt: now(),
    };
    sourcesByUrl.set(canonicalUrl, source);
    sourcesById.set(source.id, source);
    return { ...source, deduplicated: false };
  }

  function recordFinding({ claim, citationIds }) {
    const trimmedClaim = String(claim || '').trim();
    if (!trimmedClaim) {
      throw new Error('Finding claim cannot be empty.');
    }
    if (!Array.isArray(citationIds) || citationIds.length === 0) {
      throw new Error('Every Deep Research finding requires at least one verified citationId.');
    }
    const uniqueIds = [...new Set(citationIds)];
    for (const id of uniqueIds) {
      if (!sourcesById.has(id)) {
        throw new Error(`Unverified citation id '${id}' is not in the session source table.`);
      }
    }
    const finding = {
      id: `finding_${findings.length + 1}`,
      claim: trimmedClaim,
      citationIds: uniqueIds,
      recordedAt: now(),
    };
    findings.push(finding);
    return { ...finding };
  }

  function synthesizeReport() {
    const lines = [`# Deep Research: ${String(query).trim()}`, ''];
    if (findings.length === 0) {
      lines.push('No verified findings recorded.');
    } else {
      lines.push('## Verified Findings', '');
      for (const finding of findings) {
        const markers = finding.citationIds
          .map((id) => `[${sourcesById.get(id).citationNumber}]`)
          .join('');
        lines.push(`- ${finding.claim} ${markers}`);
      }
    }

    lines.push('', '## Sources', '');
    for (const source of sourcesById.values()) {
      lines.push(`${source.citationNumber}. [${source.title}](${source.url})`);
    }

    return {
      query: String(query).trim(),
      markdown: lines.join('\n') + '\n',
      sourceCount: sourcesById.size,
      findingCount: findings.length,
      sources: Array.from(sourcesById.values()).map((s) => ({ ...s })),
      findings: findings.map((f) => ({ ...f })),
    };
  }

  return {
    recordSource,
    recordFinding,
    synthesizeReport,
  };
}
