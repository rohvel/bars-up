import { test, expect } from '@playwright/test';

test('installable PWA manifest + works offline after the first visit', async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.goto('./');
  const manifest = await page.evaluate(async () => {
    const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href');
    return href ? (await fetch(href)).json() : null;
  });
  expect(manifest).toBeTruthy();
  expect(manifest.name).toBe('BARS UP');
  expect(manifest.display).toBe('standalone');
  expect(manifest.start_url).toBe('/bars-up/');
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toContain('192x192');
  expect(sizes).toContain('512x512');
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true);

  // Wait for the service worker to install (precache) and take control.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30_000 });

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('drop-in')).toBeVisible();
  await page.goto('./#/dictionary?q=night');
  await expect(page.getByTestId('dict-perfect')).toContainText('light');
  // A full session runs offline too (beats are synthesized, rhyme data is cached).
  await page.evaluate(() => localStorage.setItem('barsup:settings:v1', JSON.stringify({ length: 8, bpmOverride: 180 })));
  await page.goto('./#/setup');
  await page.getByTestId('start').click();
  await expect(page.getByTestId('bar-label')).toContainText('Bar', { timeout: 15_000 });
  await context.setOffline(false);
});
