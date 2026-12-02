/**
 * Renders the BARS UP logo mark (src/brand/logo.svg) into PNG icons with sharp.
 * Outputs to public/icons/ plus public/favicon.svg.
 */
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'public/icons');
mkdirSync(out, { recursive: true });

const logo = readFileSync(resolve(root, 'src/brand/logo.svg'));
const maskable = readFileSync(resolve(root, 'src/brand/logo-maskable.svg'));

const targets: Array<{ file: string; size: number; svg: Buffer }> = [
  { file: 'favicon-16.png', size: 16, svg: logo },
  { file: 'favicon-32.png', size: 32, svg: logo },
  { file: 'apple-touch-icon-180.png', size: 180, svg: maskable },
  { file: 'icon-192.png', size: 192, svg: logo },
  { file: 'icon-512.png', size: 512, svg: logo },
  { file: 'icon-maskable-512.png', size: 512, svg: maskable },
];

for (const t of targets) {
  await sharp(t.svg, { density: Math.max(72, (72 * t.size) / 512 * 4) })
    .resize(t.size, t.size)
    .png({ compressionLevel: 9 })
    .toFile(resolve(out, t.file));
  console.log('wrote', t.file);
}
copyFileSync(resolve(root, 'src/brand/logo.svg'), resolve(root, 'public/favicon.svg'));
writeFileSync(resolve(out, '.keep'), '');
console.log('icons done');
