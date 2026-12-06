import type { Theme } from '@/types/theme';
import { presetThemes } from './presets';
import { withPrColors } from './prColors';
import { requireTheme } from '../definition';
import flexokiLightRaw from './flexoki-light.json';
import flexokiDarkRaw from './flexoki-dark.json';
import spleenLightRaw from './spleen-light.json';
import spleenDarkRaw from './spleen-dark.json';
import frameLightRaw from './frame-light.json';
import frameDarkRaw from './frame-dark.json';
import obsidianLightRaw from './obsidian-light.json';
import obsidianDarkRaw from './obsidian-dark.json';

const flexokiLightTheme = withPrColors(requireTheme(flexokiLightRaw));
const flexokiDarkTheme = withPrColors(requireTheme(flexokiDarkRaw));
const spleenLightTheme = withPrColors(requireTheme(spleenLightRaw));
const spleenDarkTheme = withPrColors(requireTheme(spleenDarkRaw));
const frameLightTheme = withPrColors(requireTheme(frameLightRaw));
const frameDarkTheme = withPrColors(requireTheme(frameDarkRaw));
const obsidianLightTheme = withPrColors(requireTheme(obsidianLightRaw));
const obsidianDarkTheme = withPrColors(requireTheme(obsidianDarkRaw));

export const DEFAULT_LIGHT_THEME_ID = 'obsidian-light' as const;
export const DEFAULT_DARK_THEME_ID = 'obsidian-dark' as const;

const BUILT_IN_IDS = new Set([
  'obsidian-light',
  'obsidian-dark',
  'frame-light',
  'frame-dark',
  'spleen-light',
  'spleen-dark',
]);

export const themes: Theme[] = [
  obsidianLightTheme,
  obsidianDarkTheme,
  frameLightTheme,
  frameDarkTheme,
  spleenLightTheme,
  spleenDarkTheme,
  flexokiLightTheme,
  flexokiDarkTheme,
  ...presetThemes.filter((theme) => !BUILT_IN_IDS.has(theme.metadata.id)),
];

export function getThemeById(id: string): Theme | undefined {
  const resolvedId =
    id === 'app-light' ? 'flexoki-light' :
    id === 'app-dark' ? 'flexoki-dark' :
    id;

  return themes.find(theme => theme.metadata.id === resolvedId);
}

export function getDefaultTheme(prefersDark: boolean): Theme {
  const variant: Theme['metadata']['variant'] = prefersDark ? 'dark' : 'light';

  const defaultId = prefersDark ? DEFAULT_DARK_THEME_ID : DEFAULT_LIGHT_THEME_ID;
  const defaultTheme = getThemeById(defaultId);
  if (defaultTheme && defaultTheme.metadata.variant === variant) {
    return defaultTheme;
  }

  return themes.find((theme) => theme.metadata.variant === variant) ?? themes[0] ?? flexokiLightTheme;
}
