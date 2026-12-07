import { describe, expect, test } from 'bun:test';
import { runV3WorkspaceMigration } from './v3WorkspaceMigration';

function createMemoryStorage(initial: Record<string, string>): Storage {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('v3WorkspaceMigration', () => {
  test('migrates legacy Spleen / Spleen Classic / Obsidian theme IDs while preserving all user data', () => {
    const storage = createMemoryStorage({
      'spleen.theme.v2:local': JSON.stringify({
        themeMode: 'dark',
        lightThemeId: 'frame-light',
        darkThemeId: 'spleen-dark',
      }),
      'spleen.theme.v2:remote': JSON.stringify({
        themeMode: 'system',
        lightThemeId: 'obsidian-light',
        darkThemeId: 'obsidian-dark',
      }),
      'spleen.theme.v2:custom': JSON.stringify({
        themeMode: 'dark',
        lightThemeId: 'catppuccin-light',
        darkThemeId: 'catppuccin-dark',
      }),
      selectedThemeId: 'frame-dark',
      'oc.sessions.activeSessionByProject': JSON.stringify({ p1: 'sess-42' }),
      'spleen.projects': JSON.stringify([{ id: 'p1', path: 'C:/repo' }]),
      'spleen.memories.v2': JSON.stringify([{ id: 'm1', content: 'Keep tests green' }]),
      'spleen.bots.config': JSON.stringify({ bot1: { enabled: true } }),
    });

    const report = runV3WorkspaceMigration(storage);

    expect(report.alreadyCompleted).toBe(false);
    expect(report.migratedThemeKeys).toBe(3);
    expect(JSON.parse(storage.getItem('spleen.theme.v2:local')!)).toEqual({
      themeMode: 'dark',
      lightThemeId: 'spleen-carbon-light',
      darkThemeId: 'spleen-carbon-dark',
    });
    expect(JSON.parse(storage.getItem('spleen.theme.v2:remote')!)).toEqual({
      themeMode: 'system',
      lightThemeId: 'spleen-carbon-light',
      darkThemeId: 'spleen-carbon-dark',
    });
    expect(JSON.parse(storage.getItem('spleen.theme.v2:custom')!)).toEqual({
      themeMode: 'dark',
      lightThemeId: 'catppuccin-light',
      darkThemeId: 'catppuccin-dark',
    });
    expect(storage.getItem('selectedThemeId')).toBe('spleen-carbon-dark');
    expect(storage.getItem('oc.sessions.activeSessionByProject')).toBe(JSON.stringify({ p1: 'sess-42' }));
    expect(storage.getItem('spleen.projects')).toBe(JSON.stringify([{ id: 'p1', path: 'C:/repo' }]));
    expect(storage.getItem('spleen.memories.v2')).toBe(JSON.stringify([{ id: 'm1', content: 'Keep tests green' }]));
    expect(storage.getItem('spleen.bots.config')).toBe(JSON.stringify({ bot1: { enabled: true } }));

    const second = runV3WorkspaceMigration(storage);
    expect(second.alreadyCompleted).toBe(true);
    expect(second.migratedThemeKeys).toBe(0);
  });
});
