/** Streaks: a day counts once a session of >= 8 bars is completed (local date). */
import { createStore } from './store';
import { localDateKey } from '../game/seededRng';

export interface StreakState {
  days: string[];
  best: number;
  dailyDone: string[];
}

export const streakStore = createStore<StreakState>('barsup:streaks:v1', { days: [], best: 0, dailyDone: [] });

export const MIN_BARS_FOR_STREAK = 8;

function addDays(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + delta);
  return localDateKey(date);
}

/** Consecutive days ending today (or yesterday, if today isn't done yet). */
export function currentStreak(days: string[], today = localDateKey()): number {
  const set = new Set(days);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

export function longestStreak(days: string[]): number {
  const sorted = [...new Set(days)].sort();
  let best = 0;
  let run = 0;
  let prev = '';
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

/** Returns {before, after} streak counts so the results screen can animate the change. */
export function markPracticed(bars: number, now = new Date()): { before: number; after: number; counted: boolean } {
  const today = localDateKey(now);
  const s = streakStore.get();
  const before = currentStreak(s.days, today);
  if (bars < MIN_BARS_FOR_STREAK) return { before, after: before, counted: false };
  if (s.days.includes(today)) return { before, after: before, counted: true };
  const days = [...s.days, today].sort().slice(-800);
  const after = currentStreak(days, today);
  streakStore.set({ days, best: Math.max(s.best, after, longestStreak(days)) });
  return { before, after, counted: true };
}

export function markDailyDone(now = new Date()) {
  const today = localDateKey(now);
  const s = streakStore.get();
  if (!s.dailyDone.includes(today)) streakStore.set({ dailyDone: [...s.dailyDone, today].slice(-400) });
}

export function isDailyDone(now = new Date()): boolean {
  return streakStore.get().dailyDone.includes(localDateKey(now));
}

/** Last 7 days (oldest first) with practiced flags. */
export function last7(days: string[], now = new Date()): Array<{ key: string; label: string; done: boolean; today: boolean }> {
  const set = new Set(days);
  const today = localDateKey(now);
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const key = addDays(today, -i);
    const [y, m, d] = key.split('-').map(Number) as [number, number, number];
    const label = new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'narrow' });
    out.push({ key, label, done: set.has(key), today: key === today });
  }
  return out;
}
