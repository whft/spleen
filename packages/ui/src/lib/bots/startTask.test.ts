import { describe, expect, test } from 'bun:test';

import type { Session } from '@/lib/opencode/model';
import type { BotModelStatus } from './modelStatus';
import type { BotProfile } from './profile';
import { startBotTask, type BotTaskDeps } from './startTask';
import { botTaskMetadata } from './task';

const profile: BotProfile = {
  id: 'bot-a',
  name: ' Scout ',
  sprite: { creature: 'newt', palette: 2 },
  instructions: 'Read first.',
  model: { providerID: 'opencode', modelID: 'big-pickle', variant: null },
  revision: 2,
  updatedAt: 1,
};
const ready: BotModelStatus = { kind: 'ready' };

const stored = (overrides: Partial<Session> = {}): Session => ({
  id: 'ses_1',
  projectID: 'p',
  directory: '/work/repo',
  title: 'Scout',
  cost: 0,
  tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
  time: { created: 1, updated: 1 },
  metadata: botTaskMetadata(profile),
  model: { providerID: 'opencode', id: 'big-pickle' },
  ...overrides,
});

const harness = (overrides: Partial<BotTaskDeps> = {}) => {
  const calls: string[] = [];
  const sent: Array<{ model: unknown; text: string; context: string | null }> = [];
  const created: Array<{ title: string; directory: string; metadata: unknown; model: unknown }> = [];
  const deps: BotTaskDeps = {
    createSession: async (input) => {
      calls.push('create');
      created.push(input);
      return { id: 'ses_1', directory: input.directory };
    },
    sendTask: async (input) => {
      calls.push('send');
      sent.push({ model: input.model, text: input.text, context: input.context });
    },
    readSession: async () => {
      calls.push('read');
      return stored();
    },
    environment: () => 'local',
    ...overrides,
  };
  return { deps, calls, sent, created };
};

const input = (overrides: Partial<{ profile: BotProfile; status: BotModelStatus; task: string }> = {}) => ({
  profile,
  status: ready,
  projectPath: '/work/repo',
  task: '  Find the entry point.  ',
  ...overrides,
});

describe('startBotTask', () => {
  test('creates the session with the Bot model and metadata, sends the task, and returns the read-back receipt', async () => {
    const { deps, calls, sent, created } = harness();
    const outcome = await startBotTask(input(), deps);
    expect(calls).toEqual(['create', 'send', 'read']);
    expect(created[0]).toMatchObject({
      title: 'Scout',
      directory: '/work/repo',
      metadata: { botId: 'bot-a', botRevision: 2 },
      model: { providerID: 'opencode', id: 'big-pickle', variant: null },
    });
    expect(sent[0]?.text).toBe('Find the entry point.');
    expect(sent[0]?.context).toContain('Read first.');
    expect(outcome.ok && outcome.receipt.differs).toEqual([]);
  });

  test('a receipt that differs from the Bot is returned as it is, not corrected', async () => {
    const { deps } = harness({ readSession: async () => stored({ model: { providerID: 'opencode', id: 'swapped' } }) });
    const outcome = await startBotTask(input(), deps);
    expect(outcome.ok && outcome.receipt.differs).toEqual(['model']);
    expect(outcome.ok && outcome.receipt.model?.modelID).toBe('swapped');
  });

  test('does nothing unless the Bot is ready and the task has text', async () => {
    const { deps, calls } = harness();
    const blocked: BotModelStatus[] = [{ kind: 'unset' }, { kind: 'checking' }, { kind: 'unavailable' }, { kind: 'variant-missing', variant: 'high' }];
    for (const status of blocked) {
      expect(await startBotTask(input({ status }), deps)).toEqual({ ok: false, reason: 'not-ready' });
    }
    expect(await startBotTask(input({ profile: { ...profile, model: null } }), deps)).toEqual({ ok: false, reason: 'not-ready' });
    expect(await startBotTask(input({ task: '  \n ' }), deps)).toEqual({ ok: false, reason: 'empty-task' });
    expect(calls).toEqual([]);
  });

  test('a second start for the same Bot while one is running is refused, and the Bot frees up afterwards', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const { deps, calls } = harness({ sendTask: async () => { await gate; } });
    const first = startBotTask(input(), deps);
    await Promise.resolve();
    expect(await startBotTask(input(), deps)).toEqual({ ok: false, reason: 'busy' });
    release();
    expect((await first).ok).toBe(true);
    expect(calls.filter((call) => call === 'create')).toHaveLength(1);
    expect((await startBotTask(input(), harness().deps)).ok).toBe(true);
  });

  test('names the step that failed, and the session when one already exists', async () => {
    expect(await startBotTask(input(), harness({ createSession: async () => null }).deps)).toEqual({ ok: false, reason: 'create-failed' });
    expect(await startBotTask(input(), harness({ createSession: async () => { throw new Error('down'); } }).deps)).toEqual({ ok: false, reason: 'create-failed' });
    expect(await startBotTask(input(), harness({ sendTask: async () => { throw new Error('refused'); } }).deps)).toEqual({ ok: false, reason: 'send-failed', sessionId: 'ses_1' });
    expect(await startBotTask(input(), harness({ readSession: async () => { throw new Error('gone'); } }).deps)).toEqual({ ok: false, reason: 'unverified', sessionId: 'ses_1' });
  });
});
