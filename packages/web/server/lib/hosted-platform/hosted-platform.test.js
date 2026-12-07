import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  UNITS_PER_HOUR,
  computeNextResetAt,
  createHostedPlatform,
  inferDeveloperId,
  sessionUnitCost,
} from './index.js';

const tempDirs = [];
const makeTempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spleen-hosted-test-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('Hosted Free Model Platform, Quota Engine, Failover & Privacy', () => {
  it('separates model developer from inference gateway and detects free vs paid models', async () => {
    expect(inferDeveloperId('nvidia/nemotron-3.5-lightning:free', 'kilo')).toBe('nvidia');
    expect(inferDeveloperId('deepseek/deepseek-v4:free', 'openrouter')).toBe('deepseek');
    expect(inferDeveloperId('mystery-alpha-01', 'kilo')).toBe('unknown');

    const dir = makeTempDir();
    let catalogCall = 0;
    const mockFetch = async () => {
      catalogCall += 1;
      const models = catalogCall === 1
        ? [
          { id: 'kilo-auto/free', name: 'Kilo Auto Free', context_length: 128000, pricing: { prompt: '0', completion: '0' }, supported_parameters: ['tools'] },
          { id: 'nvidia/nemotron-3.5-lightning:free', name: 'Nemotron 3.5 Lightning', context_length: 131072, pricing: { prompt: '0', completion: '0' }, supported_parameters: ['tools', 'reasoning'] },
          { id: 'anthropic/claude-opus-4', name: 'Claude Opus 4', context_length: 200000, pricing: { prompt: '0.000015', completion: '0.000075' }, supported_parameters: ['tools'] },
        ]
        : [
          { id: 'kilo-auto/free', name: 'Kilo Auto Free', context_length: 128000, pricing: { prompt: '0', completion: '0' }, supported_parameters: ['tools'] },
        ];
      return { ok: true, status: 200, json: async () => ({ data: models }) };
    };

    const platform = createHostedPlatform({ dataDir: dir, fetchImpl: mockFetch, env: {} });
    const res1 = await platform.registry.refreshGateway('kilo');
    expect(res1.ok).toBe(true);
    expect(res1.modelCount).toBe(3);
    expect(res1.freeCount).toBe(2);

    const grouped = platform.registry.getGroupedCatalog();
    expect(grouped.groups.no_account_free.length).toBe(2);
    expect(grouped.groups.connected_paid.length).toBe(1);
    expect(grouped.groups.no_account_free.find((m) => m.upstreamModelId === 'nvidia/nemotron-3.5-lightning:free')?.developerId).toBe('nvidia');

    await platform.registry.refreshGateway('kilo');
    expect(platform.registry.getModel('kilo::nvidia/nemotron-3.5-lightning:free')?.retired).toBe(true);

    platform.close();
  });

  it('enforces exact integer hour metering (1h = 5 units, 0x/1x/2x/3x), daily-before-wallet spending, and DST/UTC resets', () => {
    expect(UNITS_PER_HOUR).toBe(5);
    expect(sessionUnitCost(0)).toBe(0);
    expect(sessionUnitCost(1)).toBe(5);
    expect(sessionUnitCost(2)).toBe(10);
    expect(sessionUnitCost(3)).toBe(15);

    const springDstBefore = Date.parse('2026-03-08T06:00:00Z');
    const pacificNext = computeNextResetAt('pacific_midnight', springDstBefore);
    expect(pacificNext).toBe(Date.parse('2026-03-08T08:00:00Z'));

    const utcNext = computeNextResetAt('utc_midnight', Date.parse('2026-06-15T14:30:00Z'));
    expect(utcNext).toBe(Date.parse('2026-06-16T00:00:00Z'));
    expect(computeNextResetAt('unknown', Date.now())).toBeNull();

    let clock = Date.parse('2026-06-15T10:00:00Z');
    const dir = makeTempDir();
    const platform = createHostedPlatform({ dataDir: dir, now: () => clock, env: {} });
    platform.quotaEngine.configureHourPolicy({ dailyHours: 2, walletHours: 3, resetPolicy: 'utc_midnight' });

    const s0 = platform.quotaEngine.startOrReuseMeteredSession({ modelId: 'm0', gatewayId: 'kilo', multiplier: 0 });
    expect(s0.ok).toBe(true);
    expect(s0.session.charged_units).toBe(0);

    const s1 = platform.quotaEngine.startOrReuseMeteredSession({ modelId: 'm1', gatewayId: 'kilo', multiplier: 3 });
    expect(s1.ok).toBe(true);
    expect(s1.session.daily_units_used).toBe(10);
    expect(s1.session.wallet_units_used).toBe(5);

    const reused = platform.quotaEngine.startOrReuseMeteredSession({ modelId: 'm1', gatewayId: 'kilo', multiplier: 3 });
    expect(reused.reused).toBe(true);
    expect(platform.quotaEngine.getHourLedger().dailyRemainingUnits).toBe(0);
    expect(platform.quotaEngine.getHourLedger().walletRemainingUnits).toBe(10);

    clock = Date.parse('2026-06-16T00:05:00Z');
    const afterReset = platform.quotaEngine.getHourLedger();
    expect(afterReset.dailyRemainingUnits).toBe(10);
    expect(afterReset.walletRemainingUnits).toBe(10);

    platform.close();
  });

  it('prevents concurrent over-reservation, releases active reservations on restart, enforces strict zero-spend and Private ZDR policy', () => {
    const dir = makeTempDir();
    const platform1 = createHostedPlatform({ dataDir: dir, env: { OPENROUTER_API_KEY: 'test-or-key' } });
    platform1.quotaEngine.upsertBucket({
      bucketKey: 'test:tiny',
      provider: 'test',
      limitAmount: 2,
      resetPolicy: 'rolling_1h',
    });

    const r1 = platform1.quotaEngine.reserveBucket({ bucketKey: 'test:tiny', amount: 1 });
    const r2 = platform1.quotaEngine.reserveBucket({ bucketKey: 'test:tiny', amount: 1 });
    const r3 = platform1.quotaEngine.reserveBucket({ bucketKey: 'test:tiny', amount: 1 });
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(r3.ok).toBe(false);
    expect(r3.code).toBe('QUOTA_EXHAUSTED');

    platform1.quotaEngine.reconcileReservation(r1.reservationId, { actualAmount: 1 });
    platform1.close();

    const platform2 = createHostedPlatform({ dataDir: dir, env: { OPENROUTER_API_KEY: 'test-or-key' } });
    const snap = platform2.quotaEngine.getSnapshot();
    const tiny = snap.buckets.find((b) => b.bucketKey === 'test:tiny');
    expect(tiny.consumed).toBe(1);
    expect(tiny.reserved).toBe(0);
    expect(tiny.remaining).toBe(1);

    platform2.registry.seedModels([
      {
        id: 'kilo::kilo-auto/free',
        displayName: 'Kilo Auto Free',
        developerId: 'kilo',
        gatewayId: 'kilo',
        upstreamModelId: 'kilo-auto/free',
        contextWindow: 128000,
        capabilities: { streaming: true, tools: true, vision: false, reasoning: true },
        access: { authenticationRequired: false, entitlementRequired: false, tier: 'no_account_free', available: true },
        pricing: { inputCost: '0', outputCost: '0', currency: 'USD', verifiedFree: true },
        quotaPolicyId: 'kilo:free',
        privacy: { training: 'unknown', retention: 'limited' },
      },
      {
        id: 'openrouter::zdr-free:free',
        displayName: 'ZDR Free Model',
        developerId: 'deepseek',
        gatewayId: 'openrouter',
        upstreamModelId: 'zdr-free:free',
        contextWindow: 128000,
        capabilities: { streaming: true, tools: true, vision: false, reasoning: true },
        access: { authenticationRequired: true, entitlementRequired: false, tier: 'free_daily_api', available: true },
        pricing: { inputCost: '0', outputCost: '0', currency: 'USD', verifiedFree: true },
        quotaPolicyId: 'openrouter:free',
        privacy: { training: 'no', retention: 'zero' },
      },
      {
        id: 'openrouter::paid-model',
        displayName: 'Paid Model',
        developerId: 'anthropic',
        gatewayId: 'openrouter',
        upstreamModelId: 'paid-model',
        contextWindow: 200000,
        capabilities: { streaming: true, tools: true, vision: true, reasoning: true },
        access: { authenticationRequired: true, entitlementRequired: true, tier: 'connected_paid', available: true },
        pricing: { inputCost: '0.00001', outputCost: '0.00003', currency: 'USD', verifiedFree: false },
        quotaPolicyId: 'openrouter:paid',
        privacy: { training: 'no', retention: 'zero' },
      },
    ]);

    const paidAttempt = platform2.router.resolveRoute({ requestedModelId: 'openrouter::paid-model', consumer: 'specialist' });
    expect(paidAttempt.ok).toBe(true);
    expect(paidAttempt.model.pricing.verifiedFree).toBe(true);
    platform2.quotaEngine.reconcileReservation(paidAttempt.reservationId, { release: true });

    platform2.router.updateConfig({ privateZdrOnly: true });
    const zdrRoute = platform2.router.resolveRoute({ requestedModelId: 'kilo::kilo-auto/free', consumer: 'chat' });
    expect(zdrRoute.ok).toBe(true);
    expect(zdrRoute.model.id).toBe('openrouter::zdr-free:free');
    expect(zdrRoute.fallbackUsed).toBe(true);

    platform2.router.handleFailure({
      model: zdrRoute.model,
      error: { status: 429, message: 'Rate limited' },
      reservationId: zdrRoute.reservationId,
    });
    const after429 = platform2.router.resolveRoute({ requestedModelId: 'openrouter::zdr-free:free', consumer: 'chat' });
    expect(after429.ok).toBe(false);
    expect(after429.code).toBe('NO_ELIGIBLE_MODEL');

    const cleared = platform2.quotaEngine.clearCooldowns({ resetIpBuckets: true });
    expect(cleared.cleared).toBeGreaterThanOrEqual(1);
    const cooldownSnap = platform2.quotaEngine.getSnapshot();
    expect(cooldownSnap.cooldowns).toHaveLength(0);
    expect(cooldownSnap.buckets.some((b) => b.bucketKey === 'opencode-zen:free' && b.accountScope === 'ip_free_tier' && b.resetPolicy === 'rolling_1h')).toBe(true);
    expect(cooldownSnap.buckets.some((b) => b.bucketKey === 'kilo:free' && b.accountScope === 'ip_free_tier' && b.resetPolicy === 'rolling_1h')).toBe(true);

    platform2.close();
  });
});
