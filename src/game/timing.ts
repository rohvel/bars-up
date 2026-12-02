/**
 * Beat <-> time math. Everything here is pure so it can be unit-tested.
 *
 * Timeline (in beats, from the session start):
 *   beats 0..3       count-in bar (song bar -1)
 *   beats 4..        song bars: bar k covers beats 4 + 4k ... 4 + 4k + 3
 *   rhyme word lands on beat 4 of each bar  ->  beat index 4 + 4k + 3
 */

export const BEATS_PER_BAR = 4;
export const COUNT_IN_BEATS = 4;
export const STEPS_PER_BEAT = 4; // 16th notes

export const secondsPerBeat = (bpm: number) => 60 / bpm;
export const secondsPerBar = (bpm: number) => (60 / bpm) * BEATS_PER_BAR;
export const secondsPerStep = (bpm: number) => 60 / bpm / STEPS_PER_BEAT;

/** Fractional beat position at audio time t. Negative before the start. */
export function beatAtTime(t: number, startTime: number, bpm: number): number {
  return ((t - startTime) * bpm) / 60;
}

export function timeAtBeat(beat: number, startTime: number, bpm: number): number {
  return startTime + (beat * 60) / bpm;
}

/** Exact time of a 16th step (no accumulation, so no drift). */
export function timeAtStep(step: number, startTime: number, bpm: number): number {
  return startTime + step * secondsPerStep(bpm);
}

/**
 * The clock every visual is drawn from:
 * audioCtx.currentTime - outputLatency + userOffset. Positive offsets draw visuals earlier.
 */
export function visualClock(audioNow: number, outputLatency: number, userOffsetMs: number): number {
  return audioNow - outputLatency + userOffsetMs / 1000;
}

export interface SongPosition {
  /** Fractional beat since session start. */
  beat: number;
  /** Integer beat index since session start. */
  beatIndex: number;
  /** Song bar (-1 = count-in). */
  bar: number;
  /** Fractional song bar, continuous; scroll offset is derived from this. */
  barFloat: number;
  /** 0..3 within the bar. */
  beatInBar: number;
  /** 0..1 progress within the current beat. */
  beatFrac: number;
}

export function songPosition(beat: number, countInBeats = COUNT_IN_BEATS): SongPosition {
  const songBeat = beat - countInBeats;
  const barFloat = songBeat / BEATS_PER_BAR;
  const bar = Math.floor(barFloat);
  const beatIndex = Math.floor(beat);
  const inBar = songBeat - bar * BEATS_PER_BAR;
  const beatInBar = Math.min(3, Math.floor(inBar));
  return { beat, beatIndex, bar, barFloat, beatInBar, beatFrac: inBar - Math.floor(inBar) };
}

/** Beat index (since session start) where the rhyme of song bar k lands. */
export function rhymeBeatOfBar(bar: number, countInBeats = COUNT_IN_BEATS): number {
  return countInBeats + bar * BEATS_PER_BAR + 3;
}

/** Swing: odd 16ths are pushed late. swing% 50 = straight, ~66 = triplet feel. */
export function swingOffset(stepInBeat: number, swingPercent: number, stepDur: number): number {
  if (stepInBeat % 2 === 0) return 0;
  const s = Math.max(50, Math.min(75, swingPercent));
  return ((s - 50) / 50) * stepDur * 2 * 0.5;
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const a = values.slice().sort((x, y) => x - y);
  const mid = a.length >> 1;
  return a.length % 2 ? a[mid]! : (a[mid - 1]! + a[mid]!) / 2;
}

/** BPM = 60 / median interval of the last 8 taps (needs at least 4 taps). Times in seconds. */
export function bpmFromTaps(tapTimes: number[], min = 60, max = 180): number | null {
  if (tapTimes.length < 4) return null;
  const recent = tapTimes.slice(-9);
  const intervals: number[] = [];
  for (let i = 1; i < recent.length; i++) intervals.push(recent[i]! - recent[i - 1]!);
  const m = median(intervals.slice(-8));
  if (m <= 0) return null;
  let bpm = 60 / m;
  while (bpm < min) bpm *= 2;
  while (bpm > max) bpm /= 2;
  return Math.round(bpm * 10) / 10;
}

/** Calibration: offset (ms) = median of (click time - tap time). */
export function calibrationOffsetMs(clickTimes: number[], tapTimes: number[]): number {
  const errors: number[] = [];
  for (const tap of tapTimes) {
    let best = Infinity;
    for (const c of clickTimes) if (Math.abs(c - tap) < Math.abs(best)) best = c - tap;
    if (Number.isFinite(best) && Math.abs(best) < 0.4) errors.push(best);
  }
  const ms = Math.round(median(errors) * 1000);
  return Math.max(-200, Math.min(200, ms));
}
