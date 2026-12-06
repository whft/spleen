import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { BRAND_SIZES, generateBrandAssets } from './generate-brand-assets.mjs';

describe('Abstract Spleen brand mark pipeline', () => {
  let tempDir = null;

  afterEach(() => {
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it('generates crisp PNGs at 16/24/32/128/256 px and a valid multi-res Windows ICO', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spleen-brand-mark-'));
    const svgPath = path.join(process.cwd(), 'packages', 'ui', 'src', 'assets', 'brand', 'spleen-mark.svg');

    const result = await generateBrandAssets({ svgPath, outDir: tempDir });
    expect(result.sizes).toEqual(BRAND_SIZES);

    for (const size of BRAND_SIZES) {
      const pngPath = path.join(tempDir, `spleen-mark-${size}.png`);
      expect(fs.existsSync(pngPath)).toBe(true);
      const meta = await sharp(pngPath).metadata();
      expect(meta.width).toBe(size);
      expect(meta.height).toBe(size);
      expect(meta.channels).toBe(4);
    }

    const ico = fs.readFileSync(result.icoPath);
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBe(4);
  });
});
