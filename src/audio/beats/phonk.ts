/** Phonk / Memphis (125-140 BPM, half-time): pitched cowbell, distorted 808, choppy synth textures. */
import { defineCategory, put, chordLine, choose, chooseN, vary, slideLine } from './factory';
import type { Chord } from './dsl';

const KICKS = [
  'X.......x.......X.......x.......',
  'X.....x...x.....X.....x...x.....',
  'X.......X..x....X.......x..x....',
  'X..x....x.......X..x....x.....x.',
];
const COWBELLS = [
  'a..a..e.a..a..g.a..a..e.a..c..d.',
  'e.e.d.c.a...a.c.e.e.d.c.a...g...',
  'a.a.a.e.a.a.a.f.a.a.a.e.c.c.d.e.',
  'h..e..d.c..a..c.h..e..d.c..d..e.',
  'a...e...a...e.f.a...e...c.d.e...',
];
const HATS = ['x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.', 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', 'x.x.xxx.x.x.xxx.x.x.xxx.x.x.r.r.'];
const PROGS: Chord[][] = [
  [{ root: 0, type: 'm' }, { root: 8, type: 'M' }, { root: 10, type: 'M' }, { root: 7, type: 'm' }],
  [{ root: 0, type: 'm' }, { root: 0, type: 'm' }, { root: 5, type: 'm' }, { root: 7, type: 'm' }],
  [{ root: 0, type: 'm' }, { root: 1, type: 'M' }],
];
const CHOPS = ['x.x.....x.x.....x.x.....x.x.x.x.', 'x...x.x.....x...x...x.x.....x...', 'x.xx..x.x.xx..x.x.xx..x.x.xx....'];

export const phonk = defineCategory(
  'phonk',
  true,
  [
    { name: 'Midnight Drift', bpm: 130, root: 4, mode: 'minor' },
    { name: 'Cowbell Cult', bpm: 135, root: 9, mode: 'minor' },
    { name: 'Memphis Fog', bpm: 128, root: 2, mode: 'minor' },
    { name: 'Smoke Show', bpm: 138, root: 7, mode: 'minor' },
    { name: 'Haunted Highway', bpm: 125, root: 0, mode: 'minor' },
    { name: 'Cassette Curse', bpm: 132, root: 5, mode: 'minor' },
    { name: 'Neon Hearse', bpm: 140, root: 10, mode: 'minor' },
    { name: 'Burnout Hymn', bpm: 127, root: 3, mode: 'minor' },
    { name: 'Black Sedan', bpm: 134, root: 8, mode: 'minor' },
    { name: 'Trunk Rattle', bpm: 136, root: 1, mode: 'minor' },
  ],
  (_spec, rng) => {
    const [k1, k2] = chooseN(rng, KICKS, 2) as [string, string];
    const [c1, c2] = chooseN(rng, COWBELLS, 2) as [string, string];
    const hats = choose(rng, HATS);
    const chords = choose(rng, PROGS);
    const chop = choose(rng, CHOPS);
    const notes808 = choose(rng, [[0], [0, 0, 7], [0, 3, 0, -2], [0, 12, 0, 10]]);
    const stab = rng() < 0.5 ? 'brass' : 'pluck';
    const v1 = { kick: k1, clap: '........X...............X.......', hat: hats, cowbell: c1, '808': slideLine(rng, k1, notes808, 0.15, 6), [stab]: chordLine(chop) };
    const v2 = { ...v1, kick: k2, cowbell: c2, '808': slideLine(rng, k2, notes808, 0.2, 6), snare: put('.'.repeat(32), [8, 24], 'x') };
    return {
      swing: 50,
      chords,
      variations: [v1, v2],
      fill: { clap: '........X.......X.X.X.X.XXXXXXXX', hat: 'x.x.x.x.x.x.x.x.RRRRRRRRRRRRRRRR' },
      breakdown: { cowbell: c1, [stab]: chordLine(chop), hat: 'x.......x.......x.......x.......' },
      intro: { cowbell: c1, hat: hats },
      voices: {
        kick: { tune: 0.9, decay: 0.4, amount: 0.8, gain: 0.8 },
        clap: { cutoff: 1500, decay: 0.18, gain: 0.5 },
        snare: { tune: 1.3, decay: 0.12, gain: 0.35 },
        hat: { decay: 0.03, cutoff: 7500, gain: 0.13 },
        cowbell: { tune: vary(rng, 1, 0.08), decay: vary(rng, 0.22, 0.05), gain: 0.18 },
        '808': { decay: 1.4, amount: vary(rng, 0.85, 0.1), gain: 0.62, cutoff: 1600 },
        brass: { cutoff: 2000, decay: 0.14, gain: 0.05 },
        pluck: { wave: 'square', cutoff: 700, decay: 0.16, gain: 0.08 },
      },
      fx: { drive: vary(rng, 0.25, 0.1), crackle: vary(rng, 0.25, 0.15), lowpass: vary(rng, 9000, 2000), sidechain: 0.3 },
    };
  },
);
