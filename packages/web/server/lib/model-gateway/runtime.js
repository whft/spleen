import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function defaultGatewayConfigPath() {
  if (process.env.MODEL_GATEWAY_DATA_DIR) {
    return path.join(process.env.MODEL_GATEWAY_DATA_DIR, 'config.json');
  }
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'model-gateway', 'config.json');
  }
  const xdg = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  return path.join(xdg, 'model-gateway', 'config.json');
}

function defaultGatewayLaunchSpec() {
  const envBin = process.env.MODEL_GATEWAY_BIN?.trim();
  if (envBin && fs.existsSync(envBin)) {
    return { command: envBin, args: ['serve'] };
  }
  const candidateExe = path.join(os.homedir(), 'Documents', 'model-gateway', 'dist', 'model-gateway.exe');
  if (fs.existsSync(candidateExe)) {
    return { command: candidateExe, args: ['serve'] };
  }
  const candidateCli = path.join(os.homedir(), 'Documents', 'model-gateway', 'src', 'cli.ts');
  if (fs.existsSync(candidateCli)) {
    return { command: 'bun', args: ['run', candidateCli, 'serve'] };
  }
  return null;
}

function readGatewayConfig(configPath) {
  try {
    if (!fs.existsSync(configPath)) return null;
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch {
    return null;
  }
}

export function createModelGatewayRuntime(options = {}) {
  const configPath = options.configPath || defaultGatewayConfigPath();
  const portOverride = options.port ?? null;
  const fetchImpl = options.fetchImpl || fetch;
  const launchSpecFn = options.getLaunchSpec || defaultGatewayLaunchSpec;

  let child = null;
  let lastError = null;
  let activePort = portOverride;

  function resolveBaseUrl() {
    const cfg = readGatewayConfig(configPath);
    const port = activePort || cfg?.port || 4789;
    return `http://127.0.0.1:${port}`;
  }

  function resolveToken() {
    const cfg = readGatewayConfig(configPath);
    const raw = cfg?.authToken;
    return raw ? String(raw).trim() || null : null;
  }

  async function probeHealth() {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const res = await fetchImpl(`${resolveBaseUrl()}/gateway/health`, {
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async function requestGateway(routePath, init = {}) {
    const token = resolveToken();
    const headers = { ...(init.headers || {}) };
    if (token) {
      headers.authorization = `Bearer ${token}`;
    }
    const res = await fetchImpl(`${resolveBaseUrl()}${routePath}`, {
      ...init,
      headers,
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      const err = new Error(json?.error?.message || json?.error || `Gateway HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return json;
  }

  async function start() {
    const existing = await probeHealth();
    if (existing?.ok) {
      lastError = null;
      return { running: true, managed: Boolean(child), health: existing };
    }

    const spec = launchSpecFn();
    if (!spec) {
      lastError = 'Model gateway binary not found. Set MODEL_GATEWAY_BIN or build dist/model-gateway.exe.';
      throw new Error(lastError);
    }

    const args = [...spec.args];
    if (portOverride !== null) {
      args.push('--port', String(portOverride));
    }
    if (options.configPath) {
      args.push('--config', options.configPath);
    }

    const env = { ...process.env };
    if (options.dataDir) {
      env.MODEL_GATEWAY_DATA_DIR = options.dataDir;
    }

    lastError = null;
    const spawned = spawn(spec.command, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      env,
    });
    child = spawned;

    spawned.once('exit', (code) => {
      if (child === spawned) {
        child = null;
        if (code && code !== 0) {
          lastError = `Gateway exited with code ${code}`;
        }
      }
    });

    spawned.once('error', (err) => {
      if (child === spawned) {
        child = null;
        lastError = err.message;
      }
    });

    const deadline = Date.now() + (options.startTimeoutMs || 10_000);
    while (Date.now() < deadline) {
      if (!child && lastError) {
        throw new Error(lastError);
      }
      const health = await probeHealth();
      if (health?.ok) {
        activePort = health.port || activePort;
        return { running: true, managed: true, health };
      }
      await new Promise((r) => setTimeout(r, 150));
    }

    await stop();
    lastError = 'Timed out waiting for model-gateway health check.';
    throw new Error(lastError);
  }

  async function stop() {
    if (!child) {
      return { stopped: true, wasManaged: false };
    }
    const target = child;
    child = null;
    await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      target.once('exit', done);
      try {
        target.kill();
      } catch {
        done();
      }
      setTimeout(done, 2000);
    });
    return { stopped: true, wasManaged: true };
  }

  async function getStatus() {
    const health = await probeHealth();
    if (!health?.ok) {
      return {
        running: false,
        managed: Boolean(child),
        url: resolveBaseUrl(),
        lastError,
      };
    }
    try {
      const details = await requestGateway('/gateway/status');
      return {
        running: true,
        managed: Boolean(child),
        lastError: null,
        ...details,
      };
    } catch (err) {
      return {
        running: true,
        managed: Boolean(child),
        url: resolveBaseUrl(),
        health,
        lastError: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async function getModels(refresh = false) {
    return requestGateway(`/gateway/models${refresh ? '?refresh=1' : ''}`);
  }

  async function getCooldowns() {
    return requestGateway('/gateway/cooldowns');
  }

  async function getUsage() {
    return requestGateway('/gateway/usage');
  }

  async function updateConfig(patch) {
    return requestGateway('/gateway/config', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(patch || {}),
    });
  }

  async function setupClient(client, body = {}) {
    return requestGateway(`/gateway/setup/${encodeURIComponent(client)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  async function undoClient(client) {
    return requestGateway(`/gateway/undo/${encodeURIComponent(client)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
  }

  return {
    start,
    stop,
    getStatus,
    getModels,
    getCooldowns,
    getUsage,
    updateConfig,
    setupClient,
    undoClient,
  };
}
