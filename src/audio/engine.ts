/**
 * AudioContext singleton + master chain:
 *   music -> bus compressor -> music volume --\
 *                                             +-> limiter -> soft clipper (ceiling < -1 dBFS) -> out
 *   metronome -> metronome volume -----------/
 */

export interface MasterChain {
  musicIn: GainNode;
  metroIn: GainNode;
  musicVolume: GainNode;
  metroVolume: GainNode;
  output: AudioNode;
}

let clipCurve: Float32Array<ArrayBuffer> | null = null;
/** Linear below 0.6, soft knee above, clamps at ~0.85 (about -1.4 dBFS). */
export function softClipCurve(): Float32Array<ArrayBuffer> {
  if (clipCurve) return clipCurve;
  const n = 4096;
  const c = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const ax = Math.abs(x);
    const y = ax < 0.6 ? ax : 0.6 + 0.25 * Math.tanh((ax - 0.6) / 0.25);
    c[i] = Math.sign(x) * y;
  }
  clipCurve = c;
  return c;
}

export function createMasterChain(ctx: BaseAudioContext, destination: AudioNode = ctx.destination): MasterChain {
  const musicIn = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.knee.value = 10;
  comp.ratio.value = 3;
  comp.attack.value = 0.01;
  comp.release.value = 0.2;
  const musicVolume = ctx.createGain();
  const metroIn = ctx.createGain();
  const metroVolume = ctx.createGain();
  const sum = ctx.createGain();
  sum.gain.value = 0.62;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.1;
  const clipper = ctx.createWaveShaper();
  clipper.curve = softClipCurve();
  clipper.oversample = 'none';

  musicIn.connect(comp).connect(musicVolume).connect(sum);
  metroIn.connect(metroVolume).connect(sum);
  sum.connect(limiter).connect(clipper).connect(destination);
  return { musicIn, metroIn, musicVolume, metroVolume, output: clipper };
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
    __BARS_UP_TEST__?: { fakeAudioClock?: boolean };
    __barsUp?: Record<string, unknown>;
  }
}

class AudioEngine {
  ctx: AudioContext | null = null;
  chain: MasterChain | null = null;
  private musicVol = 0.9;
  private metroVol = 0.7;
  private muted = false;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  readonly testClock = typeof window !== 'undefined' && !!window.__BARS_UP_TEST__?.fakeAudioClock;
  readonly hasWebAudio = typeof window !== 'undefined' && !!(window.AudioContext ?? window.webkitAudioContext);

  /** Set when the audio clock stalls (no output device, audio blocked): visuals switch to the wall clock. */
  private wallFallback = false;

  /** No audio output: e2e fake clock, no Web Audio, or a stalled audio clock. Visuals then follow performance.now(). */
  get silent(): boolean {
    return this.testClock || !this.hasWebAudio || this.wallFallback;
  }

  get stalled(): boolean {
    return this.wallFallback;
  }

  /** Continue time from the current audio time on the wall clock (keeps the lane moving). */
  fallbackToWallClock() {
    if (this.silent) return;
    const t = this.ctx?.currentTime ?? 0;
    this.fakePauseAccum = performance.now() / 1000 - t;
    this.fakePausedAt = null;
    this.wallFallback = true;
  }

  /** Creates the context lazily. Call from a user gesture when possible. */
  ensure(): AudioContext {
    if (this.ctx) return this.ctx;
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) throw new Error('Web Audio is not supported in this browser');
    const ctx = new Ctor({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.chain = createMasterChain(ctx);
    this.applyVolumes();
    return ctx;
  }

  /** iOS Safari needs a resume + a played buffer inside a user gesture. */
  async unlock(): Promise<void> {
    if (!this.hasWebAudio) return;
    const ctx = this.ensure();
    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        /* ignore */
      }
    }
    try {
      const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      /* ignore */
    }
  }

  get running(): boolean {
    return this.silent || this.ctx?.state === 'running';
  }

  /** Audio clock in seconds. In e2e fake-clock mode this follows performance.now() (driven by page.clock). */
  now(): number {
    if (this.silent) {
      if (this.fakePausedAt !== null) return this.fakePausedAt;
      return performance.now() / 1000 - this.fakePauseAccum;
    }
    return this.ensure().currentTime;
  }

  private fakePausedAt: number | null = null;
  private fakePauseAccum = 0;

  latency(): number {
    if (this.silent || !this.ctx) return 0;
    const c = this.ctx as AudioContext & { outputLatency?: number };
    return c.outputLatency || c.baseLatency || 0;
  }

  async suspend() {
    if (this.silent) {
      if (this.fakePausedAt === null) this.fakePausedAt = this.now();
      return;
    }
    if (this.ctx && this.ctx.state === 'running') await this.ctx.suspend();
  }

  async resume() {
    if (this.silent) {
      if (this.fakePausedAt !== null) {
        this.fakePauseAccum = performance.now() / 1000 - this.fakePausedAt;
        this.fakePausedAt = null;
      }
      return;
    }
    if (this.ctx && this.ctx.state !== 'running') await this.ctx.resume();
  }

  setMusicVolume(v: number) {
    this.musicVol = v;
    this.applyVolumes();
  }

  setMetronomeVolume(v: number) {
    this.metroVol = v;
    this.applyVolumes();
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.applyVolumes();
  }

  get isMuted() {
    return this.muted;
  }

  private applyVolumes() {
    if (!this.chain || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.chain.musicVolume.gain.setTargetAtTime(this.muted ? 0 : this.musicVol, t, 0.02);
    this.chain.metroVolume.gain.setTargetAtTime(this.metroVol, t, 0.02);
  }

  /** A MediaStream carrying everything the speakers hear (for recording). */
  recordStream(): MediaStream {
    const ctx = this.ensure();
    if (!this.recordDest) {
      this.recordDest = ctx.createMediaStreamDestination();
      this.chain!.output.connect(this.recordDest);
    }
    return this.recordDest.stream;
  }

  get recordNode(): MediaStreamAudioDestinationNode | null {
    return this.recordDest;
  }
}

export const engine = new AudioEngine();
