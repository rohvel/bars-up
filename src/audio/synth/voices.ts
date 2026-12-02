/**
 * Synth voices, all built from Web Audio primitives (no samples):
 * kick, snare, clap, rim, closed/open hats, shaker, cowbell, snap, brush, scratch, tom,
 * 808 (glide + saturation), sub, bass (round/funky/walking/square), Rhodes-ish FM keys, pad (detuned saws),
 * pluck, brass stab, bell (FM), whiny lead, vinyl crackle, tape wobble (LFO on detune), sidechain ducking.
 */

export type DrumVoice = 'kick' | 'snare' | 'clap' | 'rim' | 'hat' | 'ohat' | 'shaker' | 'cowbell' | 'snap' | 'brush' | 'scratch' | 'tom';
export type MelodicVoice = '808' | 'sub' | 'bass' | 'keys' | 'pad' | 'pluck' | 'brass' | 'bell' | 'lead';
export type VoiceId = DrumVoice | MelodicVoice;

export const DRUM_VOICES: DrumVoice[] = ['kick', 'snare', 'clap', 'rim', 'hat', 'ohat', 'shaker', 'cowbell', 'snap', 'brush', 'scratch', 'tom'];
export const MELODIC_VOICES: MelodicVoice[] = ['808', 'sub', 'bass', 'keys', 'pad', 'pluck', 'brass', 'bell', 'lead'];

export interface VoiceParams {
  gain?: number;
  /** Pitch multiplier (drums) */
  tune?: number;
  decay?: number;
  /** Filter cutoff (Hz) for filtered voices */
  cutoff?: number;
  /** Oscillator waveform for bass/pluck/lead */
  wave?: OscillatorType;
  /** Kick click amount, 808 drive, FM index, etc. */
  amount?: number;
  /** FM ratio for keys/bell */
  ratio?: number;
  /** Glide time (s) for 808/lead */
  glide?: number;
  /** Detune spread in cents (pad) */
  spread?: number;
  /** Attack time (s) */
  attack?: number;
  /** Semitone transposition for melodic voices */
  octave?: number;
}

export interface FxParams {
  crackle?: number;
  wobble?: { depth: number; rate: number };
  sidechain?: number;
  lowpass?: number;
  drive?: number;
}

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (b) return b;
  const len = ctx.sampleRate * 2;
  b = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = b.getChannelData(0);
  let seed = 1234567;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    d[i] = (seed / 0x7fffffff) * 2 - 1;
  }
  noiseCache.set(ctx, b);
  return b;
}

const crackleCache = new WeakMap<BaseAudioContext, AudioBuffer>();
function crackleBuffer(ctx: BaseAudioContext): AudioBuffer {
  let b = crackleCache.get(ctx);
  if (b) return b;
  const len = Math.floor(ctx.sampleRate * 3.7);
  b = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = b.getChannelData(0);
  let seed = 98765;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  let hiss = 0;
  for (let i = 0; i < len; i++) {
    hiss = hiss * 0.92 + (rnd() * 2 - 1) * 0.08;
    d[i] = hiss * 0.35;
  }
  // sparse pops
  const pops = Math.floor(len / ctx.sampleRate * 26);
  for (let p = 0; p < pops; p++) {
    const at = Math.floor(rnd() * (len - 400));
    const amp = (0.25 + rnd() * 0.75) * (rnd() < 0.5 ? -1 : 1);
    const width = 6 + Math.floor(rnd() * 60);
    for (let k = 0; k < width; k++) d[at + k]! += amp * Math.exp(-k / (width / 4)) * (k % 2 ? -0.6 : 1);
  }
  crackleCache.set(ctx, b);
  return b;
}

const shaperCache = new Map<number, Float32Array<ArrayBuffer>>();
function driveCurve(amount: number): Float32Array<ArrayBuffer> {
  const key = Math.round(amount * 100);
  let c = shaperCache.get(key);
  if (c) return c;
  const n = 1024;
  c = new Float32Array(new ArrayBuffer(n * 4));
  const k = 1 + amount * 12;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  shaperCache.set(key, c);
  return c;
}

export const CHORD_TYPES: Record<string, number[]> = {
  m: [0, 3, 7],
  M: [0, 4, 7],
  m7: [0, 3, 7, 10],
  M7: [0, 4, 7, 11],
  '7': [0, 4, 7, 10],
  m9: [0, 3, 7, 10, 14],
  M9: [0, 4, 7, 11, 14],
  '9': [0, 4, 7, 10, 14],
  m11: [0, 3, 7, 10, 14, 17],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  dim: [0, 3, 6],
  m6: [0, 3, 7, 9],
  '6': [0, 4, 7, 9],
  m7b5: [0, 3, 6, 10],
};

/** Per-beat synth instance: owns the buses, sidechain, wobble LFO and crackle for one context. */
export class Synth {
  readonly out: GainNode;
  readonly drums: GainNode;
  readonly melodic: GainNode;
  private readonly duck: GainNode;
  private readonly tone: BiquadFilterNode;
  private wobbleGain: GainNode | null = null;
  private wobbleOsc: OscillatorNode | null = null;
  private crackleSrc: AudioBufferSourceNode | null = null;
  private lastLeadHz = 0;
  private last808Hz = 0;
  private stopped = false;

  constructor(
    readonly ctx: BaseAudioContext,
    destination: AudioNode,
    private readonly voices: Partial<Record<VoiceId, VoiceParams>>,
    private readonly fx: FxParams,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0.9;
    this.drums = ctx.createGain();
    this.melodic = ctx.createGain();
    this.duck = ctx.createGain();
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = fx.lowpass ?? 18000;
    this.tone.Q.value = 0.5;
    this.drums.connect(this.tone);
    this.melodic.connect(this.duck).connect(this.tone);
    if (fx.drive) {
      const sh = ctx.createWaveShaper();
      sh.curve = driveCurve(fx.drive);
      this.tone.connect(sh).connect(this.out);
    } else {
      this.tone.connect(this.out);
    }
    this.out.connect(destination);
  }

  /** Start continuous layers (tape wobble LFO, vinyl crackle). */
  startLayers(t: number) {
    const { ctx, fx } = this;
    if (fx.wobble && fx.wobble.depth > 0) {
      this.wobbleOsc = ctx.createOscillator();
      this.wobbleOsc.frequency.value = fx.wobble.rate;
      this.wobbleGain = ctx.createGain();
      this.wobbleGain.gain.value = fx.wobble.depth;
      this.wobbleOsc.connect(this.wobbleGain);
      this.wobbleOsc.start(t);
    }
    if (fx.crackle && fx.crackle > 0) {
      const src = ctx.createBufferSource();
      src.buffer = crackleBuffer(ctx);
      src.loop = true;
      const g = ctx.createGain();
      g.gain.value = fx.crackle * 0.16;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 900;
      src.connect(hp).connect(g).connect(this.out);
      src.start(t);
      this.crackleSrc = src;
    }
  }

  stop(t: number) {
    if (this.stopped) return;
    this.stopped = true;
    try {
      this.wobbleOsc?.stop(t);
      this.crackleSrc?.stop(t);
    } catch {
      /* already stopped */
    }
    const g = this.out.gain;
    g.setValueAtTime(g.value, Math.max(t - 0.01, 0));
    g.linearRampToValueAtTime(0, t + 0.05);
  }

  /** Fade the whole beat out by time t (used for the end of a session). */
  fadeOut(t: number, dur: number) {
    this.out.gain.setValueAtTime(this.out.gain.value || 0.9, t);
    this.out.gain.linearRampToValueAtTime(0.0001, t + dur);
  }

  private p(v: VoiceId): VoiceParams {
    return this.voices[v] ?? {};
  }

  private noise(t: number, dur: number): AudioBufferSourceNode {
    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuffer(this.ctx);
    const offset = (Math.abs(Math.sin(t * 12.9898)) * 1.5) % 1.5;
    src.start(t, offset, dur + 0.05);
    return src;
  }

  private env(t: number, peak: number, attack: number, decay: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }

  private filter(type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  private osc(type: OscillatorType, hz: number, t: number, stopAt: number, wobble = false): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(hz, t);
    o.start(t);
    o.stop(stopAt);
    if (wobble && this.wobbleGain) {
      const wg = this.wobbleGain;
      wg.connect(o.detune);
      o.onended = () => {
        try {
          wg.disconnect(o.detune);
        } catch {
          /* ignore */
        }
      };
    }
    return o;
  }

  private sidechain(t: number) {
    const amt = this.fx.sidechain ?? 0;
    if (amt <= 0) return;
    const g = this.duck.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(1, t);
    g.linearRampToValueAtTime(1 - amt, t + 0.012);
    g.setTargetAtTime(1, t + 0.03, 0.09);
  }

  // ---------------- drums ----------------

  drum(v: DrumVoice, t: number, vel: number, pitch = 0) {
    switch (v) {
      case 'kick': return this.kick(t, vel);
      case 'snare': return this.snare(t, vel);
      case 'clap': return this.clap(t, vel);
      case 'rim': return this.rim(t, vel);
      case 'hat': return this.hat(t, vel, false);
      case 'ohat': return this.hat(t, vel, true);
      case 'shaker': return this.shaker(t, vel);
      case 'cowbell': return this.cowbell(t, vel, pitch);
      case 'snap': return this.snap(t, vel);
      case 'brush': return this.brush(t, vel);
      case 'scratch': return this.scratch(t, vel);
      case 'tom': return this.tom(t, vel, pitch);
    }
  }

  kick(t: number, vel: number) {
    const p = this.p('kick');
    const tune = p.tune ?? 1;
    const decay = p.decay ?? 0.42;
    const gain = (p.gain ?? 0.95) * vel;
    const o = this.osc('sine', 150 * tune, t, t + decay + 0.05);
    o.frequency.exponentialRampToValueAtTime(46 * tune, t + 0.075);
    const g = this.env(t, gain, 0.003, decay);
    o.connect(g).connect(this.drums);
    const click = p.amount ?? 0.4;
    if (click > 0) {
      const n = this.noise(t, 0.02);
      const hp = this.filter('highpass', 1800);
      const cg = this.env(t, gain * click * 0.5, 0.001, 0.014);
      n.connect(hp).connect(cg).connect(this.drums);
    }
    this.sidechain(t);
  }

  snare(t: number, vel: number) {
    const p = this.p('snare');
    const tune = p.tune ?? 1;
    const decay = p.decay ?? 0.17;
    const gain = (p.gain ?? 0.55) * vel;
    const n = this.noise(t, decay + 0.05);
    const hp = this.filter('highpass', (p.cutoff ?? 1300));
    const ng = this.env(t, gain, 0.002, decay);
    n.connect(hp).connect(ng).connect(this.drums);
    const body = this.osc('triangle', 200 * tune, t, t + 0.15);
    body.frequency.exponentialRampToValueAtTime(150 * tune, t + 0.08);
    const bg = this.env(t, gain * (p.amount ?? 0.7), 0.002, 0.09);
    body.connect(bg).connect(this.drums);
  }

  clap(t: number, vel: number) {
    const p = this.p('clap');
    const gain = (p.gain ?? 0.5) * vel;
    const decay = p.decay ?? 0.16;
    const n = this.noise(t, decay + 0.08);
    const bp = this.filter('bandpass', p.cutoff ?? 1150, 1.1);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 3; i++) {
      const s = t + i * 0.0105;
      g.gain.setValueAtTime(gain, s);
      g.gain.exponentialRampToValueAtTime(gain * 0.15, s + 0.009);
    }
    g.gain.setValueAtTime(gain * 0.8, t + 0.032);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.032 + decay);
    n.connect(bp).connect(g).connect(this.drums);
  }

  rim(t: number, vel: number) {
    const p = this.p('rim');
    const gain = (p.gain ?? 0.35) * vel;
    const o = this.osc('triangle', 1700 * (p.tune ?? 1), t, t + 0.05);
    const g = this.env(t, gain, 0.001, 0.03);
    o.connect(g).connect(this.drums);
    const n = this.noise(t, 0.02);
    const bp = this.filter('bandpass', 3200, 2);
    const ng = this.env(t, gain * 0.5, 0.001, 0.015);
    n.connect(bp).connect(ng).connect(this.drums);
  }

  hat(t: number, vel: number, open: boolean) {
    const p = this.p(open ? 'ohat' : 'hat');
    const gain = (p.gain ?? (open ? 0.17 : 0.2)) * vel;
    const decay = p.decay ?? (open ? 0.32 : 0.045);
    const n = this.noise(t, decay + 0.05);
    const hp = this.filter('highpass', p.cutoff ?? 7200, 0.9);
    const pk = this.filter('peaking', 10500, 1);
    pk.gain.value = 5;
    const g = this.env(t, gain, 0.001, decay);
    n.connect(hp).connect(pk).connect(g).connect(this.drums);
  }

  shaker(t: number, vel: number) {
    const p = this.p('shaker');
    const gain = (p.gain ?? 0.14) * vel;
    const n = this.noise(t, 0.12);
    const bp = this.filter('bandpass', p.cutoff ?? 5600, 1.8);
    const g = this.env(t, gain, 0.012, p.decay ?? 0.06);
    n.connect(bp).connect(g).connect(this.drums);
  }

  cowbell(t: number, vel: number, pitch: number) {
    const p = this.p('cowbell');
    const gain = (p.gain ?? 0.22) * vel;
    const k = (p.tune ?? 1) * Math.pow(2, pitch / 12);
    const decay = p.decay ?? 0.28;
    const bp = this.filter('bandpass', 820 * k, 2.5);
    const g = this.env(t, gain, 0.001, decay);
    for (const f of [540, 800]) this.osc('square', f * k, t, t + decay + 0.05).connect(bp);
    bp.connect(g).connect(this.drums);
  }

  snap(t: number, vel: number) {
    const p = this.p('snap');
    const gain = (p.gain ?? 0.4) * vel;
    const n = this.noise(t, 0.06);
    const bp = this.filter('bandpass', p.cutoff ?? 2400, 3);
    const g = this.env(t, gain, 0.001, p.decay ?? 0.045);
    n.connect(bp).connect(g).connect(this.drums);
    const o = this.osc('sine', 2900, t, t + 0.02);
    const og = this.env(t, gain * 0.3, 0.001, 0.01);
    o.connect(og).connect(this.drums);
  }

  brush(t: number, vel: number) {
    const p = this.p('brush');
    const gain = (p.gain ?? 0.16) * vel;
    const n = this.noise(t, 0.2);
    const bp = this.filter('bandpass', p.cutoff ?? 4200, 0.6);
    const g = this.env(t, gain, 0.025, p.decay ?? 0.12);
    n.connect(bp).connect(g).connect(this.drums);
  }

  scratch(t: number, vel: number) {
    const p = this.p('scratch');
    const gain = (p.gain ?? 0.22) * vel;
    const dur = p.decay ?? 0.14;
    const n = this.noise(t, dur + 0.02);
    const bp = this.filter('bandpass', 400, 7);
    bp.frequency.setValueAtTime(350, t);
    bp.frequency.exponentialRampToValueAtTime(2600, t + dur * 0.45);
    bp.frequency.exponentialRampToValueAtTime(500, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.setValueAtTime(gain, t + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(gain * 0.2, t + dur * 0.5);
    g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(bp).connect(g).connect(this.drums);
  }

  tom(t: number, vel: number, pitch: number) {
    const p = this.p('tom');
    const gain = (p.gain ?? 0.45) * vel;
    const f = 140 * (p.tune ?? 1) * Math.pow(2, pitch / 12);
    const o = this.osc('sine', f * 1.6, t, t + 0.4);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
    const g = this.env(t, gain, 0.002, p.decay ?? 0.3);
    o.connect(g).connect(this.drums);
  }

  // ---------------- melodic ----------------

  note(v: MelodicVoice, t: number, midi: number, dur: number, vel: number, glide = false) {
    const oct = this.p(v).octave ?? 0;
    const m = midi + oct;
    switch (v) {
      case '808': return this.bass808(t, m, dur, vel, glide);
      case 'sub': return this.sub(t, m, dur, vel);
      case 'bass': return this.bass(t, m, dur, vel, glide);
      case 'keys': return this.keys(t, m, dur, vel);
      case 'pad': return this.pad(t, m, dur, vel);
      case 'pluck': return this.pluck(t, m, dur, vel);
      case 'brass': return this.brass(t, m, dur, vel);
      case 'bell': return this.bell(t, m, dur, vel);
      case 'lead': return this.lead(t, m, dur, vel, glide);
    }
  }

  bass808(t: number, midi: number, dur: number, vel: number, glide: boolean) {
    const p = this.p('808');
    const hz = midiHz(midi);
    const gain = (p.gain ?? 0.7) * vel;
    const decay = Math.min(dur + 0.08, p.decay ?? 1.4);
    const o = this.osc('sine', hz, t, t + decay + 0.1);
    if (glide && this.last808Hz > 0) {
      o.frequency.setValueAtTime(this.last808Hz, t);
      o.frequency.exponentialRampToValueAtTime(hz, t + (p.glide ?? 0.09));
    } else {
      o.frequency.setValueAtTime(hz * 1.9, t);
      o.frequency.exponentialRampToValueAtTime(hz, t + 0.035);
    }
    this.last808Hz = hz;
    const sh = this.ctx.createWaveShaper();
    sh.curve = driveCurve(p.amount ?? 0.35);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.setValueAtTime(gain, t + Math.min(0.08, decay * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    const lp = this.filter('lowpass', p.cutoff ?? 900);
    o.connect(sh).connect(lp).connect(g).connect(this.drums);
  }

  sub(t: number, midi: number, dur: number, vel: number) {
    const p = this.p('sub');
    const gain = (p.gain ?? 0.5) * vel;
    const o = this.osc('sine', midiHz(midi), t, t + dur + 0.15);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    g.gain.setValueAtTime(gain, t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.1);
    o.connect(g).connect(this.melodic);
  }

  bass(t: number, midi: number, dur: number, vel: number, glide: boolean) {
    const p = this.p('bass');
    const gain = (p.gain ?? 0.45) * vel;
    const hz = midiHz(midi);
    const len = Math.min(dur, p.decay ?? dur) + 0.02;
    const o = this.osc(p.wave ?? 'triangle', hz, t, t + len + 0.12, true);
    if (glide && this.lastLeadHz > 0) {
      o.frequency.setValueAtTime(hz * 0.94, t);
      o.frequency.exponentialRampToValueAtTime(hz, t + 0.05);
    }
    const cutoff = p.cutoff ?? 700;
    const lp = this.filter('lowpass', cutoff, 2);
    lp.frequency.setValueAtTime(cutoff * (1 + (p.amount ?? 1.5)), t);
    lp.frequency.exponentialRampToValueAtTime(cutoff, t + 0.12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(gain * 0.55, t + len * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.08);
    o.connect(lp).connect(g).connect(this.melodic);
  }

  keys(t: number, midi: number, dur: number, vel: number) {
    const p = this.p('keys');
    const hz = midiHz(midi);
    const gain = (p.gain ?? 0.16) * vel;
    const decay = p.decay ?? 1.4;
    const end = t + Math.min(dur, decay) + 0.25;
    const car = this.osc('sine', hz, t, end + 0.05, true);
    const mod = this.osc('sine', hz * (p.ratio ?? 1), t, end + 0.05);
    const mg = this.ctx.createGain();
    const index = (p.amount ?? 1.6) * hz;
    mg.gain.setValueAtTime(index, t);
    mg.gain.exponentialRampToValueAtTime(Math.max(index * 0.08, 1), t + 0.5);
    mod.connect(mg).connect(car.frequency);
    // tine: a quiet high partial for the bell-ish attack
    const tine = this.osc('sine', hz * 4, t, t + 0.3);
    const tg = this.env(t, gain * 0.18, 0.002, 0.18);
    tine.connect(tg).connect(this.melodic);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(gain * 0.35, t + Math.min(dur, decay) * 0.8 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    const lp = this.filter('lowpass', p.cutoff ?? 4200);
    car.connect(lp).connect(g).connect(this.melodic);
  }

  pad(t: number, midi: number, dur: number, vel: number) {
    const p = this.p('pad');
    const hz = midiHz(midi);
    const gain = (p.gain ?? 0.045) * vel;
    const attack = p.attack ?? 0.35;
    const end = t + dur + 0.5;
    const lp = this.filter('lowpass', p.cutoff ?? 1400, 0.8);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, t + Math.max(attack, dur));
    g.gain.linearRampToValueAtTime(0.0001, end);
    const spread = p.spread ?? 9;
    for (const d of [-spread, 0, spread]) {
      const o = this.osc(p.wave ?? 'sawtooth', hz, t, end + 0.05, true);
      o.detune.value = d;
      o.connect(lp);
    }
    lp.connect(g).connect(this.melodic);
  }

  pluck(t: number, midi: number, dur: number, vel: number) {
    const p = this.p('pluck');
    const hz = midiHz(midi);
    const gain = (p.gain ?? 0.14) * vel;
    const decay = Math.min(dur + 0.1, p.decay ?? 0.35);
    const o = this.osc(p.wave ?? 'sawtooth', hz, t, t + decay + 0.05, true);
    const cutoff = p.cutoff ?? 600;
    const lp = this.filter('lowpass', cutoff * 5, 3);
    lp.frequency.setValueAtTime(cutoff * 6, t);
    lp.frequency.exponentialRampToValueAtTime(cutoff, t + decay * 0.6);
    const g = this.env(t, gain, 0.003, decay);
    o.connect(lp).connect(g).connect(this.melodic);
  }

  brass(t: number, midi: number, dur: number, vel: number) {
    const p = this.p('brass');
    const hz = midiHz(midi);
    const gain = (p.gain ?? 0.07) * vel;
    const len = Math.min(dur, p.decay ?? 0.28);
    const lp = this.filter('lowpass', 400, 1.5);
    lp.frequency.setValueAtTime(400, t);
    lp.frequency.exponentialRampToValueAtTime(p.cutoff ?? 2600, t + 0.04);
    lp.frequency.exponentialRampToValueAtTime((p.cutoff ?? 2600) * 0.45, t + len);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.025);
    g.gain.setValueAtTime(gain, t + len);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.09);
    for (const d of [-8, 7]) {
      const o = this.osc('sawtooth', hz, t, t + len + 0.12, true);
      o.detune.value = d;
      o.connect(lp);
    }
    lp.connect(g).connect(this.melodic);
  }

  bell(t: number, midi: number, dur: number, vel: number) {
    const p = this.p('bell');
    const hz = midiHz(midi);
    const gain = (p.gain ?? 0.1) * vel;
    const decay = p.decay ?? 1.6;
    const end = t + Math.max(decay, dur * 0.5);
    const car = this.osc('sine', hz, t, end + 0.05, true);
    const mod = this.osc('sine', hz * (p.ratio ?? 3.5), t, end + 0.05);
    const mg = this.ctx.createGain();
    const idx = (p.amount ?? 2.2) * hz;
    mg.gain.setValueAtTime(idx, t);
    mg.gain.exponentialRampToValueAtTime(Math.max(1, idx * 0.05), t + decay * 0.6);
    mod.connect(mg).connect(car.frequency);
    const g = this.env(t, gain, 0.002, decay);
    car.connect(g).connect(this.melodic);
  }

  lead(t: number, midi: number, dur: number, vel: number, glide: boolean) {
    const p = this.p('lead');
    const hz = midiHz(midi);
    const gain = (p.gain ?? 0.08) * vel;
    const end = t + dur + 0.08;
    const o = this.osc(p.wave ?? 'sine', hz, t, end + 0.1, true);
    if ((glide || (p.glide ?? 0) > 0) && this.lastLeadHz > 0) {
      o.frequency.setValueAtTime(this.lastLeadHz, t);
      o.frequency.exponentialRampToValueAtTime(hz, t + (p.glide ?? 0.07));
    }
    this.lastLeadHz = hz;
    const vib = this.osc('sine', 5.6, t, end + 0.1);
    const vg = this.ctx.createGain();
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(p.amount ?? 22, t + Math.min(0.25, dur));
    vib.connect(vg).connect(o.detune);
    const lp = this.filter('lowpass', p.cutoff ?? 3200);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.03);
    g.gain.setValueAtTime(gain, t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(lp).connect(g).connect(this.melodic);
  }

  /** Reverse-cymbal-ish riser for drum-fill transitions. */
  riser(t: number, dur: number, vel = 1) {
    const n = this.noise(t, dur + 0.05);
    const bp = this.filter('bandpass', 800, 1.2);
    bp.frequency.setValueAtTime(600, t);
    bp.frequency.exponentialRampToValueAtTime(7000, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12 * vel, t + dur * 0.95);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.03);
    n.connect(bp).connect(g).connect(this.drums);
  }

  /** Crash-ish noise hit. */
  crash(t: number, vel = 1) {
    const n = this.noise(t, 1.3);
    const hp = this.filter('highpass', 4500, 0.6);
    const g = this.env(t, 0.16 * vel, 0.002, 1.2);
    n.connect(hp).connect(g).connect(this.drums);
  }
}
