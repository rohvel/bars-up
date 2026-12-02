/**
 * Pattern DSL for the built-in beats.
 *
 * Drum lanes: one character per step (16 per bar, 32 per bar for half-time beats). Spaces and | are ignored.
 *   .  rest        x  hit          X  accent       o  ghost note
 *   r  32nd roll   R  64th roll    3  triplet (3 hits spread over 2 steps)
 *   a-h  pitched hit (cowbell/tom): 0,2,3,5,7,8,10,12 semitones
 *
 * Melodic lanes: whitespace-separated tokens, one per step.
 *   .  rest        -  hold previous note
 *   N  note N semitones above the current chord root (lead/bell: above the key root), e.g. 0 7 12 -5
 *   ~N glide into the note (808/lead)      N! accent
 *   c  play the current chord (keys/pad/pluck/brass/bell)    C accented chord
 */
import { CHORD_TYPES, DRUM_VOICES, type FxParams, type VoiceId, type VoiceParams, type DrumVoice } from '../synth/voices';

export type CategoryId =
  | 'boom-bap'
  | 'trap'
  | 'drill'
  | 'lofi'
  | 'west-coast'
  | 'jazz-rap'
  | 'grime'
  | 'old-school'
  | 'phonk'
  | 'soul';

export interface Chord { root: number; type: keyof typeof CHORD_TYPES }
export type Pattern = Partial<Record<VoiceId, string>>;

export interface BeatDef {
  id: string;
  name: string;
  category: CategoryId;
  /** Producer tempo shown to the user. */
  bpm: number;
  /** Half-time beats: the lyric lane runs at bpm / 2 and patterns use 32 steps per bar. */
  halfTime: boolean;
  keyRoot: number;
  mode: 'minor' | 'major' | 'dorian';
  key: string;
  swing: number;
  chords: Chord[];
  variations: Pattern[];
  fill: Pattern;
  breakdown: Pattern;
  intro: Pattern;
  voices: Partial<Record<VoiceId, VoiceParams>>;
  fx: FxParams;
  seed: number;
}

export interface CategoryInfo {
  id: CategoryId;
  name: string;
  short: string;
  bpmRange: [number, number];
  color: string;
  blurb: string;
}

export const CATEGORIES: CategoryInfo[] = [
  { id: 'boom-bap', name: 'Boom Bap', short: 'Boom Bap', bpmRange: [86, 96], color: '#f59e0b', blurb: 'Dusty swung drums, chopped keys, round bass.' },
  { id: 'trap', name: 'Trap', short: 'Trap', bpmRange: [130, 150], color: '#ef4444', blurb: 'Hat rolls, long 808s, dark bells. Half-time.' },
  { id: 'drill', name: 'Drill', short: 'Drill', bpmRange: [138, 145], color: '#64748b', blurb: 'Sliding 808s, syncopated snares, eerie pads.' },
  { id: 'lofi', name: 'Lo-fi', short: 'Lo-fi', bpmRange: [70, 88], color: '#a78bfa', blurb: 'Heavy swing, crackle, warm keys, tape wobble.' },
  { id: 'west-coast', name: 'West Coast / G-Funk', short: 'G-Funk', bpmRange: [88, 98], color: '#10b981', blurb: 'Whiny synth lead, funky bass, claps.' },
  { id: 'jazz-rap', name: 'Jazz Rap', short: 'Jazz', bpmRange: [84, 94], color: '#eab308', blurb: 'Walking bass, brushed hats, 7th and 9th chords.' },
  { id: 'grime', name: 'Grime', short: 'Grime', bpmRange: [138, 142], color: '#06b6d4', blurb: 'Square-wave bass, sparse percussion, 8-bar phrases.' },
  { id: 'old-school', name: 'Old School / Breakbeat', short: 'Old School', bpmRange: [95, 110], color: '#f97316', blurb: 'Break-style drums, scratch-like stabs.' },
  { id: 'phonk', name: 'Phonk / Memphis', short: 'Phonk', bpmRange: [125, 140], color: '#d946ef', blurb: 'Cowbell, distorted 808, choppy textures.' },
  { id: 'soul', name: 'Soul / R&B', short: 'Soul', bpmRange: [80, 95], color: '#fb7185', blurb: 'Lush chords, soft kicks, finger snaps.' },
];

export const categoryInfo = (id: string): CategoryInfo | undefined => CATEGORIES.find((c) => c.id === id);

const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const keyLabel = (root: number, mode: BeatDef['mode']) =>
  `${NOTE_NAMES[((root % 12) + 12) % 12]} ${mode === 'major' ? 'major' : mode === 'dorian' ? 'dorian' : 'minor'}`;

/** Lane (ball) tempo for a beat. */
export const laneBpmOf = (def: Pick<BeatDef, 'bpm' | 'halfTime'>) => (def.halfTime ? def.bpm / 2 : def.bpm);

// ---------------- parsing ----------------

export interface DrumEvent { vel: number; hits: number; span: number; pitch: number }
export interface MelodicEvent { chord: boolean; semis: number; glide: boolean; vel: number; dur: number }
export interface ParsedLane { voice: VoiceId; drum: boolean; len: number; events: Array<DrumEvent | MelodicEvent | null> }
export type ParsedPattern = ParsedLane[];

const PITCH_LETTERS: Record<string, number> = { a: 0, b: 2, c: 3, d: 5, e: 7, f: 8, g: 10, h: 12 };
const isDrum = (v: VoiceId): v is DrumVoice => (DRUM_VOICES as string[]).includes(v);

export function parseDrumLane(src: string): Array<DrumEvent | null> {
  const chars = src.replace(/[\s|]/g, '');
  const out: Array<DrumEvent | null> = [];
  for (const ch of chars) {
    switch (ch) {
      case '.': out.push(null); break;
      case 'x': out.push({ vel: 0.8, hits: 1, span: 1, pitch: 0 }); break;
      case 'X': out.push({ vel: 1, hits: 1, span: 1, pitch: 0 }); break;
      case 'o': out.push({ vel: 0.42, hits: 1, span: 1, pitch: 0 }); break;
      case 'r': out.push({ vel: 0.7, hits: 2, span: 1, pitch: 0 }); break;
      case 'R': out.push({ vel: 0.6, hits: 4, span: 1, pitch: 0 }); break;
      case '3': out.push({ vel: 0.7, hits: 3, span: 2, pitch: 0 }); break;
      default:
        if (ch in PITCH_LETTERS) out.push({ vel: 0.8, hits: 1, span: 1, pitch: PITCH_LETTERS[ch]! });
        else throw new Error(`Unknown drum token "${ch}" in "${src}"`);
    }
  }
  return out;
}

export function parseMelodicLane(src: string): Array<MelodicEvent | null> {
  const tokens = src.replace(/\|/g, ' ').trim().split(/\s+/);
  const out: Array<MelodicEvent | null> = [];
  let last: MelodicEvent | null = null;
  for (const tok of tokens) {
    if (tok === '.') {
      out.push(null);
      last = null;
    } else if (tok === '-') {
      if (last) last.dur++;
      out.push(null);
    } else if (tok === 'c' || tok === 'C') {
      last = { chord: true, semis: 0, glide: false, vel: tok === 'C' ? 1 : 0.8, dur: 1 };
      out.push(last);
    } else {
      const m = /^(~)?(-?\d+)(!)?$/.exec(tok);
      if (!m) throw new Error(`Unknown melodic token "${tok}" in "${src}"`);
      last = { chord: false, semis: Number(m[2]), glide: !!m[1], vel: m[3] ? 1 : 0.8, dur: 1 };
      out.push(last);
    }
  }
  return out;
}

const parseCache = new WeakMap<Pattern, ParsedPattern>();
export function parsePattern(p: Pattern): ParsedPattern {
  const hit = parseCache.get(p);
  if (hit) return hit;
  const lanes: ParsedPattern = [];
  for (const [voice, src] of Object.entries(p) as Array<[VoiceId, string | undefined]>) {
    if (!src) continue;
    const drum = isDrum(voice);
    const events = drum ? parseDrumLane(src) : parseMelodicLane(src);
    lanes.push({ voice, drum, len: events.length, events });
  }
  parseCache.set(p, lanes);
  return lanes;
}

/** Stable hash of a beat's musical content (patterns + harmony), used to prove all beats are distinct. */
export function patternHash(def: BeatDef): string {
  const body = JSON.stringify([def.variations, def.fill, def.breakdown, def.chords, def.keyRoot, def.swing, def.halfTime]);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < body.length; i++) {
    const c = body.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}
