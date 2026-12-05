import { BOT_PALETTE_COUNT, type BotCreature } from './profile';

export const SPRITE_SIZE = 16;

const HALVES = {
  beetle: [
    '..s.....',
    '...s....',
    '....ssss',
    '...sbbbb',
    '...sekbb',
    '...sbbbb',
    '..ssssss',
    '.sbbbbbs',
    'sbbabbbs',
    'sbbbbbbs',
    'sbbbbabs',
    'sbbbbbbs',
    '.sbbbbbs',
    '..ssssss',
    '.s..s...',
    's..s....',
  ],
  moth: [
    '.....s..',
    '......s.',
    '.......s',
    '......bb',
    '......ek',
    '..ss..bb',
    '.sbbsbbs',
    'sbaabbbs',
    'sbaaabbs',
    'sbbbbbbs',
    '.sbbbbbs',
    '..ssbbbs',
    '....sbbs',
    '.....sbb',
    '......ss',
    '........',
  ],
  owlet: [
    '.ss.....',
    '.sbs....',
    '.sbbssss',
    '.sbbbbbb',
    'sbbeeeeb',
    'sbbekeea',
    'sbbeeeeb',
    'sbbbbbab',
    'sbbbabab',
    '.sbbbbbb',
    '.sbbabab',
    '..sbbbbb',
    '..ssssss',
    '..a.a...',
    '..a.a...',
    '........',
  ],
  crab: [
    '........',
    '.....s..',
    'a.a..e..',
    'aaa..k..',
    '.sa..s..',
    '..ssssss',
    '.sbbbbbb',
    'sbbbbbbb',
    'sbbabbab',
    '.sbbbbbb',
    '..ssssss',
    '.s.s.s..',
    's..s..s.',
    '........',
    '........',
    '........',
  ],
  jelly: [
    '.....sss',
    '...ssbbb',
    '..sbbbbb',
    '.sbbaabb',
    '.sbbbbbb',
    'sbbekbbb',
    'sbbbbbbb',
    'sbbbbbbb',
    '.sassass',
    '..b..b.b',
    '...b..b.',
    '..b..b.b',
    '...b..b.',
    '..b..b.b',
    '...b..b.',
    '........',
  ],
} satisfies Partial<Record<BotCreature, readonly string[]>>;

const NEWT: readonly string[] = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '...........ssss.',
  '..........sbbbbs',
  '.....sss.sbbekbs',
  '....sbbbssbbbbbs',
  '..sssbaabbbbabbs',
  '.sbbbbbbbbbbbbbs',
  '.sbbb..sbb..sbb.',
  '..sb....sa..sa..',
  '................',
  '................',
  '................',
];

const mirror = (rows: readonly string[]): string[] => rows.map((row) => row + [...row].reverse().join(''));

export const spriteRows = (creature: BotCreature): readonly string[] => {
  if (creature === 'newt') return NEWT;
  return mirror(HALVES[creature]);
};

type SpritePalette = { readonly body: string; readonly shade: string; readonly accent: string };

const SPRITE_EYE = '#F3F2EC';
const SPRITE_PUPIL = '#0C0E0D';

export const SPRITE_PALETTES: readonly SpritePalette[] = [
  { body: '#7BA85E', shade: '#44663A', accent: '#DBEBCE' },
  { body: '#D9824A', shade: '#8A4A28', accent: '#F3D27A' },
  { body: '#4FA3B8', shade: '#2C6475', accent: '#BDE8EF' },
  { body: '#9B6FC4', shade: '#5E3F84', accent: '#F0C6E8' },
  { body: '#D4707F', shade: '#8A3F4C', accent: '#F7D3B5' },
  { body: '#D4B26B', shade: '#8A6F36', accent: '#F3EBD2' },
  { body: '#8D97A6', shade: '#4F5866', accent: '#E4E8EE' },
  { body: '#5CC4A0', shade: '#2E7660', accent: '#E0F7EC' },
];

type SpriteRun = { x: number; y: number; width: number; fill: string };

export const spriteRuns = (creature: BotCreature, paletteIndex: number): SpriteRun[] => {
  const palette = SPRITE_PALETTES[((paletteIndex % BOT_PALETTE_COUNT) + BOT_PALETTE_COUNT) % BOT_PALETTE_COUNT] ?? SPRITE_PALETTES[0];
  const fills = new Map([
    ['b', palette?.body ?? '#7BA85E'],
    ['s', palette?.shade ?? '#44663A'],
    ['a', palette?.accent ?? '#DBEBCE'],
    ['e', SPRITE_EYE],
    ['k', SPRITE_PUPIL],
  ]);
  const runs: SpriteRun[] = [];
  spriteRows(creature).forEach((row, y) => {
    let current: SpriteRun | null = null;
    [...row].forEach((cell, x) => {
      const fill = fills.get(cell);
      if (!fill) {
        current = null;
        return;
      }
      if (current && current.fill === fill) {
        current.width += 1;
        return;
      }
      current = { x, y, width: 1, fill };
      runs.push(current);
    });
  });
  return runs;
};

export const spriteSilhouette = (creature: BotCreature): Set<string> => {
  const cells = new Set<string>();
  spriteRows(creature).forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (cell !== '.') cells.add(`${x},${y}`);
    });
  });
  return cells;
};
