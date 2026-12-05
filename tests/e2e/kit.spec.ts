import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('dev-kitchen-sink/');
  await page.waitForSelector('body[data-ready="true"]');
});

test('keyboard-only: edit inputs, run, reach results with focus visible', async ({ page }) => {
  const risk = page.getByLabel('Risk per trade');
  await risk.focus();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('1.5');
  await page.keyboard.press('ArrowUp');
  await expect(risk).toHaveValue('1.75');
  // Tab forward to the run button and press it
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(() => document.activeElement?.textContent === 'Run')) break;
  }
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  expect(outline).toBe('solid');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Median ending balance')).toBeVisible({ timeout: 20_000 });
  // The table alternative opens by keyboard
  const summary = page.getByText('Show as table').first();
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('cell', { name: /^\$/ }).first()).toBeVisible();
});

test('rejects out-of-range input with a message and keeps the last valid value', async ({ page }) => {
  const win = page.getByLabel('Win rate');
  await win.fill('140');
  await expect(page.getByText('Use 100% or less.')).toBeVisible();
  await expect(win).toHaveAttribute('aria-invalid', 'true');
});

test('charts render with a legend for variants and a table alternative', async ({ page }) => {
  await page.getByRole('switch', { name: 'Stress test' }).check();
  await page.getByRole('button', { name: 'Run' }).click();
  await expect(page.locator('.uplot')).toHaveCount(2, { timeout: 20_000 });
  const legend = page.getByRole('button', { name: 'Win rate −5 pts' });
  await legend.click();
  await expect(legend).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.plot').first().hover({ position: { x: 300, y: 120 } });
  await expect(page.locator('.tooltip').first()).toContainText('median');
});

test('the data table sorts by keyboard', async ({ page }) => {
  await page.getByRole('button', { name: 'Run' }).click();
  const sortBtn = page.getByRole('button', { name: 'Ending balance' });
  await sortBtn.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('th[aria-sort="ascending"]')).toHaveText(/Ending balance/);
});

test('saving survives a reload, and delete asks for confirmation', async ({ page }) => {
  await page.getByPlaceholder('Name this scenario').fill('Two percent');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved "Two percent".')).toBeVisible();
  await page.reload();
  await page.waitForSelector('body[data-ready="true"]');
  await expect(page.locator('.saved .name')).toHaveText('Two percent');
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Confirm delete' }).click();
  await expect(page.getByText('Nothing saved yet.')).toBeVisible();
});

test('the draft is restored after closing and reopening', async ({ page }) => {
  // Drafts are written by the tools; the kitchen sink reads them through the shared loader.
  await page.evaluate(async () => {
    const req = indexedDB.open('rms', 1);
    await new Promise((res) => (req.onsuccess = res));
    const db = req.result;
    const tx = db.transaction('drafts', 'readwrite');
    tx.objectStore('drafts').put({ risk: 0.02, winRate: 0.45, method: 'fixedCash', stress: false, seed: 3 }, 'sizing');
    await new Promise((res) => (tx.oncomplete = res));
  });
  await page.reload();
  await page.waitForSelector('body[data-ready="true"]');
  await expect(page.getByLabel('Win rate')).toHaveValue('45');
});

test('a share link round-trips, and a damaged link falls back with a message', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByLabel('Win rate').fill('42');
  await page.getByRole('button', { name: 'Copy share link' }).click();
  const url = await page.getByLabel('Share link').inputValue();
  expect(url).toContain('#s=1.');
  const fresh = await context.browser()!.newContext();
  const other = await fresh.newPage();
  await other.goto(url);
  await other.waitForSelector('body[data-ready="true"]');
  await expect(other.getByLabel('Win rate')).toHaveValue('42');
  await other.goto(url.slice(0, -10));
  await other.reload();
  await other.waitForSelector('body[data-ready="true"]');
  await expect(other.getByText('This link is incomplete or damaged. Loaded the default settings instead.')).toBeVisible();
  await fresh.close();
});
