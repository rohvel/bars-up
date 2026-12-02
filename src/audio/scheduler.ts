/**
 * "Two clocks" lookahead scheduler: a 25 ms setInterval schedules every 16th step whose time falls
 * within the next 100 ms of AudioContext time. Step times are computed as start + n * stepDur
 * (never accumulated), so there is no drift.
 */
import { secondsPerStep, timeAtStep, STEPS_PER_BEAT } from '../game/timing';

export type StepListener = (step: number, time: number, stepDur: number) => void;

export interface ScheduledBeat { beat: number; time: number }

export class Scheduler {
  private timer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<StepListener>();
  private nextStep = 0;
  private startTime = 0;
  private bpm = 90;
  /** Recent scheduled beats (ring buffer) so tests can compare audio vs visuals. */
  readonly beatLog: ScheduledBeat[] = [];

  constructor(
    private readonly clock: () => number,
    private readonly lookahead = 0.1,
    private readonly intervalMs = 25,
  ) {}

  add(fn: StepListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  start(startTime: number, bpm: number, firstStep = 0) {
    this.stop();
    this.startTime = startTime;
    this.bpm = bpm;
    this.nextStep = firstStep;
    this.beatLog.length = 0;
    this.tick();
    this.timer = setInterval(() => this.tick(), this.intervalMs);
  }

  stop() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  get running() {
    return this.timer !== null;
  }

  /** Last step that has been handed to listeners. */
  get scheduledThrough(): number {
    return this.nextStep - 1;
  }

  tick() {
    const now = this.clock();
    const horizon = now + this.lookahead;
    const stepDur = secondsPerStep(this.bpm);
    let guard = 0;
    while (guard++ < 512) {
      const t = timeAtStep(this.nextStep, this.startTime, this.bpm);
      if (t >= horizon) break;
      // If we fell far behind (e.g. a stalled tab), skip stale steps instead of blasting them late.
      if (t >= now - 0.05) {
        for (const l of this.listeners) l(this.nextStep, t, stepDur);
      }
      if (this.nextStep % STEPS_PER_BEAT === 0) {
        this.beatLog.push({ beat: this.nextStep / STEPS_PER_BEAT, time: t });
        if (this.beatLog.length > 64) this.beatLog.shift();
      }
      this.nextStep++;
    }
  }
}
