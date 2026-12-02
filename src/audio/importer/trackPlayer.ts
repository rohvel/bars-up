/**
 * Plays an imported track in sync with the lyric lane. The track's "beat 1" (downbeat, in buffer seconds)
 * is placed exactly at song bar 0; tempo overrides use playbackRate (pitch changes with it).
 * Loops on whole bars so the grid stays aligned for long sessions.
 */
export interface TrackTiming {
  /** The track's own tempo. */
  bpm: number;
  /** Buffer time (s) of a bar downbeat ("Set beat 1"). */
  downbeat: number;
  trimStart: number;
  trimEnd: number;
  loopStart: number | null;
  loopEnd: number | null;
}

export function barsAvailable(t: TrackTiming, duration: number): number {
  const barDur = (4 * 60) / t.bpm;
  const end = Math.min(t.trimEnd || duration, duration);
  return Math.max(0, Math.floor((end - t.downbeat) / barDur));
}

export class TrackPlayer {
  private src: AudioBufferSourceNode | null = null;
  private gain: GainNode;
  readonly rate: number;

  constructor(
    private readonly ctx: BaseAudioContext,
    destination: AudioNode,
    private readonly buffer: AudioBuffer,
    private readonly timing: TrackTiming,
    private readonly laneBpm: number,
    readonly name: string,
  ) {
    this.gain = ctx.createGain();
    this.gain.connect(destination);
    this.rate = laneBpm / timing.bpm;
  }

  /** sessionStart = audio time of the first count-in beat. */
  start(sessionStart: number, now: number) {
    const { ctx, buffer, timing, rate } = this;
    const beatReal = 60 / this.laneBpm;
    const t0 = sessionStart + 4 * beatReal; // song bar 0
    const trimStart = Math.max(0, timing.trimStart);
    const trimEnd = Math.min(buffer.duration, timing.trimEnd > 0 ? timing.trimEnd : buffer.duration);
    const barBuf = (4 * 60) / timing.bpm;
    const d = timing.downbeat;
    const earliest = now + 0.06;
    const tStart = Math.max(earliest, t0 - (d - trimStart) / rate);
    const offset = d + (tStart - t0) * rate;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    // Loop region: whole bars from the downbeat grid.
    let ls = d;
    if (timing.loopStart !== null && timing.loopStart > d) ls = d + Math.ceil((timing.loopStart - d) / barBuf - 1e-6) * barBuf;
    const endLimit = Math.min(trimEnd, timing.loopEnd ?? trimEnd);
    const bars = Math.floor((endLimit - ls) / barBuf + 1e-6);
    if (bars >= 1) {
      src.loop = true;
      src.loopStart = ls;
      src.loopEnd = ls + bars * barBuf;
    }
    src.connect(this.gain);
    src.start(tStart, Math.max(0, offset));
    this.src = src;
  }

  /** Fade out and stop at time t. */
  end(t: number, fade = 1.2) {
    this.gain.gain.setValueAtTime(1, t);
    this.gain.gain.linearRampToValueAtTime(0.0001, t + fade);
    try {
      this.src?.stop(t + fade + 0.05);
    } catch {
      /* ignore */
    }
  }

  stop(t: number) {
    this.end(t, 0.05);
  }
}
