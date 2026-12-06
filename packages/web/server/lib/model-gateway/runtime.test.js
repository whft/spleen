import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createModelGatewayRuntime } from './runtime.js';

describe('Eval 12: Spleen model-gateway runtime integration', () => {
  let activeRuntime = null;
  let tempDir = null;

  afterEach(async () => {
    if (activeRuntime) {
      await activeRuntime.stop();
      activeRuntime = null;
    }
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it('starts the compiled model-gateway executable, reads its live models, and stops cleanly', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spleen-mgw-eval12-'));
    const configPath = path.join(tempDir, 'config.json');
    const port = 4812;

    activeRuntime = createModelGatewayRuntime({
      dataDir: tempDir,
      configPath,
      port,
      startTimeoutMs: 12_000,
    });

    const started = await activeRuntime.start();
    expect(started.running).toBe(true);
    expect(started.health.ok).toBe(true);
    expect(started.health.host).toBe('127.0.0.1');

    const status = await activeRuntime.getStatus();
    expect(status.running).toBe(true);
    expect(status.paidModelsEnabled).toBe(false);
    expect(status.authToken).toBeUndefined();

    const modelsPayload = await activeRuntime.getModels();
    expect(Array.isArray(modelsPayload.models)).toBe(true);
    expect(modelsPayload.models.length).toBeGreaterThan(0);
    expect(modelsPayload.models.some((m) => m.pricingTier === 'free')).toBe(true);

    const stopped = await activeRuntime.stop();
    expect(stopped.stopped).toBe(true);
  }, 20_000);
});
