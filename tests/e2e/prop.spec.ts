import { expect, test, type Page } from '@playwright/test';

const TIMEOUT = 60_000;

async function open(page: Page, url = 'prop-firm/') {
  await page.goto(url);
  await page.waitForSelector('body[data-ready="true"]');
}

async function optimize(page: Page) {
  await page.getByRole('button', { name: 'Find the best risk' }).click();
  await expect(page.getByTestId('recommendation')).toBeVisible({ timeout: TIMEOUT });
  await expect(page.getByRole('button', { name: 'Find the best risk' })).toBeVisible({ timeout: TIMEOUT });
}

const cellTexts = (page: Page) => page.locator('.heat td button').allTextContents();

test('2-step classic: defaults fill the form, and the optimizer shows an 8 × 8 grid with a recommendation', async ({ page }) => {
  await open(page);
  await expect(page.getByLabel('Rules template')).toHaveValue('two-step');
  await expect(page.getByLabel('Profit target', { exact: true })).toHaveValue('8');
  await expect(page.getByLabel('Account size')).toHaveValue('100000');
  await expect(page.getByLabel('Maximum loss', { exact: true })).toHaveValue('10');
  await expect(page.getByLabel('Drawdown style')).toHaveValue('static');
  await expect(page.getByLabel('Daily loss', { exact: true })).toHaveValue('5');
  await expect(page.getByLabel('Minimum trading days')).toHaveValue('4');
  await expect(page.getByRole('switch', { name: 'Time limit' })).not.toBeChecked();

  await optimize(page);
  expect(await cellTexts(page)).toHaveLength(64);
  await expect(page.getByTestId('recommendation')).toHaveText(
    /^Best expected result: \d+\.\d+% risk in the evaluation, \d+\.\d+% when funded\. Expected net -?\$[\d,]+ per trader; \d+% get funded within 3 attempts\.$|^No risk level is profitable/,
  );
  await expect(page.locator('.heat td button.best')).toHaveCount(1);
});

test('phase tabs work by keyboard and phase 2 has its own target', async ({ page }) => {
  await open(page);
  const tab1 = page.getByRole('tab', { name: 'Phase 1' });
  await tab1.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Phase 2' })).toBeFocused();
  await expect(page.getByRole('tab', { name: 'Phase 2' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Profit target', { exact: true })).toHaveValue('5');
  await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: 'Funded' })).toBeFocused();
  await expect(page.getByLabel('Profit split')).toHaveValue('80');
});

test('each template runs, and a locked funded account with no buffer is flagged', async ({ page }) => {
  await open(page);
  for (const [id, cells] of [['one-step', 64], ['futures-eod', 64]] as const) {
    await page.getByLabel('Rules template').selectOption(id);
    await optimize(page);
    expect(await cellTexts(page)).toHaveLength(cells);
  }
  await expect(page.getByLabel('Evaluation phases')).toHaveValue('1');
  await page.getByRole('tab', { name: 'Funded' }).click();
  await page.getByLabel('Withdrawal buffer').fill('0');
  await expect(page.getByText('every payout puts the balance on the breach level', { exact: false })).toBeVisible();
  await expect(page.getByLabel('Rules template')).toHaveValue('custom');
});

test('opening a cell runs 5,000 paths and replaces the detail; failure causes add up to 100%', async ({ page }) => {
  await open(page);
  await optimize(page);
  await expect(page.getByText('Grid run, 2,000 paths')).toBeVisible();
  await page.locator('.heat td button.best').click();
  await expect(page.getByText('Full run, 5,000 paths')).toBeVisible({ timeout: TIMEOUT });
  for (const label of ['Expected net per trader', 'Funded within 3 attempts', 'Expected attempts', 'At least one payout', 'Days to first payout, median', 'Funded account lost']) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  }
  const shares = await page.locator('.causes td.num').allTextContents();
  expect(shares).toHaveLength(6);
  const total = shares.reduce((a, t) => a + Number(t.replace('%', '')), 0);
  expect(Math.abs(total - 100)).toBeLessThan(0.35); // each share is rounded to 0.1
  await expect(page.locator('.uplot')).toHaveCount(4);
});

test('a manual pair runs on its own, and switching the sizing basis changes the grid', async ({ page }) => {
  await open(page);
  await page.getByLabel('Evaluation risk').fill('0.75');
  await page.getByRole('button', { name: 'Run this pair' }).click();
  await expect(page.getByRole('heading', { name: /0\.75% in the evaluation, 0\.5% when funded/ })).toBeVisible({ timeout: TIMEOUT });
  await expect(page.getByText('Full run, 5,000 paths')).toBeVisible();

  await page.getByLabel('Paths per grid level').fill('500');
  await optimize(page);
  const room = await cellTexts(page);
  await page.getByLabel('Size each trade from').selectOption('balance');
  await optimize(page);
  expect(await cellTexts(page)).not.toEqual(room);
});

test('a losing edge shows the warning and no recommended cell', async ({ page }) => {
  await open(page);
  await page.getByText('Edge:', { exact: false }).click();
  await page.getByLabel('Win rate').fill('40');
  await page.getByLabel('Average win').fill('1.2');
  await page.getByText('Realism and costs').click();
  await page.getByLabel('Commission per lot').fill('7');
  await expect(page.getByText('This edge loses money on average after costs. Higher risk can raise your pass chance, but every pass is paid for by more failed fees.')).toBeVisible();
  await page.getByLabel('Paths per grid level').fill('500');
  await optimize(page);
  await expect(page.getByTestId('recommendation')).toContainText('No risk level is profitable under these assumptions.');
  await expect(page.locator('.heat td button.best, .heat td button.tied')).toHaveCount(0);
});

test('save survives a reload, and a shared link reproduces the grid in a fresh context', async ({ page, browser }) => {
  await open(page);
  await page.getByLabel('Paths per grid level').fill('800');
  await page.getByLabel('Seed').fill('42');
  await optimize(page);
  const cells = await cellTexts(page);
  const rec = await page.getByTestId('recommendation').textContent();

  await page.getByPlaceholder('Name this scenario').fill('Classic, seed 42');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved "Classic, seed 42".')).toBeVisible();
  await page.reload();
  await page.waitForSelector('body[data-ready="true"]');
  await expect(page.getByText('Classic, seed 42', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Seed')).toHaveValue('42');

  // Read the link from the page: parallel workers share one system clipboard in CI.
  await page.context().grantPermissions(['clipboard-write']);
  await page.getByRole('button', { name: 'Copy share link' }).click();
  const link = await page.getByLabel('Share link').inputValue();
  expect(link).toContain('#s=1.');
  expect(link.length).toBeLessThanOrEqual(2000);

  const fresh = await browser.newContext();
  const other = await fresh.newPage();
  await open(other, link);
  await expect(other.getByLabel('Seed')).toHaveValue('42');
  await optimize(other);
  expect(await cellTexts(other)).toEqual(cells);
  expect(await other.getByTestId('recommendation').textContent()).toBe(rec);
  await fresh.close();
});
