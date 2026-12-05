import { beforeEach, expect, test } from 'bun:test';

import { BOT_PROFILES_MAX, type BotProfile } from '@/lib/bots/profile';
import { createBotsStore } from './useBotsStore';

const writes: BotProfile[][] = [];
let nextResult = true;
const useBotsStore = createBotsStore(async (profiles) => {
  writes.push(profiles);
  return nextResult;
});

const draft = (id: string, overrides: Partial<BotProfile> = {}): BotProfile => ({
  id,
  name: 'Scout',
  sprite: { creature: 'moth', palette: 1 },
  instructions: '',
  model: null,
  revision: 1,
  updatedAt: 1,
  ...overrides,
});

beforeEach(() => {
  writes.length = 0;
  nextResult = true;
  useBotsStore.setState({ profiles: [], loaded: false });
});

test('starts unloaded, so "nothing saved yet" is not the same as "no Bots"', () => {
  expect(useBotsStore.getState().loaded).toBe(false);
  useBotsStore.getState().applyFromServer([]);
  expect(useBotsStore.getState().loaded).toBe(true);
});

test('saving a new Bot appends it at revision 1 and writes the whole list', async () => {
  expect(await useBotsStore.getState().save(draft('bot-a', { name: '  Scout  ' }))).toBe(true);
  const [saved] = useBotsStore.getState().profiles;
  expect(saved).toMatchObject({ id: 'bot-a', name: 'Scout', revision: 1 });
  expect(writes).toHaveLength(1);
});

test('editing bumps the revision, and saving unchanged content writes nothing', async () => {
  await useBotsStore.getState().save(draft('bot-a'));
  writes.length = 0;
  expect(await useBotsStore.getState().save(draft('bot-a'))).toBe(true);
  expect(writes).toHaveLength(0);
  expect(await useBotsStore.getState().save(draft('bot-a', { instructions: 'Read first.' }))).toBe(true);
  expect(useBotsStore.getState().profiles[0]?.revision).toBe(2);
  expect(writes).toHaveLength(1);
});

test('refuses an invalid name, and a 25th Bot', async () => {
  expect(await useBotsStore.getState().save(draft('bot-a', { name: '   ' }))).toBe(false);
  useBotsStore.setState({ profiles: Array.from({ length: BOT_PROFILES_MAX }, (_, index) => draft(`bot-${index}`)), loaded: true });
  expect(await useBotsStore.getState().save(draft('bot-extra'))).toBe(false);
  expect(writes).toHaveLength(0);
});

test('a failed write puts the previous list back', async () => {
  useBotsStore.setState({ profiles: [draft('bot-a')], loaded: true });
  nextResult = false;
  expect(await useBotsStore.getState().save(draft('bot-a', { instructions: 'changed' }))).toBe(false);
  expect(useBotsStore.getState().profiles[0]?.instructions).toBe('');
  expect(await useBotsStore.getState().remove('bot-a')).toBe(false);
  expect(useBotsStore.getState().profiles).toHaveLength(1);
});

test('removing a Bot writes the list without it', async () => {
  useBotsStore.setState({ profiles: [draft('bot-a'), draft('bot-b')], loaded: true });
  expect(await useBotsStore.getState().remove('bot-a')).toBe(true);
  expect(useBotsStore.getState().profiles.map((profile) => profile.id)).toEqual(['bot-b']);
  expect(writes[0]?.map((profile) => profile.id)).toEqual(['bot-b']);
});
