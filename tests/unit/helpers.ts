import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { RhymeIndex, type DictData, type RhymesData } from '../../src/data/rhymeIndex';

let cached: RhymeIndex | null = null;
export function loadIndex(): RhymeIndex {
  if (cached) return cached;
  const root = resolve(import.meta.dirname, '../..');
  const dict = JSON.parse(readFileSync(resolve(root, 'public/data/dict.json'), 'utf8')) as DictData;
  const rhymes = JSON.parse(readFileSync(resolve(root, 'public/data/rhymes.json'), 'utf8')) as RhymesData;
  cached = new RhymeIndex(dict, rhymes);
  return cached;
}
