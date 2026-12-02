import { test, expect } from '@playwright/test';

test('beat library: tabs, search, sort, filters, favorites, shuffle', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#/library');
  await expect(page.getByTestId('count')).toHaveText('100 beats');
  // virtualized: far fewer than 100 cards in the DOM
  const rendered = await page.getByTestId('beat-card-item').count();
  expect(rendered).toBeGreaterThan(0);
  expect(rendered).toBeLessThan(100);

  await page.getByTestId('tab-trap').click();
  await expect(page.getByTestId('count')).toHaveText('10 beats');
  await page.getByTestId('tab-all').click();

  await page.getByTestId('search').fill('dust');
  await expect(page.getByTestId('count')).toHaveText('1 beats');
  await expect(page.getByTestId('beat-card-item').first()).toContainText('Dust Theory');
  await page.getByTestId('search').fill('');

  await page.getByTestId('speed-slow').click();
  const slow = Number((await page.getByTestId('count').textContent())!.split(' ')[0]);
  expect(slow).toBeGreaterThan(0);
  expect(slow).toBeLessThan(100);
  await page.getByTestId('speed-slow').click();

  await page.getByTestId('sort').selectOption('bpm');
  const firstBpm = await page.getByTestId('beat-card-item').first().locator('.bcard__meta').textContent();
  expect(Number(/(\d+) BPM/.exec(firstBpm!)![1])).toBeLessThanOrEqual(72);

  await page.getByTestId('fav').first().click();
  await page.getByTestId('tab-fav').click();
  await expect(page.getByTestId('count')).toHaveText('1 beats');
  await page.reload();
  await page.getByTestId('tab-fav').click();
  await expect(page.getByTestId('count')).toHaveText('1 beats');

  await page.getByTestId('tab-lofi').click();
  await page.getByTestId('shuffle').click();
  const selected = await page.locator('.bcard.is-selected .bcard__cat').first().textContent();
  expect(selected).toContain('Lo-fi');
  const ref = await page.evaluate(() => JSON.parse(localStorage.getItem('barsup:settings:v1')!).beatRef);
  expect(ref).toMatch(/^b:lofi-/);

  await page.getByTestId('preview').first().click();
  await page.waitForTimeout(500);
  await page.getByTestId('preview').first().click();
  expect(errors).toEqual([]);
});
