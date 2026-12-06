import { describe, expect, test } from 'bun:test';

import type { Session } from '@/lib/opencode/model';
import type { BotProfile } from './profile';
import { botInstructionsBlock, botTaskMetadata, buildBotTaskReceipt } from './task';

const profile: BotProfile = {
  id: 'bot-a',
  name: 'Scout',
  sprite: { creature: 'newt', palette: 2 },
  instructions: '  Read first.  ',
  model: { providerID: 'opencode', modelID: 'big-pickle', variant: 'high' },
  revision: 3,
  updatedAt: 1,
};

const session = (overrides: Partial<Session> = {}): Session => ({
  id: 'ses_1',
  projectID: 'p',
  directory: 'C:\\work\\repo',
  title: 'Scout',
  cost: 0,
  tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
  time: { created: 1, updated: 1 },
  metadata: botTaskMetadata(profile),
  model: { providerID: 'opencode', id: 'big-pickle', variant: 'high' },
  ...overrides,
});

const receipt = (overrides: Partial<Session> = {}, projectPath = 'C:/work/repo/') => buildBotTaskReceipt({
  profile,
  session: session(overrides),
  projectPath,
  environment: 'local',
});

describe('botInstructionsBlock', () => {
  test('labels the instructions with the Bot and revision, and sends nothing when there are none', () => {
    const block = botInstructionsBlock(profile) ?? '';
    expect(block).toContain('"Scout" (revision 3)');
    expect(block.endsWith('Read first.')).toBe(true);
    expect(botInstructionsBlock({ ...profile, instructions: '   ' })).toBeNull();
  });
});

describe('buildBotTaskReceipt', () => {
  test('reports no differences when the server session carries the Bot, project and model that were asked for', () => {
    const result = receipt();
    expect(result.differs).toEqual([]);
    expect(result.bot).toEqual({ id: 'bot-a', revision: 3 });
    expect(result.model).toEqual({ providerID: 'opencode', modelID: 'big-pickle', variant: 'high' });
    expect(result.project).toBe('C:\\work\\repo');
  });

  test('flags a model, reasoning level, project or revision the server did not keep', () => {
    expect(receipt({ model: { providerID: 'opencode', id: 'other' } }).differs).toEqual(['model']);
    expect(receipt({ model: { providerID: 'opencode', id: 'big-pickle' } }).differs).toEqual(['model']);
    expect(receipt({ model: undefined }).differs).toEqual(['model']);
    expect(receipt({ directory: 'C:\\work\\elsewhere' }).differs).toEqual(['project']);
    expect(receipt({ metadata: { botId: 'bot-a', botRevision: 2 } }).differs).toEqual(['bot']);
    expect(receipt({ metadata: undefined }).differs).toEqual(['bot']);
  });

  test('treats the server default reasoning level and no chosen level as the same', () => {
    const unset = { ...profile, model: { providerID: 'opencode', modelID: 'big-pickle', variant: null } };
    const check = (variant: string | undefined) => buildBotTaskReceipt({
      profile: unset,
      session: session({ model: { providerID: 'opencode', id: 'big-pickle', variant } }),
      projectPath: 'C:/work/repo',
      environment: 'local',
    }).differs;
    expect(check('default')).toEqual([]);
    expect(check(undefined)).toEqual([]);
    expect(check('high')).toEqual(['model']);
  });

  test('compares project folders across slash style and drive-letter case, not across folders', () => {
    expect(receipt({ directory: 'c:/Work/Repo' }, 'C:\\work\\repo\\').differs).toEqual([]);
    expect(receipt({ directory: '/srv/Repo' }, '/srv/repo').differs).toEqual(['project']);
  });
});
