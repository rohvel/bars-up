/** Jazz Rap (84-94 BPM): walking bass, brushed hats, 7th and 9th chords. */
import { defineCategory, sprinkle, chordLine, choose, chooseN, vary, line, melody, SCALES } from './factory';
import type { Chord } from './dsl';

const KICKS = ['X.........x.....', 'X......x..x.....', 'X.....x...x..x..', 'X..x......x.....'];
const RIDES = ['x..xx..xx..xx..x', 'x.oxx.oxx.oxx.ox', 'x..x.x..x..x.x..'];
const WALKS = [
  [0, 4, 7, 10],
  [0, 7, 5, 4],
  [0, 3, 7, 6],
  [0, 10, 7, 4],
  [0, 2, 3, 5],
  [0, 12, 10, 7],
];
const PROGS: Chord[][] = [
  [{ root: 2, type: 'm9' }, { root: 7, type: '9' }, { root: 0, type: 'M9' }, { root: 9, type: '7' }],
  [{ root: 0, type: 'm9' }, { root: 5, type: '9' }, { root: 10, type: 'M7' }, { root: 3, type: 'M9' }],
  [{ root: 0, type: 'M7' }, { root: 9, type: 'm7' }, { root: 2, type: 'm9' }, { root: 7, type: '9' }],
  [{ root: 4, type: 'm7b5' }, { root: 9, type: '7' }, { root: 2, type: 'm9' }, { root: 2, type: 'm9' }],
  [{ root: 0, type: 'm11' }, { root: 5, type: 'm9' }],
];
const COMPS = ['..x-....x-......', 'x--...x-..x-....', '...x-...x--.....', 'x-..x-......x-..'];

export const jazzRap = defineCategory(
  'jazz-rap',
  false,
  [
    { name: 'Smoky Lounge', bpm: 88, root: 5, mode: 'major', swing: 62 },
    { name: 'Upright Thoughts', bpm: 90, root: 10, mode: 'major', swing: 60 },
    { name: 'Brushstroke', bpm: 84, root: 3, mode: 'major', swing: 64 },
    { name: 'Midnight Quartet', bpm: 92, root: 8, mode: 'major', swing: 59 },
    { name: 'Velvet Seventh', bpm: 86, root: 1, mode: 'minor', swing: 63 },
    { name: 'Bookshop Jazz', bpm: 94, root: 0, mode: 'major', swing: 58 },
    { name: 'Uptown Stroll', bpm: 89, root: 7, mode: 'major', swing: 61 },
    { name: 'Cool Breeze Cipher', bpm: 91, root: 2, mode: 'minor', swing: 60 },
    { name: 'Saxless Sunday', bpm: 85, root: 9, mode: 'major', swing: 63 },
    { name: 'Ninth Floor Walkup', bpm: 93, root: 4, mode: 'minor', swing: 59 },
  ],
  (spec, rng) => {
    const [k1, k2] = chooseN(rng, KICKS, 2) as [string, string];
    const ride = choose(rng, RIDES);
    const chords = spec.mode === 'major' ? choose(rng, [PROGS[0]!, PROGS[2]!, PROGS[3]!]) : choose(rng, [PROGS[1]!, PROGS[4]!]);
    const [w1, w2] = chooseN(rng, WALKS, 2) as [number[], number[]];
    const [c1, c2] = chooseN(rng, COMPS, 2) as [string, string];
    const walk = 'x---x---x---x---';
    const horn = melody(rng, choose(rng, ['x--.x-x-x---....', '....x-x-x--.x---', 'x-x-x---..x-x---']), spec.mode === 'major' ? SCALES.major : SCALES.dorian, { low: 7, high: 14, maxStep: 2 });
    const v1 = { kick: k1, rim: '....x.......x...', brush: '....x.......x...', hat: ride, bass: line(walk, w1), keys: chordLine(c1) };
    const v2 = { ...v1, kick: k2, bass: line(walk, w2), keys: chordLine(c2), lead: horn };
    const v3 = { ...v1, bass: line('x---x---x--xx---', [...w1, w1[0]! + 12]), snare: sprinkle(rng, '....o.......o...', 'o', 0.1) };
    return {
      swing: spec.swing ?? 61,
      chords,
      variations: [v1, v2, v3],
      fill: { snare: '....o.o.o.ooxoXo', tom: '..........c.a...' },
      breakdown: { keys: chordLine('x---------------'), bass: line(walk, w1), brush: 'x...x...x...x...' },
      intro: { keys: chordLine(c1), brush: 'x...x...x...x...', hat: ride },
      voices: {
        kick: { tune: 0.95, decay: 0.3, amount: 0.15, gain: 0.7 },
        rim: { gain: 0.28, tune: 0.95 },
        brush: { gain: 0.18, decay: 0.16 },
        hat: { decay: 0.12, cutoff: 6000, gain: 0.1 },
        snare: { decay: 0.12, gain: 0.25, cutoff: 1400 },
        bass: { wave: 'triangle', cutoff: 600, amount: 0.8, gain: 0.55, decay: 0.42 },
        keys: { ratio: 1, amount: vary(rng, 1.2, 0.3), decay: 1.4, gain: 0.11, cutoff: 3500 },
        lead: { wave: 'triangle', glide: 0.03, amount: 14, cutoff: 2600, gain: 0.06 },
        tom: { gain: 0.3 },
      },
      fx: { crackle: vary(rng, 0.35, 0.15), lowpass: vary(rng, 8000, 2000), wobble: { depth: 5, rate: 0.4 } },
    };
  },
);
