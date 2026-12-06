import { describe, expect, test } from 'bun:test';

import { botsI18n } from './bots.i18n';

const locales = ['en', 'de', 'fr', 'nl', 'es', 'ja', 'pt-BR', 'uk', 'ko', 'pl', 'zh-CN', 'zh-TW', 'tr', 'ar', 'he'] as const;
// Product words, the sample name, and words that several languages really spell like English.
// German keeps "Reasoning" across the app, as `chat.modelControls.capability.reasoning` does.
const SAME_AS_ENGLISH = new Set([
  'settings.page.bots.title',
  'bots.identity.namePlaceholder',
  'bots.identity.name',
  'bots.identity.sprite',
  'bots.identity.palette',
  'bots.palette.option',
  'bots.personality.label',
  'bots.model.title',
  'bots.model.label',
  'bots.model.reasoning',
  'bots.task.project',
  'bots.receipt.bot',
  'bots.receipt.project',
  'bots.receipt.model',
  'bots.receipt.session',
]);

describe('Bot Studio translations', () => {
  test('every locale has every key with its placeholders, and no English left in', () => {
    const english = Object.entries(botsI18n.en);
    for (const locale of locales) {
      const dictionary = new Map<string, string>(Object.entries(botsI18n[locale]));
      expect([...dictionary.keys()].sort()).toEqual(english.map(([key]) => key).sort());
      for (const [key, englishText] of english) {
        const text = dictionary.get(key) ?? '';
        expect(text.trim()).toBeTruthy();
        if (locale !== 'en' && !SAME_AS_ENGLISH.has(key)) {
          expect(`${locale} ${key}: ${text}`).not.toBe(`${locale} ${key}: ${englishText}`);
        }
        for (const placeholder of englishText.match(/\{(?:name|number|count|max|model|variant|revision|fields)\}/g) ?? []) {
          expect(`${locale} ${key}: ${text}`).toContain(placeholder);
        }
      }
    }
  });
});
