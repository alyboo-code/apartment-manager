// TASK-005 — a successful background refresh must not discard unsaved Billing-grid input.
// refreshFromCloud() runs on focus / visibilitychange / online and rebuilds the visible tab.
// The Billing grid is inline (not a modal), so it needs its own early-return guard.
const { test, expect } = require('./support/fixtures');

async function openBilling(app, page) {
  await app.seed(); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  await page.evaluate(() => showTab('billing', navBtn('billing')));
  await expect(page.locator('#curr-room-1')).toBeVisible();
  // Count real loadDB() calls without changing what it does.
  await page.evaluate(() => { window.__loads = 0; const real = loadDB; loadDB = async function () { window.__loads++; return real.apply(this, arguments); }; });
}
const refresh = page => page.evaluate(async () => { _lastRefresh = 0; await refreshFromCloud(); return window.__loads; });

test('a freshly rendered grid is not treated as unsaved, so refresh runs', async ({ app, page }) => {
  await openBilling(app, page);
  expect(await page.evaluate(() => billingGridDirty())).toBe(false);
  expect(await refresh(page)).toBe(1);
});

test('typed readings survive visibilitychange, focus and direct refresh; no reload happens', async ({ app, page }) => {
  await openBilling(app, page);
  await page.locator('#prev-room-1').fill('1000');
  await page.locator('#curr-room-1').fill('1234');
  await page.locator('#curr-room-2').fill('560');
  await page.evaluate(async () => {
    _lastRefresh = 0;
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
    await refreshFromCloud();
    await new Promise(r => setTimeout(r, 300));
  });
  expect(await page.evaluate(() => window.__loads)).toBe(0);
  await expect(page.locator('#prev-room-1')).toHaveValue('1000');
  await expect(page.locator('#curr-room-1')).toHaveValue('1234');
  await expect(page.locator('#curr-room-2')).toHaveValue('560');
});

test('a toggled checkbox or changed persons count also holds the refresh', async ({ app, page }) => {
  await openBilling(app, page);
  await page.locator('#wifi-room-2').click();
  expect(await refresh(page)).toBe(0);
  await page.locator('#wifi-room-2').click(); // back to the rendered state
  await page.locator('#persons-room-1').fill('3');
  expect(await refresh(page)).toBe(0);
  await page.locator('#persons-room-1').fill('2'); // back to the rendered value: nothing unsaved
  expect(await refresh(page)).toBe(1);
});

test('the guard applies only on the Billing tab', async ({ app, page }) => {
  await openBilling(app, page);
  await page.locator('#curr-room-1').fill('1234');
  await page.evaluate(() => showTab('dashboard', navBtn('dashboard')));
  expect(await page.evaluate(() => billingGridDirty())).toBe(false);
  expect(await refresh(page)).toBe(1);
});

test('after Save Bill the grid is re-rendered and refreshes resume', async ({ app, page }) => {
  await openBilling(app, page);
  await page.locator('#prev-room-1').fill('1000');
  await page.locator('#curr-room-1').fill('1100');
  expect(await refresh(page)).toBe(0);
  await page.evaluate(() => saveSingleBill('room-1'));
  await expect.poll(() => page.evaluate(() => billingGridDirty())).toBe(false);
  await expect.poll(() => page.evaluate(() => ownOutbox().filter(o => !o.outdated).length)).toBe(0);
  expect(await refresh(page)).toBe(1);
});

test('queued saves still flush on focus while the grid holds unsaved input', async ({ app, page }) => {
  await openBilling(app, page);
  await app.failTables(['bills'], 'network');
  await page.locator('#prev-room-1').fill('1000');
  await page.locator('#curr-room-1').fill('1100');
  await page.evaluate(() => saveSingleBill('room-1'));
  await expect.poll(() => page.evaluate(() => ownOutbox().filter(o => !o.outdated).length)).toBeGreaterThan(0);
  await page.locator('#curr-room-2').fill('560');
  await app.clearFailures();
  expect(await refresh(page)).toBe(0);
  await expect.poll(() => page.evaluate(() => ownOutbox().filter(o => !o.outdated).length)).toBe(0);
  expect(await refresh(page)).toBe(0); // still unsaved input: no reload
  await expect(page.locator('#curr-room-2')).toHaveValue('560');
});
