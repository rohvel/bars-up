/** Copies the latin woff2 subsets of Anton + Inter (OFL) from @fontsource into public/fonts. */
import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'public/fonts');
mkdirSync(out, { recursive: true });
copyFileSync(resolve(root, 'node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2'), resolve(out, 'anton-latin-400.woff2'));
copyFileSync(resolve(root, 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'), resolve(out, 'inter-latin-var.woff2'));
console.log('fonts copied');
