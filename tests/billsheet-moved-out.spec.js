// TASK-004 acceptance — a tenant who moved out but has a saved bill for the month stays on the
// Bill Sheet (screen and print), marked Moved Out, and the sheet totals include their balance.
// The behaviour shipped with TASK-008 (renderBillSheet keeps rooms that have a bill for the period);
// this spec pins the BQ-004 worked case so it cannot regress.
const { test, expect, seedRows } = require('./support/fixtures');

test('moved-out tenant with a saved June bill is on the June Bill Sheet with its balance in the totals', async ({ app, page }) => {
  const data = seedRows();
  data.rooms[1].status = 'moved-out'; data.rooms[1].active = false; data.rooms[1].moveOut = '2026-06-20';
  await app.seed(data); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  await page.evaluate(() => showTab('billsheet', navBtn('billsheet')));
  await page.selectOption('#bs-y', '2026'); await page.selectOption('#bs-m', '5');
  const row = page.locator('#bs-table tbody tr').filter({ has: page.locator('td[data-bs-column="room"] strong', { hasText: /^102$/ }) });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Moved Out');
  await expect(row.locator('.badge.b-moved')).toHaveCount(1);
  // 101: due 6,300 paid 6,300; 102 (moved out): due 5,160 unpaid.
  const foot = page.locator('#bs-table tfoot');
  await expect(foot.locator('[data-bs-column="totalDue"]')).toHaveText('₱11,460.00');
  await expect(foot.locator('[data-bs-column="balance"]')).toHaveText('₱5,160.00');
  await expect(page.locator('.bs-screen-header')).toContainText('2 of 2 rows billed');
  // The printed sheet is the same DOM under print rules: the row and its badge stay visible.
  await page.evaluate(() => document.body.classList.add('printing-billsheet'));
  await page.emulateMedia({ media: 'print' });
  await expect(row).toBeVisible();
  await expect(row.locator('.badge.b-moved')).toBeVisible();
  await expect(foot.locator('[data-bs-column="balance"]')).toBeVisible();
  // Read-only: the report writes nothing except its own display preferences.
  expect((await app.writeLog()).filter(w => !(w.table === 'settings'))).toEqual([]);
});
