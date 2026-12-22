// TASK-006 — billing-cycle selectors (Dashboard, Billing, Bill Sheet) open on the month being billed:
// the previous month before the 25th, the current month from the 25th (renderNotices() boundary).
// Transaction selectors (Payments, Expenses, Mortgage) and Reports stay on the current month.
const { test, expect } = require('./support/fixtures');

const CYCLE = ['dash', 'bill', 'bs'], CURRENT = ['pay', 'exp', 'mort', 'rep'];
async function bootAt(app, page, iso) {
  await page.clock.setFixedTime(new Date(iso));
  await app.seed(); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
}
const values = page => page.evaluate(ps => Object.fromEntries(ps.map(p => [p, [document.getElementById(p + '-y').value, document.getElementById(p + '-m').value]])), [...CYCLE, ...CURRENT]);

test('before the 25th: Dashboard, Billing and Bill Sheet open on last month; others on this month', async ({ app, page }) => {
  await bootAt(app, page, '2026-12-10T10:00:00');
  const v = await values(page);
  for (const p of CYCLE) expect(v[p], p).toEqual(['2026', '10']);   // November 2026
  for (const p of CURRENT) expect(v[p], p).toEqual(['2026', '11']); // December 2026
});

test('from the 25th: every selector opens on the current month', async ({ app, page }) => {
  await bootAt(app, page, '2026-12-25T10:00:00');
  const v = await values(page);
  for (const p of [...CYCLE, ...CURRENT]) expect(v[p], p).toEqual(['2026', '11']);
});

test('January before the 25th rolls the cycle default back to December of the prior year', async ({ app, page }) => {
  await bootAt(app, page, '2027-01-10T10:00:00');
  const v = await values(page);
  for (const p of CYCLE) expect(v[p], p).toEqual(['2026', '11']);
  for (const p of CURRENT) expect(v[p], p).toEqual(['2027', '0']);
});

test('the defaulted prior year is in the year list even before the usual first year', async ({ app, page }) => {
  await bootAt(app, page, '2025-01-05T10:00:00');
  const v = await values(page);
  for (const p of CYCLE) expect(v[p], p).toEqual(['2024', '11']);
  for (const p of CURRENT) expect(v[p], p).toEqual(['2025', '0']);
  // Month lists are unchanged (12 options); the year list gains only the needed prior year.
  expect(await page.locator('#bill-m option').count()).toBe(12);
  expect(await page.locator('#bill-y option').allTextContents()).toEqual(['2024', '2025', '2026']);
});

test('a manual change still applies and stays selected', async ({ app, page }) => {
  await bootAt(app, page, '2026-12-10T10:00:00');
  await page.evaluate(() => showTab('billing', navBtn('billing')));
  await page.selectOption('#bill-y', '2026'); await page.selectOption('#bill-m', '5');
  await expect(page.locator('#bill-m')).toHaveValue('5');
  expect(await page.evaluate(() => getPer('bill-m', 'bill-y'))).toBe('2026-06');
  await expect(page.locator('#billing-content')).toContainText('Ana Cruz');
});
