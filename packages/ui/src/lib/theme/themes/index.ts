import type { Theme } from '@/types/theme';
import { presetThemes } from './presets';
import { withPrColors } from './prColors';
import { requireTheme } from '../definition';
import flexokiLightRaw from './flexoki-light.json';
import flexokiDarkRaw from './flexoki-dark.json';
import spleenCarbonLightRaw from './spleen-carbon-light.json';
import spleenCarbonDarkRaw from './spleen-carbon-dark.json';

const flexokiLightTheme = withPrColors(requireTheme(flexokiLightRaw));
const flexokiDarkTheme = withPrColors(requireTheme(flexokiDarkRaw));
const spleenCarbonLightTheme = withPrColors(requireTheme(spleenCarbonLightRaw));
const spleenCarbonDarkTheme = withPrColors(requireTheme(spleenCarbonDarkRaw));

export const DEFAULT_LIGHT_THEME_ID = 'spleen-carbon-light' as const;
export const DEFAULT_DARK_THEME_ID = 'spleen-carbon-dark' as const;

const BUILT_IN_IDS = new Set([
  'spleen-carbon-light',
  'spleen-carbon-dark',
]);

export const themes: Theme[] = [
  spleenCarbonLightTheme,
  spleenCarbonDarkTheme,
  flexokiLightTheme,
  flexokiDarkTheme,
  ...presetThemes.filter((theme) => !BUILT_IN_IDS.has(theme.metadata.id)),
];

export function getThemeById(id: string): Theme | undefined {
  const resolvedId =
    id === 'frame-dark' || id === 'spleen-dark' || id === 'obsidian-dark' ? 'spleen-carbon-dark' :
    id === 'frame-light' || id === 'spleen-light' || id === 'obsidian-light' ? 'spleen-carbon-light' :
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
