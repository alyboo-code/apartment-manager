// TASK-028 — a new payment starts at the bill's remaining balance (editable); typed amounts are never overwritten.
const { test, expect, seedRows } = require('./support/fixtures');

async function boot(app, page, rows = seedRows()) {
  await app.seed(rows); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
}
const bill = (app, id) => app.db().then(d => d.bills.find(b => b.id === id));

test('Pay on a bill fills its balance; recording it settles the bill', async ({ app, page }) => {
  await boot(app, page);
  await page.evaluate(() => openPaymentModal('bill-2')); // June, balance 5,160
  await expect(page.locator('#pay-amt')).toHaveValue('5160');
  await page.evaluate(() => submitPayment(''));
  await expect.poll(async () => (await bill(app, 'bill-2')).balance).toBe(0);
  const pays = (await app.db()).payments.filter(p => p.billId === 'bill-2');
  expect(pays.map(p => p.amount)).toEqual([5160]);
  expect((await bill(app, 'bill-2')).status).toBe('paid');
});

test('a partial payment overwrites the filled amount and leaves the rest owing', async ({ app, page }) => {
  await boot(app, page);
  await page.evaluate(() => openPaymentModal('bill-2'));
  await page.locator('#pay-amt').fill('2000');
  await page.evaluate(() => submitPayment(''));
  await expect.poll(async () => (await bill(app, 'bill-2')).balance).toBe(3160);
});

test('from the Payments tab: empty until a bill is chosen, then follows the bill; a typed amount is kept', async ({ app, page }) => {
  const rows = seedRows();
  rows.bills.push({ ...rows.bills[1], id: 'bill-3', period: '2026-05', totalDue: 1234.5, balance: 1234.5, paidAmount: 0 });
  await boot(app, page, rows);
  await page.evaluate(() => openPaymentModal());
  await expect(page.locator('#pay-amt')).toHaveValue('');
  await page.selectOption('#pay-bill', 'bill-2');
  await expect(page.locator('#pay-amt')).toHaveValue('5160');
  await page.selectOption('#pay-bill', 'bill-3');
  await expect(page.locator('#pay-amt')).toHaveValue('1234.5');
  await page.selectOption('#pay-bill', '');
  await expect(page.locator('#pay-amt')).toHaveValue('');
  await page.selectOption('#pay-bill', 'bill-2');
  await page.locator('#pay-amt').fill('1000');
  await page.selectOption('#pay-bill', 'bill-3');
  await expect(page.locator('#pay-amt')).toHaveValue('1000'); // typed by the landlord: never replaced
});

test('editing a payment shows the stored amount, not the balance', async ({ app, page }) => {
  await boot(app, page);
  await page.evaluate(() => openPaymentModal(null, 'pay-1')); // 6,300 on a fully paid bill
  await expect(page.locator('#pay-amt')).toHaveValue('6300');
});

test('a bill with a credit or nothing owing fills nothing', async ({ app, page }) => {
  const rows = seedRows();
  rows.bills[1].balance = -500;
  await boot(app, page, rows);
  await page.evaluate(() => openPaymentModal('bill-2'));
  await expect(page.locator('#pay-amt')).toHaveValue('');
  await page.evaluate(() => { closeModal(); openPaymentModal('bill-1'); }); // balance 0
  await expect(page.locator('#pay-amt')).toHaveValue('');
});
