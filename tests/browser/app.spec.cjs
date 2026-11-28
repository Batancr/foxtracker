// Browser tests against the built site. Build, serve docs/, then:
//   npm run build && python3 -m http.server 8141 -d docs &
//   BASE=http://localhost:8141/ npx playwright test tests/browser
const { test, expect } = require('@playwright/test');
const BASE = process.env.BASE || 'http://localhost:8141/';

async function open(page, errors) {
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(BASE);
  await expect(page.locator('h1')).toContainText('foxtracker');
}
const value = (page) => page.locator('.value').textContent().then(Number);
const logCount = (page) => page.locator('.log li').count();

test.describe('foxtracker', () => {
  let errors;
  test.beforeEach(() => { errors = []; });
  test.afterEach(() => expect(errors).toEqual([]));

  test('start, tap spends, elixir goes down and the log fills', async ({ page }) => {
    await open(page, errors);
    await expect(page.locator('.pad')).toHaveCount(0);
    await page.click('.start');
    const before = await value(page);
    expect(before).toBeGreaterThanOrEqual(5.5);
    await page.getByRole('button', { name: 'They spent 4' }).click();
    expect(await value(page)).toBeLessThan(before - 3.5);
    expect(await logCount(page)).toBe(1);
    await page.getByRole('button', { name: 'They spent 9' }).click();
    await expect(page.getByRole('alert')).toContainText('more than they had');
  });

  test('undo and remove', async ({ page }) => {
    await open(page, errors);
    await page.click('.start');
    await page.getByRole('button', { name: 'They spent 2' }).click();
    await page.getByRole('button', { name: 'They spent 3' }).click();
    await page.locator('.log li button').first().click();
    expect(await logCount(page)).toBe(1);
    await page.getByRole('button', { name: 'Undo' }).click();
    expect(await logCount(page)).toBe(2);
  });

  test('keyboard: digits spend, U undoes, Space starts', async ({ page }) => {
    await open(page, errors);
    await page.keyboard.press(' ');
    await expect(page.locator('.pad')).toBeVisible();
    await page.keyboard.press('3'); await page.keyboard.press('0');
    await expect(page.locator('.log li')).toHaveCount(2);
    await expect(page.locator('.log li').first()).toContainText('Spent 10');
    await page.keyboard.press('u');
    await expect(page.locator('.log li')).toHaveCount(1);
  });

  test('a match survives a reload', async ({ page }) => {
    await open(page, errors);
    await page.click('.start');
    await page.getByRole('button', { name: 'They spent 5' }).click();
    await page.reload();
    await expect(page.locator('.log li')).toHaveCount(1);
    await expect(page.locator('.note')).toContainText('restored');
  });

  test('ending needs a second tap and can be undone', async ({ page }) => {
    await open(page, errors);
    await page.click('.start');
    await page.getByRole('button', { name: 'They spent 1' }).click();
    await page.getByRole('button', { name: 'End match' }).click();
    await expect(page.locator('.log li')).toHaveCount(1);
    await page.getByRole('button', { name: 'Tap again to end' }).click();
    await expect(page.locator('.start')).toBeVisible();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('.log li')).toHaveCount(1);
  });

  test('sync to the game clock', async ({ page }) => {
    await open(page, errors);
    await page.click('.start');
    await page.getByRole('button', { name: 'Sync to clock' }).click();
    await page.fill('#sync-input', '2:30');
    await page.getByRole('button', { name: 'Sync', exact: true }).click();
    await expect(page.locator('.clock .big')).toHaveText(/2:(30|29)/);
  });

  test('settings: 2v2 and starting elixir are saved', async ({ page }) => {
    await open(page, errors);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: '2v2' }).click();
    await page.locator('dialog input[type=number]').fill('5');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('.value')).toHaveText('5.0');
    await page.reload();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('foxtracker.cfg')))).toEqual({ startElixir: 5, secPerElixir: 3.6 });
  });

  for (const w of [360, 390, 1280]) {
    test(`fits at ${w}px with the pad above the fold`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 740 });
      await open(page, errors);
      await page.click('.start');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      const pad = await page.locator('.pad').boundingBox();
      expect(pad.y + pad.height).toBeLessThan(740);
    });
  }
});
