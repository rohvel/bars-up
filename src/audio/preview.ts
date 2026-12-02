/** 8-second beat previews for the library (built-in synth beats and imported tracks). */
import { engine } from './engine';
import { Scheduler } from './scheduler';
import { BeatPlayer } from './synth/player';
import { beatById } from './beats';
import { laneBpmOf, parsePattern, type BeatDef, type DrumEvent } from './beats/dsl';
import { secondsPerStep } from '../game/timing';
import { decodeTrack, getTrack } from '../storage/beatsDb';

export const PREVIEW_SECONDS = 8;

type Listener = (ref: string | null) => void;

class PreviewPlayer {
  ref: string | null = null;
  private startedAt = 0;
  /** waveform domain: built-ins = the 8 s window, tracks = the whole file */
  private domain = PREVIEW_SECONDS;
  private domainStart = 0;
  private stopFn: (() => void) | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<Listener>();

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    this.listeners.forEach((fn) => fn(this.ref));
  }

  /** 0..1 through the 8-second window, or -1 if not playing this ref. */
  progress(ref: string): number {
    if (this.ref !== ref) return -1;
    const el = engine.now() - this.startedAt;
    return Math.min(1, (this.domainStart + el) / this.domain);
  }

  async play(ref: string, fromFrac = 0) {
    this.stop();
    if (engine.silent) return;
    await engine.unlock();
    const ctx = engine.ensure();
    const dest = engine.chain!.musicIn;
    fromFrac = Math.max(0, Math.min(0.98, fromFrac));
    const remaining = ref.startsWith('b:') ? PREVIEW_SECONDS * (1 - fromFrac) : PREVIEW_SECONDS;
    if (ref.startsWith('b:')) {
      const def = beatById(ref.slice(2));
      if (!def) return;
      const bpm = laneBpmOf(def);
      const stepDur = secondsPerStep(bpm);
      const firstStep = 16 + Math.floor((fromFrac * PREVIEW_SECONDS) / stepDur);
      const now = ctx.currentTime;
      const startTime = now + 0.06 - firstStep * stepDur;
      const player = new BeatPlayer(ctx, dest, def);
      const sched = new Scheduler(() => ctx.currentTime);
      sched.add((step, time, dur) => player.scheduleStep(step, time, dur));
      sched.start(startTime, bpm, firstStep);
      this.domain = PREVIEW_SECONDS;
      this.domainStart = fromFrac * PREVIEW_SECONDS;
      this.stopFn = () => {
        sched.stop();
        player.synth.fadeOut(ctx.currentTime, 0.12);
        player.stop(ctx.currentTime + 0.15);
      };
    } else {
      const id = ref.slice(2);
      const [meta, buf] = await Promise.all([getTrack(id), decodeTrack(ctx, id)]);
      if (!meta) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      src.connect(g).connect(dest);
      const startAt = fromFrac > 0 ? Math.max(meta.trimStart, fromFrac * buf.duration) : Math.max(meta.trimStart, meta.downbeat);
      this.domain = buf.duration;
      this.domainStart = startAt;
      const t = ctx.currentTime + 0.03;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + 0.02);
      src.start(t, Math.min(startAt, Math.max(0, buf.duration - 0.1)));
      this.stopFn = () => {
        const n = ctx.currentTime;
        g.gain.setValueAtTime(g.gain.value, n);
        g.gain.linearRampToValueAtTime(0, n + 0.08);
        try {
          src.stop(n + 0.1);
        } catch {
          /* ignore */
        }
      };
    }
    this.ref = ref;
    this.startedAt = engine.now();
    this.timer = setTimeout(() => this.stop(), remaining * 1000);
    this.emit();
  }

  stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.stopFn?.();
    this.stopFn = null;
    if (this.ref !== null) {
      this.ref = null;
      this.emit();
    }
  }
}

export const previewPlayer = new PreviewPlayer();

const waveCache = new Map<string, number[]>();
/** Deterministic pseudo-waveform for a built-in beat (8 seconds, n points) drawn from its drum pattern. */
export function builtinWaveform(def: BeatDef, n = 64): number[] {
  const hit = waveCache.get(def.id);
  if (hit) return hit;
  const bpm = laneBpmOf(def);
  const stepDur = secondsPerStep(bpm);
  const env = new Array(n).fill(0.08) as number[];
  const weights: Record<string, number> = { kick: 1, snare: 0.8, clap: 0.7, '808': 0.9, hat: 0.25, ohat: 0.35, rim: 0.4, cowbell: 0.5, snap: 0.45, tom: 0.6, shaker: 0.2, brush: 0.2, scratch: 0.5 };
  const totalSteps = Math.floor(PREVIEW_SECONDS / stepDur);
  for (let step = 0; step < totalSteps; step++) {
    const bar = Math.floor(step / 16);
    const v = def.variations[Math.floor(bar / 4) % def.variations.length]!;
    const lanes = parsePattern(v);
    const sub = def.halfTime ? 2 : 1;
    for (const lane of lanes) {
      const w = weights[lane.voice];
      if (!w) continue;
      for (let j = 0; j < sub; j++) {
        const ev = lane.events[((bar % 4) * 16 * sub + (step % 16) * sub + j) % lane.len] as DrumEvent | null;
        if (!ev) continue;
        const t = (step + j / sub) * stepDur;
        const i = Math.floor((t / PREVIEW_SECONDS) * n);
        for (let k = 0; k < 3 && i + k < n; k++) env[i + k] = Math.max(env[i + k]!, w * ev.vel * (1 - k * 0.3));
      }
    }
  }
  waveCache.set(def.id, env);
  return env;
}
