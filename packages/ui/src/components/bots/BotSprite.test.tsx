import { describe, expect, test } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { BOT_CREATURES } from '@/lib/bots/profile';
import { BotSprite } from './BotSprite';

describe('BotSprite', () => {
  // index.css sets `fill: none !important` on every rect and circle inside a button and forces path
  // fills to currentColor, so the sprite picker rendered blank tiles until runs became polygons.
  for (const creature of BOT_CREATURES) {
    test(`${creature} draws only shapes the button stylesheet leaves alone`, () => {
      const markup = renderToStaticMarkup(<BotSprite sprite={{ creature, palette: 0 }} label="" />);
      expect(markup).toContain('<polygon');
      expect(/<(rect|circle|path)\b/.test(markup)).toBe(false);
    });
  }

  test('names itself only when given a label', () => {
    const named = renderToStaticMarkup(<BotSprite sprite={{ creature: 'beetle', palette: 1 }} label="Scout" />);
    const decorative = renderToStaticMarkup(<BotSprite sprite={{ creature: 'beetle', palette: 1 }} label="" />);
    expect(named).toContain('aria-label="Scout"');
    expect(decorative).toContain('aria-hidden="true"');
  });
});
