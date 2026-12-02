/** Soul / R&B (80-95 BPM): lush chords, soft kicks, finger snaps. */
import { defineCategory, chordLine, choose, chooseN, vary, melody, SCALES, bassFromKick } from './factory';
import type { Chord } from './dsl';

const KICKS = ['X.........x.....', 'X......x..x.....', 'X.....x.........', 'X..x....x.......', 'X.......x..x....'];
const HATS = ['x.x.x.x.x.x.x.x.', '..x...x...x...x.', 'x.xxx.xxx.xxx.xx', 'x...x...x...x...'];
const PROGS: Chord[][] = [
  [{ root: 0, type: 'M9' }, { root: 4, type: 'm7' }, { root: 9, type: 'm9' }, { root: 5, type: 'M7' }],
  [{ root: 5, type: 'M7' }, { root: 4, type: 'm7' }, { root: 2, type: 'm9' }, { root: 0, type: 'M9' }],
  [{ root: 0, type: 'M7' }, { root: 2, type: 'm9' }, { root: 4, type: 'm7' }, { root: 5, type: 'M9' }],
  [{ root: 9, type: 'm9' }, { root: 2, type: '9' }, { root: 7, type: 'M7' }, { root: 0, type: 'M7' }],
  [{ root: 0, type: 'm9' }, { root: 8, type: 'M7' }, { root: 3, type: 'M9' }, { root: 10, type: '9' }],
];
const COMPS = ['x-------x-------', 'x-----x---x-----', 'x-----------x---', 'x---x---x---x---'];

export const soul = defineCategory(
  'soul',
  false,
  [
    { name: 'Velvet Morning', bpm: 84, root: 3, mode: 'major', swing: 56 },
    { name: 'Porch Light', bpm: 88, root: 8, mode: 'major', swing: 55 },
    { name: 'Honey Drip', bpm: 80, root: 1, mode: 'major', swing: 58 },
    { name: 'Slow Dance Theory', bpm: 82, root: 6, mode: 'major', swing: 57 },
    { name: 'Candlelit Kitchen', bpm: 90, root: 11, mode: 'major', swing: 54 },
    { name: 'Golden Records', bpm: 92, root: 4, mode: 'major', swing: 53 },
    { name: 'Hometown Love', bpm: 86, root: 9, mode: 'major', swing: 56 },
    { name: 'Window Seat Sunday', bpm: 95, root: 2, mode: 'major', swing: 52 },
    { name: 'Warm Embrace', bpm: 83, root: 7, mode: 'minor', swing: 57 },
    { name: 'Satin Sunrise', bpm: 89, root: 0, mode: 'minor', swing: 55 },
  ],
  (spec, rng) => {
    const [k1, k2] = chooseN(rng, KICKS, 2) as [string, string];
    const hats = choose(rng, HATS);
    const chords = spec.mode === 'major' ? choose(rng, PROGS.slice(0, 4)) : PROGS[4]!;
    const [c1, c2] = chooseN(rng, COMPS, 2) as [string, string];
    const scale = spec.mode === 'major' ? SCALES.major : SCALES.minor;
    const lead = melody(rng, choose(rng, ['x---x-x-x-------', '....x---x-x-x---', 'x-x-x---x---....']), scale, { low: 7, high: 14, maxStep: 2 });
    const v1 = { kick: k1, snap: '....x.......x...', hat: hats, pad: chordLine('x---------------'), keys: chordLine(c1), bass: bassFromKick(k1, [0, 0, 7, 12], rng, 6) };
    const v2 = { ...v1, kick: k2, keys: chordLine(c2), bass: bassFromKick(k2, [0, 7, 5, 4], rng, 6), lead, clap: '....x.......x...' };
    const v3 = { ...v1, snap: '....x.......x..x', shaker: 'x.x.x.x.x.x.x.x.', pluck: melody(rng, 'x.x.x.x.x.x.x.x.', [0, 3, 7, 10, 12], { low: 0, high: 6, maxStep: 1 }) };
    return {
      swing: spec.swing ?? 55,
      chords,
      variations: [v1, v2, v3],
      fill: { snap: '....x.......xxxx', kick: 'X.........x...x.' },
      breakdown: { pad: chordLine('x---------------'), lead, snap: '....x.......x...' },
      intro: { pad: chordLine('x---------------'), keys: chordLine(c1) },
      voices: {
        kick: { tune: vary(rng, 0.85, 0.05), decay: 0.5, amount: 0.1, gain: 0.75 },
        snap: { gain: 0.42, cutoff: vary(rng, 2400, 300) },
        clap: { gain: 0.25, decay: 0.15 },
        hat: { decay: 0.04, cutoff: 7000, gain: 0.11 },
        shaker: { gain: 0.09 },
        pad: { cutoff: vary(rng, 1800, 400), gain: 0.032, attack: 0.5, spread: 12 },
        keys: { ratio: 1, amount: vary(rng, 1.3, 0.3), decay: 1.8, gain: 0.11 },
        bass: { wave: 'sine', cutoff: 500, amount: 0.5, gain: 0.55, decay: 0.8 },
        lead: { wave: 'sine', glide: 0.06, amount: 16, gain: 0.06, cutoff: 3000 },
        pluck: { wave: 'triangle', cutoff: 1400, decay: 0.3, gain: 0.07 },
      },
      fx: { lowpass: vary(rng, 11000, 2500), sidechain: 0.08, wobble: { depth: 4, rate: 0.3 } },
    };
  },
);
