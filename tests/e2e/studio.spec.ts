import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockDropboxApi, seedDropboxSession } from './dropboxMock';

test.describe('MyBible Studio E2E (ES / EN, Desktop & Mobile)', () => {
  test.beforeEach(async ({ page }) => {
    await seedDropboxSession(page);
    await mockDropboxApi(page);
  });

  test('renders shell, switches ES/EN, navigates all active studios & Last-Mile share modal without console errors or horizontal overflow', async ({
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

    const hasOverflowHome = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflowHome).toBe(false);

    // Switch language EN -> ES -> EN via header language button
    const langToggle = page.getByRole('button', { name: /^(ES|EN)$/i }).first();
    await expect(langToggle).toBeVisible();
    await langToggle.click();

    // Navigate to Registry Studio, open mocked registry, and verify Last-Mile share modal + QR
    await page.goto('/#/registry');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const ibblrBtn = page.getByText('IBBLRdev').first();
    await expect(ibblrBtn).toBeVisible();
    await ibblrBtn.click();

    const shareBtn = page.getByRole('button', { name: /Compartir lista|Share list/i }).first();
    await expect(shareBtn).toBeVisible();
    await shareBtn.click();
    await expect(page.getByTestId('share-registry-qr')).toBeVisible();
    const axeShare = await new AxeBuilder({ page }).analyze();
    expect(axeShare.violations).toEqual([]);
    await page.keyboard.press('Escape');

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

    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations).toEqual([]);

    // Navigate to Reading Plans Studio (/plans)
    await page.goto('/#/plans');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const hasOverflowPlans = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflowPlans).toBe(false);

    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(3);
    await tabs.nth(1).click();
    await tabs.nth(2).click();
    await tabs.nth(0).click();

    const beforeStats = await page
      .locator('text=/\\d+\\s+(lecturas|readings)/i')
      .first()
      .textContent();
    await page
      .getByRole('button', { name: /Siguiente lectura|Next reading/i })
      .first()
      .click();
    const afterStats = await page
      .locator('text=/\\d+\\s+(lecturas|readings)/i')
      .first()
      .textContent();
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

    await page.getByRole('button', { name: /Noche|Night/i }).click();
    const devotionsTabs = page.getByRole('tab');
    await expect(devotionsTabs).toHaveCount(2);
    await devotionsTabs.nth(1).click();
    await devotionsTabs.nth(0).click();

    const axeDevotions = await new AxeBuilder({ page }).analyze();
    expect(axeDevotions.violations).toEqual([]);

    // Navigate to Bundles (/bundles) and Commentaries (/commentaries)
    for (const route of ['/#/bundles', '/#/commentaries']) {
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
