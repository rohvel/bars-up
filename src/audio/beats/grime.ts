/** Grime (138-142 BPM, half-time): square-wave bass, sparse percussion, 8-bar phrases. */
import { defineCategory, put, choose, chooseN, vary, line, melody, SCALES } from './factory';
import type { Chord } from './dsl';

const KICKS = [
  'X...............x.........x.....',
  'X.........x.....................',
  'X.......x.............x.........',
  'X.............x.....x...........',
];
const SNARES = ['........X...............X.......', '........X...............X.....x.', '........X.......x.......X.......'];
const HATS = ['....x.......x.......x.......x...', 'x.......x...x...x.......x...x...', '..x...x...x...x...x...x...x...x.', '................................'];
const BASSLINES = [
  'x.....x.....x...x.....x...x.....',
  'x-----x-x-----x-x---x---x-------',
  'x.x.....x.x.....x.x.....x.x.x...',
  'x---------x-----x---------x--x--',
];
const PROGS: Chord[][] = [
  [{ root: 0, type: 'm' }],
  [{ root: 0, type: 'm' }, { root: 0, type: 'm' }, { root: 3, type: 'M' }, { root: 5, type: 'm' }],
  [{ root: 0, type: 'm' }, { root: 10, type: 'M' }],
  [{ root: 0, type: 'm' }, { root: 1, type: 'M' }, { root: 0, type: 'm' }, { root: 8, type: 'M' }],
];

export const grime = defineCategory(
  'grime',
  true,
  [
    { name: 'Estate Signal', bpm: 140, root: 6, mode: 'minor' },
    { name: 'Pirate Frequency', bpm: 139, root: 1, mode: 'minor' },
    { name: 'Tower Block Twelve', bpm: 141, root: 8, mode: 'minor' },
    { name: 'Square Wave Season', bpm: 140, root: 3, mode: 'minor' },
    { name: 'Rewind Selector', bpm: 142, root: 10, mode: 'minor' },
    { name: 'Cold Feet Riddim', bpm: 138, root: 5, mode: 'minor' },
    { name: 'Top Floor Radio', bpm: 140, root: 0, mode: 'minor' },
    { name: 'Static Riddim', bpm: 141, root: 7, mode: 'minor' },
    { name: 'Bus Stop Bars', bpm: 139, root: 2, mode: 'minor' },
    { name: 'Grey Matter Dub', bpm: 142, root: 11, mode: 'minor' },
  ],
  (_spec, rng) => {
    const [k1, k2] = chooseN(rng, KICKS, 2) as [string, string];
    const snare = choose(rng, SNARES);
    const [h1, h2] = chooseN(rng, HATS, 2) as [string, string];
    const chords = choose(rng, PROGS);
    const bl = choose(rng, BASSLINES);
    const bassNotes = choose(rng, [[0, 12, 0, 10], [0, 0, 12, 7], [0, 3, 0, 12], [0, 7, 10, 12]]);
    const stab = melody(rng, choose(rng, ['x...x.....x.....x...x.....x.....', 'x.x.......x.x.......x.x.....x...', '..x...x.......x...x...x...x.....']), SCALES.minor, { low: 7, high: 14, maxStep: 3 });
    const v1 = { kick: k1, snare, hat: h1, bass: line(bl, bassNotes), sub: line('x-------------------------------', [0]), pluck: stab };
    const v2 = { ...v1, kick: k2, hat: h2, rim: put('.'.repeat(32), [12, 28], 'x'), clap: snare };
    const v3 = { ...v1, pluck: undefined, bell: stab };
    return {
      swing: 50,
      chords,
      variations: [v1, v2, v3],
      fill: { snare: '........X.......X...X...X.X.XXXX', tom: '................e...c...a.a.a...' },
      breakdown: { bass: line(bl, bassNotes), hat: h1 },
      intro: { pluck: stab, hat: '....x.......x.......x.......x...' },
      voices: {
        kick: { tune: 0.95, decay: 0.3, amount: 0.5, gain: 0.8 },
        snare: { tune: vary(rng, 1.2, 0.1), decay: 0.14, cutoff: 2000 },
        clap: { decay: 0.12, gain: 0.3 },
        hat: { decay: 0.03, gain: 0.14 },
        rim: { gain: 0.3 },
        bass: { wave: 'square', cutoff: vary(rng, 900, 250), amount: 2.5, gain: 0.28, decay: 0.35 },
        sub: { gain: 0.32 },
        pluck: { wave: 'square', cutoff: vary(rng, 1200, 300), decay: 0.22, gain: 0.08 },
        bell: { ratio: 2, decay: 0.8, gain: 0.07 },
        tom: { gain: 0.35, tune: 1.4 },
      },
      fx: { lowpass: 15000, sidechain: 0.1 },
    };
  },
);
