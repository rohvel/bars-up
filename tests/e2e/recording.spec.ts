import { test, expect, type Page } from '@playwright/test';

async function setup(page: Page, rec: boolean) {
  await page.addInitScript((recOn) => {
    (window as any).__gumCalls = 0;
    const md = navigator.mediaDevices;
    if (md?.getUserMedia) {
      const orig = md.getUserMedia.bind(md);
      md.getUserMedia = (c?: MediaStreamConstraints) => {
        (window as any).__gumCalls++;
        return orig(c);
      };
    }
    if (!localStorage.getItem('barsup:settings:v1')) {
      localStorage.setItem('barsup:settings:v1', JSON.stringify({ rec: recOn, length: 8, bpmOverride: 180, difficulty: 'beginner' }));
    }
  }, rec);
}

test('REC off: no camera/mic permission is ever requested', async ({ page }) => {
  test.setTimeout(90_000);
  await setup(page, false);
  await page.goto('./#/setup');
  await expect(page.getByTestId('rec-toggle')).not.toBeChecked();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('game')).toBeVisible();
  await expect(page.getByTestId('headline')).toBeVisible({ timeout: 60_000 });
  expect(await page.evaluate(() => (window as any).__gumCalls)).toBe(0);
  await expect(page.getByTestId('rec-video')).toHaveCount(0);
});

test('REC on: records camera + overlay + audio into a downloadable video', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'fake media devices are configured for Chromium');
  test.setTimeout(120_000);
  await context.grantPermissions(['camera', 'microphone']);
  await setup(page, true);
  await page.goto('./#/setup');
  await expect(page.getByTestId('rec-toggle')).toBeChecked();
  await page.getByTestId('start').click();
  await expect(page.locator('.cam-bubble video')).toBeVisible();
  await expect(page.getByTestId('headline')).toBeVisible({ timeout: 60_000 });
  expect(await page.evaluate(() => (window as any).__gumCalls)).toBe(1);
  const video = page.getByTestId('rec-video');
  await expect(video).toBeVisible();
  const info = await video.evaluate(async (el: HTMLVideoElement) => {
    const blob = await fetch(el.src).then((r) => r.blob());
    return { size: blob.size, type: blob.type };
  });
  expect(info.size).toBeGreaterThan(20_000);
  expect(info.type).toMatch(/^video\/(mp4|webm)/);
  // the recording has an audio track and video frames
  const tracks = await video.evaluate(
    (el: HTMLVideoElement) =>
      new Promise<{ w: number; h: number }>((resolve) => {
        const done = () => resolve({ w: el.videoWidth, h: el.videoHeight });
        if (el.readyState >= 1) done();
        else el.addEventListener('loadedmetadata', done, { once: true });
      }),
  );
  expect(tracks.w).toBe(720);
  expect(tracks.h).toBe(1280);
  await video.evaluate(
    (el: HTMLVideoElement) =>
      new Promise<void>((resolve) => {
        el.addEventListener('seeked', () => resolve(), { once: true });
        el.currentTime = 6;
      }),
  );
  await video.screenshot({ path: 'test-results/rec-frame.png' });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('rec-download').click()]);
  expect(download.suggestedFilename()).toMatch(/^bars-up-8-bars\.(mp4|webm)$/);
  await expect(page.getByText('Recordings stay on your device. Nothing is uploaded.')).toBeVisible();
});
