/**
 * BeatPlayer: turns a BeatDef into scheduled synth notes, one lane 16th step at a time.
 * Step 0 is the first beat of the count-in bar (song bar -1).
 */
import { CHORD_TYPES, Synth, type MelodicVoice, type DrumVoice } from './voices';
import { parsePattern, type BeatDef, type DrumEvent, type MelodicEvent, type Pattern } from '../beats/dsl';
import { swingOffset } from '../../game/timing';

export interface BeatPlayerOptions {
  /** Bar index where the outro starts (breakdown, then a final hit). */
  outroBar?: number;
  /** Bar where playback ends (crash + fade). */
  endBar?: number;
  /** First song bar this player is responsible for (endless beat switches). */
  fromBar?: number;
  /** Last bar (exclusive) this player plays; the bar before gets a fill. */
  untilBar?: number;
}

export class BeatPlayer {
  readonly synth: Synth;
  private started = false;
  private lastStep = -1;

  constructor(
    readonly ctx: BaseAudioContext,
    destination: AudioNode,
    readonly def: BeatDef,
    private opts: BeatPlayerOptions = {},
  ) {
    this.synth = new Synth(ctx, destination, def.voices, def.fx);
  }

  setOptions(o: Partial<BeatPlayerOptions>) {
    this.opts = { ...this.opts, ...o };
  }

  patternForBar(bar: number): Pattern | null {
    const d = this.def;
    const { outroBar, endBar, untilBar } = this.opts;
    if (endBar !== undefined && bar >= endBar) return null;
    if (untilBar !== undefined && bar >= untilBar) return null;
    if (outroBar !== undefined && bar >= outroBar) return d.breakdown;
    if (bar < 0) return d.intro;
    const variation = d.variations[Math.floor(bar / 4) % d.variations.length]!;
    if (untilBar !== undefined && bar === untilBar - 1) return { ...variation, ...d.fill };
    if (outroBar !== undefined && bar === outroBar - 1) return { ...variation, ...d.fill };
    const b16 = bar % 16;
    if (b16 === 14) return d.breakdown;
    if (b16 === 7 || b16 === 15) return { ...variation, ...d.fill };
    return variation;
  }

  scheduleStep(step: number, time: number, stepDur: number) {
    if (step <= this.lastStep) return;
    this.lastStep = step;
    const bar = Math.floor(step / 16) - 1;
    if (this.opts.fromBar !== undefined && bar < this.opts.fromBar) return;
    if (!this.started) {
      this.started = true;
      this.synth.startLayers(time);
    }
    const { endBar } = this.opts;
    if (endBar !== undefined && bar === endBar && step % 16 === 0) {
      this.synth.crash(time, 0.9);
      this.synth.kick(time, 1);
      this.synth.fadeOut(time + 0.05, 1.4);
      return;
    }
    const pattern = this.patternForBar(bar);
    if (!pattern) return;
    const stepInBar = step % 16;
    const sub = this.def.halfTime ? 2 : 1;
    const lanes = parsePattern(pattern);
    const chords = this.def.chords;
    const chord = chords[((bar % chords.length) + chords.length) % chords.length]!;
    const subDur = stepDur / sub;
    for (let j = 0; j < sub; j++) {
      const pstep = stepInBar * sub + j;
      const t = time + j * subDur + swingOffset(pstep % 4, this.def.swing, subDur);
      for (const lane of lanes) {
        const barSpan = 16 * sub;
        const barInPhrase = ((bar % 4) + 4) % 4;
        const idx = (barInPhrase * barSpan + pstep) % lane.len;
        const ev = lane.events[idx];
        if (!ev) continue;
        if (lane.drum) {
          const d = ev as DrumEvent;
          const span = (d.span * subDur) / d.hits;
          for (let h = 0; h < d.hits; h++) {
            const vel = d.hits > 1 ? d.vel * (0.6 + 0.4 * ((h + 1) / d.hits)) : d.vel;
            this.synth.drum(lane.voice as DrumVoice, t + h * span, vel, d.pitch);
          }
        } else {
          const m = ev as MelodicEvent;
          const keyRel = KEY_RELATIVE.has(lane.voice) && !m.chord;
          const base = 12 * BASE_OCTAVE[lane.voice as MelodicVoice] + this.def.keyRoot + (keyRel ? 0 : chord.root);
          const dur = m.dur * subDur;
          if (m.chord) {
            const tones = CHORD_TYPES[chord.type] ?? CHORD_TYPES.m!;
            tones.forEach((iv, k) => {
              this.synth.note(lane.voice as MelodicVoice, t + k * 0.004, base + iv, dur, m.vel * 0.85, false);
            });
          } else {
            this.synth.note(lane.voice as MelodicVoice, t, base + m.semis, dur, m.vel, m.glide);
          }
        }
      }
    }
  }

  stop(t: number) {
    this.synth.stop(t);
  }
}

/** Lead and bell melodies are written relative to the key (so they stay in scale over chord changes). */
const KEY_RELATIVE = new Set<string>(['lead', 'bell']);

/** Octave register per voice (MIDI octave number; 12 * n + keyRoot). */
const BASE_OCTAVE: Record<MelodicVoice, number> = {
  '808': 2,
  sub: 2,
  bass: 3,
  keys: 4,
  pad: 4,
  pluck: 5,
  brass: 4,
  bell: 6,
  lead: 5,
};
