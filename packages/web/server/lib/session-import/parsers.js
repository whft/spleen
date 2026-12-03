import crypto from 'node:crypto';
import path from 'node:path';
import { asNonEmptyString, isRecord } from '../shared/guards.js';

const SECRET_PATTERNS = [
  { re: /\bsk-ant-[A-Za-z0-9_-]{16,}\b/g, replacement: '[REDACTED_ANTHROPIC_KEY]' },
  { re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/g, replacement: '[REDACTED_API_KEY]' },
  { re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g, replacement: '[REDACTED_GITHUB_TOKEN]' },
  { re: /\bAIza[0-9A-Za-z_-]{20,}\b/g, replacement: '[REDACTED_GOOGLE_KEY]' },
  { re: /\bxox[baprs]-[A-Za-z0-9-]{16,}\b/g, replacement: '[REDACTED_SLACK_TOKEN]' },
  { re: /\bAKIA[0-9A-Z]{16}\b/g, replacement: '[REDACTED_AWS_KEY]' },
  { re: /(Authorization\s*:\s*Bearer\s+)[^\s"'`]+/gi, replacement: '$1[REDACTED_TOKEN]' },
  { re: /("(?:api_key|apiKey|access_token|accessToken|refresh_token|refreshToken|secret|password|token)"\s*:\s*")[^"]+(")/gi, replacement: '$1[REDACTED]$2' },
];

export const redactSecrets = (input) => {
  const text = asNonEmptyString(input);
  if (!text) return '';
  let out = text;
  for (const { re, replacement } of SECRET_PATTERNS) {
    out = out.replace(re, replacement);
  }
  return out;
};

const safeJsonParse = (line) => {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
};

const parseJsonLines = (rawText) => {
  const lines = String(rawText || '').split(/\r?\n/);
  const items = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parsed = safeJsonParse(trimmed);
    if (parsed !== null) items.push(parsed);
  }
  return items;
};

const stringifyCompact = (value) => {
  if (value === null || value === undefined) return '';
  if (asNonEmptyString(value)) return redactSecrets(value);
  try {
    return redactSecrets(JSON.stringify(value, null, 2));
  } catch {
    return '';
  }
};

const extractClaudeContent = (content) => {
  const direct = asNonEmptyString(content);
  if (direct) return { text: redactSecrets(direct), toolCalls: [] };
  if (!Array.isArray(content)) return { text: '', toolCalls: [] };
  const parts = [];
  const toolCalls = [];
  for (const block of content) {
    if (!isRecord(block)) continue;
    if (block.type === 'text' && asNonEmptyString(block.text)) {
      parts.push(redactSecrets(block.text));
    } else if (block.type === 'tool_use') {
      const name = asNonEmptyString(block.name) || 'tool';
      const args = stringifyCompact(block.input);
      toolCalls.push({ name, args, kind: 'call' });
      parts.push(`[Tool Call: ${name}]\n\`\`\`json\n${args.slice(0, 1200)}\n\`\`\``);
    } else if (block.type === 'tool_result') {
      const out = stringifyCompact(block.content);
      toolCalls.push({ name: asNonEmptyString(block.tool_use_id) || 'tool_result', output: out.slice(0, 1200), kind: 'result' });
      parts.push(`[Tool Result]\n\`\`\`\n${out.slice(0, 1200)}\n\`\`\``);
    }
  }
  return { text: parts.join('\n\n').trim(), toolCalls };
};

const detectGoalInMessages = (messages) => {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg.role !== 'user') continue;
    const match = msg.content.match(/^\/(?:goal|autonomous)\s+(.+)/im);
    if (match && match[1]) return match[1].trim().slice(0, 240);
  }
  return null;
};

const deriveTitle = (messages, fallback) => {
  for (const msg of messages) {
    if (msg.role === 'user' && msg.content.trim().length > 0) {
      const firstLine = msg.content.trim().split(/\r?\n/)[0] || '';
      const clean = firstLine.replace(/^#+\s*/, '').trim();
      if (clean.length > 0) return clean.slice(0, 72);
    }
  }
  return fallback;
};

export const parseClaudeTranscript = (rawText, meta = {}) => {
  const rows = parseJsonLines(rawText);
  const messages = [];
  let externalSessionId = asNonEmptyString(meta.sessionId) || null;
  let directory = null;
  let model = null;
  let createdAt = null;
  let updatedAt = null;

  for (const row of rows) {
    if (!isRecord(row)) continue;
    if (!externalSessionId && asNonEmptyString(row.sessionId)) externalSessionId = row.sessionId;
    if (!directory && asNonEmptyString(row.cwd)) directory = row.cwd;
    const ts = asNonEmptyString(row.timestamp) || null;
    if (ts) {
      if (!createdAt) createdAt = ts;
      updatedAt = ts;
    }
    const msgObj = isRecord(row.message) ? row.message : row;
    if (!model && asNonEmptyString(msgObj.model)) model = msgObj.model;
    const roleRaw = asNonEmptyString(msgObj.role) || asNonEmptyString(row.type);
    if (roleRaw !== 'user' && roleRaw !== 'assistant' && roleRaw !== 'system') continue;
    const extracted = extractClaudeContent(msgObj.content ?? row.content);
    if (!extracted.text) continue;
    messages.push({
      role: roleRaw,
      content: extracted.text,
      timestamp: ts,
      toolCalls: extracted.toolCalls,
    });
  }

  return {
    provider: 'claude',
    externalSessionId: externalSessionId || (meta.filePath ? path.basename(meta.filePath, path.extname(meta.filePath)) : null),
    title: deriveTitle(messages, 'Imported Claude Code Session'),
    directory,
    model,
    createdAt,
    updatedAt,
    messages,
  };
};

export const parseCodexTranscript = (rawText, meta = {}) => {
  const rows = parseJsonLines(rawText);
  const messages = [];
  let externalSessionId = asNonEmptyString(meta.sessionId) || null;
  let directory = null;
  let model = null;
  let createdAt = null;
  let updatedAt = null;

  for (const row of rows) {
    if (!isRecord(row)) continue;
    const ts = asNonEmptyString(row.timestamp) || null;
    if (ts) {
      if (!createdAt) createdAt = ts;
      updatedAt = ts;
    }
    if (row.type === 'session_meta' && isRecord(row.payload)) {
      if (!externalSessionId && asNonEmptyString(row.payload.id)) externalSessionId = row.payload.id;
      if (!directory && asNonEmptyString(row.payload.cwd)) directory = row.payload.cwd;
      if (!model && asNonEmptyString(row.payload.model)) model = row.payload.model;
      continue;
    }
    if (row.type === 'response_item' && isRecord(row.payload)) {
      const payload = row.payload;
      if (payload.type === 'message') {
        const roleRaw = asNonEmptyString(payload.role);
        if (roleRaw !== 'user' && roleRaw !== 'assistant' && roleRaw !== 'system') continue;
        const chunks = [];
        if (Array.isArray(payload.content)) {
          for (const part of payload.content) {
            if (isRecord(part) && asNonEmptyString(part.text)) chunks.push(redactSecrets(part.text));
          }
        } else if (asNonEmptyString(payload.content)) {
          chunks.push(redactSecrets(payload.content));
        }
        const text = chunks.join('\n').trim();
        if (text) messages.push({ role: roleRaw, content: text, timestamp: ts, toolCalls: [] });
      } else if (payload.type === 'function_call') {
        const name = asNonEmptyString(payload.name) || 'tool';
        const args = stringifyCompact(payload.arguments);
        messages.push({
          role: 'assistant',
          content: `[Tool Call: ${name}]\n\`\`\`json\n${args.slice(0, 1200)}\n\`\`\``,
          timestamp: ts,
          toolCalls: [{ name, args: args.slice(0, 1200), kind: 'call' }],
        });
      } else if (payload.type === 'function_call_output') {
        const out = stringifyCompact(payload.output);
        messages.push({
          role: 'assistant',
          content: `[Tool Result]\n\`\`\`\n${out.slice(0, 1200)}\n\`\`\``,
          timestamp: ts,
          toolCalls: [{ name: asNonEmptyString(payload.call_id) || 'output', output: out.slice(0, 1200), kind: 'result' }],
        });
      }
      continue;
    }
    if (asNonEmptyString(row.role) && (asNonEmptyString(row.content) || Array.isArray(row.content))) {
      const roleRaw = row.role === 'user' || row.role === 'assistant' || row.role === 'system' ? row.role : 'assistant';
      const extracted = extractClaudeContent(row.content);
      if (extracted.text) messages.push({ role: roleRaw, content: extracted.text, timestamp: ts, toolCalls: extracted.toolCalls });
    }
  }

  return {
    provider: 'codex',
    externalSessionId: externalSessionId || (meta.filePath ? path.basename(meta.filePath, path.extname(meta.filePath)) : null),
    title: deriveTitle(messages, 'Imported Codex CLI Session'),
    directory,
    model,
    createdAt,
    updatedAt,
    messages,
  };
};

export const parseCopilotTranscript = (rawText, meta = {}) => {
  const single = safeJsonParse(String(rawText || '').trim());
  const rows = isRecord(single)
    ? (Array.isArray(single.messages) ? single.messages : Array.isArray(single.turns) ? single.turns : Array.isArray(single.events) ? single.events : [])
    : parseJsonLines(rawText);

  const messages = [];
  let externalSessionId = asNonEmptyString(meta.sessionId) || (isRecord(single) ? asNonEmptyString(single.sessionId || single.id) : null);
  let directory = isRecord(single) ? asNonEmptyString(single.cwd || single.repository || single.workspace) : null;
  let model = isRecord(single) ? asNonEmptyString(single.model) : null;
  let createdAt = isRecord(single) ? asNonEmptyString(single.createdAt) : null;
  let updatedAt = isRecord(single) ? asNonEmptyString(single.updatedAt) : null;

  for (const row of rows) {
    if (!isRecord(row)) continue;
    if (!directory && asNonEmptyString(row.cwd)) directory = row.cwd;
    if (!model && asNonEmptyString(row.model)) model = row.model;
    const ts = asNonEmptyString(row.timestamp || row.createdAt) || null;
    if (ts) {
      if (!createdAt) createdAt = ts;
      updatedAt = ts;
    }
    const roleRaw = asNonEmptyString(row.role || row.author);
    const role = roleRaw === 'user' || roleRaw === 'human' ? 'user' : roleRaw === 'system' ? 'system' : 'assistant';
    const text = redactSecrets(row.content || row.text || row.message || '');
    const toolCalls = [];
    if (Array.isArray(row.toolCalls)) {
      for (const tc of row.toolCalls) {
        if (isRecord(tc)) toolCalls.push({ name: asNonEmptyString(tc.name) || 'tool', args: stringifyCompact(tc.arguments), kind: 'call' });
      }
    }
    if (text) messages.push({ role, content: text, timestamp: ts, toolCalls });
  }

  return {
    provider: 'copilot',
    externalSessionId: externalSessionId || (meta.filePath ? path.basename(meta.filePath, path.extname(meta.filePath)) : null),
    title: deriveTitle(messages, 'Imported Copilot CLI Session'),
    directory,
    model,
    createdAt,
    updatedAt,
    messages,
  };
};

export const parseGeminiTranscript = (rawText, meta = {}) => {
  const parsed = safeJsonParse(String(rawText || '').trim());
  const messages = [];
  let externalSessionId = asNonEmptyString(meta.sessionId) || null;
  let directory = null;
  let model = null;
  let createdAt = null;
  let updatedAt = null;

  if (isRecord(parsed)) {
    if (!externalSessionId) externalSessionId = asNonEmptyString(parsed.sessionId || parsed.id);
    directory = asNonEmptyString(parsed.cwd || parsed.projectPath || parsed.projectHash);
    model = asNonEmptyString(parsed.model);
    createdAt = asNonEmptyString(parsed.startTime || parsed.createdAt);
    updatedAt = asNonEmptyString(parsed.lastUpdated || parsed.updatedAt);
    const list = Array.isArray(parsed.messages)
      ? parsed.messages
      : Array.isArray(parsed.contents)
        ? parsed.contents
        : Array.isArray(parsed.history)
          ? parsed.history
          : [];

    for (const item of list) {
      if (!isRecord(item)) continue;
      const roleRaw = asNonEmptyString(item.role || item.type);
      const role = roleRaw === 'user' ? 'user' : roleRaw === 'system' ? 'system' : 'assistant';
      const ts = asNonEmptyString(item.timestamp) || null;
      const toolCalls = [];
      const partsText = [];
      if (asNonEmptyString(item.content)) partsText.push(redactSecrets(item.content));
      if (Array.isArray(item.parts)) {
        for (const part of item.parts) {
          if (!isRecord(part)) continue;
          if (asNonEmptyString(part.text)) partsText.push(redactSecrets(part.text));
          if (isRecord(part.functionCall)) {
            const name = asNonEmptyString(part.functionCall.name) || 'tool';
            const args = stringifyCompact(part.functionCall.args);
            toolCalls.push({ name, args: args.slice(0, 1200), kind: 'call' });
            partsText.push(`[Tool Call: ${name}]\n\`\`\`json\n${args.slice(0, 1200)}\n\`\`\``);
          }
          if (isRecord(part.functionResponse)) {
            const out = stringifyCompact(part.functionResponse.response);
            toolCalls.push({ name: asNonEmptyString(part.functionResponse.name) || 'response', output: out.slice(0, 1200), kind: 'result' });
            partsText.push(`[Tool Result]\n\`\`\`\n${out.slice(0, 1200)}\n\`\`\``);
          }
        }
      }
      const text = partsText.join('\n\n').trim();
      if (text) messages.push({ role, content: text, timestamp: ts, toolCalls });
    }
  }

  return {
    provider: 'gemini',
    externalSessionId: externalSessionId || (meta.filePath ? path.basename(meta.filePath, path.extname(meta.filePath)) : null),
    title: deriveTitle(messages, 'Imported Gemini CLI Session'),
    directory,
    model,
    createdAt,
    updatedAt,
    messages,
  };
};

export const detectTranscriptProvider = (rawText, filePath = '') => {
  const lower = String(filePath || '').toLowerCase();
  if (lower.includes('.claude') || lower.includes('claude')) return 'claude';
  if (lower.includes('.codex') || lower.includes('codex')) return 'codex';
  if (lower.includes('copilot')) return 'copilot';
  if (lower.includes('.gemini') || lower.includes('gemini')) return 'gemini';
  const trimmed = String(rawText || '').trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    const obj = safeJsonParse(trimmed);
    if (isRecord(obj)) {
      if (Array.isArray(obj.contents) || asNonEmptyString(obj.projectHash)) return 'gemini';
      if (Array.isArray(obj.turns) || Array.isArray(obj.events)) return 'copilot';
    }
  }
  if (trimmed.includes('"session_meta"') || trimmed.includes('"response_item"')) return 'codex';
  return 'claude';
};

export const parseExternalTranscript = ({ provider = 'auto', rawText, filePath = '', sessionId = null }) => {
  const resolved = provider === 'auto' ? detectTranscriptProvider(rawText, filePath) : provider;
  let parsed;
  if (resolved === 'codex') parsed = parseCodexTranscript(rawText, { filePath, sessionId });
  else if (resolved === 'copilot') parsed = parseCopilotTranscript(rawText, { filePath, sessionId });
  else if (resolved === 'gemini') parsed = parseGeminiTranscript(rawText, { filePath, sessionId });
  else parsed = parseClaudeTranscript(rawText, { filePath, sessionId });

  const contentHash = crypto
    .createHash('sha256')
    .update(`${parsed.provider}:${parsed.externalSessionId || ''}:${parsed.messages.map((m) => `${m.role}:${m.content}`).join('\n')}`)
    .digest('hex')
    .slice(0, 24);

  let toolCallCount = 0;
  for (const m of parsed.messages) {
    toolCallCount += Array.isArray(m.toolCalls) ? m.toolCalls.length : 0;
  }

  return {
    ...parsed,
    contentHash,
    messageCount: parsed.messages.length,
    toolCallCount,
    detectedGoal: detectGoalInMessages(parsed.messages),
  };
};
