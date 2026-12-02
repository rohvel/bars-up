/** Cross-browser smoke test (Chromium, mobile Chrome, Firefox, WebKit/iPhone): every screen + a full session. */
import { test, expect } from '@playwright/test';

const ROUTES = ['setup', 'library', 'my-beats', 'dictionary', 'words', 'stats', 'settings', 'how', 'tap', 'calibrate'];

test('every screen renders without console errors, and a session plays to the results', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  await page.goto('./');
  await expect(page).toHaveTitle(/BARS UP/);
  await expect(page.getByRole('img', { name: 'BARS UP' }).first()).toBeVisible();
  await expect(page.getByText('Land it on the four.').first()).toBeVisible();
  for (const r of ROUTES) {
    await page.goto(`./#/${r}`);
    await expect(page.locator('main#main')).toBeVisible();
  }
  await page.goto('./#/dictionary?q=night');
  await expect(page.getByTestId('dict-perfect')).toContainText('light');

  await page.evaluate(() => localStorage.setItem('barsup:settings:v1', JSON.stringify({ length: 8, bpmOverride: 180, difficulty: 'intermediate' })));
  await page.goto('./#/setup');
  await page.reload();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('game')).toBeVisible();
  await expect(page.getByTestId('bar-label')).toContainText('Bar 1', { timeout: 20_000 });
  const audio = await page.evaluate(() => {
    const e = (window as any).__barsUp.engine;
    return { webAudio: e.hasWebAudio, state: e.ctx?.state ?? 'none', stalledFallback: e.stalled, outputLatency: e.ctx?.outputLatency ?? null };
  });
  console.log(`[${test.info().project.name}] audio`, JSON.stringify(audio));
  // keyboard: Space pauses, Space resumes
  await page.keyboard.press('Space');
  await expect(page.getByTestId('resume')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('resume')).toHaveCount(0);
  await expect(page.getByTestId('headline')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('bars-done')).toHaveText('8');
  // streak counted (8+ bars)
  await expect(page.locator('.streak')).toContainText('1-day run');
  expect(errors).toEqual([]);
});
