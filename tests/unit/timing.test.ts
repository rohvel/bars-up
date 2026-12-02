import { describe, it, expect } from 'vitest';
import {
  beatAtTime,
  timeAtBeat,
  timeAtStep,
  songPosition,
  rhymeBeatOfBar,
  visualClock,
  bpmFromTaps,
  calibrationOffsetMs,
  swingOffset,
  secondsPerBar,
  median,
} from '../../src/game/timing';
import { Scheduler } from '../../src/audio/scheduler';

describe('beat <-> time math', () => {
  it('round-trips beats and times', () => {
    for (const bpm of [60, 72, 90, 128.5, 140, 180]) {
      for (const beat of [0, 1, 3.5, 17.25, 400]) {
        const t = timeAtBeat(beat, 12.345, bpm);
        expect(beatAtTime(t, 12.345, bpm)).toBeCloseTo(beat, 9);
      }
    }
  });
  it('one bar at 90 BPM lasts 2.6667 s', () => {
    expect(secondsPerBar(90)).toBeCloseTo(8 / 3, 9);
  });
  it('maps beats to bars with a 1-bar count-in', () => {
    expect(songPosition(0).bar).toBe(-1);
    expect(songPosition(3.99).bar).toBe(-1);
    expect(songPosition(4).bar).toBe(0);
    const p = songPosition(4 + 4 * 5 + 3.5);
    expect(p.bar).toBe(5);
    expect(p.beatInBar).toBe(3);
    expect(p.beatFrac).toBeCloseTo(0.5, 9);
    expect(p.barFloat).toBeCloseTo(5.875, 9);
  });
  it('lands the rhyme on beat 4 of every bar', () => {
    for (let bar = 0; bar < 200; bar++) {
      const pos = songPosition(rhymeBeatOfBar(bar));
      expect(pos.bar).toBe(bar);
      expect(pos.beatInBar).toBe(3);
      expect(pos.beatFrac).toBeCloseTo(0, 9);
    }
  });
  it('visual clock subtracts output latency and adds the user offset', () => {
    expect(visualClock(10, 0.04, 0)).toBeCloseTo(9.96, 9);
    expect(visualClock(10, 0.04, 40)).toBeCloseTo(10, 9);
    expect(visualClock(10, 0, -100)).toBeCloseTo(9.9, 9);
  });
  it('step times are exact multiples (no accumulated drift after 5 minutes)', () => {
    const bpm = 93.7;
    const start = 1.234;
    let acc = start;
    const dur = 60 / bpm / 4;
    for (let i = 0; i < 2000; i++) acc += dur; // naive accumulation drifts
    const exact = timeAtStep(2000, start, bpm);
    expect(Math.abs(exact - (start + 2000 * dur))).toBeLessThan(1e-12);
    expect(Math.abs(acc - exact)).toBeLessThan(1e-9);
  });
  it('swing pushes only odd 16ths', () => {
    expect(swingOffset(0, 66, 0.1)).toBe(0);
    expect(swingOffset(2, 66, 0.1)).toBe(0);
    expect(swingOffset(1, 50, 0.1)).toBe(0);
    expect(swingOffset(1, 66, 0.1)).toBeGreaterThan(0.02);
  });
});

describe('tap tempo + calibration', () => {
  it('needs 4 taps and uses the median of the last 8 intervals', () => {
    expect(bpmFromTaps([0, 0.5, 1])).toBeNull();
    const taps = [0, 0.5, 1.0, 1.5, 2.0];
    expect(bpmFromTaps(taps)).toBe(120);
    const jittery = [0, 0.66, 1.34, 2.0, 2.67, 3.33, 4.0, 4.66, 5.34, 6.0];
    expect(bpmFromTaps(jittery)).toBeCloseTo(90, 0);
  });
  it('folds tempos into 60-180', () => {
    expect(bpmFromTaps([0, 2, 4, 6, 8])).toBe(60);
    expect(bpmFromTaps([0, 0.2, 0.4, 0.6, 0.8])).toBe(150);
  });
  it('calibration offset is the median click-tap error', () => {
    const clicks = Array.from({ length: 16 }, (_, i) => i * 0.5);
    const taps = clicks.map((c, i) => c + 0.03 + (i % 3 === 0 ? 0.01 : 0));
    expect(calibrationOffsetMs(clicks, taps)).toBe(-30);
    expect(median([5, 1, 3])).toBe(3);
  });
});

describe('lookahead scheduler', () => {
  it('schedules every step ahead of time with no drift (5 minutes at 90 BPM)', () => {
    let now = 0;
    const s = new Scheduler(() => now, 0.1, 25);
    const times: number[] = [];
    s.add((step, t) => {
      expect(t).toBeCloseTo(timeAtStep(step, 0.2, 90), 9);
      times.push(t);
    });
    s.start(0.2, 90);
    s.stop(); // drive ticks manually
    for (now = 0; now <= 300; now += 0.025 + (Math.random() - 0.5) * 0.01) {
      s.tick();
      // everything due within the lookahead window has been scheduled
      const due = Math.floor(((now + 0.1 - 0.2) * 90 * 4) / 60);
      expect(s.scheduledThrough).toBeGreaterThanOrEqual(due - 1);
    }
    const lastBeat = s.beatLog[s.beatLog.length - 1]!;
    expect(lastBeat.time).toBeCloseTo(timeAtBeat(lastBeat.beat, 0.2, 90), 9);
    // visual beat index computed from the same clock matches the scheduled audio beat
    const visual = Math.floor(beatAtTime(300, 0.2, 90));
    const audio = s.beatLog.filter((b) => b.time <= 300).pop()!.beat;
    expect(visual).toBe(audio);
  });
});
