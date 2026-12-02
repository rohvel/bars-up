/** Glue between screens: builds a SessionConfig from settings and hands it to the Game screen. */
import { engine } from '../audio/engine';
import { BEATS, beatById } from '../audio/beats';
import { laneBpmOf } from '../audio/beats/dsl';
import { barsAvailable } from '../audio/importer/trackPlayer';
import { loadRhymeIndex } from '../data/rhymeIndex';
import type { MusicSourceConfig, SessionConfig, SessionResult } from '../game/session';
import type { Difficulty } from '../game/schemes';
import { dailySeed, localDateKey, mulberry32 } from '../game/seededRng';
import { decodeTrack, getTrack, timingOf } from '../storage/beatsDb';
import { settingsStore, type LengthChoice } from '../storage/settings';
import type { SessionMode } from '../storage/stats';
import { navigate } from './router';

export interface LaunchState {
  config: SessionConfig;
  rec: boolean;
  /** The player picked "Full track". */
  full: boolean;
}

export const appState: {
  launch: LaunchState | null;
  lastLaunch: LaunchState | null;
  result: SessionResult | null;
  streak: { before: number; after: number; counted: boolean } | null;
  recording: { blob: Blob; mime: string } | null;
  tapBpm: number | null;
} = { launch: null, lastLaunch: null, result: null, streak: null, recording: null, tapBpm: null };

export interface ResolvedBeat {
  ref: string;
  name: string;
  laneBpm: number;
  displayBpm: number;
  halfTime: boolean;
  fullBars: number;
  kind: 'builtin' | 'track';
}

export async function resolveBeat(ref: string): Promise<ResolvedBeat | null> {
  if (ref.startsWith('b:')) {
    const d = beatById(ref.slice(2));
    if (!d) return null;
    return { ref, name: d.name, laneBpm: laneBpmOf(d), displayBpm: d.bpm, halfTime: d.halfTime, fullBars: 96, kind: 'builtin' };
  }
  if (ref.startsWith('t:')) {
    const t = await getTrack(ref.slice(2));
    if (!t) return null;
    const bars = barsAvailable(timingOf(t), t.duration);
    return { ref, name: t.title, laneBpm: t.bpm, displayBpm: t.bpm, halfTime: false, fullBars: Math.max(4, Math.floor(bars / 4) * 4), kind: 'track' };
  }
  return null;
}

export function barsFor(length: LengthChoice, fullBars: number): number {
  return length === 'full' ? fullBars : length;
}

export interface LaunchOptions {
  mode: SessionMode;
  difficulty?: Difficulty;
  length?: LengthChoice;
  beatRef?: string;
  laneBpm?: number;
  seed?: number;
}

/** Call from a click/key handler: unlocks audio inside the gesture, then navigates to the game. */
export async function launchSession(opts: LaunchOptions): Promise<void> {
  void engine.unlock();
  const s = settingsStore.get();
  const index = await loadRhymeIndex();
  void index;
  let source: MusicSourceConfig;
  let beatRef = opts.beatRef ?? s.beatRef;
  let beatName = 'Metronome';
  let laneBpm = opts.laneBpm ?? 90;
  let fullBars = 96;
  if (opts.mode === 'tap') {
    source = { kind: 'click' };
    beatRef = 'tap';
    laneBpm = opts.laneBpm ?? appState.tapBpm ?? 90;
  } else {
    let resolved = await resolveBeat(beatRef);
    if (!resolved) {
      beatRef = `b:${BEATS[0]!.id}`;
      resolved = (await resolveBeat(beatRef))!;
    }
    beatName = resolved.name;
    fullBars = resolved.fullBars;
    laneBpm = opts.laneBpm ?? s.bpmOverride ?? resolved.laneBpm;
    if (resolved.kind === 'builtin') {
      source = { kind: 'builtin', beatId: beatRef.slice(2) };
    } else {
      const id = beatRef.slice(2);
      const meta = (await getTrack(id))!;
      const buffer = engine.silent ? null : await decodeTrack(engine.ensure(), id);
      source = { kind: 'track', trackId: id, name: meta.title, buffer, timing: timingOf(meta) };
    }
  }
  laneBpm = Math.max(60, Math.min(180, laneBpm));
  const difficulty = opts.difficulty ?? s.difficulty;
  const length = opts.length ?? s.length;
  const config: SessionConfig = {
    mode: opts.mode,
    difficulty,
    bars: opts.mode === 'endless' ? 0 : barsFor(length, fullBars),
    source,
    laneBpm,
    seed: opts.seed ?? Math.floor(Math.random() * 2 ** 31),
    clean: opts.mode === 'daily' ? true : s.clean,
    metronome: s.metronome,
    autoSwitchEvery: opts.mode === 'endless' ? s.autoSwitchEvery : 0,
    audioOffsetMs: s.audioOffsetMs,
    beatRef,
    beatName,
  };
  appState.launch = { config, rec: s.rec, full: opts.mode === 'normal' && length === 'full' };
  appState.lastLaunch = appState.launch;
  appState.result = null;
  appState.recording = null;
  navigate('/play');
}

/** Daily Challenge: 16 bars, Intermediate, beat + words seeded from today's local date. */
export function dailyLaunchOptions(dateKey = localDateKey()): LaunchOptions {
  const seed = dailySeed(dateKey);
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const beat = BEATS[Math.floor(rng() * BEATS.length)]!;
  return { mode: 'daily', difficulty: 'intermediate', length: 16, beatRef: `b:${beat.id}`, seed, laneBpm: laneBpmOf(beat) };
}

/** Same settings again with fresh words (the Daily Challenge keeps its seed). */
export function runItBack() {
  const last = appState.lastLaunch;
  if (!last) return navigate('/setup');
  void engine.unlock();
  const config = { ...last.config, seed: last.config.mode === 'daily' ? last.config.seed : Math.floor(Math.random() * 2 ** 31) };
  appState.launch = { ...last, config };
  appState.lastLaunch = appState.launch;
  appState.result = null;
  appState.recording = null;
  navigate('/play');
}
