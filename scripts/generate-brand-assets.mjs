import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

export const BRAND_SIZES = [16, 24, 32, 128, 256];

export function packPngsToIco(entries) {
  const count = entries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, buffer } of entries) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += buffer.length;
    dirEntries.push(entry);
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.buffer)]);
}

export async function generateBrandAssets({ svgPath, outDir }) {
  const svgBuffer = fs.readFileSync(svgPath);
  fs.mkdirSync(outDir, { recursive: true });

  const pngEntries = [];
  const writtenFiles = [];

  for (const size of BRAND_SIZES) {
    const buffer = await sharp(svgBuffer, { density: 384 })
      .resize(size, size, { fit: 'contain' })
      .png()
      .toBuffer();
    const outFile = path.join(outDir, `spleen-mark-${size}.png`);
    fs.writeFileSync(outFile, buffer);
    writtenFiles.push(outFile);
    if (size === 16 || size === 24 || size === 32 || size === 256) {
      pngEntries.push({ size, buffer });
    }
  }

  const icoBuffer = packPngsToIco(pngEntries);
  const icoPath = path.join(outDir, 'spleen-mark.ico');
  fs.writeFileSync(icoPath, icoBuffer);
  writtenFiles.push(icoPath);

  return { writtenFiles, icoPath, sizes: [...BRAND_SIZES] };
}

if (import.meta.main) {
  const root = process.cwd();
  const svgPath = path.join(root, 'packages', 'ui', 'src', 'assets', 'brand', 'spleen-mark.svg');
  const outDir = path.join(root, 'packages', 'ui', 'src', 'assets', 'brand', 'generated');
  const result = await generateBrandAssets({ svgPath, outDir });
  console.log(`Generated ${result.writtenFiles.length} brand assets in ${outDir}`);
}
