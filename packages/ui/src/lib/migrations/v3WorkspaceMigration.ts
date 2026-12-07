import { z } from 'zod';

const MIGRATION_KEY = 'spleen.migration.v3.completed';
const THEME_PREFIX = 'spleen.theme.v2:';

const LEGACY_THEME_MAP = new Map<string, string>([
  ['frame-dark', 'spleen-carbon-dark'],
  ['spleen-dark', 'spleen-carbon-dark'],
  ['obsidian-dark', 'spleen-carbon-dark'],
  ['frame-light', 'spleen-carbon-light'],
  ['spleen-light', 'spleen-carbon-light'],
  ['obsidian-light', 'spleen-carbon-light'],
]);

const themePrefsSchema = z
  .object({
    lightThemeId: z.string().optional(),
    darkThemeId: z.string().optional(),
  })
  .passthrough();

export interface V3MigrationReport {
  alreadyCompleted: boolean;
  migratedThemeKeys: number;
  preservedKeysCount: number;
  ranAt: number;
}

const mapThemeId = (value: string | null | undefined): string | undefined => {
  if (!value) return undefined;
  return LEGACY_THEME_MAP.get(value.trim());
};

export function runV3WorkspaceMigration(storage?: Storage): V3MigrationReport {
  const target = storage ?? globalThis.localStorage;
  if (!target) {
    return { alreadyCompleted: false, migratedThemeKeys: 0, preservedKeysCount: 0, ranAt: Date.now() };
  }

  if (target.getItem(MIGRATION_KEY)) {
    return {
      alreadyCompleted: true,
      migratedThemeKeys: 0,
      preservedKeysCount: target.length,
      ranAt: Date.now(),
    };
  }

  let migratedThemeKeys = 0;
  const keys: string[] = [];
  for (let i = 0; i < target.length; i += 1) {
    const k = target.key(i);
    if (k) keys.push(k);
  }

  for (const key of keys) {
    if (key === 'selectedThemeId') {
      const next = mapThemeId(target.getItem(key));
      if (next) {
        target.setItem(key, next);
        migratedThemeKeys += 1;
      }
      continue;
    }

    if (key.startsWith(THEME_PREFIX)) {
      const raw = target.getItem(key);
      if (!raw) continue;
      try {
        const parsedResult = themePrefsSchema.safeParse(JSON.parse(raw));
        if (!parsedResult.success) continue;
        const parsed = { ...parsedResult.data };
        let changed = false;
        const mappedLight = mapThemeId(parsed.lightThemeId);
        if (mappedLight) {
          parsed.lightThemeId = mappedLight;
          changed = true;
        }
        const mappedDark = mapThemeId(parsed.darkThemeId);
        if (mappedDark) {
          parsed.darkThemeId = mappedDark;
          changed = true;
        }
        if (changed) {
          target.setItem(key, JSON.stringify(parsed));
          migratedThemeKeys += 1;
        }
      } catch {
        return {
          alreadyCompleted: false,
          migratedThemeKeys,
          preservedKeysCount: target.length,
          ranAt: Date.now(),
        };
      }
    }
  }

  const ranAt = Date.now();
  target.setItem(MIGRATION_KEY, JSON.stringify({ version: 3, ranAt, migratedThemeKeys }));

  return {
    alreadyCompleted: false,
    migratedThemeKeys,
    preservedKeysCount: target.length - 1,
    ranAt,
  };
}
