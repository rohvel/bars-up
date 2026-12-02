import { describe, it, expect } from 'vitest';
import { buildBlock, isWordVisible, DIFFICULTY_INFO } from '../../src/game/schemes';
import { WordPicker } from '../../src/game/wordPicker';
import { mulberry32 } from '../../src/game/seededRng';
import { tierOf } from '../../src/data/rhymeIndex';
import { loadIndex } from './helpers';

const idx = loadIndex();
const picker = (d: keyof typeof DIFFICULTY_INFO, seed = 1) => new WordPicker(idx, mulberry32(seed), { tiers: DIFFICULTY_INFO[d].tiers, clean: true });

describe('difficulty schemes', () => {
  it('Beginner: AABB with every word visible, easy tier', () => {
    const p = picker('beginner');
    for (let b = 0; b < 8; b++) {
      const slots = buildBlock('beginner', p, b);
      expect(slots.map((s) => s.letter).join('')).toBe('AABB');
      expect(slots.every((s) => s.display === 'word' && isWordVisible(s, s.bar))).toBe(true);
      expect(idx.rhymes(slots[0]!.word, slots[1]!.word)).toBe(true);
      expect(idx.rhymes(slots[2]!.word, slots[3]!.word)).toBe(true);
      expect(slots.every((s) => tierOf(idx.indexOf(s.word)) === 'easy')).toBe(true);
      expect(slots.map((s) => s.bar)).toEqual([b * 4, b * 4 + 1, b * 4 + 2, b * 4 + 3]);
    }
  });
  it('Intermediate: first word of each couplet shown, second is a "?" with a hint', () => {
    const slots = buildBlock('intermediate', picker('intermediate'), 0);
    expect(slots.map((s) => s.display)).toEqual(['word', 'hidden', 'word', 'hidden']);
    expect(slots[1]!.hint).toMatch(/^-/);
    expect(slots.every((s) => tierOf(idx.indexOf(s.word)) !== 'hard')).toBe(true);
  });
  it('Advanced: first bar blank, last word shown and revealed one bar early', () => {
    const slots = buildBlock('advanced', picker('advanced'), 2);
    expect(slots.map((s) => s.display)).toEqual(['blank', 'word', 'blank', 'word']);
    const target = slots[1]!;
    expect(target.revealFromBar).toBe(slots[0]!.bar);
    expect(isWordVisible(target, slots[0]!.bar - 1)).toBe(false);
    expect(isWordVisible(target, slots[0]!.bar)).toBe(true);
    expect(slots[0]!.aimAt).toBe(target.word);
  });
  it('Expert: AAAA on one sound, only bar 4 shown', () => {
    const p = picker('expert');
    const a = buildBlock('expert', p, 0);
    const b = buildBlock('expert', p, 1);
    expect(a.map((s) => s.letter).join('')).toBe('AAAA');
    expect(b.map((s) => s.letter).join('')).toBe('BBBB');
    expect(a.map((s) => s.display)).toEqual(['hidden', 'hidden', 'hidden', 'word']);
    const words = a.map((s) => s.word);
    for (const w of words) expect(idx.rhymes(w, words[3]!)).toBe(true);
    expect(new Set(words).size).toBe(4);
  });
});
