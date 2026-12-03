import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { asNonEmptyString } from '../shared/guards.js';

const MAX_TRANSCRIPT_BYTES = 15 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(['.jsonl', '.json']);

const getProviderRoots = (homeDir = os.homedir()) => ({
  claude: [path.join(homeDir, '.claude', 'projects')],
  codex: [path.join(homeDir, '.codex', 'sessions')],
  copilot: [
    path.join(homeDir, '.copilot', 'session-state'),
    path.join(homeDir, '.config', 'github-copilot', 'sessions'),
  ],
  gemini: [path.join(homeDir, '.gemini', 'tmp')],
});

const walkTranscriptFiles = (rootDir, maxDepth = 4, limit = 40) => {
  const results = [];
  if (!fs.existsSync(rootDir)) return results;

  const visit = (dir, depth) => {
    if (depth > maxDepth || results.length >= limit) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= limit) break;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(full, depth + 1);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (!ALLOWED_EXTENSIONS.has(ext)) continue;
        try {
          const stat = fs.statSync(full);
          if (stat.size <= 0 || stat.size > MAX_TRANSCRIPT_BYTES) continue;
          results.push({
            filePath: full,
            fileName: entry.name,
            sizeBytes: stat.size,
            updatedAt: stat.mtime.toISOString(),
            mtimeMs: stat.mtimeMs,
          });
        } catch {}
      }
    }
  };

  visit(rootDir, 0);
  results.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return results;
};

export const discoverExternalSessions = ({ provider = 'all', homeDir = os.homedir(), limitPerProvider = 20 } = {}) => {
  const roots = getProviderRoots(homeDir);
  const providers = provider === 'all' ? ['claude', 'codex', 'copilot', 'gemini'] : [provider];
  const discovered = [];

  for (const prov of providers) {
    const dirs = roots[prov] || [];
    const seen = new Set();
    for (const rootDir of dirs) {
      const files = walkTranscriptFiles(rootDir, 4, limitPerProvider);
      for (const file of files) {
        if (seen.has(file.filePath)) continue;
        seen.add(file.filePath);
        const sessionId = path.basename(file.fileName, path.extname(file.fileName));
        const parentName = path.basename(path.dirname(file.filePath));
        discovered.push({
          provider: prov,
          sessionId,
          title: `${sessionId} (${parentName})`,
          filePath: file.filePath,
          sizeBytes: file.sizeBytes,
          updatedAt: file.updatedAt,
        });
      }
    }
  }

  discovered.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return discovered;
};

export const resolveSafeTranscriptPath = (inputPath, homeDir = os.homedir()) => {
  const clean = asNonEmptyString(inputPath);
  if (!clean) {
    throw new Error('Transcript file path is required');
  }
  if (clean.includes('\0')) {
    throw new Error('Invalid transcript path');
  }
  const expanded = clean.startsWith('~/') || clean.startsWith('~\\')
    ? path.join(homeDir, clean.slice(2))
    : clean;
  const resolved = path.resolve(expanded);
  const ext = path.extname(resolved).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error('Only .json and .jsonl transcript files are supported');
  }
  if (!fs.existsSync(resolved)) {
    throw new Error(`Transcript file not found: ${resolved}`);
  }
  const stat = fs.statSync(resolved);
  if (!stat.isFile()) {
    throw new Error('Transcript path must point to a file');
  }
  if (stat.size > MAX_TRANSCRIPT_BYTES) {
    throw new Error('Transcript file exceeds 15 MB safety limit');
  }
  return resolved;
};

const checkCliExists = (command) => {
  const lookup = process.platform === 'win32' ? 'where' : 'which';
  try {
    const out = execFileSync(lookup, [command], { encoding: 'utf8', timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'] });
    return asNonEmptyString(out.split(/\r?\n/)[0]) || null;
  } catch {
    return null;
  }
};

export const detectInstalledClis = () => ({
  claude: checkCliExists('claude'),
  codex: checkCliExists('codex'),
  copilot: checkCliExists('copilot'),
  gemini: checkCliExists('gemini'),
});
