import { expect, test } from '@playwright/test';

// Runs only against a deployed site: E2E_BASE_URL=https://<owner>.github.io/<repo>/ npm run test:e2e
// The harness pages do not exist in production, so this covers what a visitor can reach.
test.skip(!process.env.E2E_BASE_URL, 'production checks need E2E_BASE_URL');

test('home, both tools and every asset load with no errors', async ({ page }) => {
  const failures: string[] = [];
  const errors: string[] = [];
  page.on('response', (r) => { if (r.status() >= 400) failures.push(`${r.status()} ${r.url()}`); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'Risk management simulator' })).toBeVisible();
  await page.getByRole('link', { name: 'Open the sizing comparison' }).click();
  await expect(page.locator('a[aria-current="page"]')).toHaveText('Sizing comparison');
  await page.getByRole('link', { name: 'Prop firm', exact: true }).click();
  await expect(page.locator('a[aria-current="page"]')).toHaveText('Prop firm');
  expect(failures).toEqual([]);
  expect(errors).toEqual([]);
});

test('unknown routes get the 404 page', async ({ page }) => {
  const res = await page.goto('no-such-page/');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to the home page' }).click();
  await expect(page.getByRole('heading', { name: 'Risk management simulator' })).toBeVisible();
});

test('theme choice persists across reloads', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('');
  await page.getByText('Dark', { exact: true }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByText('System', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});
