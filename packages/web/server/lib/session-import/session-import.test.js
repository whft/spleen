import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createSessionImportService,
  discoverExternalSessions,
  parseExternalTranscript,
  redactSecrets,
  resolveSafeTranscriptPath,
} from './index.js';

const tempDirs = [];
const makeTempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spleen-import-test-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('External AI session importer & resumer', () => {
  it('redacts API keys and tokens from imported transcripts', () => {
    const raw = 'Used sk-ant-api03-1234567890abcdefghij and ghp_abcdefghijklmnopqrstuvwxyz1234 and AIzaSyA1234567890abcdefghij';
    const clean = redactSecrets(raw);
    expect(clean).not.toContain('sk-ant-api03');
    expect(clean).not.toContain('ghp_');
    expect(clean).not.toContain('AIzaSy');
    expect(clean).toContain('[REDACTED_ANTHROPIC_KEY]');
    expect(clean).toContain('[REDACTED_GITHUB_TOKEN]');
    expect(clean).toContain('[REDACTED_GOOGLE_KEY]');
  });

  it('parses Claude Code, Codex CLI, Copilot CLI, and Gemini CLI transcripts with tool calls', () => {
    const claudeJsonl = [
      JSON.stringify({ sessionId: 'cl_1', cwd: 'C:/repo', timestamp: '2026-01-01T00:00:00Z', message: { role: 'user', content: '/goal Fix auth middleware' } }),
      JSON.stringify({ sessionId: 'cl_1', message: { role: 'assistant', model: 'claude-sonnet-4', content: [{ type: 'text', text: 'Inspecting auth.ts' }, { type: 'tool_use', name: 'read_file', input: { path: 'src/auth.ts' } }] } }),
    ].join('\n');
    const claude = parseExternalTranscript({ provider: 'claude', rawText: claudeJsonl });
    expect(claude.messageCount).toBe(2);
    expect(claude.toolCallCount).toBe(1);
    expect(claude.model).toBe('claude-sonnet-4');
    expect(claude.detectedGoal).toBe('Fix auth middleware');

    const codexJsonl = [
      JSON.stringify({ type: 'session_meta', payload: { id: 'cx_1', cwd: '/work/app', model: 'o3' } }),
      JSON.stringify({ type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Optimize SQL query' }] } }),
      JSON.stringify({ type: 'response_item', payload: { type: 'function_call', name: 'shell', arguments: '{"cmd":"EXPLAIN SELECT 1"}' } }),
    ].join('\n');
    const codex = parseExternalTranscript({ provider: 'codex', rawText: codexJsonl });
    expect(codex.externalSessionId).toBe('cx_1');
    expect(codex.model).toBe('o3');
    expect(codex.toolCallCount).toBe(1);

    const copilotJson = JSON.stringify({
      sessionId: 'cp_1',
      repository: 'org/service',
      messages: [
        { role: 'user', content: 'Review PR #42' },
        { role: 'assistant', content: 'Found 2 null checks missing.' },
      ],
    });
    const copilot = parseExternalTranscript({ provider: 'copilot', rawText: copilotJson });
    expect(copilot.messageCount).toBe(2);
    expect(copilot.directory).toBe('org/service');

    const geminiJson = JSON.stringify({
      sessionId: 'gm_1',
      model: 'gemini-2.5-pro',
      contents: [
        { role: 'user', parts: [{ text: 'Write unit tests' }] },
        { role: 'model', parts: [{ functionCall: { name: 'write_file', args: { file: 'a.test.ts' } } }] },
      ],
    });
    const gemini = parseExternalTranscript({ provider: 'gemini', rawText: geminiJson });
    expect(gemini.messageCount).toBe(2);
    expect(gemini.toolCallCount).toBe(1);
    expect(gemini.model).toBe('gemini-2.5-pro');
  });

  it('discovers local transcripts, rejects unsafe extensions, previews, deduplicates, and resumes', async () => {
    const fakeHome = makeTempDir();
    const claudeDir = path.join(fakeHome, '.claude', 'projects', 'demo-proj');
    fs.mkdirSync(claudeDir, { recursive: true });
    const transcriptFile = path.join(claudeDir, 'sess-42.jsonl');
    fs.writeFileSync(transcriptFile, [
      JSON.stringify({ sessionId: 'sess-42', cwd: fakeHome, message: { role: 'user', content: 'Build parser' } }),
      JSON.stringify({ sessionId: 'sess-42', message: { role: 'assistant', content: 'Parser implemented.' } }),
    ].join('\n'));

    const discovered = discoverExternalSessions({ provider: 'claude', homeDir: fakeHome });
    expect(discovered).toHaveLength(1);
    expect(discovered[0].sessionId).toBe('sess-42');

    expect(() => resolveSafeTranscriptPath(path.join(fakeHome, 'bad.exe'), fakeHome)).toThrow();

    const createdSessions = [];
    const service = createSessionImportService({
      dbPath: path.join(fakeHome, 'imports.sqlite3'),
      homeDir: fakeHome,
      sessionService: {
        createSession: async (opts) => {
          const id = `ses_imp_${createdSessions.length + 1}`;
          createdSessions.push({ id, ...opts });
          return { id };
        },
        sendMessage: async () => ({ ok: true }),
      },
    });

    const preview = service.previewImport({ provider: 'claude', sessionId: 'sess-42' });
    expect(preview.ok).toBe(true);
    expect(preview.alreadyImported).toBe(false);
    expect(preview.messageCount).toBe(2);

    const first = await service.importSession({ provider: 'claude', sessionId: 'sess-42' });
    expect(first.ok).toBe(true);
    expect(first.spleenSessionId).toBe('ses_imp_1');

    const dup = await service.importSession({ provider: 'claude', sessionId: 'sess-42' });
    expect(dup.ok).toBe(false);
    expect(dup.duplicate).toBe(true);

    const resumed = await service.resumeSession({ provider: 'claude', sessionId: 'sess-42' });
    expect(resumed.ok).toBe(true);
    expect(resumed.nativeCommand).toBe('claude --resume sess-42');
    expect(service.listHistory(10).length).toBe(2);

    service.close();
  });
});
