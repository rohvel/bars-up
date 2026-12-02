import { describe, it, expect } from 'vitest';
import { BEATS } from '../../src/audio/beats';
import { CATEGORIES, parsePattern, patternHash, laneBpmOf } from '../../src/audio/beats/dsl';

describe('built-in beat library', () => {
  it('has 100 beats, 10 per category', () => {
    expect(BEATS.length).toBe(100);
    for (const c of CATEGORIES) expect(BEATS.filter((b) => b.category === c.id).length).toBe(10);
  });
  it('has unique ids, names and pattern hashes', () => {
    expect(new Set(BEATS.map((b) => b.id)).size).toBe(100);
    expect(new Set(BEATS.map((b) => b.name.toLowerCase())).size).toBe(100);
    expect(new Set(BEATS.map(patternHash)).size).toBe(100);
  });
  it('keeps every beat inside its category BPM range and the lane inside 60-180', () => {
    for (const b of BEATS) {
      const c = CATEGORIES.find((x) => x.id === b.category)!;
      expect(b.bpm).toBeGreaterThanOrEqual(c.bpmRange[0]);
      expect(b.bpm).toBeLessThanOrEqual(c.bpmRange[1]);
      expect(laneBpmOf(b)).toBeGreaterThanOrEqual(60);
      expect(laneBpmOf(b)).toBeLessThanOrEqual(180);
    }
  });
  it('has 2-4 variations plus a fill and a breakdown, all parseable with bar-aligned lanes', () => {
    for (const b of BEATS) {
      expect(b.variations.length).toBeGreaterThanOrEqual(2);
      expect(b.variations.length).toBeLessThanOrEqual(4);
      expect(Object.keys(b.fill).length).toBeGreaterThan(0);
      expect(Object.keys(b.breakdown).length).toBeGreaterThan(0);
      const barLen = b.halfTime ? 32 : 16;
      for (const p of [...b.variations, b.fill, b.breakdown, b.intro]) {
        for (const lane of parsePattern(p)) {
          expect(lane.len % barLen, `${b.id} ${lane.voice} has ${lane.len} steps`).toBe(0);
        }
      }
      expect(b.chords.length).toBeGreaterThan(0);
      expect(b.swing).toBeGreaterThanOrEqual(50);
      expect(b.swing).toBeLessThanOrEqual(70);
    }
  });
  it('uses no song or artist names (original titles only)', () => {
    const banned = /(remix|feat\.|ft\.|official|cover)/i;
    for (const b of BEATS) expect(banned.test(b.name)).toBe(false);
  });
});
