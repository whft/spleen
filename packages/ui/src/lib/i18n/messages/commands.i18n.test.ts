import { describe, expect, test } from 'bun:test';

import { commandsI18n } from './commands.i18n';

const locales = ['en', 'de', 'fr', 'nl', 'es', 'ja', 'pt-BR', 'uk', 'ko', 'pl', 'zh-CN', 'zh-TW', 'tr', 'ar', 'he'] as const;

describe('command registry translations', () => {
  test('provides every key in every supported locale, translated, with the same placeholders', () => {
    const english: Record<string, string> = commandsI18n.en;
    const keys = Object.keys(english);
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join();
    for (const locale of locales) {
      const translated: Record<string, string> = commandsI18n[locale];
      expect(Object.keys(translated)).toEqual(keys);
      for (const key of keys) {
        expect(translated[key]).toBeTruthy();
        expect(placeholders(translated[key]!)).toBe(placeholders(english[key]!));
        if (locale !== 'en') expect(translated[key]).not.toBe(english[key]);
      }
    }
  });
});
