import { expect, test, type Page } from '@playwright/test';

const RESULT_TIMEOUT = 30_000;

async function open(page: Page, url = 'sizing/') {
  await page.goto(url);
  await page.waitForSelector('body[data-ready="true"]');
}

async function runAndWait(page: Page) {
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(page.locator('table').first()).toBeVisible({ timeout: RESULT_TIMEOUT });
  await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeVisible({ timeout: RESULT_TIMEOUT });
}

/** Method names in ranking order, read from the ranking table's row headers. */
async function rankingOrder(page: Page): Promise<string[]> {
  return page.locator('table').first().locator('tbody th').allTextContents();
}

test('first visit shows the defaults, and Run ranks five methods with no other input', async ({ page }) => {
  await open(page);
  await expect(page.getByLabel('Starting balance')).toHaveValue('10000');
  await expect(page.getByLabel('Risk per trade', { exact: true })).toHaveValue('1');
  await expect(page.getByLabel('Trading days')).toHaveValue('250');
  await expect(page.getByLabel('Paths', { exact: true })).toHaveValue('5000');
  await expect(page.getByLabel('Ruin level')).toHaveValue('50');
  await expect(page.getByLabel('Shortest stop')).toHaveValue('15');
  await expect(page.getByLabel('Longest stop')).toHaveValue('45');
  await expect(page.getByLabel('Lot step')).toHaveValue('0.01');
  await expect(page.getByLabel('Drawdown depth')).toHaveValue('20');
  await expect(page.getByLabel('Paths allowed to reach it')).toHaveValue('5');
  await expect(page.getByText('0.33 lots')).toBeVisible();
  await expect(page.getByText('2% of room above ruin')).toBeVisible();

  await runAndWait(page);
  await expect(page.getByText(/leads: median \$|No method meets your drawdown limit/)).toBeVisible();
  expect(await rankingOrder(page)).toHaveLength(5);
  await expect(page.getByText('Limit: a 20% drawdown in at most 5% of paths.')).toBeVisible();
});

test('a switched-off method is not simulated', async ({ page }) => {
  await open(page);
  await page.getByRole('switch', { name: 'Fixed cash risk' }).uncheck();
  await runAndWait(page);
  const order = await rankingOrder(page);
  expect(order).toHaveLength(4);
  expect(order).not.toContain('Fixed cash risk');
});

test('cancelling mid-run shows no partial result', async ({ page }) => {
  await open(page);
  await page.getByLabel('Paths', { exact: true }).fill('50000');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Run cancelled.')).toBeVisible();
  await expect(page.locator('table')).toHaveCount(0);
  await expect(page.getByText(/leads: median/)).toHaveCount(0);
});

test('ranking table sorts by keyboard, every metric has its explanation, charts have legends and tables', async ({ page }) => {
  await open(page);
  await runAndWait(page);

  const sortBtn = page.getByRole('button', { name: 'Median ending balance' });
  await sortBtn.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('th[aria-sort="ascending"]')).toHaveText(/Median ending balance/);

  for (const text of [
    'Half of the simulated paths ended above this balance, half below.',
    'One path in twenty ended at or below this balance.',
    'Share of simulated paths where the balance fell to your ruin level.',
    'What a trade actually risked as a share of the balance at the time, after lot rounding and stop distance.',
    'Trades not taken because the size came out below the minimum lot.',
  ]) {
    await expect(page.getByText(text)).toBeVisible();
  }

  // legend selects the method whose bands are drawn, and the details follow
  const legend = page.getByRole('button', { name: '% of remaining room' });
  await legend.click();
  await expect(legend).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('middle 90% of paths for % of remaining room.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Details for % of remaining room' })).toBeVisible();
  await expect(page.locator('.uplot')).toHaveCount(2);

  // table alternatives list the plotted values
  await page.getByText('Show as table').first().click();
  await expect(page.getByRole('columnheader', { name: '% of remaining room 5th' })).toBeVisible();
});

test('the fixed lot realized-risk spread is visible next to % of balance', async ({ page }) => {
  await open(page);
  await page.getByLabel('Trading days').fill('1');
  await runAndWait(page);
  const row = (name: string) => page.locator('table').first().locator('tr', { has: page.locator('th', { hasText: new RegExp(`^${name}$`) }) });
  await expect(row('Fixed lot')).toContainText(/0\.(49|50)% to 1\.(48|49)%/);
  await expect(row('% of balance')).toContainText(/0\.9\d% to 1\.00%/);
});

test('stress test shows the ranking at three win rates and says whether the leader holds', async ({ page }) => {
  await open(page);
  await page.getByRole('switch', { name: 'Stress test' }).check();
  await runAndWait(page);
  await expect(page.getByRole('heading', { name: 'Ranking if your win rate is off by 5 points' })).toBeVisible({ timeout: RESULT_TIMEOUT });
  for (const h of ['Win rate 45%', 'Win rate 50% (yours)', 'Win rate 55%']) {
    await expect(page.getByRole('heading', { name: h })).toBeVisible();
  }
  await expect(page.getByText(/leads at all three win rates|The leader changes with the win rate|at any of the three win rates/)).toBeVisible();
});

test('a losing edge shows the warning as soon as it is typed', async ({ page }) => {
  await open(page);
  await page.getByText('Change', { exact: true }).click();
  await page.getByLabel('Win rate').fill('35');
  await page.getByLabel('Commission per lot').fill('7');
  await expect(page.getByText('This edge loses money on average after costs.', { exact: false })).toBeVisible();
});

test('finds the highest safe risk per method and charts the sweep', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Find highest safe risk' }).click();
  await expect(page.getByRole('heading', { name: 'Highest risk meeting your limit' })).toBeVisible({ timeout: 60_000 });
  const values = await page.locator('.safe strong').allTextContents();
  expect(values).toHaveLength(5);
  for (const v of values) expect(v).toMatch(/^(\d+(\.\d+)?%|none below 0\.25%)$/);
  await expect(page.getByText('The sweep uses 2,000 paths per level.', { exact: false })).toBeVisible();
});

test('save survives a reload, and a shared link reproduces the ranking in a fresh context', async ({ page, browser }) => {
  await open(page);
  await page.getByLabel('Risk per trade', { exact: true }).fill('1.5');
  await page.getByLabel('Seed').fill('123');
  await page.getByLabel('Paths', { exact: true }).fill('1000');
  await runAndWait(page);
  const order = await rankingOrder(page);
  const headline = await page.locator('.headline').first().textContent();

  await page.getByPlaceholder('Name this scenario').fill('Risk 1.5');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved "Risk 1.5".')).toBeVisible();
  await page.reload();
  await page.waitForSelector('body[data-ready="true"]');
  await expect(page.getByText('Risk 1.5', { exact: true })).toBeVisible();
  // the draft kept the edits
  await expect(page.getByLabel('Risk per trade', { exact: true })).toHaveValue('1.5');

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy share link' }).click();
  await expect(page.getByText('Link copied.', { exact: false })).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('#s=1.');

  const fresh = await browser.newContext();
  const other = await fresh.newPage();
  await open(other, link);
  await expect(other.getByLabel('Seed')).toHaveValue('123');
  await runAndWait(other);
  expect(await rankingOrder(other)).toEqual(order);
  expect(await other.locator('.headline').first().textContent()).toBe(headline);
  await fresh.close();
});
