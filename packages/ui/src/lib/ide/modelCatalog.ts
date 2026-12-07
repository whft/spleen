import type { HostedModelDefinition } from '@/hooks/useHostedPlatform';
import { resolveProviderKey } from '@/components/icons/spleen/providerKey';

export interface CatalogLocalProvider {
  id: string;
  models: ReadonlyArray<{
    id: string;
    name?: string;
    cost?: ReadonlyArray<{ input: number; output: number }>;
    limit?: { context?: number; output?: number };
    variants?: readonly unknown[];
    capabilities?: {
      input?: readonly string[];
      output?: readonly string[];
      tools?: boolean;
    };
  }>;
}

export interface UnifiedModelEntry {
  id: string;
  providerId: string;
  providerLabel: string;
  modelId: string;
  displayName: string;
  isFree: boolean;
  isAvailable: boolean;
  isLocalProvider: boolean;
  contextWindow: number | null;
  reasoning: boolean;
  vision: boolean;
  tools: boolean;
  favorite: boolean;
  isMedia: boolean;
}

export interface ProviderModelGroup {
  providerId: string;
  providerLabel: string;
  models: UnifiedModelEntry[];
  freeCount: number;
  isZenOrLocal: boolean;
}

const KNOWN_PROVIDER_KEYS = new Set([
  'anthropic',
  'google',
  'google-vertex',
  'openai',
  'deepseek',
  'nvidia',
  'meta',
  'liquidai',
  'xai',
  'cohere',
  'perplexity',
  'together',
  'fireworks',
  'ollama',
  'lmstudio',
  'upstage',
  'reflection',
  'minimax',
  'qwen',
  'alibaba',
  'moonshot',
  'zai',
  'mistral',
  'openrouter',
  'groq',
  'cloudflare',
  'opencode',
  'opencode-zen',
  'kilo',
  'github-copilot',
]);

const PROVIDER_DISPLAY_NAMES = new Map<string, string>([
  ['opencode', 'OpenCode Zen'],
  ['opencode-zen', 'OpenCode Zen'],
  ['anthropic', 'Anthropic'],
  ['openai', 'OpenAI'],
  ['google', 'Google'],
  ['google-vertex', 'Google Vertex'],
  ['deepseek', 'DeepSeek'],
  ['xai', 'xAI'],
  ['nvidia', 'NVIDIA'],
  ['meta', 'Meta Llama'],
  ['mistral', 'Mistral'],
  ['qwen', 'Qwen'],
  ['alibaba', 'Alibaba'],
  ['moonshot', 'Moonshot'],
  ['minimax', 'MiniMax'],
  ['zai', 'Z.ai'],
  ['cohere', 'Cohere'],
  ['perplexity', 'Perplexity'],
  ['groq', 'Groq'],
  ['openrouter', 'OpenRouter'],
  ['kilo', 'Kilo'],
  ['cloudflare', 'Cloudflare'],
  ['together', 'Together'],
  ['fireworks', 'Fireworks'],
  ['github-copilot', 'GitHub Copilot'],
  ['ollama', 'Ollama'],
  ['lmstudio', 'LM Studio'],
  ['liquidai', 'LiquidAI'],
  ['upstage', 'Upstage'],
  ['reflection', 'Reflection'],
  ['community', 'Community Free'],
]);

const PRIORITY_ORDER: readonly string[] = [
  'opencode',
  'opencode-zen',
  'anthropic',
  'openai',
  'google',
  'deepseek',
  'xai',
  'github-copilot',
  'kilo',
  'openrouter',
  'nvidia',
  'groq',
  'mistral',
  'ollama',
  'lmstudio',
];

const NON_CHAT_MEDIA_PATTERN = /\b(lyria|clip|imagen|whisper|tts|audio-preview|music|embedding|embed|rerank|moderation|dall-e|sora|veo)\b/i;

const resolveCleanProviderId = (developerId: string, gatewayId: string, modelName: string): string => {
  if (gatewayId === 'opencode-zen' || developerId === 'opencode-zen' || developerId === 'opencode') {
    return 'opencode';
  }
  const key = resolveProviderKey(developerId, modelName, KNOWN_PROVIDER_KEYS);
  if (key && key !== 'unknown') return key;
  if (gatewayId && gatewayId !== 'unknown') return gatewayId;
  return 'community';
};

const formatProviderDisplayName = (providerId: string): string => {
  const clean = providerId.trim().toLowerCase();
  return PROVIDER_DISPLAY_NAMES.get(clean) ?? (clean.charAt(0).toUpperCase() + clean.slice(1));
};

export function buildUnifiedModelCatalog(
  localProviders: readonly CatalogLocalProvider[],
  hostedGroups: {
    no_account_free?: readonly HostedModelDefinition[];
    free_daily_api?: readonly HostedModelDefinition[];
    hour_metered_unmetered?: readonly HostedModelDefinition[];
    connected_paid?: readonly HostedModelDefinition[];
  },
): UnifiedModelEntry[] {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const result: UnifiedModelEntry[] = [];

  for (const p of localProviders) {
    for (const m of p.models) {
      const id = `${p.id}::${m.id}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      const displayName = (m.name || m.id).trim();
      const providerId = resolveCleanProviderId(p.id, p.id, displayName);
      const baseCost = m.cost?.[0];
      const isFree = (baseCost !== undefined && baseCost.input === 0 && baseCost.output === 0)
        || /:free$/i.test(m.id)
        || /\(free\)/i.test(displayName);
      seenNames.add(`${providerId}:${displayName.toLowerCase()}`);
      result.push({
        id,
        providerId,
        providerLabel: formatProviderDisplayName(providerId),
        modelId: m.id,
        displayName,
        isFree,
        isAvailable: true,
        isLocalProvider: true,
        contextWindow: m.limit?.context ?? null,
        reasoning: Boolean((m.variants && m.variants.length > 0) || m.capabilities?.output?.includes('reasoning')),
        vision: Boolean(m.capabilities?.input?.includes('image')),
        tools: Boolean(m.capabilities?.tools),
        favorite: false,
        isMedia: NON_CHAT_MEDIA_PATTERN.test(`${displayName} ${m.id}`),
      });
    }
  }

  const allHosted = [
    ...(hostedGroups.no_account_free ?? []),
    ...(hostedGroups.free_daily_api ?? []),
    ...(hostedGroups.hour_metered_unmetered ?? []),
    ...(hostedGroups.connected_paid ?? []),
  ];

  for (const m of allHosted) {
    if (seenIds.has(m.id)) continue;
    const displayName = m.displayName.trim();
    const providerId = resolveCleanProviderId(m.developerId, m.gatewayId, displayName);
    const dedupeKey = `${providerId}:${displayName.toLowerCase()}`;
    if (seenNames.has(dedupeKey)) continue;
    seenIds.add(m.id);
    seenNames.add(dedupeKey);
    result.push({
      id: m.id,
      providerId,
      providerLabel: formatProviderDisplayName(providerId),
      modelId: m.upstreamModelId,
      displayName,
      isFree: Boolean(m.pricing.verifiedFree || m.access.tier === 'free' || m.access.tier === 'no_account_free'),
      isAvailable: Boolean(m.access.available),
      isLocalProvider: false,
      contextWindow: m.contextWindow,
      reasoning: Boolean(m.capabilities.reasoning),
      vision: Boolean(m.capabilities.vision),
      tools: Boolean(m.capabilities.tools),
      favorite: Boolean(m.favorite),
      isMedia: NON_CHAT_MEDIA_PATTERN.test(`${displayName} ${m.upstreamModelId}`),
    });
  }

  return result;
}

export function groupModelsByProvider(entries: readonly UnifiedModelEntry[]): ProviderModelGroup[] {
  const byProvider = new Map<string, UnifiedModelEntry[]>();
  for (const entry of entries) {
    const list = byProvider.get(entry.providerId) ?? [];
    list.push(entry);
    byProvider.set(entry.providerId, list);
  }

  const groups: ProviderModelGroup[] = [];
  for (const [providerId, models] of byProvider.entries()) {
    const sorted = [...models].sort((a, b) => {
      if (a.isAvailable !== b.isAvailable) return a.isAvailable ? -1 : 1;
      if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
      return a.displayName.localeCompare(b.displayName);
    });
    groups.push({
      providerId,
      providerLabel: formatProviderDisplayName(providerId),
      models: sorted,
      freeCount: sorted.filter((m) => m.isFree).length,
      isZenOrLocal: providerId === 'opencode' || sorted.some((m) => m.isLocalProvider),
    });
  }

  return groups.sort((a, b) => {
    if (a.isZenOrLocal !== b.isZenOrLocal) return a.isZenOrLocal ? -1 : 1;
    const idxA = PRIORITY_ORDER.indexOf(a.providerId);
    const idxB = PRIORITY_ORDER.indexOf(b.providerId);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.providerLabel.localeCompare(b.providerLabel);
  });
}
