import { describe, expect, test } from 'bun:test';

import {
  BOT_INSTRUCTIONS_MAX,
  BOT_PROFILES_MAX,
  botProfileContentEquals,
  newBotDraft,
  parseBotProfiles,
  validateBotProfile,
} from './profile';
import { parseSettingsDocument } from '@/lib/settings/registry';

const bot = {
  id: 'bot-a',
  name: 'Scout',
  sprite: { creature: 'moth', palette: 2 },
  instructions: 'Read first.',
  model: { providerID: 'anthropic', modelID: 'claude', variant: 'high' },
  revision: 1,
  updatedAt: 10,
};

describe('parseBotProfiles', () => {
  test('a settings document whose Bot list is not a list leaves the Bots untouched instead of reading as none', () => {
    for (const botProfiles of [undefined, {}, 'bots', 7]) {
      expect(parseSettingsDocument({ botProfiles })?.botProfiles).toBeUndefined();
    }
    expect(parseSettingsDocument({ botProfiles: [] })?.botProfiles).toEqual([]);
  });

  test('drops one malformed profile without losing the others', () => {
    const parsed = parseBotProfiles([
      bot,
      { ...bot, id: 'bad id' },
      { ...bot, id: 'bot-b', name: '   ' },
      { ...bot, id: 'bot-c', sprite: { creature: 'dragon', palette: 0 } },
      { ...bot, id: 'bot-d', sprite: { creature: 'newt', palette: 8 } },
      { ...bot, id: 'bot-e', instructions: 'x'.repeat(BOT_INSTRUCTIONS_MAX + 1) },
      { ...bot, id: 'bot-f', revision: 0 },
      null,
      { ...bot, id: 'bot-g', name: 'Reviewer' },
    ]);
    expect(parsed?.map((profile) => profile.id)).toEqual(['bot-a', 'bot-g']);
  });

  test('keeps the first of two profiles that share an id', () => {
    const parsed = parseBotProfiles([bot, { ...bot, name: 'Imposter' }]);
    expect(parsed).toHaveLength(1);
    expect(parsed?.[0]?.name).toBe('Scout');
  });

  test('caps the list', () => {
    const many = Array.from({ length: BOT_PROFILES_MAX + 6 }, (_, index) => ({ ...bot, id: `bot-${index}` }));
    expect(parseBotProfiles(many)).toHaveLength(BOT_PROFILES_MAX);
  });

  test('trims the name and keeps instructions exactly as written', () => {
    const parsed = parseBotProfiles([{ ...bot, name: '  Scout  ', instructions: '  keep\n  spacing  ' }]);
    expect(parsed?.[0]?.name).toBe('Scout');
    expect(parsed?.[0]?.instructions).toBe('  keep\n  spacing  ');
  });

  test('turns an unreadable model into "not chosen" and never into another model', () => {
    const parsed = parseBotProfiles([
      { ...bot, id: 'bot-a', model: { providerID: '', modelID: 'claude', variant: null } },
      { ...bot, id: 'bot-b', model: 'anthropic/claude' },
      { ...bot, id: 'bot-c', model: undefined },
      { ...bot, id: 'bot-d', model: { providerID: 'openai', modelID: 'gpt' } },
    ]);
    expect(parsed?.map((profile) => profile.model)).toEqual([
      null,
      null,
      null,
      { providerID: 'openai', modelID: 'gpt', variant: null },
    ]);
  });
});

describe('validateBotProfile', () => {
  test('flags an empty or oversized name and oversized instructions', () => {
    expect(validateBotProfile({ name: '  ', instructions: '' })).toBe('name-empty');
    expect(validateBotProfile({ name: 'n'.repeat(41), instructions: '' })).toBe('name-too-long');
    expect(validateBotProfile({ name: 'Scout', instructions: 'x'.repeat(BOT_INSTRUCTIONS_MAX + 1) })).toBe('instructions-too-long');
    expect(validateBotProfile({ name: 'Scout', instructions: 'ok' })).toBeNull();
  });
});

describe('botProfileContentEquals', () => {
  test('ignores revision and timestamps but sees every field a Bot runs with', () => {
    const base = parseBotProfiles([bot])[0];
    if (!base) throw new Error('fixture did not parse');
    expect(botProfileContentEquals(base, { ...base, revision: 9, updatedAt: 99 })).toBe(true);
    expect(botProfileContentEquals(base, { ...base, name: 'Other' })).toBe(false);
    expect(botProfileContentEquals(base, { ...base, instructions: 'Different.' })).toBe(false);
    expect(botProfileContentEquals(base, { ...base, sprite: { ...base.sprite, palette: 3 } })).toBe(false);
    expect(botProfileContentEquals(base, { ...base, model: base.model && { ...base.model, variant: 'low' } })).toBe(false);
    expect(botProfileContentEquals(base, { ...base, model: null })).toBe(false);
  });
});

describe('newBotDraft', () => {
  test('starts with no model, so a new Bot never inherits one silently', () => {
    const draft = newBotDraft('bot-new', 5, 7);
    expect(draft.model).toBeNull();
    expect(draft.revision).toBe(1);
    expect(parseBotProfiles([{ ...draft, name: 'Named' }])).toHaveLength(1);
  });
});
