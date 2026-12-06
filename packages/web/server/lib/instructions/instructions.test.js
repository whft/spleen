import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createInstructionResolver } from './index.js';

const tempDirs = [];
const makeTempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spleen-instr-test-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('4-Layer AGENTS.md Instruction Resolver, Imports, Snapshots & Compare', () => {
  it('resolves Global -> Workspace -> Directory -> Provider -> Exact Model -> Role in deterministic order', () => {
    const homeDir = makeTempDir();
    const wsDir = makeTempDir();
    fs.mkdirSync(path.join(homeDir, '.spleen'), { recursive: true });
    fs.mkdirSync(path.join(wsDir, 'packages', 'api'), { recursive: true });
    fs.mkdirSync(path.join(wsDir, '.spleen', 'agents', 'roles'), { recursive: true });

    fs.writeFileSync(path.join(homeDir, '.spleen', 'AGENTS.md'), 'GLOBAL_RULE_LINE');
    fs.writeFileSync(path.join(wsDir, 'AGENTS.md'), 'WORKSPACE_RULE_LINE\n@./DESIGN.md');
    fs.writeFileSync(path.join(wsDir, 'DESIGN.md'), 'DESIGN_TOKEN_RULE');
    fs.writeFileSync(path.join(wsDir, 'packages', 'api', 'AGENTS.md'), 'DIR_API_RULE');
    fs.writeFileSync(path.join(wsDir, '.spleen', 'agents', 'google.AGENTS.md'), 'PROVIDER_GOOGLE_RULE');
    fs.writeFileSync(path.join(wsDir, '.spleen', 'agents', 'gemini-4-neon.AGENTS.md'), 'MODEL_NEON_RULE');
    fs.writeFileSync(path.join(wsDir, '.spleen', 'agents', 'roles', 'verifier.AGENTS.md'), 'ROLE_VERIFIER_RULE');

    const resolver = createInstructionResolver({ dbPath: path.join(wsDir, 'snaps.sqlite3'), homeDir });
    const res = resolver.resolveEffective({
      workspaceDir: wsDir,
      scopeDir: path.join(wsDir, 'packages', 'api'),
      providerId: 'google',
      modelId: 'google::gemini-4-neon',
      role: 'verifier',
    });

    expect(res.activeLayerCount).toBe(6);
    expect(res.layers.map((l) => l.layer)).toEqual(['global', 'workspace', 'directory', 'provider', 'model', 'role']);
    expect(res.effectiveText).toContain('DESIGN_TOKEN_RULE');
    expect(res.effectiveText.indexOf('GLOBAL_RULE_LINE')).toBeLessThan(res.effectiveText.indexOf('WORKSPACE_RULE_LINE'));
    expect(res.effectiveText.indexOf('PROVIDER_GOOGLE_RULE')).toBeLessThan(res.effectiveText.indexOf('MODEL_NEON_RULE'));
    expect(res.effectiveText.indexOf('MODEL_NEON_RULE')).toBeLessThan(res.effectiveText.indexOf('ROLE_VERIFIER_RULE'));

    const snap = resolver.recordSnapshot({
      workspaceDir: wsDir,
      providerId: 'google',
      modelId: 'google::gemini-4-neon',
      role: 'verifier',
    });
    fs.writeFileSync(path.join(wsDir, '.spleen', 'agents', 'gemini-4-neon.AGENTS.md'), 'MODEL_NEON_UPDATED');

    const diff = resolver.compareContexts({
      left: { snapshotId: snap.snapshotId, label: 'Historical Snapshot' },
      right: { workspaceDir: wsDir, providerId: 'google', modelId: 'google::gemini-4-neon', role: 'verifier', label: 'Current Rules' },
    });
    expect(diff.addedLines).toContain('MODEL_NEON_UPDATED');
    expect(diff.removedLines).toContain('MODEL_NEON_RULE');

    resolver.close();
  });

  it('blocks import cycles, path traversal, secret files, and external overwrite conflicts', () => {
    const homeDir = makeTempDir();
    const wsDir = makeTempDir();
    fs.writeFileSync(path.join(wsDir, '.env'), 'SECRET_KEY=topsecret');
    fs.writeFileSync(path.join(wsDir, 'a.md'), 'A_START\n@./b.md');
    fs.writeFileSync(path.join(wsDir, 'b.md'), 'B_START\n@./a.md');
    fs.writeFileSync(path.join(wsDir, 'AGENTS.md'), '@./a.md\n@./.env\n@../../outside.md');

    const resolver = createInstructionResolver({ dbPath: path.join(wsDir, 'sec.sqlite3'), homeDir });
    const res = resolver.resolveEffective({ workspaceDir: wsDir });
    expect(res.effectiveText).not.toContain('topsecret');
    expect(res.errors.some((e) => e.message.includes('cycle'))).toBe(true);
    expect(res.errors.some((e) => e.message.includes('secret'))).toBe(true);
    expect(res.errors.some((e) => e.message.includes('outside workspace'))).toBe(true);

    const target = path.join(wsDir, '.spleen', 'agents', 'openai.AGENTS.md');
    const saved1 = resolver.writeEditableFileAtomic({ targetPath: target, workspaceDir: wsDir, content: 'v1' });
    expect(saved1.ok).toBe(true);
    const conflict = resolver.writeEditableFileAtomic({
      targetPath: target,
      workspaceDir: wsDir,
      content: 'v2',
      expectedMtimeMs: saved1.mtimeMs - 5000,
    });
    expect(conflict.ok).toBe(false);
    expect(conflict.conflict).toBe(true);

    resolver.close();
  });
});
