/**
 * Drift test with a simulated clock: Playwright's page.clock drives performance.now, setInterval and
 * requestAnimationFrame; the engine's test clock follows performance.now. After 60 s and 5 min at 90 BPM:
 *  - the beat the lane drew on its last frame equals the beat of the audio clock at that frame (no drift),
 *  - that frame is at most one frame old,
 *  - the drawn beat index equals the last beat the lookahead scheduler handed to audio (+-1 frame).
 */
import { test, expect, type Page } from '@playwright/test';

const BPM = 90;
const FRAME = 1 / 60;

async function snapshot(page: Page) {
  return page.evaluate(() => {
    const api = (window as any).__barsUp;
    const s = api.session;
    const now = api.engine.now();
    const lane = document.querySelector('[data-testid="lane"]') as HTMLElement;
    const frameT = Number(lane.dataset.t);
    const beatAt = (t: number) => ((t - s.startTime) * s.cfg.laneBpm) / 60;
    const log = s.scheduler.beatLog as Array<{ beat: number; time: number }>;
    const scheduledAt = (t: number) => {
      const due = log.filter((b) => b.time <= t + 1e-9);
      return due.length ? due[due.length - 1]!.beat : -1;
    };
    return {
      now,
      frameT,
      laneBeat: Number(lane.dataset.beatf),
      audioBeatAtFrame: beatAt(frameT),
      laneBeatIndex: Number(lane.dataset.beat),
      scheduledBeatAtFrame: scheduledAt(frameT),
      nextStepBeatAhead: (s.scheduler.scheduledThrough + 1) / 4 - beatAt(now),
      audioBeatNow: beatAt(now),
    };
  });
}

test('visual beat == scheduled audio beat after 60 s and 5 min at 90 BPM (simulated clock)', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date('2026-12-01T12:00:00') });
  await page.addInitScript(() => {
    (window as any).__BARS_UP_TEST__ = { fakeAudioClock: true };
    localStorage.setItem('barsup:settings:v1', JSON.stringify({ beatRef: 'b:boom-bap-01', bpmOverride: 90, difficulty: 'beginner' }));
  });
  await page.goto('./#/setup?mode=endless');
  await page.clock.runFor(500);
  await page.getByTestId('start').click();
  await page.waitForFunction(() => !!(window as any).__barsUp?.session?.startTime);
  await page.clock.runFor(1000);

  for (const [label, ms] of [['60 s', 60_000], ['5 min', 240_000]] as const) {
    await page.clock.runFor(ms);
    const s = await snapshot(page);
    console.log(label, JSON.stringify(s));
    // No drift: what was drawn is exactly the audio clock's beat at that frame.
    expect(Math.abs(s.laneBeat - s.audioBeatAtFrame)).toBeLessThan(1e-4);
    // The last drawn frame is at most one frame (plus timer slack) old.
    expect(s.now - s.frameT).toBeLessThanOrEqual(FRAME + 0.003);
    // Drawn beat index matches the scheduled audio beat at that moment.
    const beatsPerFrame = (BPM / 60) * FRAME;
    const frac = s.audioBeatAtFrame - Math.floor(s.audioBeatAtFrame);
    if (frac > beatsPerFrame) expect(s.laneBeatIndex).toBe(s.scheduledBeatAtFrame);
    else expect(Math.abs(s.laneBeatIndex - s.scheduledBeatAtFrame)).toBeLessThanOrEqual(1);
    // Lookahead: everything due in the next 75 ms is already scheduled (100 ms window minus one 25 ms tick).
    expect(s.nextStepBeatAhead).toBeGreaterThanOrEqual((0.075 * BPM) / 60 - 1e-6);
  }
  const final = await snapshot(page);
  expect(final.audioBeatNow).toBeGreaterThan(449); // 5 minutes at 90 BPM = 450 beats
  expect(errors).toEqual([]);
});
