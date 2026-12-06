import { asNonEmptyString, isRecord } from '../shared/guards.js';

const DEVELOPER_ALIASES = [
  ['anthropic', 'anthropic'],
  ['claude', 'anthropic'],
  ['google', 'google'],
  ['gemini', 'google'],
  ['openai', 'openai'],
  ['gpt', 'openai'],
  ['o1', 'openai'],
  ['o3', 'openai'],
  ['o4', 'openai'],
  ['deepseek', 'deepseek'],
  ['nvidia', 'nvidia'],
  ['nemotron', 'nvidia'],
  ['meta-llama', 'meta'],
  ['meta', 'meta'],
  ['llama', 'meta'],
  ['upstage', 'upstage'],
  ['solar', 'upstage'],
  ['reflection', 'reflection'],
  ['minimax', 'minimax'],
  ['qwen', 'qwen'],
  ['moonshot', 'moonshot'],
  ['kimi', 'moonshot'],
  ['z-ai', 'zai'],
  ['zai', 'zai'],
  ['glm', 'zai'],
  ['mistral', 'mistral'],
  ['openrouter', 'openrouter'],
  ['groq', 'groq'],
  ['cloudflare', 'cloudflare'],
  ['opencode', 'opencode'],
  ['kilo', 'kilo'],
];

export const inferDeveloperId = (upstreamModelId, fallbackGateway = 'unknown') => {
  const clean = (asNonEmptyString(upstreamModelId) || '').toLowerCase();
  if (!clean) return 'unknown';
  const prefix = clean.includes('/') ? clean.split('/')[0].replace(/^~/, '') : clean;
  for (const [needle, devId] of DEVELOPER_ALIASES) {
    if (prefix === needle || prefix.startsWith(`${needle}-`) || clean.includes(`/${needle}`) || clean.startsWith(needle)) {
      return devId;
    }
  }
  if (clean.includes('stealth') || clean.includes('alpha') || clean.includes('mystery')) {
    return 'unknown';
  }
  return fallbackGateway === 'kilo' || fallbackGateway === 'openrouter' ? 'unknown' : fallbackGateway;
};

const canonicalModelId = (gatewayId, upstreamModelId) => `${gatewayId}::${upstreamModelId}`;

const isZeroPriceValue = (value) => {
  if (value === 0 || value === '0' || value === '0.0' || value === '0.00') return true;
  const num = Number(value);
  return value !== null && value !== undefined && value !== '' && Number.isFinite(num) && num === 0;
};

const normalizeOpenAiStyleModel = (raw, { gatewayId, authRequired, defaultTier, defaultPrivacy, sourceUrl, verifiedAt }) => {
  const upstreamModelId = asNonEmptyString(raw?.id);
  if (!upstreamModelId) return null;
  const pricingObj = isRecord(raw.pricing) ? raw.pricing : null;
  const hasExplicitZeroPricing = pricingObj
    ? isZeroPriceValue(pricingObj.prompt ?? pricingObj.input) && isZeroPriceValue(pricingObj.completion ?? pricingObj.output)
    : false;
  const isTaggedFree = upstreamModelId.endsWith(':free') || upstreamModelId === 'kilo-auto/free' || upstreamModelId === 'openrouter/free';
  const verifiedFree = Boolean(hasExplicitZeroPricing || isTaggedFree);
  const arch = isRecord(raw.architecture) ? raw.architecture : null;
  const modalities = Array.isArray(arch?.input_modalities) ? arch.input_modalities.map((m) => String(m).toLowerCase()) : [];
  const supportedParams = Array.isArray(raw.supported_parameters) ? raw.supported_parameters.map((p) => String(p).toLowerCase()) : [];
  const contextLen = Number(raw.context_length ?? raw.top_provider?.context_length ?? raw.max_context_length);
  const maxOut = Number(raw.top_provider?.max_completion_tokens ?? raw.max_output_tokens);

  const tier = verifiedFree
    ? (authRequired ? 'free_daily_api' : 'no_account_free')
    : defaultTier;

  const privacy = verifiedFree && (gatewayId === 'kilo' || gatewayId === 'openrouter' || gatewayId === 'gemini')
    ? { training: 'unknown', retention: 'limited' }
    : defaultPrivacy;

  return {
    id: canonicalModelId(gatewayId, upstreamModelId),
    displayName: asNonEmptyString(raw.name) || upstreamModelId,
    developerId: inferDeveloperId(upstreamModelId, gatewayId),
    gatewayId,
    upstreamModelId,
    contextWindow: Number.isFinite(contextLen) && contextLen > 0 ? contextLen : null,
    maxOutputTokens: Number.isFinite(maxOut) && maxOut > 0 ? maxOut : null,
    capabilities: {
      streaming: true,
      tools: supportedParams.length > 0 ? (supportedParams.includes('tools') || supportedParams.includes('tool_choice')) : null,
      vision: modalities.length > 0 ? modalities.includes('image') : null,
      reasoning: supportedParams.length > 0 ? (supportedParams.includes('reasoning') || supportedParams.includes('include_reasoning')) : null,
      structuredOutput: supportedParams.length > 0 ? (supportedParams.includes('structured_outputs') || supportedParams.includes('response_format')) : null,
    },
    access: {
      authenticationRequired: verifiedFree && !authRequired ? false : authRequired,
      entitlementRequired: !verifiedFree,
      tier,
      available: true,
    },
    pricing: {
      inputCost: pricingObj && pricingObj.prompt !== undefined ? String(pricingObj.prompt) : (verifiedFree ? '0' : null),
      outputCost: pricingObj && pricingObj.completion !== undefined ? String(pricingObj.completion) : (verifiedFree ? '0' : null),
      currency: 'USD',
      verifiedFree,
    },
    quotaPolicyId: verifiedFree ? `${gatewayId}:free` : `${gatewayId}:paid`,
    hourMultiplier: verifiedFree ? 0 : 1,
    privacy,
    provenance: {
      source: sourceUrl,
      verifiedAt,
      confidence: 'live_catalog',
    },
  };
};

const normalizeProviderError = (gatewayId, error, statusCode = null, headers = null) => {
  const status = Number(statusCode ?? error?.status ?? error?.statusCode ?? 0) || 0;
  const message = asNonEmptyString(error?.message) || asNonEmptyString(error) || 'Provider request failed';
  let retryAfterMs = null;
  if (headers) {
    const rawRetry = headers.get ? headers.get('retry-after') : headers['retry-after'];
    if (rawRetry) {
      const sec = Number(rawRetry);
      if (Number.isFinite(sec) && sec > 0) {
        retryAfterMs = sec * 1000;
      } else {
        const parsed = Date.parse(String(rawRetry));
        if (Number.isFinite(parsed) && parsed > Date.now()) retryAfterMs = parsed - Date.now();
      }
    }
  }
  if (status === 429 || /rate limit|too many requests|quota/i.test(message)) {
    return { gatewayId, code: 'RATE_LIMITED', status: status || 429, retryable: true, retryAfterMs: retryAfterMs || 60_000, message };
  }
  if (status === 401 || status === 403) {
    return { gatewayId, code: 'AUTH_FAILED', status, retryable: false, retryAfterMs: null, message };
  }
  if (status === 402 || /insufficient credit|billing|payment required/i.test(message)) {
    return { gatewayId, code: 'CREDIT_EXHAUSTED', status: status || 402, retryable: false, retryAfterMs: null, message };
  }
  if (status >= 500 || /timeout|aborted|network|fetch failed/i.test(message)) {
    return { gatewayId, code: 'TRANSIENT_UPSTREAM', status: status || 503, retryable: true, retryAfterMs: 15_000, message };
  }
  return { gatewayId, code: 'PROVIDER_ERROR', status: status || 400, retryable: false, retryAfterMs: null, message };
};

const createOpenAiCompatibleAdapter = ({
  id,
  name,
  baseUrl,
  modelsPath = '/models',
  chatPath = '/chat/completions',
  envKey = null,
  anonymousFreeSupported = false,
  defaultTier = 'free_daily_api',
  defaultPrivacy = { training: 'unknown', retention: 'unknown' },
  quotaSpec = null,
  supportsZdrParam = false,
  fetchImpl = globalThis.fetch,
  env = process.env,
  extraHeaders = {},
}) => {
  const getApiKey = () => (envKey ? asNonEmptyString(env[envKey]) : null);

  const getIdentity = () => ({
    id,
    name,
    baseUrl,
    anonymousFreeSupported,
    hasCredentials: Boolean(getApiKey()),
    envKey,
  });

  const getCapabilities = () => ({
    streaming: true,
    tools: true,
    zdrRequestFlag: supportsZdrParam,
    dynamicCatalog: true,
  });

  const validateConnection = async () => {
    const key = getApiKey();
    if (!key && !anonymousFreeSupported) {
      return {
        ok: false,
        state: 'unconfigured',
        message: envKey ? `Set ${envKey} to connect ${name}.` : `${name} requires credentials.`,
      };
    }
    try {
      const headers = { ...extraHeaders };
      if (key) headers.Authorization = `Bearer ${key}`;
      const res = await fetchImpl(`${baseUrl}${modelsPath}`, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        const err = normalizeProviderError(id, `HTTP ${res.status}`, res.status, res.headers);
        return { ok: false, state: err.code === 'AUTH_FAILED' ? 'auth_error' : 'degraded', message: err.message };
      }
      return { ok: true, state: key ? 'connected' : 'anonymous_free', message: `${name} reachable` };
    } catch (error) {
      const err = normalizeProviderError(id, error);
      return { ok: false, state: 'unreachable', message: err.message };
    }
  };

  const listModels = async () => {
    const key = getApiKey();
    const verifiedAt = new Date().toISOString();
    const headers = { ...extraHeaders };
    if (key) headers.Authorization = `Bearer ${key}`;
    const url = `${baseUrl}${modelsPath}`;
    const res = await fetchImpl(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw normalizeProviderError(id, `Catalog fetch failed (${res.status})`, res.status, res.headers);
    }
    const json = await res.json();
    const rows = Array.isArray(json?.data) ? json.data : Array.isArray(json?.models) ? json.models : [];
    const models = [];
    for (const row of rows) {
      const normalized = normalizeOpenAiStyleModel(row, {
        gatewayId: id,
        authRequired: !anonymousFreeSupported,
        defaultTier,
        defaultPrivacy,
        sourceUrl: url,
        verifiedAt,
      });
      if (normalized) models.push(normalized);
    }
    return { gatewayId: id, fetchedAt: verifiedAt, models };
  };

  const getQuota = async () => ({
    gatewayId: id,
    source: quotaSpec ? 'provider_documented' : 'unknown',
    limits: quotaSpec || null,
    checkedAt: new Date().toISOString(),
  });

  const getHealth = async () => {
    const status = await validateConnection();
    return { gatewayId: id, healthy: status.ok, state: status.state, message: status.message, checkedAt: new Date().toISOString() };
  };

  async function* stream(request) {
    const key = getApiKey();
    if (!key && !anonymousFreeSupported) {
      throw normalizeProviderError(id, `${name} requires ${envKey || 'credentials'}`, 401);
    }
    const headers = {
      'Content-Type': 'application/json',
      ...extraHeaders,
    };
    if (key) headers.Authorization = `Bearer ${key}`;

    const body = {
      model: request.upstreamModelId,
      messages: request.messages,
      stream: true,
    };
    if (Array.isArray(request.tools) && request.tools.length > 0) {
      body.tools = request.tools;
    }
    if (request.maxTokens) body.max_tokens = request.maxTokens;
    if (supportsZdrParam && request.enforceZdr) {
      body.provider = { zdr: true };
    }

    const res = await fetchImpl(`${baseUrl}${chatPath}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: request.signal,
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw normalizeProviderError(id, errBody || `HTTP ${res.status}`, res.status, res.headers);
    }
    if (!res.body || !res.body.getReader) {
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content || '';
      if (content) yield { type: 'text_delta', text: content };
      if (data?.usage) yield { type: 'usage', usage: data.usage };
      yield { type: 'done' };
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === '[DONE]') {
          yield { type: 'done' };
          return;
        }
        try {
          const parsed = JSON.parse(payload);
          const delta = parsed?.choices?.[0]?.delta;
          if (delta?.content) yield { type: 'text_delta', text: delta.content };
          if (Array.isArray(delta?.tool_calls)) yield { type: 'tool_calls_delta', toolCalls: delta.tool_calls };
          if (parsed?.usage) yield { type: 'usage', usage: parsed.usage };
        } catch {
          continue;
        }
      }
    }
    yield { type: 'done' };
  }

  return {
    getIdentity,
    getCapabilities,
    validateConnection,
    listModels,
    getQuota,
    getHealth,
    stream,
    normalizeError: (error, statusCode, headers) => normalizeProviderError(id, error, statusCode, headers),
  };
};

export const createDefaultHostedAdapters = ({ fetchImpl = globalThis.fetch, env = process.env } = {}) => {
  const adapters = [
    createOpenAiCompatibleAdapter({
      id: 'kilo',
      name: 'Kilo AI Gateway',
      baseUrl: 'https://ai-gateway.kilo.ai/api/v1',
      envKey: 'KILO_API_KEY',
      anonymousFreeSupported: true,
      defaultTier: 'connected_paid',
      defaultPrivacy: { training: 'no', retention: 'limited' },
      quotaSpec: { requestsPerHour: 200, resetPolicy: 'rolling_1h', scope: 'ip_free_tier' },
      fetchImpl,
      env,
    }),
    createOpenAiCompatibleAdapter({
      id: 'openrouter',
      name: 'OpenRouter',
      baseUrl: 'https://openrouter.ai/api/v1',
      envKey: 'OPENROUTER_API_KEY',
      anonymousFreeSupported: false,
      defaultTier: 'connected_paid',
      defaultPrivacy: { training: 'no', retention: 'zero' },
      quotaSpec: { requestsPerMinute: 20, requestsPerDay: 50, resetPolicy: 'utc_midnight', scope: 'account_free_tier' },
      supportsZdrParam: true,
      extraHeaders: { 'X-Title': 'Spleen' },
      fetchImpl,
      env,
    }),
    createOpenAiCompatibleAdapter({
      id: 'opencode-zen',
      name: 'OpenCode Zen',
      baseUrl: 'https://opencode.ai/zen/v1',
      envKey: 'OPENCODE_API_KEY',
      anonymousFreeSupported: false,
      defaultTier: 'connected_paid',
      defaultPrivacy: { training: 'no', retention: 'zero' },
      quotaSpec: { resetPolicy: 'unknown', scope: 'console_account' },
      fetchImpl,
      env,
    }),
    createOpenAiCompatibleAdapter({
      id: 'groq',
      name: 'GroqCloud',
      baseUrl: 'https://api.groq.com/openai/v1',
      envKey: 'GROQ_API_KEY',
      anonymousFreeSupported: false,
      defaultTier: 'free_daily_api',
      defaultPrivacy: { training: 'no', retention: 'zero' },
      quotaSpec: { requestsPerMinute: 30, requestsPerDay: 1000, tokensPerMinute: 8000, tokensPerDay: 200000, resetPolicy: 'rolling_24h', scope: 'org_free_tier' },
      fetchImpl,
      env,
    }),
    createOpenAiCompatibleAdapter({
      id: 'gemini',
      name: 'Google Gemini API',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      envKey: 'GEMINI_API_KEY',
      anonymousFreeSupported: false,
      defaultTier: 'free_daily_api',
      defaultPrivacy: { training: 'yes', retention: 'standard' },
      quotaSpec: { resetPolicy: 'pacific_midnight', scope: 'project_free_tier' },
      fetchImpl,
      env,
    }),
    createOpenAiCompatibleAdapter({
      id: 'cloudflare',
      name: 'Cloudflare Workers AI',
      baseUrl: env.CLOUDFLARE_ACCOUNT_ID
        ? `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)}/ai/v1`
        : 'https://api.cloudflare.com/client/v4/accounts/UNCONFIGURED/ai/v1',
      envKey: 'CLOUDFLARE_API_TOKEN',
      anonymousFreeSupported: false,
      defaultTier: 'free_daily_api',
      defaultPrivacy: { training: 'no', retention: 'zero' },
      quotaSpec: { neuronsPerDay: 10000, resetPolicy: 'utc_midnight', scope: 'account_free_neurons' },
      fetchImpl,
      env,
    }),
    createOpenAiCompatibleAdapter({
      id: 'nvidia',
      name: 'NVIDIA Hosted Inference',
      baseUrl: 'https://integrate.api.nvidia.com/v1',
      envKey: 'NVIDIA_API_KEY',
      anonymousFreeSupported: false,
      defaultTier: 'free_daily_api',
      defaultPrivacy: { training: 'unknown', retention: 'unknown' },
      quotaSpec: { resetPolicy: 'unknown', scope: 'dev_credits' },
      fetchImpl,
      env,
    }),
    createOpenAiCompatibleAdapter({
      id: 'zai',
      name: 'Z.ai',
      baseUrl: 'https://api.z.ai/api/paas/v4',
      envKey: 'ZAI_API_KEY',
      anonymousFreeSupported: false,
      defaultTier: 'connected_paid',
      defaultPrivacy: { training: 'unknown', retention: 'unknown' },
      fetchImpl,
      env,
    }),
    createOpenAiCompatibleAdapter({
      id: 'mistral',
      name: 'Mistral API',
      baseUrl: 'https://api.mistral.ai/v1',
      envKey: 'MISTRAL_API_KEY',
      anonymousFreeSupported: false,
      defaultTier: 'free_daily_api',
      defaultPrivacy: { training: 'yes', retention: 'standard' },
      fetchImpl,
      env,
    }),
  ];

  const customUrl = asNonEmptyString(env.SPLEEN_CUSTOM_GATEWAY_URL);
  if (customUrl && customUrl.startsWith('https://')) {
    adapters.push(createOpenAiCompatibleAdapter({
      id: 'custom',
      name: 'Custom Hosted Gateway',
      baseUrl: customUrl.replace(/\/+$/, ''),
      envKey: 'SPLEEN_CUSTOM_GATEWAY_API_KEY',
      anonymousFreeSupported: false,
      defaultTier: 'connected_paid',
      defaultPrivacy: { training: 'unknown', retention: 'unknown' },
      fetchImpl,
      env,
    }));
  }

  return new Map(adapters.map((a) => [a.getIdentity().id, a]));
};
