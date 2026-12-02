/** West Coast / G-Funk (88-98 BPM): whiny synth lead, funky bass, claps. */
import { defineCategory, sprinkle, chordLine, choose, chooseN, vary, line, melody, SCALES } from './factory';
import type { Chord } from './dsl';

const KICKS = ['X......x.XX.....', 'X.....x...X..x..', 'X......X..X.x...', 'X..x...x..X.....', 'X.x....x..X...x.'];
const HATS = ['xxxxxxxxxxxxxxxx', 'x.xxx.xxx.xxx.xx', 'x.x.x.x.x.x.x.x.'];
const BASS = [
  ['x.x...x.xx..x...', [0, 12, 10, 7, 0, 3]],
  ['x..x.x..x.x..x..', [0, 0, 12, 10, 7, 5]],
  ['x-.xx-..x-.x.x-.', [0, 7, 12, 0, 10, 7]],
  ['x...x.x.x..x.x..', [0, 3, 5, 7, 10, 12]],
] as const;
const PROGS: Chord[][] = [
  [{ root: 0, type: 'm7' }, { root: 5, type: '9' }],
  [{ root: 0, type: 'm7' }, { root: 10, type: '7' }, { root: 8, type: 'M7' }, { root: 7, type: '7' }],
  [{ root: 0, type: '9' }, { root: 5, type: '9' }],
  [{ root: 0, type: 'm9' }, { root: 3, type: 'M7' }, { root: 5, type: '7' }, { root: 7, type: 'm7' }],
];
const LEADS = ['x---~-------....', 'x-------~---x---', '....x---~---~---', 'x---x---~-------', 'x-~-----x---~---'];

export const westCoast = defineCategory(
  'west-coast',
  false,
  [
    { name: 'Sunset Cruiser', bpm: 92, root: 7, mode: 'dorian', swing: 56 },
    { name: 'Palm Shadow Bounce', bpm: 95, root: 2, mode: 'dorian', swing: 54 },
    { name: 'Lowrider Lullaby', bpm: 88, root: 9, mode: 'minor', swing: 57 },
    { name: 'Boulevard Glow', bpm: 94, root: 4, mode: 'dorian', swing: 55 },
    { name: 'Hydraulic Sunday', bpm: 90, root: 11, mode: 'minor', swing: 58 },
    { name: 'Pacific Haze', bpm: 97, root: 0, mode: 'dorian', swing: 53 },
    { name: 'Chrome Rim Shine', bpm: 93, root: 5, mode: 'minor', swing: 56 },
    { name: 'Coastline Drive', bpm: 96, root: 10, mode: 'dorian', swing: 54 },
    { name: 'Backyard Grill', bpm: 89, root: 3, mode: 'minor', swing: 57 },
    { name: 'Swap Meet Strut', bpm: 98, root: 8, mode: 'dorian', swing: 52 },
  ],
  (spec, rng) => {
    const [k1, k2] = chooseN(rng, KICKS, 2) as [string, string];
    const hats = choose(rng, HATS);
    const chords = choose(rng, PROGS);
    const [b1, b2] = chooseN(rng, BASS, 2);
    const scale = SCALES.pent;
    const [l1, l2] = chooseN(rng, LEADS, 2) as [string, string];
    const lead1 = melody(rng, l1 + l2, scale, { low: 5, high: 11, maxStep: 2 });
    const lead2 = melody(rng, l2 + l1, scale, { low: 5, high: 11, maxStep: 2 });
    const v1 = {
      kick: k1,
      clap: '....X.......X...',
      snare: rng() < 0.5 ? '....x.......x...' : undefined,
      hat: hats,
      bass: line(b1![0], [...b1![1]]),
      lead: lead1,
      pad: chordLine('x-------x-------'),
    };
    const v2 = { ...v1, kick: k2, bass: line(b2![0], [...b2![1]]), lead: lead2, ohat: '..x.......x.....' };
    const v3 = { ...v1, lead: undefined, keys: chordLine('..x...x...x...x.'), shaker: sprinkle(rng, 'x.x.x.x.x.x.x.x.', 'x', 0.5) };
    return {
      swing: spec.swing ?? 55,
      chords,
      variations: [v1, v2, v3],
      fill: { clap: '....X.......XXXX', kick: 'X......x.XX.X.X.' },
      breakdown: { pad: chordLine('x---------------'), lead: lead1, hat: 'x.x.x.x.x.x.x.x.' },
      intro: { pad: chordLine('x---------------'), lead: lead1 },
      voices: {
        kick: { tune: vary(rng, 1, 0.05), decay: 0.4, amount: 0.45, gain: 0.85 },
        clap: { cutoff: vary(rng, 1200, 150), decay: 0.2, gain: 0.5 },
        snare: { decay: 0.12, gain: 0.25 },
        hat: { decay: 0.035, gain: 0.12 },
        ohat: { decay: 0.2, gain: 0.1 },
        bass: { wave: choose(rng, ['sawtooth', 'square'] as const), cutoff: vary(rng, 650, 150), amount: 2.2, gain: 0.3, decay: 0.3 },
        lead: { wave: choose(rng, ['sine', 'triangle'] as const), glide: vary(rng, 0.12, 0.04), amount: 30, cutoff: 4000, gain: 0.075, octave: 12 },
        pad: { cutoff: 1500, gain: 0.03, attack: 0.25 },
        keys: { ratio: 1, decay: 0.6, gain: 0.1 },
        shaker: { gain: 0.1 },
      },
      fx: { lowpass: 13000, sidechain: 0.12 },
    };
  },
);
