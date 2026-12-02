import { test, expect } from '@playwright/test';
import { makeFixtureSet } from './fixtures';

test.describe('My Beats importer', () => {
  test('imports 100+ local files, detects BPM, persists, categorizes, and plays in-game', async ({ page }) => {
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const uploads: string[] = [];
    page.on('request', (r) => {
      if (['POST', 'PUT'].includes(r.method())) uploads.push(r.url());
    });
    const { files } = makeFixtureSet(105, 10);
    await page.goto('./#/my-beats');
    await expect(page.getByText('No beats yet. Silence is a beat too')).toBeVisible();
    await page.getByTestId('file-input').setInputFiles(files.map((f) => f.path));
    await expect(page.getByTestId('import-progress')).toBeVisible();
    await expect(page.getByTestId('track-row')).toHaveCount(105, { timeout: 480_000 });

    // BPM detection: compare against the known tempo (allowing half/double time).
    const rows = await page.getByTestId('track-row').evaluateAll((els) =>
      els.map((el) => ({
        title: el.querySelector('.track__title')?.textContent ?? '',
        bpm: parseFloat(el.querySelector('[data-testid="track-bpm"]')?.textContent ?? '0'),
      })),
    );
    let good = 0;
    for (const r of rows) {
      const truth = Number(/(\d+)bpm/.exec(r.title)?.[1]);
      if ([truth, truth * 2, truth / 2].some((t) => Math.abs(r.bpm - t) <= 2)) good++;
    }
    console.log(`BPM detection: ${good}/${rows.length} within 2 BPM (or half/double)`, rows.slice(0, 9).map((r) => `${r.title}=${r.bpm}`).join(", "));
    expect(good / rows.length).toBeGreaterThan(0.9);

    // Persists across reloads.
    await page.reload();
    await expect(page.getByTestId('track-row')).toHaveCount(105);

    // Auto-categorize by BPM (user confirms).
    await page.getByTestId('auto-cat').click();
    await expect(page.getByTestId('suggestions')).toBeVisible();
    await page.getByTestId('apply-cat').click();
    await expect(page.getByTestId('suggestions')).toHaveCount(0);
    await expect(page.locator('.track__meta').first()).not.toContainText('Uncategorized');

    // Beat editor opens with a waveform and BPM.
    await page.getByTestId('edit-track').first().click();
    await expect(page.getByTestId('editor-bpm')).toBeVisible();
    await page.getByTestId('use-track').click();
    await expect(page).toHaveURL(/#\/setup/);

    // Play 8 bars in-game on the imported track.
    await page.getByTestId('len-8').click();
    await page.getByTestId('start').click();
    await expect(page.getByTestId('game')).toBeVisible();
    await expect(page.getByTestId('bar-label')).toContainText('Bar 1', { timeout: 15_000 });
    // The lane follows the track's clock: visual beat advances in step with audio time.
    const drift = await page.evaluate(async () => {
      const s = (window as any).__barsUp.session;
      const e = (window as any).__barsUp.engine;
      await new Promise((r) => setTimeout(r, 2000));
      const vb = s.visualBeat();
      const expected = ((e.now() - e.latency() + s.cfg.audioOffsetMs / 1000 - s.startTime) * s.cfg.laneBpm) / 60;
      return Math.abs(vb - expected);
    });
    expect(drift).toBeLessThan(0.05);
    await expect(page.getByTestId('headline')).toBeVisible({ timeout: 90_000 });
    expect(uploads, 'nothing is uploaded').toEqual([]);
    expect(errors).toEqual([]);
  });
});
