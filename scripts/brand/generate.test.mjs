import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { relative } from 'node:path';

import { iconSpriteData } from '../../packages/ui/src/components/icon/sprite.ts';
import { textOutputs } from './generate.mjs';
import {
  SPLEEN_INTELLIGENCE_PATH,
  SPLEEN_MARK_VIEWBOX,
  SPLEEN_PRIMARY_FALL_PATH,
  SPLEEN_PRIMARY_RISE_PATH,
  SPLEEN_TILE,
  appIconSvg,
  intelligenceSvg,
  markIconSvg,
  sourceSvg,
  traySvg,
} from './geometry.mjs';
import { encodeIco, svgToPng } from './raster.mjs';
import sharp from 'sharp';

test('every generated text file matches scripts/brand', () => {
  const stale = [...textOutputs()]
    .filter(([path, text]) => !existsSync(path) || readFileSync(path, 'utf8') !== text)
    .map(([path]) => relative(process.cwd(), path));
  expect(stale).toEqual([]);
});

test('the generated marks preserve exact primary and intelligence geometry', () => {
  const primary = sourceSvg('spleen-primary.svg');
  const intelligence = sourceSvg('spleen-intelligence.svg');
  expect(primary).toContain(`d="${SPLEEN_PRIMARY_RISE_PATH}"`);
  expect(primary).toContain(`d="${SPLEEN_PRIMARY_FALL_PATH}"`);
  expect(intelligence).toContain(`d="${SPLEEN_INTELLIGENCE_PATH}"`);
});

test('the app icon keeps the Spleen tile and spectral primary mark', () => {
  const svg = appIconSvg({ size: 512 });
  expect(svg).toContain(`fill="${SPLEEN_TILE.fill}"`);
  expect(svg).toContain(`rx="${SPLEEN_TILE.rx}"`);
  expect(svg).toContain('#45C8AE');
  expect(svg).toContain('#D49AE5');
});

test('the intelligence SVG preserves spectral linear and radial gradients', () => {
  const svg = intelligenceSvg({ size: 256, spectral: true });
  expect(svg).toContain(SPLEEN_INTELLIGENCE_PATH);
  expect(svg).toContain('#E8A2C9');
  expect(svg).toContain('#51D2B3');
});

test('the tray glyph is transparent and monochrome with no tile', () => {
  const svg = traySvg({ size: 32, color: '#E8E8EB' });
  expect(svg).not.toContain('<rect');
  expect(svg).not.toContain('linearGradient');
  expect(svg).toContain('fill="#E8E8EB"');
});

test('the cropped UI mark uses the 128x128 viewBox', () => {
  expect(markIconSvg({ size: 24 })).toContain(`viewBox="${SPLEEN_MARK_VIEWBOX}"`);
});

test('the UI sprite brand glyphs follow the exact primary and intelligence paths', () => {
  expect(iconSpriteData.spleen).toContain(SPLEEN_PRIMARY_RISE_PATH);
  expect(iconSpriteData.spleen).toContain(SPLEEN_PRIMARY_FALL_PATH);
  expect(iconSpriteData['spleen-ai']).toContain(SPLEEN_INTELLIGENCE_PATH);
});

test('the rendered app icon renders the dark tile and spectral primary mark', async () => {
  const size = 256;
  const png = await svgToPng(appIconSvg({ size }), size);
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  const at = (x, y) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
  const rgb = (hex) => [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));

  expect(at(128, 12)).toEqual(rgb(SPLEEN_TILE.fill));
  const center = at(110, 96);
  expect(center[0] + center[1] + center[2]).toBeGreaterThan(200);
});

test('the complete mark fits in the PWA maskable safe circle', async () => {
  for (const size of [192, 512]) {
    const icon = new URL(`../../packages/web/public/pwa-maskable-${size}.png`, import.meta.url);
    const pixels = await sharp(readFileSync(icon)).ensureAlpha().raw().toBuffer();
    let painted = 0;
    let clipped = 0;
    for (let offset = 0; offset < pixels.length; offset += 4) {
      if (pixels[offset] < 24 && pixels[offset + 1] < 24 && pixels[offset + 2] < 24) continue;
      painted++;
      const pixel = offset / 4;
      if (Math.hypot(pixel % size + 0.5 - size / 2, Math.floor(pixel / size) + 0.5 - size / 2) > size * 0.4) clipped++;
    }
    expect(painted).toBeGreaterThan(size * size * 0.04);
    expect(clipped).toBe(0);
  }
});

test('an .ico directory points at each PNG with its size', () => {
  const pngs = [{ size: 16, png: Buffer.from('a') }, { size: 256, png: Buffer.from('bcd') }];
  const ico = encodeIco(pngs);
  expect(ico.readUInt16LE(2)).toBe(1);
  expect(ico.readUInt16LE(4)).toBe(2);
  expect(ico.readUInt8(6)).toBe(16);
  expect(ico.readUInt8(6 + 16)).toBe(0);
  const offset = ico.readUInt32LE(6 + 16 + 12);
  expect(ico.subarray(offset, offset + 3).toString()).toBe('bcd');
});
