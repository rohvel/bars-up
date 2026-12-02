import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { rhymeParts, isTrivialPair } from '../../src/data/phonetics';
import { tierOf } from '../../src/data/rhymeIndex';
import { loadIndex } from './helpers';

const idx = loadIndex();
const perfectWords = (w: string) => idx.lookup(w, { clean: true, limit: 500 }).perfect.map((h) => h.word);

describe('phonetics', () => {
  it('takes the rhyme key from the last stressed vowel', () => {
    expect(rhymeParts('K AE1 T').perfect).toBe('AE T');
    expect(rhymeParts('M AH1 N IY0').perfect).toBe('AH N IY');
    expect(rhymeParts('EH1 V R IY0 D EY2').perfect).toBe('EY');
    expect(rhymeParts('L AY1 T').near).toBe('AY');
    expect(rhymeParts('EH2 JH AH0 K EY1 SH AH0 N').multi).toBe('EH AH|EY SH AH N');
    expect(rhymeParts('M AH1 N IY0').syllables).toBe(2);
  });
  it('flags trivial pairs', () => {
    expect(isTrivialPair('cat', 'cats')).toBe(true);
    expect(isTrivialPair('play', 'played')).toBe(true);
    expect(isTrivialPair('light', 'highlight')).toBe(true);
    expect(isTrivialPair('right', 'write', 'R AY1 T', 'R AY1 T')).toBe(true);
    expect(isTrivialPair('cat', 'hat')).toBe(false);
    expect(isTrivialPair('light', 'night')).toBe(false);
  });
});

describe('rhyme index', () => {
  it('cat rhymes with hat and bat', () => {
    const r = perfectWords('cat');
    expect(r).toContain('hat');
    expect(r).toContain('bat');
  });
  it('light rhymes with night', () => {
    expect(perfectWords('light')).toContain('night');
    expect(idx.rhymes('night', 'light')).toBe(true);
  });
  it('money rhymes with honey', () => {
    expect(perfectWords('money')).toContain('honey');
  });
  it('orange has few or no perfect rhymes', () => {
    expect(perfectWords('orange').length).toBeLessThanOrEqual(2);
  });
  it('returns near and multi-syllable rhymes', () => {
    const r = idx.lookup('time', { clean: true });
    expect(r.near.length).toBeGreaterThan(5);
    expect(r.near.map((h) => h.word)).toContain('mind');
    const m = idx.lookup('education', { clean: true });
    expect(m.multi.length).toBeGreaterThan(0);
  });
  it('clean mode blocks profanity', () => {
    const profane = idx.words.find((_, i) => idx.isProfane(i));
    expect(profane).toBeTruthy();
    const clean = idx.lookup(profane!, { clean: true });
    expect(clean.known).toBe(false);
    for (const w of ['time', 'luck', 'rich', 'hit']) {
      const res = idx.lookup(w, { clean: true });
      const all = [...res.perfect, ...res.near, ...res.multi];
      expect(all.some((h) => idx.isProfaneWord(h.word))).toBe(false);
    }
  });
  it('groups have at least 4 members and readable hints', () => {
    expect(idx.groups.length).toBeGreaterThan(200);
    for (const g of idx.groups) {
      expect(g.w.length).toBeGreaterThanOrEqual(4);
      expect(g.h.length).toBeGreaterThanOrEqual(2);
    }
    const ight = idx.groups.find((g) => g.k === 'AY T');
    expect(ight?.h).toBe('ight');
  });
  it('tiers words by frequency', () => {
    expect(tierOf(0)).toBe('easy');
    expect(tierOf(2999)).toBe('easy');
    expect(tierOf(3000)).toBe('medium');
    expect(tierOf(7000)).toBe('hard');
  });
  it('rhyme data stays under 1.5 MB gzipped', () => {
    const root = resolve(import.meta.dirname, '../..');
    const total = ['dict.json', 'rhymes.json']
      .map((f) => gzipSync(readFileSync(resolve(root, 'public/data', f))).length)
      .reduce((a, b) => a + b, 0);
    expect(total).toBeLessThan(1.5 * 1024 * 1024);
  });
});
