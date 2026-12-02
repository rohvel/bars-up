/** Helpers the category files use to compose deterministic, distinct beats from a seeded RNG. */
import { hashString, mulberry32, pick, type Rng } from '../../game/seededRng';
import { keyLabel, type BeatDef, type CategoryId, type Chord, type Pattern } from './dsl';
import type { FxParams, VoiceId, VoiceParams } from '../synth/voices';

export interface BeatSpec {
  name: string;
  bpm: number;
  root: number;
  mode: BeatDef['mode'];
  swing?: number;
}

export interface BeatBody {
  chords: Chord[];
  variations: Pattern[];
  fill: Pattern;
  breakdown: Pattern;
  intro: Pattern;
  voices: Partial<Record<VoiceId, VoiceParams>>;
  fx: FxParams;
  swing: number;
}

export function rngFor(cat: CategoryId, i: number): { rng: Rng; seed: number } {
  const seed = hashString(`bars-up:${cat}:${i}`);
  return { rng: mulberry32(seed), seed };
}

export function defineCategory(
  cat: CategoryId,
  halfTime: boolean,
  specs: BeatSpec[],
  build: (spec: BeatSpec, rng: Rng, i: number) => BeatBody,
): BeatDef[] {
  return specs.map((spec, i) => {
    const { rng, seed } = rngFor(cat, i);
    const body = build(spec, rng, i);
    return {
      id: `${cat}-${String(i + 1).padStart(2, '0')}`,
      name: spec.name,
      category: cat,
      bpm: spec.bpm,
      halfTime,
      keyRoot: spec.root,
      mode: spec.mode,
      key: keyLabel(spec.root, spec.mode),
      seed,
      ...body,
    };
  });
}

/** Place `ch` on empty steps with probability p (skipping protected indices). */
export function sprinkle(rng: Rng, lane: string, ch: string, p: number, protect: number[] = []): string {
  return lane
    .split('')
    .map((c, i) => (c === '.' && !protect.includes(i) && rng() < p ? ch : c))
    .join('');
}

/** Randomly turn some normal hits into ghosts or rests. */
export function thin(rng: Rng, lane: string, p: number): string {
  return lane
    .split('')
    .map((c) => (c === 'x' && rng() < p ? (rng() < 0.5 ? 'o' : '.') : c))
    .join('');
}

/** Set specific steps of a lane. */
export function put(lane: string, steps: number[], ch: string): string {
  const a = lane.split('');
  for (const s of steps) if (s >= 0 && s < a.length) a[s] = ch;
  return a.join('');
}

export const rest = (n: number) => '.'.repeat(n);
export const repeat = (s: string, n: number) => s.repeat(n);

/** Double a 16-step drum lane to 32 steps (for half-time grids) by spacing each step. */
export function stretch(lane: string): string {
  return lane
    .split('')
    .map((c) => c + '.')
    .join('');
}

/**
 * Melodic line from a rhythm string: x = next note, ~ = next note with glide, - = hold, . = rest.
 * Notes cycle if the rhythm has more hits than notes. Accent with '!'-suffixed notes via `accent`.
 */
export function line(rhythm: string, notes: number[], accentEvery = 0): string {
  let n = 0;
  const out: string[] = [];
  for (const ch of rhythm.replace(/[\s|]/g, '')) {
    if (ch === 'x' || ch === '~' || ch === 'X') {
      const note = notes[n % notes.length]!;
      const acc = ch === 'X' || (accentEvery > 0 && n % accentEvery === 0) ? '!' : '';
      out.push(`${ch === '~' ? '~' : ''}${note}${acc}`);
      n++;
    } else if (ch === '-') out.push('-');
    else out.push('.');
  }
  return out.join(' ');
}

/** Chord rhythm: x = chord, X = accented chord, - = hold, . = rest. */
export function chordLine(rhythm: string): string {
  return rhythm
    .replace(/[\s|]/g, '')
    .split('')
    .map((ch) => (ch === 'x' ? 'c' : ch === 'X' ? 'C' : ch === '-' ? '-' : '.'))
    .join(' ');
}

/** Bass line that follows the kick: every kick hit becomes a note, held until the next hit (capped). */
export function bassFromKick(kick: string, notes: number[], rng: Rng, maxHold = 3): string {
  const k = kick.replace(/[\s|]/g, '');
  let r = '';
  let held = 0;
  let inNote = false;
  for (let i = 0; i < k.length; i++) {
    const c = k[i]!;
    if (c !== '.' && c !== 'o') {
      r += 'x';
      held = 0;
      inNote = true;
    } else if (inNote && held < maxHold && rng() < 0.85) {
      r += '-';
      held++;
    } else {
      r += '.';
      inNote = false;
    }
  }
  return line(r, notes);
}

export function choose<T>(rng: Rng, arr: readonly T[]): T {
  return pick(rng, arr);
}

/** Picks n distinct items. */
export function chooseN<T>(rng: Rng, arr: readonly T[], n: number): T[] {
  const pool = arr.slice();
  const out: T[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]!);
  return out;
}

export const vary = (rng: Rng, base: number, spread: number) => base + (rng() * 2 - 1) * spread;
