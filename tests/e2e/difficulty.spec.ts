import { test, expect, type Page } from '@playwright/test';

async function startWith(page: Page, difficulty: string) {
  await page.addInitScript((d) => {
    localStorage.setItem('barsup:settings:v1', JSON.stringify({ difficulty: d, length: 8, bpmOverride: 60, beatRef: 'b:boom-bap-01' }));
  }, difficulty);
  await page.goto('./#/setup');
  await page.getByTestId('start').click();
  await expect(page.getByTestId('game')).toBeVisible();
  await page.waitForFunction(() => document.querySelectorAll('.row[data-bar="3"]').length === 1);
}

async function rows(page: Page) {
  return page.evaluate(() =>
    [0, 1, 2, 3].map((b) => {
      const el = document.querySelector(`.row[data-bar="${b}"]`) as HTMLElement;
      return {
        letter: el.classList.contains('row--a') ? 'A' : el.classList.contains('row--b') ? 'B' : '-',
        kind: el.classList.contains('row--hidden') ? 'hidden' : el.classList.contains('row--blank') ? 'blank' : el.classList.contains('row--pending') ? 'pending' : 'word',
        word: el.querySelector('.row__word')?.textContent ?? '',
        hint: el.querySelector('.row__hint')?.textContent ?? '',
      };
    }),
  );
}

test('Beginner: AABB, every word visible', async ({ page }) => {
  await startWith(page, 'beginner');
  const r = await rows(page);
  expect(r.map((x) => x.letter).join('')).toBe('AABB');
  expect(r.every((x) => x.kind === 'word' && x.word.length > 1)).toBe(true);
});

test('Intermediate: AABB, second bar of each couplet is "?" with a sound hint', async ({ page }) => {
  await startWith(page, 'intermediate');
  const r = await rows(page);
  expect(r.map((x) => x.letter).join('')).toBe('AABB');
  expect(r.map((x) => x.kind)).toEqual(['word', 'hidden', 'word', 'hidden']);
  expect(r[1]!.word).toBe('?');
  expect(r[1]!.hint).toMatch(/^-[a-z]+$/);
});

test('Advanced: first bar blank, target word revealed one bar early', async ({ page }) => {
  await startWith(page, 'advanced');
  const before = await rows(page);
  expect(before.map((x) => x.kind)).toEqual(['blank', 'pending', 'blank', 'pending']);
  // once bar 0 starts, bar 1's target appears (one bar early); bar 3 stays hidden until bar 2
  await page.waitForFunction(() => (window as any).__barsUp.session.position().bar >= 0, null, { timeout: 15_000 });
  await page.waitForTimeout(150);
  const during = await rows(page);
  expect(during[1]!.kind).toBe('word');
  expect(during[1]!.word.length).toBeGreaterThan(1);
  expect(during[3]!.kind).toBe('pending');
});

test('Expert: AAAA, only bar 4 shows its word', async ({ page }) => {
  await startWith(page, 'expert');
  const r = await rows(page);
  expect(r.map((x) => x.letter).join('')).toBe('AAAA');
  expect(r.map((x) => x.kind)).toEqual(['hidden', 'hidden', 'hidden', 'word']);
  const hints = new Set(r.slice(0, 3).map((x) => x.hint));
  expect(hints.size).toBe(1);
});
