// TASK-003 — Quick Entry's preview must equal, room for room, the totalDue that saveQuickEntry() writes,
// and the grand total must equal the sum of those saved totals (including a credit/negative total).
const { test, expect, seedRows } = require('./support/fixtures');

async function openQuickEntryFor(app, page, data) {
  await app.seed(data); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  await page.evaluate(() => showTab('billing', navBtn('billing')));
  await page.selectOption('#bill-y', '2026'); await page.selectOption('#bill-m', '5'); // June 2026
  await page.evaluate(() => openQuickEntry());
  await expect(page.locator('#qe-curr-room-1')).toBeVisible();
}
const typeCurr = async (page, id, v) => { await page.locator('#qe-curr-' + id).fill(String(v)); };
const saved = async (app, id) => (await app.db()).bills.find(b => b.roomId === id && b.period === '2026-06');
const peso = n => '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

test('carry-in and extra charges: preview equals the saved totalDue', async ({ app, page }) => {
  const data = seedRows();
  Object.assign(data.bills[0], { carryIn: 1000, extras: [{ label: 'Repair', amount: 250 }] });
  await openQuickEntryFor(app, page, data);
  await typeCurr(page, 'room-1', 200);
  // rent 5,000 + electricity (200−100)×17 = 1,700 + water 2×150 = 300 + WiFi 300 + carry-in 1,000 + extra 250 = 8,550
  await expect(page.locator('#qe-total-room-1')).toHaveText('₱8,550.00');
  await expect(page.locator('#qe-brk-room-1')).toHaveText('100kWh ⚡1700 💧300 📶300 +carry 1000 +extras 250');
  await page.evaluate(() => saveQuickEntry());
  await expect.poll(async () => (await saved(app, 'room-1')).totalDue).toBe(8550);
  const b = await saved(app, 'room-1');
  expect([b.rent, b.electricity, b.water, b.wifi, b.carryIn]).toEqual([5000, 1700, 300, 300, 1000]);
});

test('away room (saved water 0): preview water and WiFi are 0, matching the saved bill', async ({ app, page }) => {
  const data = seedRows();
  Object.assign(data.bills[1], { water: 0, wifi: 0 });
  await openQuickEntryFor(app, page, data);
  await typeCurr(page, 'room-2', 280);
  // rent 4,500 + electricity (280−200)×17 = 1,360 + water 0 + WiFi 0 = 5,860
  await expect(page.locator('#qe-total-room-2')).toHaveText('₱5,860.00');
  await expect(page.locator('#qe-brk-room-2')).toContainText('💧0');
  await page.evaluate(() => saveQuickEntry());
  await expect.poll(async () => (await saved(app, 'room-2')).totalDue).toBe(5860);
  expect((await saved(app, 'room-2')).water).toBe(0);
});

test('grand total equals the sum of saved totals, keeping a credit negative', async ({ app, page }) => {
  const data = seedRows();
  data.bills.push({ id: 'bill-may-2', user_id: 'user-1', roomId: 'room-2', period: '2026-05', rent: 4500, prevReading: 150, currReading: 200,
    kWh: 50, electricity: 850, persons: 1, water: 150, wifi: 0, prevBalance: 0, carryIn: 0, extras: [], totalDue: 5500, paidAmount: 15500,
    balance: -10000, status: 'paid', tenantName: 'Ben Santos', roomNumber: '102', createdAt: 1740000000000 });
  await openQuickEntryFor(app, page, data);
  await typeCurr(page, 'room-1', 200);
  await typeCurr(page, 'room-2', 230);
  // Room 101: 5,000 + 1,700 + 300 + 300 = 7,300.  Room 102: 4,500 + (230−200)×17 = 510 + 150 + 0 − 10,000 credit = −4,840.
  await expect(page.locator('#qe-total-room-1')).toHaveText(peso(7300));
  await expect(page.locator('#qe-total-room-2')).toHaveText(peso(-4840));
  await expect(page.locator('#qe-grand')).toHaveText('₱2,460.00'); // 7,300 − 4,840 (old text parsing gave 12,140)
  await page.evaluate(() => saveQuickEntry());
  await expect.poll(async () => (await saved(app, 'room-2')).totalDue).toBe(-4840);
  expect((await saved(app, 'room-1')).totalDue + (await saved(app, 'room-2')).totalDue).toBe(2460);
});

test('a cleared or invalid reading drops out of the grand total', async ({ app, page }) => {
  await openQuickEntryFor(app, page, seedRows());
  await typeCurr(page, 'room-1', 200);
  await typeCurr(page, 'room-2', 230);
  await typeCurr(page, 'room-2', 100); // lower than previous: no total
  await expect(page.locator('#qe-total-room-2')).toHaveText('—');
  await expect(page.locator('#qe-grand')).toHaveText('₱7,300.00');
  await typeCurr(page, 'room-1', '');
  await expect(page.locator('#qe-grand')).toHaveText('—');
});
