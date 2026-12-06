import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createModelGatewayRuntime } from './runtime.js';

const findFreePort = () =>
  new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const address = srv.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      srv.close(() => resolve(port));
    });
  });

const localGatewayExe = () => {
  const envBin = process.env.MODEL_GATEWAY_BIN?.trim();
  if (envBin && fs.existsSync(envBin)) return envBin;
  const candidate = path.join(os.homedir(), 'Documents', 'model-gateway', 'dist', 'model-gateway.exe');
  return fs.existsSync(candidate) ? candidate : null;
};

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

  it('spawns a gateway process, authenticates with config.json bearer token, reads models, and stops cleanly', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spleen-mgw-runtime-'));
    const port = await findFreePort();
    const token = 'mgw-test-secret-token';
    const configPath = path.join(tempDir, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify({ port, authToken: token, paidModelsEnabled: false }));

    const stubScript = path.join(tempDir, 'mock-gateway.mjs');
    fs.writeFileSync(
      stubScript,
      `
import http from 'node:http';
const args = process.argv.slice(2);
const portIdx = args.indexOf('--port');
const port = portIdx >= 0 ? Number(args[portIdx + 1]) : ${port};
const token = ${JSON.stringify(token)};
const srv = http.createServer((req, res) => {
  if (req.url === '/gateway/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, host: '127.0.0.1', port }));
    return;
  }
  if (req.headers.authorization !== 'Bearer ' + token) {
    res.writeHead(401, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'Unauthorized' }));
    return;
  }
  if (req.url === '/gateway/status') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ paidModelsEnabled: false, host: '127.0.0.1', port }));
    return;
  }
  if (req.url?.startsWith('/gateway/models')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ models: [{ id: 'opencode/big-pickle', pricingTier: 'free' }] }));
    return;
  }
  res.writeHead(404);
  res.end();
});
srv.listen(port, '127.0.0.1');
`,
    );

    activeRuntime = createModelGatewayRuntime({
      dataDir: tempDir,
      configPath,
      port,
      startTimeoutMs: 8_000,
      getLaunchSpec: () => ({ command: process.execPath, args: [stubScript] }),
    });

    const started = await activeRuntime.start();
    expect(started.running).toBe(true);
    expect(started.managed).toBe(true);
    expect(started.health.ok).toBe(true);
    expect(started.health.host).toBe('127.0.0.1');

    const status = await activeRuntime.getStatus();
    expect(status.running).toBe(true);
    expect(status.paidModelsEnabled).toBe(false);
    expect(status.authToken).toBeUndefined();

    const modelsPayload = await activeRuntime.getModels();
    expect(modelsPayload.models).toEqual([{ id: 'opencode/big-pickle', pricingTier: 'free' }]);

    const stopped = await activeRuntime.stop();
    expect(stopped).toEqual({ stopped: true, wasManaged: true });
  }, 15_000);

  it('refuses to start cleanly when no gateway binary is installed', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spleen-mgw-missing-'));
    const port = await findFreePort();
    activeRuntime = createModelGatewayRuntime({
      dataDir: tempDir,
      configPath: path.join(tempDir, 'config.json'),
      port,
      getLaunchSpec: () => null,
    });
    await expect(activeRuntime.start()).rejects.toThrow(/Model gateway binary not found/);
  });

  it.skipIf(!localGatewayExe())(
    'starts the compiled model-gateway executable when installed locally, reads live free models, and stops cleanly',
    async () => {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spleen-mgw-eval12-'));
      const configPath = path.join(tempDir, 'config.json');
      const port = await findFreePort();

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
      expect(modelsPayload.models.some((m) => m.pricingTier === 'free')).toBe(true);

      const stopped = await activeRuntime.stop();
      expect(stopped.stopped).toBe(true);
    },
    20_000,
  );
});
