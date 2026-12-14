import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockDropboxApi, seedDropboxSession } from './dropboxMock';

test.describe('MyBible Studio E2E (ES / EN, Desktop & Mobile)', () => {
  test.beforeEach(async ({ page }) => {
    await seedDropboxSession(page);
    await mockDropboxApi(page);
  });

  test('renders shell, switches ES/EN, navigates Registry & Inspector without console errors or horizontal overflow', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await page.goto('/#/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Verify no horizontal overflow on initial viewport
    const hasOverflowHome = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflowHome).toBe(false);

    // Switch language EN -> ES -> EN via header language button
    const langToggle = page.getByRole('button', { name: /^(ES|EN)$/i }).first();
    await expect(langToggle).toBeVisible();
    await langToggle.click();

    // Navigate to Registry Studio and verify mocked registry loads
    await page.goto('/#/registry');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('IBBLRdev').first()).toBeVisible();

    const hasOverflowRegistry = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflowRegistry).toBe(false);

    // Navigate to Inspector and wait for lazy route heading
    await page.goto('/#/inspector');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const hasOverflowInspector = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflowInspector).toBe(false);

    // Accessibility check on Inspector route (including WCAG AA color-contrast)
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations).toEqual([]);

    // Navigate to Reading Plans Studio (/plans)
    await page.goto('/#/plans');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const hasOverflowPlans = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflowPlans).toBe(false);

    // Switch through tabs (Meta & Calendar)
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(3);
    await tabs.nth(1).click();
    await tabs.nth(2).click();
    await tabs.nth(0).click();

    // Add a reading and verify counter updates without horizontal overflow
    const beforeStats = await page.locator('text=/\\d+\\s+(lecturas|readings)/i').first().textContent();
    await page.getByRole('button', { name: /Siguiente lectura|Next reading/i }).first().click();
    const afterStats = await page.locator('text=/\\d+\\s+(lecturas|readings)/i').first().textContent();
    expect(afterStats).not.toEqual(beforeStats);

    const hasOverflowAfterEdit = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflowAfterEdit).toBe(false);

    const axePlans = await new AxeBuilder({ page }).analyze();
    expect(axePlans.violations).toEqual([]);

    // Navigate to Daily Devotions Studio (/devotions)
    await page.goto('/#/devotions');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const hasOverflowDevotions = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflowDevotions).toBe(false);

    // Toggle Night preview and switch to Metadata tab
    await page.getByRole('button', { name: /Noche|Night/i }).click();
    const devotionsTabs = page.getByRole('tab');
    await expect(devotionsTabs).toHaveCount(2);
    await devotionsTabs.nth(1).click();
    await devotionsTabs.nth(0).click();

    const axeDevotions = await new AxeBuilder({ page }).analyze();
    expect(axeDevotions.violations).toEqual([]);

    // Navigate to Bundles, Subheadings, and Cross References (Hito 4A)
    for (const route of ['/#/bundles', '/#/subheadings', '/#/crossreferences']) {
      await page.goto(route);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow).toBe(false);
      const axeRoute = await new AxeBuilder({ page }).analyze();
      expect(axeRoute.violations).toEqual([]);
    }

    expect(consoleErrors).toEqual([]);
  });
});
