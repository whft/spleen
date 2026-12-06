import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { asNonEmptyString } from '../shared/guards.js';

const MAX_IMPORT_DEPTH = 5;
const MAX_TOTAL_BYTES = 256 * 1024;
const FORBIDDEN_SECRET_PATTERNS = [/^\.env(?:\.|$)/i, /\.pem$/i, /\.key$/i, /^credentials\.json$/i, /^id_rsa$/i];
const VALID_ROLES = ['coordinator', 'planner', 'executor', 'worker', 'verifier', 'monitor'];

const sanitizeModelSlug = (modelId) => {
  const clean = (asNonEmptyString(modelId) || '').toLowerCase();
  return clean.replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
};

const globMatches = (pattern, value) => {
  const p = String(pattern || '').trim().toLowerCase();
  const v = String(value || '').trim().toLowerCase();
  if (!p || !v) return false;
  if (p === '*' || p === v) return true;
  const escaped = p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`, 'i').test(v);
};

const parseFrontmatter = (raw) => {
  const text = String(raw || '');
  if (!text.startsWith('---')) {
    return { meta: { appliesTo: [], mode: 'append', enabled: true, priority: 0 }, body: text, errors: [] };
  }
  const endIdx = text.indexOf('\n---', 3);
  if (endIdx === -1) {
    return { meta: { appliesTo: [], mode: 'append', enabled: true, priority: 0 }, body: text, errors: ['Unterminated YAML frontmatter'] };
  }
  const fmBlock = text.slice(3, endIdx).trim();
  const body = text.slice(endIdx + 4).replace(/^\r?\n/, '');
  const meta = { appliesTo: [], mode: 'append', enabled: true, priority: 0 };
  const errors = [];
  let inAppliesTo = false;

  for (const rawLine of fmBlock.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (inAppliesTo && line.startsWith('-')) {
      const val = line.slice(1).trim().replace(/^["']|["']$/g, '');
      if (val) meta.appliesTo.push(val);
      continue;
    }
    inAppliesTo = false;
    const colon = line.indexOf(':');
    if (colon === -1) {
      errors.push(`Invalid frontmatter line: ${line}`);
      continue;
    }
    const key = line.slice(0, colon).trim();
    const val = line.slice(colon + 1).trim().replace(/^["']|["']$/g, '');
    if (key === 'appliesTo') {
      if (val.startsWith('[') && val.endsWith(']')) {
        meta.appliesTo = val.slice(1, -1).split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
      } else if (val) {
        meta.appliesTo = [val];
      } else {
        inAppliesTo = true;
      }
    } else if (key === 'mode') {
      if (val === 'append' || val === 'override') meta.mode = val;
      else errors.push(`Unsupported mode "${val}" (expected append or override)`);
    } else if (key === 'enabled') {
      meta.enabled = val !== 'false';
    } else if (key === 'priority') {
      const n = Number(val);
      if (Number.isFinite(n)) meta.priority = n;
      else errors.push(`Invalid priority "${val}"`);
    }
  }
  return { meta, body, errors };
};

const isPathInside = (target, root) => {
  const rel = path.relative(path.resolve(root), path.resolve(target));
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
};

const isForbiddenSecretFile = (filePath) => {
  const base = path.basename(filePath);
  return FORBIDDEN_SECRET_PATTERNS.some((re) => re.test(base));
};

const expandImports = ({ body, baseDir, boundaryRoot, stack, visited, budget, resolvedImports, errors }) => {
  const lines = String(body || '').split(/\r?\n/);
  const output = [];
  for (const line of lines) {
    const match = line.match(/^\s*@(\.\/[^\s]+|\.\.\/[^\s]+)\s*$/);
    if (!match) {
      output.push(line);
      continue;
    }
    const importSpec = match[1];
    if (stack.length >= MAX_IMPORT_DEPTH) {
      errors.push(`Import depth limit (${MAX_IMPORT_DEPTH}) exceeded for ${importSpec}`);
      continue;
    }
    const candidate = path.resolve(baseDir, importSpec);
    if (!isPathInside(candidate, boundaryRoot) && path.resolve(candidate) !== path.resolve(boundaryRoot)) {
      errors.push(`Blocked import outside workspace boundary: ${importSpec}`);
      continue;
    }
    if (isForbiddenSecretFile(candidate)) {
      errors.push(`Blocked secret file import: ${importSpec}`);
      continue;
    }
    if (!fs.existsSync(candidate)) {
      errors.push(`Missing imported file: ${importSpec}`);
      continue;
    }
    let realTarget;
    try {
      realTarget = fs.realpathSync(candidate);
    } catch {
      errors.push(`Unreadable import path: ${importSpec}`);
      continue;
    }
    if (!isPathInside(realTarget, boundaryRoot) && path.resolve(realTarget) !== path.resolve(boundaryRoot)) {
      errors.push(`Blocked symlink escape outside workspace: ${importSpec}`);
      continue;
    }
    if (stack.includes(realTarget)) {
      errors.push(`Import cycle detected for ${importSpec}`);
      continue;
    }
    if (visited.has(realTarget)) {
      continue;
    }
    const stat = fs.statSync(realTarget);
    if (!stat.isFile()) {
      errors.push(`Import target is not a file: ${importSpec}`);
      continue;
    }
    if (budget.usedBytes + stat.size > MAX_TOTAL_BYTES) {
      errors.push(`Import size budget (${MAX_TOTAL_BYTES} bytes) exceeded at ${importSpec}`);
      continue;
    }
    visited.add(realTarget);
    budget.usedBytes += stat.size;
    const rawImported = fs.readFileSync(realTarget, 'utf8');
    resolvedImports.push({ spec: importSpec, path: realTarget, bytes: stat.size });
    const nested = expandImports({
      body: rawImported,
      baseDir: path.dirname(realTarget),
      boundaryRoot,
      stack: [...stack, realTarget],
      visited,
      budget,
      resolvedImports,
      errors,
    });
    output.push(`<!-- imported: ${importSpec} -->\n${nested}`);
  }
  return output.join('\n');
};

const estimateTokens = (text) => Math.ceil(String(text || '').length / 4);

const STARTER_MODEL_TEMPLATE = `---
appliesTo:
  - "*"
mode: "append"
enabled: true
priority: 10
---
# Model Instructions

## Model Notes

## Always

## Never

## Tool Usage

## Verification

## Project-Specific Requirements
`;

export const createInstructionResolver = ({
  dbPath,
  homeDir = os.homedir(),
  now = Date.now,
} = {}) => {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS instruction_snapshots (
      snapshot_id TEXT PRIMARY KEY,
      content_hash TEXT NOT NULL,
      workspace_dir TEXT NOT NULL,
      scope_dir TEXT,
      provider_id TEXT,
      model_id TEXT,
      role TEXT,
      token_estimate INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);

  const loadRuleFile = ({ layer, label, filePath, boundaryRoot, modelId, providerId }) => {
    if (!fs.existsSync(filePath)) return null;
    let stat;
    try {
      stat = fs.statSync(filePath);
    } catch {
      return null;
    }
    if (!stat.isFile() || stat.size > MAX_TOTAL_BYTES) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = parseFrontmatter(raw);
    const matchesTarget = parsed.meta.appliesTo.length === 0
      || parsed.meta.appliesTo.some((pat) => globMatches(pat, modelId || '') || globMatches(pat, providerId || ''));
    if (!matchesTarget) {
      return {
        layer,
        label,
        path: filePath,
        enabled: false,
        skippedReason: 'appliesTo_mismatch',
        mode: parsed.meta.mode,
        priority: parsed.meta.priority,
        content: '',
        imports: [],
        errors: parsed.errors,
      };
    }
    if (!parsed.meta.enabled) {
      return {
        layer,
        label,
        path: filePath,
        enabled: false,
        skippedReason: 'disabled',
        mode: parsed.meta.mode,
        priority: parsed.meta.priority,
        content: '',
        imports: [],
        errors: parsed.errors,
      };
    }
    const resolvedImports = [];
    const errors = [...parsed.errors];
    const budget = { usedBytes: stat.size };
    const expanded = expandImports({
      body: parsed.body,
      baseDir: path.dirname(filePath),
      boundaryRoot,
      stack: [fs.realpathSync(filePath)],
      visited: new Set([fs.realpathSync(filePath)]),
      budget,
      resolvedImports,
      errors,
    });
    return {
      layer,
      label,
      path: filePath,
      enabled: true,
      skippedReason: null,
      mode: parsed.meta.mode,
      priority: parsed.meta.priority,
      content: expanded.trim(),
      imports: resolvedImports,
      errors,
    };
  };

  const resolveWorkspaceCandidates = (workspaceDir, scopeDir) => {
    const out = [];
    const wsRoot = path.resolve(workspaceDir);
    const primary = path.join(wsRoot, 'AGENTS.md');
    if (fs.existsSync(primary)) {
      out.push({ layer: 'workspace', label: 'Workspace AGENTS.md', filePath: primary });
    } else {
      for (const compat of ['CLAUDE.md', 'GEMINI.md']) {
        const alt = path.join(wsRoot, compat);
        if (fs.existsSync(alt)) {
          out.push({ layer: 'workspace', label: `Workspace ${compat} (compat)`, filePath: alt });
          break;
        }
      }
    }
    const rulesDir = path.join(wsRoot, '.agents', 'rules');
    if (fs.existsSync(rulesDir)) {
      try {
        const files = fs.readdirSync(rulesDir).filter((f) => f.endsWith('.md')).sort();
        for (const f of files) {
          out.push({ layer: 'workspace', label: `.agents/rules/${f}`, filePath: path.join(rulesDir, f) });
        }
      } catch {
        return out;
      }
    }
    if (scopeDir && isPathInside(scopeDir, wsRoot)) {
      const relParts = path.relative(wsRoot, path.resolve(scopeDir)).split(path.sep).filter(Boolean);
      let cursor = wsRoot;
      for (const part of relParts) {
        cursor = path.join(cursor, part);
        const nested = path.join(cursor, 'AGENTS.md');
        if (fs.existsSync(nested)) {
          out.push({ layer: 'directory', label: `Directory ${path.relative(wsRoot, nested)}`, filePath: nested });
        }
      }
    }
    return out;
  };

  const resolveEffective = ({
    workspaceDir,
    scopeDir = null,
    providerId = null,
    modelId = null,
    role = null,
  }) => {
    const wsRoot = path.resolve(workspaceDir || process.cwd());
    const globalRoot = path.join(homeDir, '.spleen');
    const rawLayers = [];

    const globalRule = loadRuleFile({
      layer: 'global',
      label: 'Global AGENTS.md',
      filePath: path.join(globalRoot, 'AGENTS.md'),
      boundaryRoot: globalRoot,
      modelId,
      providerId,
    });
    if (globalRule) rawLayers.push(globalRule);

    for (const item of resolveWorkspaceCandidates(wsRoot, scopeDir)) {
      const loaded = loadRuleFile({
        layer: item.layer,
        label: item.label,
        filePath: item.filePath,
        boundaryRoot: wsRoot,
        modelId,
        providerId,
      });
      if (loaded) rawLayers.push(loaded);
    }

    const agentsDir = path.join(wsRoot, '.spleen', 'agents');
    if (asNonEmptyString(providerId)) {
      const pSlug = sanitizeModelSlug(providerId);
      const pRule = loadRuleFile({
        layer: 'provider',
        label: `Provider (${providerId})`,
        filePath: path.join(agentsDir, `${pSlug}.AGENTS.md`),
        boundaryRoot: wsRoot,
        modelId,
        providerId,
      });
      if (pRule) rawLayers.push(pRule);
    }

    if (asNonEmptyString(modelId)) {
      const candidates = Array.from(new Set([
        sanitizeModelSlug(modelId),
        sanitizeModelSlug(String(modelId).includes('::') ? String(modelId).split('::')[1] : modelId),
      ].filter(Boolean)));
      for (const slug of candidates) {
        const mRule = loadRuleFile({
          layer: 'model',
          label: `Model (${modelId})`,
          filePath: path.join(agentsDir, `${slug}.AGENTS.md`),
          boundaryRoot: wsRoot,
          modelId,
          providerId,
        });
        if (mRule) {
          rawLayers.push(mRule);
          break;
        }
      }
    }

    if (asNonEmptyString(role)) {
      const rSlug = sanitizeModelSlug(role);
      const rRule = loadRuleFile({
        layer: 'role',
        label: `Role (${role})`,
        filePath: path.join(agentsDir, 'roles', `${rSlug}.AGENTS.md`),
        boundaryRoot: wsRoot,
        modelId,
        providerId,
      });
      if (rRule) rawLayers.push(rRule);
    }

    const active = [];
    const disabled = [];
    const conflicts = [];
    const layerOrder = ['global', 'workspace', 'directory', 'provider', 'model', 'role'];

    for (const layerName of layerOrder) {
      const group = rawLayers
        .filter((r) => r.layer === layerName)
        .sort((a, b) => a.priority - b.priority || a.path.localeCompare(b.path));
      const enabledInGroup = group.filter((g) => g.enabled);
      for (const g of group) {
        if (!g.enabled) disabled.push(g);
      }
      const overrides = enabledInGroup.filter((g) => g.mode === 'override');
      if (overrides.length > 0) {
        const winner = overrides[overrides.length - 1];
        if (enabledInGroup.length > 1) {
          conflicts.push({
            layer: layerName,
            winnerPath: winner.path,
            supersededPaths: enabledInGroup.filter((g) => g.path !== winner.path).map((g) => g.path),
          });
        }
        active.push(winner);
      } else {
        for (const g of enabledInGroup) active.push(g);
      }
    }

    const compiledSections = active.map((a) => `<!-- [${a.layer.toUpperCase()}] ${a.label} (${a.path}) -->\n${a.content}`);
    const effectiveText = compiledSections.join('\n\n').trim();
    const contentHash = crypto.createHash('sha256').update(effectiveText).digest('hex').slice(0, 24);
    const tokenEstimate = estimateTokens(effectiveText);
    const allErrors = rawLayers.flatMap((l) => l.errors.map((e) => ({ path: l.path, message: e })));
    const allImports = active.flatMap((l) => l.imports.map((imp) => ({ sourcePath: l.path, ...imp })));

    return {
      workspaceDir: wsRoot,
      scopeDir: scopeDir ? path.resolve(scopeDir) : null,
      providerId: providerId || null,
      modelId: modelId || null,
      role: role || null,
      activeLayerCount: active.length,
      layers: active,
      disabledLayers: disabled,
      conflicts,
      imports: allImports,
      errors: allErrors,
      effectiveText,
      contentHash,
      tokenEstimate,
      contextBudgetWarning: tokenEstimate > 6000 ? 'Effective instructions exceed 6,000 estimated tokens.' : null,
      providerSystemPromptNote: 'Displays the Spleen-generated instruction payload only. Provider-controlled hidden system instructions are not inspectable.',
      resolvedAt: now(),
    };
  };

  const recordSnapshot = (context) => {
    const resolved = resolveEffective(context);
    const snapshotId = `isnap_${crypto.randomBytes(8).toString('hex')}`;
    db.prepare(`
      INSERT INTO instruction_snapshots (
        snapshot_id, content_hash, workspace_dir, scope_dir, provider_id,
        model_id, role, token_estimate, payload_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      snapshotId,
      resolved.contentHash,
      resolved.workspaceDir,
      resolved.scopeDir,
      resolved.providerId,
      resolved.modelId,
      resolved.role,
      resolved.tokenEstimate,
      JSON.stringify(resolved),
      resolved.resolvedAt,
    );
    return { snapshotId, ...resolved };
  };

  const getSnapshot = (snapshotId) => {
    const row = db.prepare('SELECT payload_json FROM instruction_snapshots WHERE snapshot_id = ?').get(snapshotId);
    if (!row) return null;
    try {
      return { snapshotId, ...JSON.parse(row.payload_json) };
    } catch {
      return null;
    }
  };

  const listSnapshots = (limit = 30) => db.prepare(
    'SELECT snapshot_id AS snapshotId, content_hash AS contentHash, workspace_dir AS workspaceDir, provider_id AS providerId, model_id AS modelId, role, token_estimate AS tokenEstimate, created_at AS createdAt FROM instruction_snapshots ORDER BY created_at DESC LIMIT ?'
  ).all(Math.max(1, Math.min(100, Number(limit) || 30)));

  const compareContexts = ({ left, right }) => {
    const leftResolved = left?.snapshotId ? getSnapshot(left.snapshotId) : resolveEffective(left || {});
    const rightResolved = right?.snapshotId ? getSnapshot(right.snapshotId) : resolveEffective(right || {});
    if (!leftResolved || !rightResolved) {
      throw new Error('Could not resolve both comparison contexts');
    }
    const leftLines = new Set(leftResolved.effectiveText.split(/\r?\n/).filter((l) => l.trim().length > 0));
    const rightLines = new Set(rightResolved.effectiveText.split(/\r?\n/).filter((l) => l.trim().length > 0));
    const added = Array.from(rightLines).filter((l) => !leftLines.has(l));
    const removed = Array.from(leftLines).filter((l) => !rightLines.has(l));
    const leftPaths = new Set(leftResolved.layers.map((l) => l.path));
    const rightPaths = new Set(rightResolved.layers.map((l) => l.path));
    return {
      left: {
        label: left?.label || leftResolved.modelId || leftResolved.role || 'Left',
        contentHash: leftResolved.contentHash,
        tokenEstimate: leftResolved.tokenEstimate,
        layerCount: leftResolved.activeLayerCount,
        sources: leftResolved.layers.map((l) => ({ layer: l.layer, label: l.label, path: l.path })),
        effectiveText: leftResolved.effectiveText,
      },
      right: {
        label: right?.label || rightResolved.modelId || rightResolved.role || 'Right',
        contentHash: rightResolved.contentHash,
        tokenEstimate: rightResolved.tokenEstimate,
        layerCount: rightResolved.activeLayerCount,
        sources: rightResolved.layers.map((l) => ({ layer: l.layer, label: l.label, path: l.path })),
        effectiveText: rightResolved.effectiveText,
      },
      tokenDelta: rightResolved.tokenEstimate - leftResolved.tokenEstimate,
      addedLines: added,
      removedLines: removed,
      addedSources: Array.from(rightPaths).filter((p) => !leftPaths.has(p)),
      removedSources: Array.from(leftPaths).filter((p) => !rightPaths.has(p)),
    };
  };

  const resolveAllowedEditablePath = (targetPath, workspaceDir) => {
    const resolved = path.resolve(targetPath);
    const globalRoot = path.resolve(path.join(homeDir, '.spleen'));
    const wsRoot = path.resolve(workspaceDir || process.cwd());
    if (!isPathInside(resolved, globalRoot) && !isPathInside(resolved, wsRoot)) {
      throw new Error('Instruction edits must stay inside ~/.spleen or the active workspace');
    }
    if (isForbiddenSecretFile(resolved) || !resolved.toLowerCase().endsWith('.md')) {
      throw new Error('Only non-secret Markdown (.md) instruction files can be edited');
    }
    return resolved;
  };

  const readEditableFile = (targetPath, workspaceDir) => {
    const resolved = resolveAllowedEditablePath(targetPath, workspaceDir);
    if (!fs.existsSync(resolved)) {
      return { exists: false, path: resolved, content: STARTER_MODEL_TEMPLATE, mtimeMs: null };
    }
    const stat = fs.statSync(resolved);
    return { exists: true, path: resolved, content: fs.readFileSync(resolved, 'utf8'), mtimeMs: stat.mtimeMs };
  };

  const writeEditableFileAtomic = ({ targetPath, workspaceDir, content, expectedMtimeMs = null }) => {
    const resolved = resolveAllowedEditablePath(targetPath, workspaceDir);
    if (fs.existsSync(resolved) && expectedMtimeMs !== null) {
      const currentMtime = fs.statSync(resolved).mtimeMs;
      if (Math.abs(currentMtime - Number(expectedMtimeMs)) > 5) {
        return { ok: false, conflict: true, error: 'File was modified externally since it was loaded.', currentMtimeMs: currentMtime };
      }
    }
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    const tmpPath = `${resolved}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, String(content || ''), 'utf8');
    fs.renameSync(tmpPath, resolved);
    const stat = fs.statSync(resolved);
    return { ok: true, path: resolved, mtimeMs: stat.mtimeMs };
  };

  const inspectTree = (workspaceDir) => {
    const wsRoot = path.resolve(workspaceDir || process.cwd());
    const globalPath = path.join(homeDir, '.spleen', 'AGENTS.md');
    const wsAgentsPath = path.join(wsRoot, 'AGENTS.md');
    const designPath = path.join(wsRoot, 'DESIGN.md');
    const agentsDir = path.join(wsRoot, '.spleen', 'agents');
    const rolesDir = path.join(agentsDir, 'roles');

    const customOverrides = [];
    if (fs.existsSync(agentsDir)) {
      for (const entry of fs.readdirSync(agentsDir, { withFileTypes: true })) {
        if (entry.isFile() && entry.name.endsWith('.AGENTS.md')) {
          customOverrides.push({
            name: entry.name.replace(/\.AGENTS\.md$/, ''),
            path: path.join(agentsDir, entry.name),
          });
        }
      }
    }
    const roles = VALID_ROLES.map((role) => {
      const rolePath = path.join(rolesDir, `${role}.AGENTS.md`);
      return { role, path: rolePath, exists: fs.existsSync(rolePath) };
    });
    const skills = [];
    for (const skillRoot of [path.join(wsRoot, '.agents', 'skills'), path.join(wsRoot, '.claude', 'skills')]) {
      if (!fs.existsSync(skillRoot)) continue;
      for (const entry of fs.readdirSync(skillRoot, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          const skillFile = path.join(skillRoot, entry.name, 'SKILL.md');
          if (fs.existsSync(skillFile)) {
            skills.push({ name: entry.name, path: skillFile });
          }
        }
      }
    }
    return {
      workspaceDir: wsRoot,
      shared: [
        { id: 'global', label: 'Global AGENTS.md', path: globalPath, exists: fs.existsSync(globalPath) },
        { id: 'workspace', label: 'Workspace AGENTS.md', path: wsAgentsPath, exists: fs.existsSync(wsAgentsPath) },
        { id: 'design', label: 'DESIGN.md', path: designPath, exists: fs.existsSync(designPath) },
      ],
      agentsDir,
      customOverrides,
      roles,
      skills,
    };
  };

  return {
    resolveEffective,
    recordSnapshot,
    getSnapshot,
    listSnapshots,
    compareContexts,
    readEditableFile,
    writeEditableFileAtomic,
    inspectTree,
    close: () => db.close(),
  };
};
