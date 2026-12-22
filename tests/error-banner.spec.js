// TASK-029 — an escaped script error shows a banner instead of a silent, stale screen.
const { test, expect } = require('./support/fixtures');

async function boot(app, page) {
  await app.seed(); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
}
const throwLater = (page, msg) => page.evaluate(m => { setTimeout(() => { throw new Error(m); }, 0); }, msg);
const banner = page => page.locator('#app-error');

test('no banner during normal use', async ({ app, page }) => {
  await boot(app, page);
  for (const t of ['billing', 'payments', 'billsheet', 'reports', 'dashboard']) await page.evaluate(n => showTab(n, navBtn(n)), t);
  await expect(banner(page)).toBeHidden();
});

test('an uncaught error shows the banner with a plain message; Dismiss hides it', async ({ app, page }) => {
  await boot(app, page);
  await throwLater(page, 'render exploded');
  await expect(banner(page)).toBeVisible();
  await expect(banner(page)).toHaveAttribute('role', 'alert');
  await expect(banner(page)).toContainText('Something went wrong on this screen.');
  await expect(page.locator('#app-error-msg')).toHaveText(/Everything you saved before this is safe/);
  await expect(page.locator('#app-error-detail')).toContainText('render exploded');
  await page.getByRole('button', { name: 'Dismiss' }).click();
  await expect(banner(page)).toBeHidden();
  await throwLater(page, 'second');
  await expect(page.locator('#app-error-detail')).toContainText('(2 errors) ');
});

test('an unhandled promise rejection also shows it, with the count of changes still queued', async ({ app, page }) => {
  await boot(app, page);
  await app.failTables(['expenses'], 'network');
  await page.evaluate(() => { addExpense({ date: '2026-06-01', amount: 10, description: 'a', category: 'Repairs' }); addExpense({ date: '2026-06-02', amount: 20, description: 'b', category: 'Repairs' }); });
  await expect.poll(() => page.evaluate(() => ownOutbox().length)).toBe(2);
  await page.evaluate(() => { Promise.reject(new Error('async failure')); });
  await expect(banner(page)).toBeVisible();
  await expect(page.locator('#app-error-msg')).toHaveText(/2 changes are still waiting to save\. They are kept on this device/);
  await expect(page.locator('#app-error-detail')).toContainText('async failure');
});

test('unsaved Billing readings are called out before reloading', async ({ app, page }) => {
  await boot(app, page);
  await page.evaluate(() => showTab('billing', navBtn('billing')));
  await page.locator('#curr-room-1').fill('999');
  await throwLater(page, 'boom');
  await expect(page.locator('#app-error-msg')).toContainText('Readings typed on the Billing screen but not yet saved will be lost on reload');
});

test('the benign ResizeObserver notice is ignored', async ({ app, page }) => {
  await boot(app, page);
  await throwLater(page, 'ResizeObserver loop completed with undelivered notifications.');
  await page.waitForTimeout(200);
  await expect(banner(page)).toBeHidden();
});

test.describe('phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  test('fits a 360 px screen, buttons are at least 44 px tall, no horizontal scroll', async ({ app, page }) => {
    await boot(app, page);
    await throwLater(page, 'boom');
    await expect(banner(page)).toBeVisible();
    const m = await page.evaluate(() => {
      const r = document.getElementById('app-error').getBoundingClientRect();
      const btns = [...document.querySelectorAll('#app-error .btn')].map(b => b.getBoundingClientRect());
      return { left: r.left, right: r.right, bottom: r.bottom, vw: innerWidth, vh: innerHeight,
        minBtn: Math.min(...btns.map(b => b.height)), overflow: document.documentElement.scrollWidth > innerWidth };
    });
    expect(m.left).toBeGreaterThanOrEqual(0); expect(m.right).toBeLessThanOrEqual(m.vw);
    expect(m.bottom).toBeLessThanOrEqual(m.vh); expect(m.minBtn).toBeGreaterThanOrEqual(44); expect(m.overflow).toBe(false);
    if (process.env.SHOT_DIR) await page.screenshot({ path: process.env.SHOT_DIR + '/error-banner-360.png' });
  });
});
