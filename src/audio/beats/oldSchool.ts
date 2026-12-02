/** Old School / Breakbeat (95-110 BPM): break-style drums, scratch-like noise stabs. */
import { defineCategory, sprinkle, put, chordLine, choose, chooseN, vary, line } from './factory';
import type { Chord } from './dsl';

const BREAKS = [
  ['X.x...X...X..x..', '....X..o.o..X..o'],
  ['X.X.......X.x...', '....X.......X.oo'],
  ['X.....X.X.....x.', '....X..o....X...'],
  ['X..X......X.X...', '....X.....o.X..o'],
  ['X.x...x...X.....', '....X..oo...X.o.'],
] as const;
const HATS = ['x.x.x.x.x.x.x.x.', 'x.x.x.X.x.x.x.X.', 'xxx.xxx.xxx.xxx.'];
const PROGS: Chord[][] = [
  [{ root: 0, type: 'm7' }],
  [{ root: 0, type: '7' }, { root: 5, type: '7' }],
  [{ root: 0, type: 'm7' }, { root: 10, type: 'M' }, { root: 8, type: 'M' }, { root: 10, type: 'M' }],
  [{ root: 0, type: 'm' }, { root: 3, type: 'M' }],
];
const STABS = ['x.......x.x.....', '......x.......x.', 'x.....x.........', '..........x.x...'];

export const oldSchool = defineCategory(
  'old-school',
  false,
  [
    { name: 'Block Party Flyer', bpm: 100, root: 7, mode: 'minor', swing: 54 },
    { name: 'Cardboard Spin', bpm: 105, root: 2, mode: 'minor', swing: 52 },
    { name: 'Boombox Shoulder', bpm: 96, root: 9, mode: 'dorian', swing: 56 },
    { name: 'Subway Car Paint', bpm: 108, root: 4, mode: 'minor', swing: 52 },
    { name: 'Breakdance Circle', bpm: 110, root: 0, mode: 'dorian', swing: 51 },
    { name: 'Fat Laces', bpm: 98, root: 5, mode: 'minor', swing: 55 },
    { name: 'Park Jam Cable', bpm: 102, root: 10, mode: 'dorian', swing: 53 },
    { name: 'Turntable Prayer', bpm: 95, root: 3, mode: 'minor', swing: 57 },
    { name: 'Mixtape Hustle', bpm: 106, root: 8, mode: 'minor', swing: 52 },
    { name: 'Cassette Rewind', bpm: 103, root: 1, mode: 'dorian', swing: 54 },
  ],
  (spec, rng) => {
    const [b1, b2] = chooseN(rng, BREAKS, 2);
    const hats = choose(rng, HATS);
    const chords = choose(rng, PROGS);
    const [s1, s2] = chooseN(rng, STABS, 2) as [string, string];
    const bassNotes = choose(rng, [[0, 0, 12, 10], [0, 7, 10, 12], [0, 3, 5, 7]]);
    const scratchAt = put('.'.repeat(16), [choose(rng, [14, 6, 10])], 'x');
    const v1 = {
      kick: b1![0],
      snare: sprinkle(rng, b1![1], 'o', 0.05, [4, 12]),
      hat: hats,
      ohat: '......x.......x.',
      bass: line('x.x...x..xx.....'.slice(0, 16), bassNotes),
      brass: chordLine(s1),
    };
    const v2 = { ...v1, kick: b2![0], snare: b2![1], scratch: scratchAt, brass: chordLine(s2), bass: line('x..x..x.x.x.....', bassNotes) };
    const v3 = { ...v1, scratch: put('.'.repeat(16), [6, 14], 'x'), brass: undefined, tom: '..........e.c...' };
    return {
      swing: spec.swing ?? 53,
      chords,
      variations: [v1, v2, v3],
      fill: { snare: '....X..o.oXoXXXX', scratch: '........x...x...' },
      breakdown: { kick: 'X.......X.......', scratch: '..x.....x.x.....', hat: hats },
      intro: { hat: hats, scratch: '............x...' },
      voices: {
        kick: { tune: vary(rng, 1.05, 0.05), decay: 0.32, amount: 0.6, gain: 0.85 },
        snare: { tune: vary(rng, 1.05, 0.08), decay: 0.2, cutoff: 1600, amount: 0.8 },
        hat: { decay: 0.045, gain: 0.15 },
        ohat: { decay: 0.22, gain: 0.12 },
        bass: { wave: 'sawtooth', cutoff: 550, amount: 1.8, gain: 0.3, decay: 0.28 },
        brass: { cutoff: vary(rng, 2600, 500), decay: 0.2, gain: 0.06 },
        scratch: { gain: 0.22, decay: vary(rng, 0.16, 0.04) },
        tom: { gain: 0.4 },
      },
      fx: { crackle: vary(rng, 0.2, 0.1), lowpass: 12000, drive: 0.12 },
    };
  },
);
