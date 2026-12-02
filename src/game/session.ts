/**
 * A play session: owns the bar plan, the scheduler and the music source.
 * Visuals never keep their own time: they call visualBeat(), which is derived from the audio clock.
 */
import { engine } from '../audio/engine';
import { Scheduler } from '../audio/scheduler';
import { scheduleClick } from '../audio/metronome';
import { BeatPlayer } from '../audio/synth/player';
import { TrackPlayer, type TrackTiming } from '../audio/importer/trackPlayer';
import { beatById, beatsInCategory } from '../audio/beats';
import type { BeatDef } from '../audio/beats/dsl';
import type { RhymeIndex } from '../data/rhymeIndex';
import { WordPicker } from './wordPicker';
import { buildBlock, DIFFICULTY_INFO, type BarSlot, type Difficulty } from './schemes';
import { mulberry32, type Rng } from './seededRng';
import { beatAtTime, songPosition, visualClock, COUNT_IN_BEATS, STEPS_PER_BEAT, type SongPosition } from './timing';
import type { SessionMode } from '../storage/stats';

export type MusicSourceConfig =
  | { kind: 'builtin'; beatId: string }
  | { kind: 'track'; trackId: string; name: string; buffer: AudioBuffer | null; timing: TrackTiming }
  | { kind: 'click' };

export interface SessionConfig {
  mode: SessionMode;
  difficulty: Difficulty;
  /** Song bars (ignored in endless). */
  bars: number;
  source: MusicSourceConfig;
  laneBpm: number;
  seed: number;
  clean: boolean;
  metronome: boolean;
  /** Endless: switch to another beat in the same category every N bars (0 = off). */
  autoSwitchEvery: number;
  audioOffsetMs: number;
  beatRef: string;
  beatName: string;
}

export interface SessionResult {
  mode: SessionMode;
  difficulty: Difficulty;
  bars: number;
  targetBars: number;
  seconds: number;
  beatRef: string;
  beatName: string;
  words: Array<{ word: string; shown: boolean }>;
  completed: boolean;
  laneBpm: number;
}

export type SessionStatus = 'idle' | 'countin' | 'playing' | 'outro' | 'done' | 'stopped';
export const OUTRO_BARS = 2;

interface ActivePlayer { player: BeatPlayer; from: number; until: number }

export class GameSession {
  readonly scheduler: Scheduler;
  readonly plan: BarSlot[] = [];
  readonly endless: boolean;
  startTime = 0;
  status: SessionStatus = 'idle';
  paused = false;
  private picker: WordPicker;
  private rng: Rng;
  private players: ActivePlayer[] = [];
  private track: TrackPlayer | null = null;
  private nextSwitchBar = Infinity;
  private stopAtBar = Infinity;
  private finished = false;
  private wallStart = 0;
  private pausedWall = 0;
  private pauseStartedWall = 0;
  private currentBeatName: string;
  onEnd: ((r: SessionResult) => void) | null = null;
  onBar: ((bar: number, slot: BarSlot | undefined) => void) | null = null;
  onStall: (() => void) | null = null;
  private lastBarSeen = -2;

  constructor(
    readonly cfg: SessionConfig,
    index: RhymeIndex,
  ) {
    this.endless = cfg.mode === 'endless';
    this.rng = mulberry32(cfg.seed);
    this.picker = new WordPicker(index, this.rng, { tiers: DIFFICULTY_INFO[cfg.difficulty].tiers, clean: cfg.clean });
    this.scheduler = new Scheduler(() => engine.now());
    this.currentBeatName = cfg.beatName;
    const initialBars = this.endless ? 16 : cfg.bars;
    this.extendPlan(initialBars);
    if (this.endless && cfg.autoSwitchEvery > 0) this.nextSwitchBar = cfg.autoSwitchEvery;
  }

  get totalBars(): number {
    return this.endless ? Infinity : this.cfg.bars;
  }

  get beatName(): string {
    return this.currentBeatName;
  }

  private extendPlan(toBars: number) {
    while (this.plan.length < toBars) {
      const block = Math.floor(this.plan.length / 4);
      this.plan.push(...buildBlock(this.cfg.difficulty, this.picker, block));
    }
  }

  slot(bar: number): BarSlot | undefined {
    if (bar < 0) return undefined;
    if (!this.endless && bar >= this.cfg.bars) return undefined;
    if (this.endless) {
      if (bar >= this.stopAtBar) return undefined;
      if (bar + 8 >= this.plan.length) this.extendPlan(bar + 16);
    }
    return this.plan[bar];
  }

  /** Last bar that has rhyme content (exclusive). */
  get songEndBar(): number {
    return this.endless ? this.stopAtBar : this.cfg.bars;
  }

  async start(): Promise<void> {
    await engine.unlock();
    const dry = engine.silent;
    const ctx = dry ? null : engine.ensure();
    const now = engine.now();
    this.startTime = now + 0.2;
    this.wallStart = performance.now();
    const src = this.cfg.source;
    if (!dry && ctx && engine.chain) {
      const dest = engine.chain.musicIn;
      if (src.kind === 'builtin') {
        const def = beatById(src.beatId);
        if (def) {
          const player = new BeatPlayer(ctx, dest, def, this.endless ? {} : { outroBar: this.cfg.bars, endBar: this.cfg.bars + OUTRO_BARS });
          this.players.push({ player, from: -1, until: Infinity });
          this.currentBeatName = def.name;
        }
      } else if (src.kind === 'track' && src.buffer) {
        this.track = new TrackPlayer(ctx, dest, src.buffer, src.timing, this.cfg.laneBpm, src.name);
        this.track.start(this.startTime, now);
        if (!this.endless) {
          const endT = this.startTime + ((COUNT_IN_BEATS + (this.cfg.bars + OUTRO_BARS) * 4) * 60) / this.cfg.laneBpm;
          this.track.end(endT - 0.6, 1.4);
        }
      }
    }
    this.scheduler.add((step, time, stepDur) => this.onStep(step, time, stepDur, dry || engine.silent));
    this.status = 'countin';
    this.scheduler.start(this.startTime, this.cfg.laneBpm);
  }

  private onStep(step: number, time: number, stepDur: number, dry: boolean) {
    const bar = Math.floor(step / 16) - 1;
    const endBar = this.songEndBar + OUTRO_BARS;
    if (bar > endBar) return;
    // Metronome: count-in always; during the song if enabled or in Tap Mode.
    if (step % STEPS_PER_BEAT === 0 && !dry && engine.chain) {
      const beatInBar = (step / STEPS_PER_BEAT) % 4;
      const countIn = bar < 0;
      const clickOn = countIn || ((this.cfg.metronome || this.cfg.source.kind === 'click') && bar < this.songEndBar);
      if (clickOn) scheduleClick(engine.ctx!, engine.chain.metroIn, time, beatInBar === 0, countIn ? 1 : 0.8);
    }
    if (dry) return;
    // Endless auto-switch: prepare the next beat one bar early so the old one plays a fill.
    if (this.endless && step % 16 === 0 && bar === this.nextSwitchBar - 1) this.prepareSwitch(this.nextSwitchBar, time, stepDur * 16);
    for (const p of this.players) if (bar >= p.from && bar < p.until) p.player.scheduleStep(step, time, stepDur);
  }

  private prepareSwitch(atBar: number, fillTime: number, barDur: number) {
    const cur = this.players[this.players.length - 1];
    if (!cur || this.cfg.source.kind !== 'builtin') return;
    const pool = beatsInCategory(cur.player.def.category).filter((b) => b.id !== cur.player.def.id);
    if (!pool.length) return;
    const next: BeatDef = pool[Math.floor(this.rng() * pool.length)]!;
    cur.player.setOptions({ untilBar: atBar });
    cur.until = atBar;
    cur.player.synth.riser(fillTime + barDur * 0.25, barDur * 0.75);
    const player = new BeatPlayer(engine.ctx!, engine.chain!.musicIn, next, { fromBar: atBar });
    this.players.push({ player, from: atBar, until: Infinity });
    const switchTime = fillTime + barDur;
    cur.player.stop(switchTime + 0.05);
    setTimeout(() => {
      this.currentBeatName = next.name;
    }, Math.max(0, (switchTime - engine.now()) * 1000));
    this.nextSwitchBar = atBar + this.cfg.autoSwitchEvery;
    this.players = this.players.filter((p) => p.until > atBar - 2);
  }

  /** The visual clock in beats: audio time - output latency + user offset. */
  visualBeat(): number {
    const t = visualClock(engine.now(), engine.latency(), this.cfg.audioOffsetMs);
    return beatAtTime(t, this.startTime, this.cfg.laneBpm);
  }

  position(): SongPosition {
    return songPosition(this.visualBeat());
  }

  /** Called from the render loop; advances status and fires end-of-session. */
  update(pos: SongPosition) {
    if (this.finished || this.status === 'idle') return;
    this.watchdog(pos);
    if (pos.bar !== this.lastBarSeen) {
      this.lastBarSeen = pos.bar;
      if (pos.bar >= 0) this.onBar?.(pos.bar, this.slot(pos.bar));
    }
    const end = this.songEndBar;
    if (pos.bar < 0) this.status = 'countin';
    else if (pos.bar < end) this.status = 'playing';
    else if (pos.bar < end + OUTRO_BARS) this.status = 'outro';
    else this.finish(true);
  }

  private lastBeatSeen = NaN;
  private lastBeatChange = 0;
  /** If the audio clock stops advancing while playing (no output device, audio blocked), keep going on the wall clock. */
  private watchdog(pos: SongPosition) {
    const wall = performance.now();
    if (pos.beat !== this.lastBeatSeen || this.paused) {
      this.lastBeatSeen = pos.beat;
      this.lastBeatChange = wall;
      return;
    }
    // 4 s: long enough for slow output devices (Bluetooth wake-up) to start; a late start stays in sync
    // because session time is anchored to the audio clock.
    if (!engine.silent && wall - this.lastBeatChange > 4000) {
      engine.fallbackToWallClock();
      this.onStall?.();
    }
  }

  /** Endless: stop after the current bar, play the 2-bar outro, then finish. */
  requestStop() {
    if (!this.endless) return this.quit();
    const pos = this.position();
    this.stopAtBar = Math.max(0, pos.bar + 1);
    for (const p of this.players) p.player.setOptions({ outroBar: this.stopAtBar, endBar: this.stopAtBar + OUTRO_BARS });
    this.nextSwitchBar = Infinity;
    if (this.track) {
      const endT = this.startTime + ((COUNT_IN_BEATS + (this.stopAtBar + OUTRO_BARS) * 4) * 60) / this.cfg.laneBpm;
      this.track.end(endT - 0.6, 1.4);
    }
  }

  async pause() {
    if (this.paused || this.finished) return;
    this.paused = true;
    this.pauseStartedWall = performance.now();
    await engine.suspend();
  }

  async resume() {
    if (!this.paused || this.finished) return;
    this.paused = false;
    this.pausedWall += performance.now() - this.pauseStartedWall;
    await engine.resume();
  }

  /** Quit early (results still count completed bars). */
  quit() {
    this.finish(false);
  }

  private teardown() {
    this.scheduler.stop();
    const t = engine.silent ? 0 : engine.now();
    for (const p of this.players) p.player.stop(t);
    this.track?.stop(t);
    if (this.paused) void engine.resume();
    this.paused = false;
  }

  /** Stop without producing a result (restart / navigate away). */
  dispose() {
    this.finished = true;
    this.status = 'stopped';
    this.teardown();
  }

  private finish(completed: boolean) {
    if (this.finished) return;
    this.finished = true;
    const pos = this.position();
    this.status = completed ? 'done' : 'stopped';
    this.teardown();
    const end = this.songEndBar;
    const bars = completed ? (Number.isFinite(end) ? end : 0) : Math.max(0, Math.min(Number.isFinite(end) ? end : Infinity, pos.bar));
    const seconds = Math.round((performance.now() - this.wallStart - this.pausedWall) / 1000);
    this.onEnd?.({
      mode: this.cfg.mode,
      difficulty: this.cfg.difficulty,
      bars,
      targetBars: this.endless ? bars : this.cfg.bars,
      seconds,
      beatRef: this.cfg.beatRef,
      beatName: this.currentBeatName,
      words: this.plan.slice(0, bars).map((sl) => ({ word: sl.word, shown: sl.display === 'word' })),
      completed,
      laneBpm: this.cfg.laneBpm,
    });
  }
}
