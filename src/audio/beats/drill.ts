/** Drill (138-145 BPM, half-time): sliding 808s, syncopated snares, eerie pads. */
import { defineCategory, put, chordLine, choose, chooseN, vary, slideLine, melody, SCALES } from './factory';
import type { Chord } from './dsl';

const KICKS = [
  'X.........X.....X..x......x.....',
  'X.....x.......x.X.........x.....',
  'X..x...........xX.....x.........',
  'X.........x..x..X.......x.....x.',
  'X.......x.....x.X.x.............',
];
const SNARES = [
  '........X..............xX.......',
  '........X.........X.....X.......',
  '........X..x............X....x..',
  '........X...........X..xX.......',
];
const HATS = [
  'x..x..x.x..x..x.x..x..x.x..x..x.',
  'x.x..x.xx.x..x.xx.x..x.xx.x..3..',
  'x..x..x.x.x..x..x..x..x.x.r..x..',
  'x..x.x..x..x.x..x..x.x..x..3.x..',
];
const PROGS: Chord[][] = [
  [{ root: 0, type: 'm' }, { root: 8, type: 'M' }, { root: 5, type: 'm' }, { root: 7, type: 'M' }],
  [{ root: 0, type: 'm' }, { root: 3, type: 'M' }, { root: 8, type: 'M' }, { root: 7, type: 'm' }],
  [{ root: 0, type: 'm' }, { root: 1, type: 'M' }, { root: 0, type: 'm' }, { root: 10, type: 'M' }],
  [{ root: 0, type: 'm' }, { root: 6, type: 'dim' }],
];

export const drill = defineCategory(
  'drill',
  true,
  [
    { name: 'Fog Light Patrol', bpm: 140, root: 3, mode: 'minor' },
    { name: 'Night Bus Ledger', bpm: 142, root: 8, mode: 'minor' },
    { name: 'Back Alley Hymn', bpm: 138, root: 1, mode: 'minor' },
    { name: 'Wet Pavement', bpm: 144, root: 6, mode: 'minor' },
    { name: 'Frost Line', bpm: 141, root: 11, mode: 'minor' },
    { name: 'Concrete Choir', bpm: 139, root: 4, mode: 'minor' },
    { name: 'Low Ceiling', bpm: 145, root: 9, mode: 'minor' },
    { name: 'Grey Weather Gospel', bpm: 143, root: 2, mode: 'minor' },
    { name: 'Hooded Overcast', bpm: 140, root: 7, mode: 'minor' },
    { name: 'Tunnel Echo', bpm: 138, root: 0, mode: 'minor' },
  ],
  (_spec, rng) => {
    const [k1, k2] = chooseN(rng, KICKS, 2) as [string, string];
    const [s1, s2] = chooseN(rng, SNARES, 2) as [string, string];
    const hats = choose(rng, HATS);
    const chords = choose(rng, PROGS);
    const slideNotes = choose(rng, [[0, 12, 10, 7], [0, -2, 3, 0], [0, 7, 12, 3], [0, 10, 7, 5]]);
    const eerie = melody(rng, choose(rng, ['x-------x-------x-------x-------', 'x---x-----------x---x-----x-----', 'x-------x---x-------x-----------']), SCALES.minor, { low: 7, high: 13, maxStep: 2 });
    const v1 = { kick: k1, snare: s1, hat: hats, '808': slideLine(rng, k1, slideNotes, 0.55, 6), pad: chordLine('x-------------------------------'), bell: eerie };
    const v2 = { ...v1, kick: k2, snare: s2, '808': slideLine(rng, k2, slideNotes, 0.6, 5), rim: put('.'.repeat(32), [6, 22, 30], 'o') };
    const v3 = { ...v1, hat: hats.replace(/x\.\./g, 'x.o') };
    return {
      swing: Math.round(vary(rng, 54, 2)),
      chords,
      variations: rng() < 0.6 ? [v1, v2] : [v1, v2, v3],
      fill: { snare: '........X...........X.XXXXXXXXXX', hat: 'x..x..x.x..x..x.RRRRRRRRRRRRRRRR' },
      breakdown: { pad: chordLine('x-------------------------------'), bell: eerie, '808': slideLine(rng, 'X...............X...............', slideNotes, 0.5, 14) },
      intro: { pad: chordLine('x-------------------------------'), bell: eerie, hat: 'x..x..x.x..x..x.x..x..x.x..x..x.' },
      voices: {
        kick: { tune: 0.9, decay: 0.28, amount: 0.7, gain: 0.75 },
        snare: { tune: vary(rng, 1.25, 0.1), decay: 0.16, cutoff: 2200, amount: 0.5 },
        hat: { decay: 0.03, cutoff: 8500, gain: 0.16 },
        rim: { gain: 0.3, tune: 1.2 },
        '808': { decay: 1.8, amount: vary(rng, 0.55, 0.15), glide: vary(rng, 0.12, 0.03), gain: 0.78, cutoff: 1300 },
        pad: { cutoff: vary(rng, 1100, 300), gain: 0.032, attack: 0.9, spread: 14, wave: 'sawtooth' },
        bell: { ratio: 1.5, decay: 2.2, amount: 1.2, gain: 0.07 },
      },
      fx: { sidechain: 0.2, lowpass: 14000, wobble: { depth: 8, rate: 0.25 } },
    };
  },
);
