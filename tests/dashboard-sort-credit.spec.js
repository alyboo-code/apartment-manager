// TASK-032 — a saved Dashboard sort on Balance or Status no longer crashes when a room has no bill.
// TASK-033 — an overpaid (negative) balance reads "₱500.00 credit", not "₱-500.00". Display only.
// TASK-035 — the same on the payment form (Edit Payment) and the Bill Sheet summary line and TOTAL row.
const { test, expect, seedRows } = require('./support/fixtures');

const U = 'user-1';
// June 2026: room 101 paid 6,300; room 102 overpaid by 500 (balance -500); room 103 has no bill.
function rows() {
  const d = seedRows();
  d.rooms.push({ id: 'room-3', user_id: U, number: '103', tenant: 'Cora Reyes', type: 'regular', persons: 1, rent: 4000,
    wifi: false, status: 'active', active: true, phone: '', email: '' });
  d.bills[1] = { ...d.bills[1], paidAmount: 5660, balance: -500, status: 'paid' };
  d.payments.push({ id: 'pay-2', user_id: U, billId: 'bill-2', date: '2026-06-06', amount: 5660, mode: 'Cash', notes: '', createdAt: 1750000000001 });
  return d;
}
async function boot(app, page, d, sort) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.clock.setFixedTime(new Date('2026-06-20T22:00:00+08:00'));
  if (sort) await page.addInitScript(s => localStorage.setItem('apt_sort_prefs', JSON.stringify({ 'tbl-dash-rooms': s })), sort);
  await app.seed(d); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  await page.selectOption('#dash-y', '2026'); await page.selectOption('#dash-m', '5'); // June 2026
  await page.evaluate(() => renderDashboard());
  return errors;
}
const roomOrder = (page) => page.locator('#dash-rooms > tr .dr-room').allTextContents();

for (const [col, dir] of [[4, 'desc'], [4, 'asc'], [5, 'asc'], [2, 'desc'], [3, 'asc']]) {
  test(`saved sort on column ${col} ${dir} with a "No bill generated" row renders, with that row last`, async ({ app, page }) => {
    const errors = await boot(app, page, rows(), { col, dir });
    await expect(page.locator('#dash-rooms .dr-note')).toHaveText('No bill generated');
    const order = (await roomOrder(page)).map(s => s.trim());
    expect(order).toHaveLength(3);
    expect(order[2]).toBe('103');
    expect(errors).toEqual([]);
  });
}

test('sorting by Balance treats a credit as negative', async ({ app, page }) => {
  await boot(app, page, rows(), { col: 4, dir: 'asc' });
  expect((await roomOrder(page)).map(s => s.trim())).toEqual(['102', '101', '103']); // -500, 0, no bill
  await page.evaluate(() => { applySort(document.getElementById('tbl-dash-rooms'), 4, 'desc'); });
  expect((await roomOrder(page)).map(s => s.trim())).toEqual(['101', '102', '103']);
});

test('clicking a header after a note row is present does not throw', async ({ app, page }) => {
  const errors = await boot(app, page, rows());
  for (const name of ['Balance', 'Status', 'Balance']) await page.locator('#tbl-dash-rooms thead th', { hasText: name }).first().click();
  expect(errors).toEqual([]);
  expect((await roomOrder(page)).map(s => s.trim())[2]).toBe('103');
});

test('credit balance reads "credit" on the Dashboard and the bill; the stored number is unchanged', async ({ app, page }) => {
  await boot(app, page, rows());
  const row = page.locator('#dash-rooms > tr', { hasText: '102' });
  await expect(row.locator('.dr-bal')).toHaveText('₱500.00 credit');
  await expect(page.locator('#dash-rooms')).not.toContainText('₱-');
  const sheet = await page.evaluate(() => buildBillHTML(db.bills.find(b => b.id === 'bill-2')));
  expect(sheet).toContain('₱500.00 credit');
  expect(sheet).not.toContain('₱-');
  expect(await page.evaluate(() => db.bills.find(b => b.id === 'bill-2').balance)).toBe(-500);
  expect(await page.evaluate(() => [fmtBal(-500), fmtBal(0), fmtBal(1234.5), fmtBal(-0.001), fmtBal(null)]))
    .toEqual(['₱500.00 credit', '₱0.00', '₱1,234.50', '₱0.00', '₱0.00']);
});

test('a credit carried into the next bill shows as a "Previous Credit" line, so the bill adds up', async ({ app, page }) => {
  const d = rows();
  d.bills.push({ ...d.bills[1], id: 'bill-3', period: '2026-07', prevBalance: -500, totalDue: 4660, paidAmount: 0, balance: 4660, status: 'unpaid' });
  await boot(app, page, d);
  const sheet = await page.evaluate(() => buildBillHTML(db.bills.find(b => b.id === 'bill-3')));
  expect(sheet).toContain('Previous Credit');
  expect(sheet).toContain('−₱500.00');
  expect(sheet).not.toContain('₱-');
});

test('phone 360: the credit fits the compact Dashboard row without sideways scroll', async ({ app, page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await boot(app, page, rows(), { col: 4, dir: 'desc' });
  await expect(page.locator('#dash-rooms > tr', { hasText: '102' }).locator('.dr-bal')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (process.env.SHOT_DIR) await page.locator('#tbl-dash-rooms').screenshot({ path: require('path').join(process.env.SHOT_DIR, 'credit-360.png') });
});

// ---- Review rework: the Bill Sheet tab ----
async function billSheet(page, month) {
  await page.evaluate(() => showTab('billsheet', document.querySelector('nav button[onclick*="billsheet"]')));
  await page.selectOption('#bs-y', '2026'); await page.selectOption('#bs-m', month);
}
const bsCell = (page, room, key) => page.locator('#bs-table tbody tr').filter({ has: page.locator('td[data-bs-column="room"] strong', { hasText: new RegExp('^' + room + '$') }) }).locator(`td[data-bs-column="${key}"]`);

test('Bill Sheet: an overpaid balance reads "credit"; a carried credit shows as −₱500.00 in the row and the total', async ({ app, page }) => {
  const d = rows();
  d.bills.push({ ...d.bills[1], id: 'bill-3', period: '2026-07', prevBalance: -500, totalDue: 4660, paidAmount: 0, balance: 4660, status: 'unpaid' });
  await boot(app, page, d);
  await billSheet(page, '5');                                                 // June
  await expect(bsCell(page, '102', 'balance')).toHaveText('₱500.00 credit');
  await expect(page.locator('#bs-table')).not.toContainText('₱-');
  await billSheet(page, '6');                                                 // July
  await expect(bsCell(page, '102', 'prevBalance')).toHaveText('−₱500.00');
  await expect(page.locator('#bs-table tfoot td[data-bs-column="prevBalance"]')).toHaveText('−₱500.00');
  await expect(page.locator('#bs-table')).not.toContainText('₱-');
});

// ---- TASK-035: payment form and Bill Sheet summary/TOTAL ----
const RED = 'rgb(220, 38, 38)';
test('Edit Payment on an overpaid bill: "Bal: ₱500.00 credit" and Balance "₱500.00 credit", not "₱-"', async ({ app, page }) => {
  const errors = await boot(app, page, rows());
  await page.evaluate(() => openPaymentModal(null, 'pay-2'));
  await expect(page.locator('.modal-title')).toHaveText('Edit Payment');
  await expect(page.locator('#pay-bill option:checked')).toContainText('Bal: ₱500.00 credit');
  await expect(page.locator('#pay-bill-info')).toContainText('Balance: ₱500.00 credit');
  await expect(page.locator('#pay-amt')).toHaveValue('5660');               // the stored amount is unchanged
  await page.evaluate(() => updatePaymentInfo());                           // the refreshed box reads the same
  const bal = page.locator('#pay-bill-info span').filter({ hasText: 'credit' });
  await expect(bal).toHaveText('₱500.00 credit');
  expect(await bal.evaluate(e => getComputedStyle(e).color)).not.toBe(RED);
  await expect(page.locator('.modal')).not.toContainText('₱-');
  expect(errors).toEqual([]);
});

test('Record Payment on a bill that still owes keeps the red balance', async ({ app, page }) => {
  const d = rows();
  d.bills[1] = { ...d.bills[1], paidAmount: 5000, balance: 160, status: 'partial' };
  d.payments[d.payments.length - 1].amount = 5000;
  await boot(app, page, d);
  await page.evaluate(() => openPaymentModal('bill-2'));
  await page.evaluate(() => updatePaymentInfo());
  const bal = page.locator('#pay-bill-info span').filter({ hasText: '₱160.00' });
  await expect(bal).toHaveText('₱160.00');
  expect(await bal.evaluate(e => getComputedStyle(e).color)).toBe(RED);
  await expect(page.locator('#pay-bill option:checked')).toContainText('Bal: ₱160.00');
});

test('Bill Sheet: a month that nets to a credit reads "credit" in the summary and TOTAL, not red', async ({ app, page }) => {
  await boot(app, page, rows());
  await billSheet(page, '5');                                                 // June: 0 + (−500), room 103 no bill
  const summary = page.locator('.bs-screen-header strong').last();
  await expect(summary).toHaveText('₱500.00 credit');
  expect(await summary.evaluate(e => getComputedStyle(e).color)).not.toBe(RED);
  const total = page.locator('#bs-table tfoot td[data-bs-column="balance"]');
  await expect(total).toHaveText('₱500.00 credit');
  expect(await total.evaluate(e => getComputedStyle(e).color)).not.toBe(RED);
  await expect(page.locator('.bs-screen-header')).not.toContainText('₱-');
});

test('Bill Sheet: a month that still owes shows the balance in red in the summary and TOTAL', async ({ app, page }) => {
  const d = rows();
  d.bills.push({ ...d.bills[1], id: 'bill-3', period: '2026-07', prevBalance: -500, totalDue: 4660, paidAmount: 0, balance: 4660, status: 'unpaid' });
  await boot(app, page, d);
  await billSheet(page, '6');                                                 // July: 4,660 owed
  const summary = page.locator('.bs-screen-header strong').last();
  await expect(summary).toHaveText('₱4,660.00');
  expect(await summary.evaluate(e => getComputedStyle(e).color)).toBe(RED);
  const total = page.locator('#bs-table tfoot td[data-bs-column="balance"]');
  await expect(total).toHaveText('₱4,660.00');
  expect(await total.evaluate(e => getComputedStyle(e).color)).toBe(RED);
});
