import { useSeasonalEvent } from '@/lib/seasonal/useSeasonalEvent';

const TILE = 96;
const MOUND = 'M0 5 Q12 1 24 4 T48 3 T72 4 T96 5 V7';
const DRIPS: ReadonlyArray<readonly [number, number]> = [[8, 2.5], [20, 4.5], [41, 7], [62, 3], [84, 5.5]];

const TILE_URL = (() => {
  const drips = DRIPS.map(([x, length]) => `<rect x="${x - 1.2}" y="4" width="2.4" height="${length + 3}" rx="1.2"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="12"><g fill="white" fill-opacity="0.88"><path d="${MOUND} Z"/>${drips}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
})();

export function ComposerSeasonEdge({ radius }: { radius: string }) {
  if (useSeasonalEvent()?.composerEdge !== 'snowcap') return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 -top-[3px] h-3 overflow-hidden drop-shadow-xs"
      style={{
        borderStartStartRadius: radius,
        borderStartEndRadius: radius,
        backgroundImage: TILE_URL,
        backgroundRepeat: 'repeat-x',
        backgroundSize: `${TILE}px 12px`,
      }}
    />
  );
}
