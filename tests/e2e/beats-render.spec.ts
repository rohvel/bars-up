import { test, expect } from '@playwright/test';

test('all 100 beats render 4 bars offline without errors and peak <= -1 dBFS', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    (window as unknown as { __BARS_UP_TEST__: object }).__BARS_UP_TEST__ = {};
  });
  await page.goto('./');
  await page.waitForFunction(() => typeof (window as any).__barsUp?.renderBeat === 'function');
  const reports = await page.evaluate(async () => {
    const api = (window as any).__barsUp;
    const out = [];
    for (const id of api.beatIds() as string[]) out.push(await api.renderBeat(id, 4));
    return out as Array<{ id: string; peak: number; peakDb: number; rmsDb: number }>;
  });
  expect(reports.length).toBe(100);
  const loud = reports.filter((r) => r.peakDb > -1);
  const silent = reports.filter((r) => r.rmsDb < -50);
  console.log('peak dBFS range', Math.min(...reports.map((r) => r.peakDb)).toFixed(2), 'to', Math.max(...reports.map((r) => r.peakDb)).toFixed(2));
  console.log('rms dBFS range', Math.min(...reports.map((r) => r.rmsDb)).toFixed(2), 'to', Math.max(...reports.map((r) => r.rmsDb)).toFixed(2));
  expect(loud, JSON.stringify(loud)).toEqual([]);
  expect(silent, JSON.stringify(silent)).toEqual([]);
  expect(errors).toEqual([]);
});
