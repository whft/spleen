import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { PixelBeeSprite, type BeeSpriteState } from './PixelBeeSprite';

const ALL_STATES: BeeSpriteState[] = [
  'researching',
  'coding',
  'testing',
  'reviewing',
  'messaging',
  'blocked',
  'idle',
  'complete',
];

describe('PixelBeeSprite', () => {
  test('renders accessible SVG markup for every runtime state', () => {
    for (const state of ALL_STATES) {
      const html = renderToStaticMarkup(<PixelBeeSprite state={state} size={16} />);
      expect(html.includes(`aria-label="Swarm bee (${state})"`)).toBe(true);
      expect(html.includes('viewBox="0 0 16 16"')).toBe(true);
    }
  });
});
