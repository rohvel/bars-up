/** Boom Bap (86-96 BPM): dusty swung drums, chopped-sample-style keys, round bass. */
import { defineCategory, sprinkle, thin, put, line, chordLine, bassFromKick, choose, chooseN, vary } from './factory';
import type { Chord } from './dsl';

const KICKS = [
  'X......x..X.....',
  'X.........X..x..',
  'X..x......X.....',
  'X.x.......X..x..',
  'X......X.xX.....',
  'X.....x...X...x.',
  'X..x..x...X.....',
];
const SNARES = ['....X.......X...', '....X.......X..o', '....X..o....X...', '....X.......Xo..'];
const HATS = ['x.x.x.x.x.x.x.x.', 'x.o.x.o.x.o.x.ox', 'xox.xox.xox.xox.', 'x.xxx.x.x.xxx.x.'];
const PROGS: Chord[][] = [
  [{ root: 0, type: 'm7' }, { root: 5, type: 'm7' }],
  [{ root: 0, type: 'm9' }, { root: 8, type: 'M7' }, { root: 3, type: 'M7' }, { root: 10, type: '7' }],
  [{ root: 0, type: 'm7' }, { root: 0, type: 'm7' }, { root: 7, type: 'm7' }, { root: 8, type: 'M7' }],
  [{ root: 0, type: 'm' }, { root: 10, type: 'M' }, { root: 8, type: 'M7' }, { root: 7, type: 'm7' }],
  [{ root: 0, type: 'm9' }, { root: 5, type: 'm9' }],
  [{ root: 0, type: 'm7' }, { root: 3, type: 'M7' }, { root: 5, type: 'm7' }, { root: 7, type: 'm7' }],
];
const CHOPS = ['x--.x-.x..x-.x..', 'x-..x-..x-.x-...', 'x--.....x--.x-..', '..x-..x-..x-x-..', 'x-.x-.x-..x-....', 'x---..x-x---..x-'];

export const boomBap = defineCategory(
  'boom-bap',
  false,
  [
    { name: 'Dust Theory', bpm: 90, root: 9, mode: 'minor', swing: 58 },
    { name: 'Corner Store Chronicle', bpm: 88, root: 2, mode: 'minor', swing: 60 },
    { name: 'Basement Tapes', bpm: 92, root: 5, mode: 'minor', swing: 57 },
    { name: 'Cracked Sidewalk', bpm: 86, root: 7, mode: 'dorian', swing: 62 },
    { name: 'Crate Digger', bpm: 94, root: 0, mode: 'minor', swing: 56 },
    { name: 'Brick by Brick', bpm: 89, root: 4, mode: 'minor', swing: 59 },
    { name: 'Late Train Home', bpm: 91, root: 11, mode: 'minor', swing: 61 },
    { name: 'Rooftop Cypher', bpm: 95, root: 6, mode: 'minor', swing: 55 },
    { name: 'Pawn Shop Gold', bpm: 87, root: 10, mode: 'dorian', swing: 63 },
    { name: 'Concrete Psalms', bpm: 96, root: 3, mode: 'minor', swing: 57 },
  ],
  (spec, rng) => {
    const [k1, k2] = chooseN(rng, KICKS, 2) as [string, string];
    const snare = choose(rng, SNARES);
    const hats = choose(rng, HATS);
    const chords = choose(rng, PROGS);
    const [c1, c2] = chooseN(rng, CHOPS, 2) as [string, string];
    const bassNotes = choose(rng, [[0], [0, 0, 7], [0, 12, 0, 10], [0, 3, 5], [0, 7, 5, 3]]);
    const kickA = sprinkle(rng, k1, 'o', 0.08, [4, 12]);
    const kickB = sprinkle(rng, k2, 'o', 0.1, [4, 12]);
    const snareA = sprinkle(rng, snare, 'o', 0.07, [4, 12]);
    const keysVoice = rng() < 0.5 ? 'keys' : 'pluck';
    const v1 = {
      kick: kickA,
      snare: snareA,
      hat: thin(rng, hats, 0.15),
      bass: bassFromKick(kickA, bassNotes, rng),
      [keysVoice]: chordLine(c1),
    };
    const v2 = {
      ...v1,
      kick: kickB,
      hat: thin(rng, hats, 0.1),
      ohat: put('................', [choose(rng, [6, 14, 10])], 'x'),
      bass: bassFromKick(kickB, bassNotes, rng),
      [keysVoice]: chordLine(c2),
    };
    const v3 = { ...v1, rim: sprinkle(rng, '................', 'x', 0.12, [4, 12]), shaker: 'x.x.x.x.x.x.x.x.' };
    const fill = {
      snare: choose(rng, ['....X.......XoXX', '....X.....o.XXXX', '....X...o.X.XoXX']),
      tom: choose(rng, ['............e.c.', '..........e.c.a.', '..............ca']),
    };
    return {
      swing: spec.swing ?? 58,
      chords,
      variations: rng() < 0.5 ? [v1, v2] : [v1, v2, v3],
      fill,
      breakdown: { [keysVoice]: chordLine(c1), hat: 'x...x...x...x...', sub: line('x-------x-------', [0]) },
      intro: { hat: hats, [keysVoice]: chordLine(c1) },
      voices: {
        kick: { tune: vary(rng, 1, 0.08), decay: vary(rng, 0.45, 0.08), amount: 0.5 },
        snare: { tune: vary(rng, 1, 0.1), decay: vary(rng, 0.19, 0.04), cutoff: 1500 },
        hat: { decay: vary(rng, 0.05, 0.01), cutoff: 6500 },
        bass: { wave: 'triangle', cutoff: 520, amount: 1.2, gain: 0.5 },
        keys: { ratio: 1, amount: vary(rng, 1.5, 0.4), decay: 1.1, gain: 0.13, cutoff: 3000 },
        pluck: { wave: 'triangle', cutoff: 900, decay: 0.45, gain: 0.16 },
        sub: { gain: 0.35 },
      },
      fx: { crackle: vary(rng, 0.45, 0.2), lowpass: vary(rng, 9000, 2500), sidechain: 0.15 },
    };
  },
);
