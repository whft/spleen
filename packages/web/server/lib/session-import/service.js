import fs from 'node:fs';
import os from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { asNonEmptyString } from '../shared/guards.js';
import { discoverExternalSessions, detectInstalledClis, resolveSafeTranscriptPath } from './discover.js';
import { parseExternalTranscript } from './parsers.js';

const PROVIDER_LABELS = {
  claude: 'Claude Code',
  codex: 'OpenAI Codex CLI',
  copilot: 'GitHub Copilot CLI',
  gemini: 'Google Gemini CLI',
};

const MAX_IMPORT_CHARS = 32000;

const formatTranscriptForSpleen = (parsed) => {
  const label = PROVIDER_LABELS[parsed.provider] || parsed.provider;
  const headerLines = [
    `[Imported from ${label}]`,
    parsed.externalSessionId ? `External Session ID: ${parsed.externalSessionId}` : null,
    parsed.model ? `Original Model: ${parsed.model}` : null,
    parsed.directory ? `Original Working Directory: ${parsed.directory}` : null,
    `Messages: ${parsed.messageCount} · Tool Calls: ${parsed.toolCallCount}`,
    'Note: Prior tool calls and shell commands below are historical read-only context. Do not re-run them unless explicitly asked.',
    '',
  ].filter((line) => line !== null);

  const bodyLines = [];
  let totalChars = 0;
  let truncated = false;
  for (const msg of parsed.messages) {
    const stamp = msg.timestamp ? ` (${msg.timestamp})` : '';
    const block = `### ${msg.role.toUpperCase()}${stamp}\n${msg.content}\n`;
    if (totalChars + block.length > MAX_IMPORT_CHARS) {
      truncated = true;
      break;
    }
    bodyLines.push(block);
    totalChars += block.length;
  }

  if (truncated) {
    bodyLines.push(`\n_(Earlier or trailing messages were compacted at ${MAX_IMPORT_CHARS} chars to preserve context window budget.)_`);
  }

  return `${headerLines.join('\n')}\n${bodyLines.join('\n')}`.trim();
};

const nativeResumeCommandFor = (provider, sessionId) => {
  const safeId = asNonEmptyString(sessionId) || '';
  if (provider === 'claude') return safeId ? `claude --resume ${safeId}` : 'claude --resume';
  if (provider === 'codex') return safeId ? `codex resume ${safeId}` : 'codex resume';
  if (provider === 'copilot') return safeId ? `copilot --resume ${safeId}` : 'copilot --continue';
  if (provider === 'gemini') return safeId ? `gemini --resume ${safeId}` : 'gemini --resume';
  return null;
};

export const createSessionImportService = ({ dbPath, sessionService = null, homeDir = os.homedir() } = {}) => {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS imported_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider TEXT NOT NULL,
      external_session_id TEXT,
      content_hash TEXT NOT NULL,
      spleen_session_id TEXT,
      title TEXT NOT NULL,
      directory TEXT,
      model TEXT,
      message_count INTEGER NOT NULL DEFAULT 0,
      tool_call_count INTEGER NOT NULL DEFAULT 0,
      detected_goal TEXT,
      summary_markdown TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_imported_hash ON imported_sessions(content_hash);
    CREATE INDEX IF NOT EXISTS idx_imported_ext ON imported_sessions(provider, external_session_id);
  `);

  const findDuplicate = (provider, externalSessionId, contentHash) => {
    if (externalSessionId) {
      const byExt = db.prepare(
        'SELECT * FROM imported_sessions WHERE provider = ? AND external_session_id = ? ORDER BY created_at DESC LIMIT 1'
      ).get(provider, externalSessionId);
      if (byExt) return byExt;
    }
    return db.prepare(
      'SELECT * FROM imported_sessions WHERE content_hash = ? ORDER BY created_at DESC LIMIT 1'
    ).get(contentHash) || null;
  };

  const loadParsedInput = ({ provider = 'auto', filePath = null, rawText = null, sessionId = null }) => {
    let text = asNonEmptyString(rawText);
    let resolvedPath = '';

    if (!text && asNonEmptyString(filePath)) {
      resolvedPath = resolveSafeTranscriptPath(filePath, homeDir);
      text = fs.readFileSync(resolvedPath, 'utf8');
    } else if (!text && asNonEmptyString(sessionId)) {
      const candidates = discoverExternalSessions({ provider: provider === 'auto' ? 'all' : provider, homeDir, limitPerProvider: 40 });
      const match = candidates.find((c) => c.sessionId === sessionId || c.sessionId.includes(sessionId));
      if (!match) {
        throw new Error(`No matching external session found for ID "${sessionId}"`);
      }
      resolvedPath = resolveSafeTranscriptPath(match.filePath, homeDir);
      text = fs.readFileSync(resolvedPath, 'utf8');
    }

    if (!text) {
      throw new Error('Provide a transcript file path, pasted JSON/JSONL content, or an external session ID');
    }

    const parsed = parseExternalTranscript({ provider, rawText: text, filePath: resolvedPath, sessionId });
    return { parsed, resolvedPath };
  };

  const previewImport = (input) => {
    const { parsed, resolvedPath } = loadParsedInput(input);
    const duplicate = findDuplicate(parsed.provider, parsed.externalSessionId, parsed.contentHash);
    return {
      ok: true,
      dryRun: true,
      provider: parsed.provider,
      providerLabel: PROVIDER_LABELS[parsed.provider] || parsed.provider,
      externalSessionId: parsed.externalSessionId,
      filePath: resolvedPath || null,
      title: parsed.title,
      directory: parsed.directory,
      model: parsed.model,
      messageCount: parsed.messageCount,
      toolCallCount: parsed.toolCallCount,
      detectedGoal: parsed.detectedGoal,
      contentHash: parsed.contentHash,
      alreadyImported: Boolean(duplicate),
      existingSpleenSessionId: duplicate?.spleen_session_id || null,
      sampleMessages: parsed.messages.slice(0, 6).map((m) => ({
        role: m.role,
        preview: m.content.slice(0, 220),
        timestamp: m.timestamp,
      })),
    };
  };

  const importSession = async (input) => {
    const { parsed, resolvedPath } = loadParsedInput(input);
    if (parsed.messageCount === 0) {
      throw new Error('Transcript did not contain any valid user or assistant messages');
    }
    const duplicate = findDuplicate(parsed.provider, parsed.externalSessionId, parsed.contentHash);
    if (duplicate && !input.forceDuplicate) {
      return {
        ok: false,
        duplicate: true,
        error: `This ${PROVIDER_LABELS[parsed.provider] || parsed.provider} session was already imported.`,
        existingSpleenSessionId: duplicate.spleen_session_id || null,
        contentHash: parsed.contentHash,
      };
    }

    const summaryMarkdown = formatTranscriptForSpleen(parsed);
    const targetDir = asNonEmptyString(input.directory) || parsed.directory || process.cwd();
    const label = PROVIDER_LABELS[parsed.provider] || parsed.provider;
    const title = `[${label}] ${parsed.title}`.slice(0, 100);

    let spleenSessionId = null;
    if (sessionService && sessionService.createSession) {
      try {
        const created = await sessionService.createSession({
          directory: targetDir,
          title,
        });
        spleenSessionId = created?.id || created?.sessionId || null;
        if (spleenSessionId && sessionService.sendMessage) {
          await sessionService.sendMessage({
            sessionId: spleenSessionId,
            directory: targetDir,
            text: `${summaryMarkdown}\n\nPlease acknowledge this imported conversation context briefly and wait for my next instruction.`,
          }).catch(() => null);
        }
      } catch {}
    }

    const now = Date.now();
    db.prepare(`
      INSERT INTO imported_sessions (
        provider, external_session_id, content_hash, spleen_session_id, title,
        directory, model, message_count, tool_call_count, detected_goal, summary_markdown, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      parsed.provider,
      parsed.externalSessionId,
      parsed.contentHash,
      spleenSessionId,
      title,
      targetDir,
      parsed.model,
      parsed.messageCount,
      parsed.toolCallCount,
      parsed.detectedGoal,
      summaryMarkdown,
      now,
    );

    return {
      ok: true,
      provider: parsed.provider,
      providerLabel: label,
      externalSessionId: parsed.externalSessionId,
      filePath: resolvedPath || null,
      spleenSessionId,
      title,
      directory: targetDir,
      model: parsed.model,
      messageCount: parsed.messageCount,
      toolCallCount: parsed.toolCallCount,
      detectedGoal: parsed.detectedGoal,
      summaryMarkdown,
      importedAt: now,
    };
  };

  const resumeSession = async (input) => {
    const provider = asNonEmptyString(input.provider) || 'claude';
    const clis = detectInstalledClis();
    const cliPath = clis[provider] || null;
    const nativeCommand = nativeResumeCommandFor(provider, input.sessionId);
    const imported = await importSession({ ...input, forceDuplicate: true });
    return {
      ...imported,
      resumedMode: cliPath ? 'native_cli_and_transcript' : 'transcript_fallback',
      cliAvailable: Boolean(cliPath),
      cliPath,
      nativeCommand,
      notice: cliPath
        ? `Imported transcript into Spleen. Native CLI is also available: ${nativeCommand}`
        : `Native ${PROVIDER_LABELS[provider] || provider} CLI was not found on PATH; imported transcript into Spleen instead.`,
    };
  };

  const listHistory = (limit = 30) => db.prepare(
    'SELECT id, provider, external_session_id AS externalSessionId, content_hash AS contentHash, spleen_session_id AS spleenSessionId, title, directory, model, message_count AS messageCount, tool_call_count AS toolCallCount, detected_goal AS detectedGoal, created_at AS createdAt FROM imported_sessions ORDER BY created_at DESC LIMIT ?'
  ).all(Math.max(1, Math.min(100, Number(limit) || 30)));

  return {
    discover: ({ provider = 'all' } = {}) => ({
      ok: true,
      clis: detectInstalledClis(),
      sessions: discoverExternalSessions({ provider, homeDir }),
    }),
    previewImport,
    importSession,
    resumeSession,
    listHistory,
    close: () => db.close(),
  };
};
