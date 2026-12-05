import { expect, test } from '@playwright/test';

test('every page, asset and worker loads under the base path', async ({ page }) => {
  const failures: string[] = [];
  page.on('response', (r) => { if (r.status() >= 400) failures.push(`${r.status()} ${r.url()}`); });
  for (const path of ['', 'sizing/', 'prop-firm/']) {
    await page.goto(path);
    await expect(page.locator('h1, p').first()).toBeVisible();
  }
  await page.goto('dev-engine/');
  await page.waitForSelector('body[data-ready="true"]');
  await page.evaluate(async () => {
    const r = (window as any).__rms;
    await r.runSimulation({ startBalance: 1000, days: 5, paths: 10, seed: 1, edge: r.DEFAULT_EDGE, instrument: r.DEFAULT_INSTRUMENT, sizing: { base: { kind: 'pctBalance', pct: 0.01 } }, ruleset: { id: 'personal', config: {} } });
  });
  expect(failures).toEqual([]);
});

test('navigation marks the current page', async ({ page }) => {
  await page.goto('prop-firm/');
  const current = page.locator('nav[aria-label="Main"] a[aria-current="page"]');
  await expect(current).toHaveText('Prop firm');
  await expect(current).toHaveCount(1);
  await page.getByRole('link', { name: 'Sizing comparison' }).click();
  await expect(page).toHaveURL(/\/rms-test\/sizing\/$/);
  await expect(page.locator('a[aria-current="page"]')).toHaveText('Sizing comparison');
});

test('unknown routes show the 404 page with a link home', async ({ page }) => {
  const res = await page.goto('no-such-page/');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to the home page' }).click();
  await expect(page).toHaveURL(/\/rms-test\/$/);
});

test('the footer carries the not-advice notice and no dialog blocks the page', async ({ page }) => {
  await page.goto('sizing/');
  await expect(page.locator('footer')).toContainText('not financial advice');
  await expect(page.locator('dialog[open], [role="dialog"]')).toHaveCount(0);
});

test('a dark theme choice survives a reload with no light flash', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('');
  await page.getByText('Dark', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  // Record the theme at the first moment the document exists, before any module script runs.
  await page.addInitScript(() => {
    document.addEventListener('readystatechange', () => {
      if (document.readyState === 'interactive') (window as any).__firstTheme = document.documentElement.dataset.theme;
    }, { once: true });
  });
  await page.reload();
  expect(await page.evaluate(() => (window as any).__firstTheme)).toBe('dark');
  const bg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  expect(bg).toBe('rgb(11, 11, 11)');
});

test('the theme follows the system setting by default', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
