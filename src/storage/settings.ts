import { createStore } from './store';
import type { Difficulty } from '../game/schemes';

export type LengthChoice = 8 | 16 | 32 | 64 | 'full';

export interface Settings {
  clean: boolean;
  audioOffsetMs: number;
  metronome: boolean;
  musicVolume: number;
  metronomeVolume: number;
  /** null = follow the OS setting */
  reducedMotion: boolean | null;
  theme: 'dark' | 'light';
  difficulty: Difficulty;
  length: LengthChoice;
  /** "b:<builtin id>" or "t:<track id>" */
  beatRef: string;
  /** Lane BPM override from tap tempo (null = beat's own tempo) */
  bpmOverride: number | null;
  rec: boolean;
  lastBeatByCategory: Record<string, string>;
  autoSwitchEvery: number;
  wordGenBeats: number;
  wordGenAuto: boolean;
  wordGenTier: 'easy' | 'medium' | 'hard' | 'all';
  seenHowTo: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  clean: true,
  audioOffsetMs: 0,
  metronome: false,
  musicVolume: 0.9,
  metronomeVolume: 0.6,
  reducedMotion: null,
  theme: 'dark',
  difficulty: 'beginner',
  length: 16,
  beatRef: 'b:boom-bap-01',
  bpmOverride: null,
  rec: false,
  lastBeatByCategory: {},
  autoSwitchEvery: 0,
  wordGenBeats: 4,
  wordGenAuto: false,
  wordGenTier: 'all',
  seenHowTo: false,
};

export const settingsStore = createStore<Settings>('barsup:settings:v1', DEFAULT_SETTINGS);

export function prefersReducedMotion(s: Settings = settingsStore.get()): boolean {
  if (s.reducedMotion !== null) return s.reducedMotion;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
