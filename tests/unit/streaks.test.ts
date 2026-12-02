import { describe, it, expect, beforeEach } from 'vitest';
import { currentStreak, longestStreak, last7, markPracticed, streakStore } from '../../src/storage/streaks';
import { barsPerWeek, type SessionRecord } from '../../src/storage/stats';
import { localDateKey, dailySeed } from '../../src/game/seededRng';
import { dailyLaunchOptions } from '../../src/ui/launch';

describe('streaks', () => {
  beforeEach(() => streakStore.reset());
  it('counts consecutive days ending today or yesterday', () => {
    expect(currentStreak(['2026-11-29', '2026-11-30', '2026-12-01'], '2026-12-01')).toBe(3);
    expect(currentStreak(['2026-11-29', '2026-11-30'], '2026-12-01')).toBe(2);
    expect(currentStreak(['2026-11-28'], '2026-12-01')).toBe(0);
    expect(currentStreak([], '2026-12-01')).toBe(0);
  });
  it('handles month and year boundaries', () => {
    expect(currentStreak(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01')).toBe(3);
    expect(longestStreak(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-05'])).toBe(3);
  });
  it('only counts sessions of 8+ bars, once per day', () => {
    const d = new Date(2026, 11, 1, 12);
    expect(markPracticed(4, d).counted).toBe(false);
    const r = markPracticed(8, d);
    expect(r.counted).toBe(true);
    expect(r.after).toBe(1);
    expect(markPracticed(16, d).after).toBe(1);
    const next = markPracticed(8, new Date(2026, 11, 2, 9));
    expect(next.before).toBe(1);
    expect(next.after).toBe(2);
    expect(streakStore.get().best).toBe(2);
  });
  it('builds a 7-day calendar ending today', () => {
    const cal = last7(['2026-12-01', '2026-11-28'], new Date(2026, 11, 1, 10));
    expect(cal).toHaveLength(7);
    expect(cal[6]!.today).toBe(true);
    expect(cal[6]!.done).toBe(true);
    expect(cal.filter((c) => c.done)).toHaveLength(2);
  });
  it('uses the local date', () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('daily challenge', () => {
  it('is identical for the same date and different across dates', () => {
    const a = dailyLaunchOptions('2026-12-01');
    const b = dailyLaunchOptions('2026-12-01');
    const c = dailyLaunchOptions('2026-12-02');
    expect(a).toEqual(b);
    expect(a.seed).toBe(dailySeed('2026-12-01'));
    expect(a.difficulty).toBe('intermediate');
    expect(a.length).toBe(16);
    expect(a.seed).not.toBe(c.seed);
  });
});

describe('stats', () => {
  it('sums bars per week', () => {
    const now = new Date(2026, 11, 2, 12); // Wednesday
    const mk = (d: Date, bars: number): SessionRecord => ({ ts: d.getTime(), date: localDateKey(d), bars, seconds: 60, difficulty: 'beginner', beatRef: 'b:x', beatName: 'x', mode: 'normal' });
    const weeks = barsPerWeek([mk(new Date(2026, 11, 1), 16), mk(new Date(2026, 10, 25), 8), mk(new Date(2026, 11, 2), 4)], 4, now);
    expect(weeks).toHaveLength(4);
    expect(weeks[3]!.bars).toBe(20);
    expect(weeks[2]!.bars).toBe(8);
  });
});
