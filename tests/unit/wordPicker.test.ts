import { describe, it, expect } from 'vitest';
import { WordPicker } from '../../src/game/wordPicker';
import { mulberry32, dailySeed, hashString } from '../../src/game/seededRng';
import { isTrivialPair } from '../../src/data/phonetics';
import { tierOf } from '../../src/data/rhymeIndex';
import { loadIndex } from './helpers';

const idx = loadIndex();

describe('word picker', () => {
  it('returns words that share a rhyme sound, with no trivial pairs', () => {
    const p = new WordPicker(idx, mulberry32(7), { tiers: ['easy', 'medium', 'hard'], clean: true });
    for (let n = 0; n < 50; n++) {
      const set = p.pick(n % 2 ? 2 : 4);
      for (const a of set.words) {
        for (const b of set.words) {
          if (a === b) continue;
          expect(idx.rhymes(a, b)).toBe(true);
          expect(isTrivialPair(a, b)).toBe(false);
        }
      }
    }
  });
  it('never repeats a word until the pool is exhausted', () => {
    const p = new WordPicker(idx, mulberry32(42), { tiers: ['easy'], clean: true });
    const seen = new Set<string>();
    for (let n = 0; n < 60; n++) {
      for (const w of p.pick(2).words) {
        expect(seen.has(w)).toBe(false);
        seen.add(w);
      }
    }
  });
  it('respects tiers and clean mode', () => {
    const p = new WordPicker(idx, mulberry32(3), { tiers: ['easy'], clean: true });
    for (let n = 0; n < 40; n++) {
      for (const w of p.pick(2).words) {
        expect(tierOf(idx.indexOf(w))).toBe('easy');
        expect(idx.isProfaneWord(w)).toBe(false);
      }
    }
  });
  it('is deterministic for the same seed (daily challenge)', () => {
    const run = () => {
      const p = new WordPicker(idx, mulberry32(dailySeed('2026-12-01')), { tiers: ['easy', 'medium'], clean: true });
      return Array.from({ length: 8 }, () => p.pick(2).words.join('/')).join(' ');
    };
    expect(run()).toBe(run());
    const other = new WordPicker(idx, mulberry32(dailySeed('2026-12-02')), { tiers: ['easy', 'medium'], clean: true });
    expect(Array.from({ length: 8 }, () => other.pick(2).words.join('/')).join(' ')).not.toBe(run());
  });
  it('hashString is stable', () => {
    expect(hashString('abc')).toBe(hashString('abc'));
    expect(hashString('abc')).not.toBe(hashString('abd'));
  });
});
