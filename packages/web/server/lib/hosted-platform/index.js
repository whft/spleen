import path from 'node:path';
import { createDefaultHostedAdapters, inferDeveloperId } from './adapters.js';
import { createHostedModelRegistry } from './registry.js';
import { createQuotaEngine, computeNextResetAt, sessionUnitCost, UNITS_PER_HOUR } from './quota-engine.js';
import { createHostedRouter } from './router.js';
import { registerHostedPlatformRoutes } from './routes.js';

export {
  inferDeveloperId,
  computeNextResetAt,
  sessionUnitCost,
  UNITS_PER_HOUR,
  registerHostedPlatformRoutes,
};

export const createHostedPlatform = ({ dataDir, fetchImpl = globalThis.fetch, env = process.env, now = Date.now } = {}) => {
  const adapters = createDefaultHostedAdapters({ fetchImpl, env });
  const registry = createHostedModelRegistry({
    dbPath: path.join(dataDir, 'hosted-models.sqlite3'),
    adapters,
    now,
  });
  const quotaEngine = createQuotaEngine({
    dbPath: path.join(dataDir, 'hosted-quota.sqlite3'),
    now,
  });
  quotaEngine.reconcileOnStartup();
  quotaEngine.upsertBucket({
    bucketKey: 'opencode-zen:free',
    provider: 'opencode-zen',
    accountScope: 'ip_free_tier',
    modelScope: '*:free',
    quotaType: 'requests_per_hour',
    limitAmount: null,
    resetPolicy: 'rolling_1h',
    source: 'provider_documented',
    confidence: 'provider_documented',
  });
  quotaEngine.upsertBucket({
    bucketKey: 'kilo:free',
    provider: 'kilo',
    accountScope: 'ip_free_tier',
    modelScope: '*:free',
    quotaType: 'requests_per_hour',
    limitAmount: 200,
    resetPolicy: 'rolling_1h',
    source: 'provider_documented',
    confidence: 'provider_documented',
  });
  quotaEngine.upsertBucket({
    bucketKey: 'openrouter:free',
    provider: 'openrouter',
    accountScope: 'account_free_tier',
    modelScope: '*:free',
    quotaType: 'requests_per_day',
    limitAmount: 50,
    resetPolicy: 'utc_midnight',
    source: 'provider_documented',
    confidence: 'provider_documented',
  });
  quotaEngine.upsertBucket({
    bucketKey: 'cloudflare:free',
    provider: 'cloudflare',
    accountScope: 'account_free_neurons',
    modelScope: '*',
    quotaType: 'neurons_per_day',
    limitAmount: 10000,
    resetPolicy: 'utc_midnight',
    source: 'provider_documented',
    confidence: 'provider_documented',
  });
  const router = createHostedRouter({
    dbPath: path.join(dataDir, 'hosted-routing.sqlite3'),
    registry,
    quotaEngine,
    adapters,
  });

  return {
    adapters,
    registry,
    quotaEngine,
    router,
    close: () => {
      router.close();
      quotaEngine.close();
      registry.close();
    },
  };
};
