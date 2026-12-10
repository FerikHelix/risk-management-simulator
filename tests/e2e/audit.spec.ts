import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Audit suite: responsive overflow, accessibility scan and visual baselines for every page.
// Screenshot comparisons run only in CI, where the baselines were generated (design D2);
// locally the same tests still run the overflow and accessibility checks.
const inCI = !!process.env.CI;
const THEMES = ['light', 'dark'] as const;
type Theme = (typeof THEMES)[number];

async function openThemed(page: Page, url: string, theme: Theme) {
  await page.addInitScript((t: string) => {
    try {
      localStorage.setItem('rms-theme', t);
    } catch {
      // storage unavailable: the page falls back to the system scheme
    }
  }, theme);
  await page.goto(url);
  if (url === '') {
    await expect(page.getByRole('heading', { name: 'Risk management simulator' })).toBeVisible();
  } else {
    await page.waitForSelector('body[data-ready="true"]');
  }
}

async function expectNoOverflow(page: Page, where: string) {
  const m = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect.soft(m.scrollWidth, `${where}: scrollWidth ${m.scrollWidth}px exceeds viewport ${m.innerWidth}px`).toBeLessThanOrEqual(m.innerWidth + 1);
}

async function expectNoAxeViolations(page: Page, where: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const summary = results.violations.map((v) => `${v.id} (${v.nodes.length} node(s))`).join(', ');
  expect.soft(results.violations, `${where}: axe violations ${summary}`).toEqual([]);
}

async function expectPageScreenshot(page: Page, name: string) {
  if (!inCI) return;
  await expect.soft(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
}

async function sizingResults(page: Page) {
  await page.getByLabel('Paths', { exact: true }).fill('1000');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(page.locator('table').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.uplot').first()).toBeVisible({ timeout: 30_000 });
}

async function propResults(page: Page) {
  await page.getByLabel('Paths per grid level').fill('500');
  await page.getByRole('button', { name: 'Find the best risk' }).click();
  await expect(page.getByTestId('recommendation')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Find the best risk' })).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.uplot').first()).toBeVisible({ timeout: 30_000 });
}

for (const theme of THEMES) {
  test(`home empty audit, ${theme} theme`, async ({ page }) => {
    const where = `home empty ${theme}`;
    await openThemed(page, '', theme);
    await expectNoOverflow(page, where);
    await expectNoAxeViolations(page, where);
    await expectPageScreenshot(page, `home-empty-${theme}`);
  });

  test(`sizing empty audit, ${theme} theme`, async ({ page }) => {
    const where = `sizing empty ${theme}`;
    await openThemed(page, 'sizing/', theme);
    await expectNoOverflow(page, where);
    await expectNoAxeViolations(page, where);
    await expectPageScreenshot(page, `sizing-empty-${theme}`);
  });

  test(`sizing results audit, ${theme} theme`, async ({ page }) => {
    const where = `sizing results ${theme}`;
    await openThemed(page, 'sizing/', theme);
    await sizingResults(page);
    await expectNoOverflow(page, where);
    await expectNoAxeViolations(page, where);
    await expectPageScreenshot(page, `sizing-results-${theme}`);
  });

  test(`prop firm empty audit, ${theme} theme`, async ({ page }) => {
    const where = `prop firm empty ${theme}`;
    await openThemed(page, 'prop-firm/', theme);
    await expectNoOverflow(page, where);
    await expectNoAxeViolations(page, where);
    await expectPageScreenshot(page, `prop-empty-${theme}`);
  });

  test(`prop firm results audit, ${theme} theme`, async ({ page }) => {
    const where = `prop firm results ${theme}`;
    await openThemed(page, 'prop-firm/', theme);
    await propResults(page);
    await expectNoOverflow(page, where);
    await expectNoAxeViolations(page, where);
    await expectPageScreenshot(page, `prop-results-${theme}`);
  });
}
