/** Trap (130-150 BPM, half-time): hat rolls and triplets, long 808s, dark bells. 32 steps per lane bar. */
import { defineCategory, sprinkle, put, chordLine, choose, chooseN, vary, slideLine, melody, SCALES, randomRhythm } from './factory';
import type { Chord } from './dsl';

const KICKS = [
  'X.........x.....X.....x...x.....',
  'X......x..x.....X.........x..x..',
  'X.........X.x...X.......x.......',
  'X..x......x.....X..x.......x....',
  'X.......x.x.....X.......x...x...',
  'X.....x...x.....X.x.......x.....',
];
const SNARE = '........X...............X.......';
const HATS = [
  'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.',
  'x.x.x.x.x.x.R...x.x.x.x.x.3.x.x.',
  'xxx.x.x.x.xxx.x.x.x.x.x.r.x.x.x.',
  'x.x.r.x.x.x.x.x.x.x.r.x.3.x.x.x.',
  'x.xxx.x.x.x.x.rRx.xxx.x.x.x.3.x.',
  '3.x.x.x.3.x.x.x.3.x.x.x.R.x.r.x.',
];
const PROGS: Chord[][] = [
  [{ root: 0, type: 'm' }, { root: 8, type: 'M' }, { root: 3, type: 'M' }, { root: 10, type: 'M' }],
  [{ root: 0, type: 'm' }, { root: 0, type: 'm' }, { root: 8, type: 'M' }, { root: 7, type: 'm' }],
  [{ root: 0, type: 'm' }, { root: 5, type: 'm' }, { root: 8, type: 'M' }, { root: 7, type: 'm' }],
  [{ root: 0, type: 'm' }, { root: 1, type: 'M' }],
  [{ root: 0, type: 'm7' }, { root: 10, type: 'M' }, { root: 8, type: 'M7' }, { root: 10, type: 'M' }],
];

export const trap = defineCategory(
  'trap',
  true,
  [
    { name: 'Neon Ledger', bpm: 140, root: 1, mode: 'minor' },
    { name: 'Penthouse Static', bpm: 135, root: 6, mode: 'minor' },
    { name: 'Late Checkout', bpm: 145, root: 9, mode: 'minor' },
    { name: 'Red Eye Lounge', bpm: 130, root: 4, mode: 'minor' },
    { name: 'Chrome Halo', bpm: 150, root: 11, mode: 'minor' },
    { name: 'Marble Staircase', bpm: 138, root: 2, mode: 'minor' },
    { name: 'Frostbite Receipt', bpm: 142, root: 7, mode: 'minor' },
    { name: 'Gold Leaf Gate', bpm: 133, root: 0, mode: 'minor' },
    { name: 'Cashmere Thunder', bpm: 147, root: 5, mode: 'minor' },
    { name: 'Vault Door Choir', bpm: 136, root: 10, mode: 'minor' },
  ],
  (_spec, rng) => {
    const [k1, k2] = chooseN(rng, KICKS, 2) as [string, string];
    const [h1, h2] = chooseN(rng, HATS, 2) as [string, string];
    const chords = choose(rng, PROGS);
    const notes808 = choose(rng, [[0], [0, 0, 12], [0, 7, 0, 10], [0, 12, 10, 7], [0, 3, 0, -2]]);
    const bellRhythm = choose(rng, [
      'x..x..x...x.x...x..x..x...x.....',
      'x...x...x.x.x...x...x...x.x.....',
      'x.....x.....x...x.x...x.....x...',
      'x..x..x..x..x.x.x..x..x..x..x...',
    ]);
    const bellScale = choose(rng, [SCALES.minor, SCALES.pent]);
    const bell = melody(rng, bellRhythm, bellScale, { low: 3, high: 11, maxStep: 2 });
    const bell2 = melody(rng, bellRhythm, bellScale, { low: 3, high: 11, maxStep: 3 });
    const clapOrSnare = rng() < 0.5 ? 'clap' : 'snare';
    const v1 = {
      kick: k1,
      [clapOrSnare]: SNARE,
      hat: h1,
      '808': slideLine(rng, k1, notes808, 0.25, 7),
      bell,
      pad: rng() < 0.5 ? chordLine('x-------------------------------') : undefined,
    };
    const v2 = {
      ...v1,
      kick: k2,
      hat: h2,
      '808': slideLine(rng, k2, notes808, 0.35, 6),
      bell: bell2,
      ohat: put('.'.repeat(32), [choose(rng, [12, 28, 20])], 'x'),
    };
    const v3 = { ...v1, hat: sprinkle(rng, h1, 'r', 0.05), rim: randomRhythm(rng, 32, 0.06, 0, [8, 24]).replace(/-/g, '.') };
    const fill = {
      hat: 'x.x.x.x.x.x.x.x.RRRRrrrrRRRRrrrr',
      [clapOrSnare]: '........X...............X.X.XXXX',
    };
    return {
      swing: Math.round(vary(rng, 51, 1)),
      chords,
      variations: rng() < 0.5 ? [v1, v2] : [v1, v2, v3],
      fill,
      breakdown: { bell, pad: chordLine('x-------------------------------'), hat: 'x...x...x...x...x...x...x...x...' },
      intro: { bell, hat: h1 },
      voices: {
        kick: { tune: vary(rng, 0.95, 0.05), decay: 0.35, amount: 0.6, gain: 0.8 },
        snare: { tune: vary(rng, 1.15, 0.1), decay: 0.2, cutoff: 1800 },
        clap: { cutoff: vary(rng, 1300, 200), decay: 0.22, gain: 0.55 },
        hat: { decay: vary(rng, 0.035, 0.008), cutoff: 8000, gain: 0.17 },
        ohat: { decay: 0.25, gain: 0.13 },
        '808': { decay: vary(rng, 1.6, 0.3), amount: vary(rng, 0.45, 0.15), glide: 0.08, gain: 0.75, cutoff: 1100 },
        bell: { ratio: choose(rng, [3.5, 2.0, 4.0]), decay: vary(rng, 1.4, 0.4), amount: 2, gain: 0.09 },
        pad: { cutoff: 900, gain: 0.03, attack: 0.6 },
        rim: { gain: 0.25 },
      },
      fx: { sidechain: 0.25, lowpass: 16000 },
    };
  },
);
