/** Lo-fi (70-88 BPM): heavy swing, crackle, warm Rhodes, tape wobble. */
import { defineCategory, sprinkle, chordLine, choose, chooseN, vary, bassFromKick, melody, SCALES, line } from './factory';
import type { Chord } from './dsl';

const KICKS = ['X.......x.x.....', 'X......x..x.....', 'X.........x..x..', 'X..x......x.....', 'X.....x...x...x.'];
const SNARES = ['....X.......X...', '....x.......x..o', '....X..o....X...'];
const HATS = ['x.x.x.x.x.x.x.x.', 'x.o.x.o.x.o.x.o.', 'xox.xox.xox.xoxo', 'x...x...x...x...'];
const PROGS: Chord[][] = [
  [{ root: 0, type: 'M7' }, { root: 9, type: 'm7' }, { root: 2, type: 'm7' }, { root: 7, type: '7' }],
  [{ root: 2, type: 'm9' }, { root: 7, type: '9' }, { root: 0, type: 'M9' }, { root: 0, type: 'M9' }],
  [{ root: 0, type: 'm9' }, { root: 5, type: 'm9' }, { root: 10, type: '9' }, { root: 3, type: 'M7' }],
  [{ root: 0, type: 'M7' }, { root: 4, type: 'm7' }, { root: 5, type: 'M7' }, { root: 7, type: '6' }],
  [{ root: 0, type: 'm7' }, { root: 8, type: 'M7' }, { root: 5, type: 'm9' }, { root: 7, type: 'm7' }],
];
const COMPS = ['x-------x-------', 'x-----x-----x---', 'x---..x-x---....', 'x-------..x-x---', 'x--x--x---x-----'];

export const lofi = defineCategory(
  'lofi',
  false,
  [
    { name: 'Rainy Window Seat', bpm: 78, root: 5, mode: 'major', swing: 64 },
    { name: 'Cassette Daydream', bpm: 72, root: 0, mode: 'major', swing: 66 },
    { name: 'Sunday Pages', bpm: 84, root: 7, mode: 'major', swing: 62 },
    { name: 'Warm Static', bpm: 75, root: 10, mode: 'minor', swing: 65 },
    { name: 'Library Hours', bpm: 80, root: 3, mode: 'major', swing: 63 },
    { name: 'Slow Kettle', bpm: 70, root: 8, mode: 'major', swing: 67 },
    { name: 'Paper Lanterns', bpm: 86, root: 2, mode: 'minor', swing: 61 },
    { name: 'Afternoon Nap', bpm: 74, root: 9, mode: 'minor', swing: 66 },
    { name: 'Faded Polaroid', bpm: 82, root: 4, mode: 'major', swing: 64 },
    { name: 'Soft Focus Lens', bpm: 88, root: 11, mode: 'minor', swing: 60 },
  ],
  (spec, rng) => {
    const [k1, k2] = chooseN(rng, KICKS, 2) as [string, string];
    const snare = choose(rng, SNARES);
    const hats = choose(rng, HATS);
    const chords = spec.mode === 'major' ? choose(rng, [PROGS[0]!, PROGS[1]!, PROGS[3]!]) : choose(rng, [PROGS[2]!, PROGS[4]!]);
    const [c1, c2] = chooseN(rng, COMPS, 2) as [string, string];
    const scale = spec.mode === 'major' ? SCALES.major : SCALES.dorian;
    const lead = melody(rng, choose(rng, ['x--.x-..x---....', '..x-x-..x--.x...', 'x---x---x-x-x---', '....x-x-x---....']), scale, { low: 7, high: 15, maxStep: 2 });
    const backbeat = rng() < 0.5 ? 'snare' : 'rim';
    const v1 = { kick: k1, [backbeat]: snare, hat: hats, keys: chordLine(c1), bass: bassFromKick(k1, [0, 0, 7, 5], rng, 4) };
    const v2 = { ...v1, kick: k2, keys: chordLine(c2), bass: bassFromKick(k2, [0, 12, 7, 0], rng, 4), lead, shaker: sprinkle(rng, '................', 'x', 0.3) };
    const v3 = { ...v1, lead, hat: 'x...x...x...x...' };
    return {
      swing: spec.swing ?? 64,
      chords,
      variations: [v1, v2, v3],
      fill: { [backbeat]: '....X.......XoXo', kick: 'X.......x.x...x.' },
      breakdown: { keys: chordLine('x---------------'), lead, sub: line('x---------------', [0]) },
      intro: { keys: chordLine(c1), hat: 'x...x...x...x...' },
      voices: {
        kick: { tune: vary(rng, 0.9, 0.05), decay: 0.38, amount: 0.15, gain: 0.85 },
        snare: { tune: 0.9, decay: 0.22, cutoff: 900, gain: 0.4, amount: 0.4 },
        rim: { gain: 0.32, tune: 0.9 },
        hat: { decay: 0.05, cutoff: 5500, gain: 0.14 },
        shaker: { gain: 0.1 },
        keys: { ratio: 1, amount: vary(rng, 1.1, 0.3), decay: 2.2, gain: 0.12, cutoff: 2600 },
        bass: { wave: 'sine', cutoff: 400, amount: 0.6, gain: 0.55 },
        lead: { wave: 'triangle', glide: 0.05, amount: 12, cutoff: 2000, gain: 0.07 },
        sub: { gain: 0.35 },
      },
      fx: { crackle: vary(rng, 0.8, 0.15), wobble: { depth: vary(rng, 18, 8), rate: vary(rng, 0.7, 0.3) }, lowpass: vary(rng, 4500, 1200), sidechain: 0.1 },
    };
  },
);
