import { createStore } from './store';
import type { Difficulty } from '../game/schemes';
import { localDateKey } from '../game/seededRng';

export type SessionMode = 'normal' | 'endless' | 'tap' | 'daily';

export interface SessionRecord {
  ts: number;
  date: string;
  bars: number;
  seconds: number;
  difficulty: Difficulty;
  beatRef: string;
  beatName: string;
  mode: SessionMode;
}

export interface Stats {
  sessions: SessionRecord[];
  totalBars: number;
  totalSeconds: number;
  byDifficulty: Record<Difficulty, number>;
  beatPlays: Record<string, { count: number; last: number; name: string }>;
  longestBars: number;
  longestSeconds: number;
}

export const DEFAULT_STATS: Stats = {
  sessions: [],
  totalBars: 0,
  totalSeconds: 0,
  byDifficulty: { beginner: 0, intermediate: 0, advanced: 0, expert: 0 },
  beatPlays: {},
  longestBars: 0,
  longestSeconds: 0,
};

export const statsStore = createStore<Stats>('barsup:stats:v1', DEFAULT_STATS);

export function recordSession(r: Omit<SessionRecord, 'ts' | 'date'>, now = new Date()): SessionRecord {
  const rec: SessionRecord = { ...r, ts: now.getTime(), date: localDateKey(now) };
  statsStore.set((s) => {
    const plays = { ...s.beatPlays };
    const prev = plays[r.beatRef];
    plays[r.beatRef] = { count: (prev?.count ?? 0) + 1, last: rec.ts, name: r.beatName };
    return {
      ...s,
      sessions: [...s.sessions, rec].slice(-1000),
      totalBars: s.totalBars + r.bars,
      totalSeconds: s.totalSeconds + r.seconds,
      byDifficulty: { ...s.byDifficulty, [r.difficulty]: (s.byDifficulty[r.difficulty] ?? 0) + 1 },
      beatPlays: plays,
      longestBars: Math.max(s.longestBars, r.bars),
      longestSeconds: Math.max(s.longestSeconds, r.seconds),
    };
  });
  return rec;
}

/** Bars per ISO-ish week (Monday start) for the last n weeks, oldest first. */
export function barsPerWeek(sessions: SessionRecord[], weeks = 8, now = new Date()): Array<{ label: string; bars: number }> {
  const out: Array<{ label: string; bars: number }> = [];
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  for (let w = weeks - 1; w >= 0; w--) {
    const start = new Date(monday);
    start.setDate(start.getDate() - w * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const bars = sessions.filter((s) => s.ts >= start.getTime() && s.ts < end.getTime()).reduce((a, s) => a + s.bars, 0);
    out.push({ label: `${start.getMonth() + 1}/${start.getDate()}`, bars });
  }
  return out;
}
