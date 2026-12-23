import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

/**
 * Decodes 24-bit uncompressed Windows BMP (matching helpers.cpp::getBMPData)
 * into raw top-down RGB pixel buffer for Sharp WebP encoding.
 */
function decodeBmp24(filePath) {
  const buf = fs.readFileSync(filePath);
  const dataOffset = buf.readUInt32LE(10);
  const width = buf.readInt32LE(18);
  const rawHeight = buf.readInt32LE(22);
  const bpp = buf.readUInt16LE(28);

  if (bpp !== 24) {
    throw new Error(`Unsupported BMP bit depth (${bpp}) in ${filePath}`);
  }

  const height = Math.abs(rawHeight);
  const topDown = rawHeight < 0;
  const rowPadded = (width * 3 + 3) & ~3;
  const rgb = Buffer.alloc(width * height * 3);

  for (let y = 0; y < height; y += 1) {
    const srcRowOffset = dataOffset + y * rowPadded;
    const dstY = topDown ? y : height - 1 - y;
    const dstRowOffset = dstY * width * 3;

    for (let x = 0; x < width; x += 1) {
      const s = srcRowOffset + x * 3;
      const d = dstRowOffset + x * 3;
      rgb[d] = buf[s + 2];     // R
      rgb[d + 1] = buf[s + 1]; // G
      rgb[d + 2] = buf[s];     // B
    }
  }

  return { width, height, rgb };
}

const outDir = path.resolve('public/assets/textures');
fs.mkdirSync(outDir, { recursive: true });

const targets = [
  { src: 'textures/billboard.bmp', dst: path.join(outDir, 'billboard.webp'), quality: 90 },
  { src: 'textures/smallgrass.bmp', dst: path.join(outDir, 'smallgrass.webp'), quality: 88 },
];

for (const item of targets) {
  const { width, height, rgb } = decodeBmp24(path.resolve(item.src));
  await sharp(rgb, { raw: { width, height, channels: 3 } })
    .webp({ quality: item.quality })
    .toFile(item.dst);

  const srcSize = fs.statSync(item.src).size;
  const dstSize = fs.statSync(item.dst).size;
  console.log(
    `${item.src} (${width}x${height}, ${(srcSize / 1024).toFixed(1)} KB) -> ${path.relative(process.cwd(), item.dst)} (${(dstSize / 1024).toFixed(1)} KB)`,
  );
}
