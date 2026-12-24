// TASK-036: the to-do list is the open maintenance records; "Buy" is a category, never a repair.
const { test, expect } = require('./support/fixtures');
const { TODAY, mine, newRows, missing, NEW_TABLES, boot, openTab, server, drained, offline, online } = require('./support/new-tables');
test.use({ serviceWorkers: 'block' });
const item = (page, text) => page.locator('#todo-list .row-item', { hasText: text });
async function add(page, text, { buy = false, place = '' } = {}) {
  await page.fill('#todo-what', text);
  await page.locator(buy ? '#todo-buy' : '#todo-fix').check();
  await page.selectOption('#todo-place', place);
  await page.getByRole('button', { name: 'Add to list' }).click();
}

test('existing open and in-progress repairs are already on the list; done ones are not', async ({ app, page }) => {
  const rows = newRows();
  rows.maintenance.push(mine({ id: 'prog', date: '2026-12-24', roomId: '', category: 'Electrical', description: 'Hall light', status: 'in-progress', cost: 0 }));
  await boot(app, page, { rows, tab: 'maintenance' });
  await expect(page.locator('#todo-list .row-item')).toHaveCount(2);
  await expect(item(page, 'Hall light')).toContainText('In progress');
  await expect(item(page, 'Leaky faucet')).toContainText('Room 101');
});

test('adding a Fix creates one ordinary open repair; vacant rooms can be chosen', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await add(page, 'Unclog sink'); await add(page, 'Paint door', { place: '103' });
  await drained(app);
  const rows = await server(page, 'maintenance');
  expect(rows.find(m => m.description === 'Unclog sink')).toMatchObject({ user_id: 'user-1', status: 'open', category: 'Other', roomId: '', date: TODAY, cost: 0 });
  expect(rows.find(m => m.description === 'Paint door').roomId).toBe('room-3');
  await expect(item(page, 'Unclog sink')).toContainText('Fix');
  await expect(item(page, 'Unclog sink')).toContainText('Building / Common Area');
  await expect(page.locator('#maint-stats .stat', { hasText: 'Open Issues' })).toContainText('3');
  await page.getByRole('button', { name: 'Add to list' }).click();
  await expect(page.locator('#todo-err')).toHaveText('Write what needs doing first.');
  // Editing a repair in a vacant room keeps the room.
  await item(page, 'Paint door').locator('.row-main').click();
  await page.locator('#modal-box').getByRole('button', { name: 'Save' }).click();
  expect((await app.db()).maintenance.find(m => m.description === 'Paint door').roomId).toBe('room-3');
});

test('a Buy is never counted or labelled as a repair anywhere', async ({ app, page }) => {
  const rows = newRows();
  rows.maintenance = [mine({ id: 'fix', date: '2026-12-20', roomId: 'room-1', category: 'Plumbing', description: 'Dripping tap', status: 'done', resolvedDate: '2026-12-21', cost: 300 }),
    mine({ id: 'b1', date: '2026-12-01', roomId: 'room-1', category: 'Buy', description: 'New curtain', status: 'open', resolvedDate: '', cost: 0 }),
    mine({ id: 'b2', date: '2026-12-10', roomId: 'room-2', category: 'Buy', description: 'Door mat', status: 'done', resolvedDate: '2026-12-11', cost: 150 })];
  await boot(app, page, { rows });
  await expect(page.locator('#dash-attention')).toContainText('1 thing to buy');
  await expect(page.locator('#dash-attention')).not.toContainText('repair');
  await openTab(page, 'maintenance');
  await expect(page.locator('#maint-stats .stat-val')).toHaveText(['0', '0', '1', '₱300.00']);
  await expect(page.locator('#maint-total')).toHaveText('3 record(s) — Repair cost: ₱300.00 · Bought: ₱150.00');
  await expect(page.locator('#maint-body tr', { hasText: 'Door mat' })).toContainText('Bought');
  await expect(page.locator('#maint-body tr', { hasText: 'New curtain' })).toContainText('To buy');
  await page.selectOption('#maint-cat-filter', 'Buy');
  await expect(page.locator('#maint-total')).toHaveText('Showing 2 of 3 records — Repair cost: ₱0.00 · Bought: ₱150.00');
  await openTab(page, 'tenants');
  await expect(page.locator('#tenants-content')).toContainText('🔧 1 repair');
  await expect(page.locator('#tenants-content').getByText(/🔧/)).toHaveCount(1);
  await openTab(page, 'reports');
  await page.evaluate(() => { document.getElementById('rep-m').value = 11; document.getElementById('rep-y').value = 2026; renderReports(); });
  const report = page.locator('#rep-content .card', { hasText: 'Repairs This Month' });
  await expect(report).toContainText('₱300.00');
  await expect(report).not.toContainText('Door mat'); await expect(report).not.toContainText('New curtain');
});

test('one tap marks done; cost is optional; it leaves the list and stays in the history; undo works', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await item(page, 'Leaky faucet').getByRole('button', { name: 'Mark done' }).click();
  await expect(item(page, 'Leaky faucet')).toHaveCount(0);
  expect((await app.db()).maintenance.find(m => m.id === 'mnt-1')).toMatchObject({ status: 'done', resolvedDate: TODAY });
  await page.locator('#todo-done').getByRole('button', { name: 'Undo' }).click();
  await expect(item(page, 'Leaky faucet')).toHaveCount(1);
  await item(page, 'Leaky faucet').getByRole('button', { name: 'Mark done' }).click();
  await page.fill('#todo-cost', '450.50');
  await page.getByRole('button', { name: 'Save cost' }).click();
  await expect(page.locator('#todo-done')).toBeEmpty();
  await expect(page.locator('#maint-body tr', { hasText: 'Leaky faucet' })).toContainText('₱450.50');
  await drained(app);
  expect((await server(page, 'maintenance')).find(m => m.id === 'mnt-1')).toMatchObject({ status: 'done', cost: 450.5 });
});

test('done while offline then cost while online: the older queued copy never replays over the newer one', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await offline(app, page, ['maintenance']);
  await item(page, 'Leaky faucet').getByRole('button', { name: 'Mark done' }).click();
  await expect.poll(async () => (await app.outbox()).length).toBe(1);
  await page.context().setOffline(false); await app.clearFailures();
  await page.fill('#todo-cost', '450'); await page.getByRole('button', { name: 'Save cost' }).click();
  await drained(app);
  expect((await server(page, 'maintenance')).find(m => m.id === 'mnt-1')).toMatchObject({ status: 'done', cost: 450 });
});

test('a bought item changes no count, only hints; without inventory there is no hint', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await add(page, 'Extra blanket', { buy: true, place: '103' });
  await item(page, 'Extra blanket').getByRole('button', { name: 'Mark done' }).click();
  await expect(page.locator('#todo-done')).toContainText('Bought: Extra blanket');
  await expect(page.locator('#todo-done')).toContainText('Inventory does not change by itself');
  await drained(app);
  expect((await app.writeLog()).every(w => w.table === 'maintenance')).toBe(true);
  await page.getByRole('button', { name: 'Update the counts' }).click();
  await expect(page.locator('#tab-inventory')).toBeVisible();
});

test('the to-do list works before the new tables exist and never sends the new column', async ({ app, page }) => {
  const rows = newRows(); rows.maintenance = rows.maintenance.slice(0, 1);
  await boot(app, page, { rows, failures: missing(NEW_TABLES), tab: 'maintenance' });
  await add(page, 'Fix gate'); await add(page, 'Light bulbs', { buy: true });
  await item(page, 'Light bulbs').getByRole('button', { name: 'Mark done' }).click();
  await expect(page.locator('#todo-done')).not.toContainText('Inventory');
  await drained(app);
  const writes = await app.writeLog();
  expect(writes.length).toBeGreaterThanOrEqual(3);
  expect(writes.every(w => w.table === 'maintenance' && !('reminderId' in w.payload))).toBe(true);
});

test('long lists show five with Show all', async ({ app, page }) => {
  const rows = newRows();
  for (let i = 0; i < 7; i++) rows.maintenance.push(mine({ id: 'm' + i, date: '2026-12-20', roomId: '', category: 'Other', description: 'Job ' + i, status: 'open', createdAt: i }));
  await boot(app, page, { rows, tab: 'maintenance' });
  await expect(page.locator('#todo-list .row-item')).toHaveCount(5);
  await page.getByRole('button', { name: 'Show all 8' }).click();
  await expect(page.locator('#todo-list .row-item')).toHaveCount(8);
});
