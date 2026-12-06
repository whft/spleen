import { describe, expect, test } from 'bun:test';

import { BOT_PALETTE_COUNT, BOT_CREATURES } from './profile';
import { SPRITE_PALETTES, SPRITE_SIZE, spriteRows, spriteRuns, spriteSilhouette } from './sprites';

describe('sprite bitmaps', () => {
  for (const creature of BOT_CREATURES) {
    test(`${creature} is a full 16x16 grid of known cells`, () => {
      const rows = spriteRows(creature);
      expect(rows).toHaveLength(SPRITE_SIZE);
      for (const row of rows) {
        expect(row).toHaveLength(SPRITE_SIZE);
        expect(/^[.bsaek]+$/.test(row)).toBe(true);
      }
      expect(spriteSilhouette(creature).size).toBeGreaterThan(40);
    });
  }

  test('symmetric shapes mirror exactly', () => {
    for (const creature of BOT_CREATURES.filter((name) => name !== 'newt')) {
      for (const row of spriteRows(creature)) {
        expect(row).toBe([...row].reverse().join(''));
      }
    }
  });

  test('every pair of silhouettes differs on at least a fifth of the cells they cover', () => {
    for (const [index, left] of BOT_CREATURES.entries()) {
      for (const right of BOT_CREATURES.slice(index + 1)) {
        const a = spriteSilhouette(left);
        const b = spriteSilhouette(right);
        const differing = [...a].filter((cell) => !b.has(cell)).length + [...b].filter((cell) => !a.has(cell)).length;
        const covered = new Set([...a, ...b]).size;
        expect(differing / covered).toBeGreaterThan(0.2);
      }
    }
  });
});

describe('sprite palettes', () => {
  test('there is one per palette index, and each uses three different colors', () => {
    expect(SPRITE_PALETTES).toHaveLength(BOT_PALETTE_COUNT);
    for (const palette of SPRITE_PALETTES) {
      expect(new Set([palette.body, palette.shade, palette.accent]).size).toBe(3);
    }
  });

  test('runs cover exactly the filled cells and take their colors from the chosen palette', () => {
    for (const creature of BOT_CREATURES) {
      const runs = spriteRuns(creature, 3);
      const covered = runs.reduce((sum, run) => sum + run.width, 0);
      expect(covered).toBe(spriteSilhouette(creature).size);
      const palette = SPRITE_PALETTES[3];
      expect(runs.some((run) => run.fill === palette?.body)).toBe(true);
    }
  });

  test('an out-of-range palette index wraps instead of failing', () => {
    expect(spriteRuns('beetle', BOT_PALETTE_COUNT + 1)).toEqual(spriteRuns('beetle', 1));
  });
});
