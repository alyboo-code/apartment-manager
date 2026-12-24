// TASK-036: inventory. Each thing is in one place; total = in rooms + in storage + damaged.
const { test, expect } = require('./support/fixtures');
const { TODAY, newRows, boot, openTab, server, drained, offline, online } = require('./support/new-tables');
test.use({ serviceWorkers: 'block' });
const row = (page, text) => page.locator('#inv-body .row-item', { hasText: text });
const step = (page, label) => page.locator('#modal-box .step').filter({ has: page.locator('.step-label', { hasText: label }) });
const countOf = async (page, id) => ((await server(page, 'inventory_counts')).find(c => c.id === id) || {}).count;

test('by item: total is rooms + storage + damaged, and says so; an uncounted item is not shown as zero', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await expect(page.locator('#inv-body')).toContainText('Total = in rooms + in storage + damaged');
  await expect(row(page, 'Beds')).toContainText('3 in rooms + 3 in storage + 1 damaged');
  await expect(row(page, 'Beds').locator('.row-total')).toHaveText('7');
  await expect(row(page, 'Pillows')).toContainText('Not counted yet');
  await expect(row(page, 'Pillows').locator('.row-total')).toHaveText('–');
  await row(page, 'Beds').locator('button').click();
  await expect(page.locator('#inv-total')).toHaveText('Total 7 = 3 in rooms + 3 in storage + 1 damaged');
  await expect(step(page, 'Room 103')).toContainText('Vacant');
  await expect(step(page, 'Room 103').locator('input')).toHaveValue('1');
});

test('by room: every room including vacant ones, what is in it and when it was checked', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await page.getByRole('button', { name: 'By room' }).click();
  await expect(page.locator('#inv-body .row-item')).toHaveCount(3);
  await expect(row(page, 'Room 101')).toContainText('Beds 2'); await expect(row(page, 'Room 101')).toContainText('Last checked Dec 1, 2026');
  await expect(row(page, 'Room 102')).toContainText('Nothing listed');
  await expect(row(page, 'Room 103')).toContainText('Vacant'); await expect(row(page, 'Room 103')).toContainText('Beds 1');
});

test('plus, minus and typing change one row each and never go below zero', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await row(page, 'Beds').locator('button').click();
  const room = step(page, 'Room 103');
  await room.getByRole('button', { name: 'One less' }).click(); await room.getByRole('button', { name: 'One less' }).click();
  await expect(room.locator('input')).toHaveValue('0');
  await expect(page.locator('#inv-total')).toContainText('Total 6');
  await step(page, 'Storage').locator('input').fill('40'); await step(page, 'Storage').locator('input').blur();
  await expect(page.locator('#inv-total')).toContainText('Total 43');
  for (const bad of ['-3', '1.5', '']) { await step(page, 'Storage').locator('input').fill(bad); await step(page, 'Storage').locator('input').blur(); await expect(step(page, 'Storage').locator('input')).toHaveValue('40'); }
  await drained(app);
  expect(await countOf(page, 'it-bed|room:103')).toBe(0); expect(await countOf(page, 'it-bed|storage')).toBe(40);
  const writes = await app.writeLog();
  expect(writes).toHaveLength(2);
  expect(writes.every(w => w.table === 'inventory_counts' && w.payload.user_id === 'user-1')).toBe(true);
});

test('fast taps end on the last value on the server, also when an older one is still queued', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await row(page, 'Beds').locator('button').click();
  const plus = step(page, 'Storage').getByRole('button', { name: 'One more' });
  await offline(app, page, ['inventory_counts']);
  await plus.click(); await plus.click();
  await expect.poll(async () => (await app.outbox()).map(o => o.payload.count)).toEqual([5]);        // newest copy only
  await page.context().setOffline(false); await app.clearFailures();
  for (let i = 0; i < 6; i++) await plus.click();
  await drained(app);
  expect(await countOf(page, 'it-bed|storage')).toBe(11);
  expect((await app.db()).inventory_counts.find(c => c.id === 'it-bed|storage').count).toBe(11);
});

test('a refresh that was already reading gives way to a change made meanwhile', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  const count = await page.evaluate(async () => {
    const load = loadDB({ refresh: true });
    setCount('it-bed', 'storage', 9);
    return [await load, countAt('it-bed', 'storage')];
  });
  expect(count).toEqual([false, 9]);
});

test('move works storage to room, room to storage and room to room; total never changes', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await row(page, 'Beds').locator('button').click();
  const sheet = page.locator('#modal-box'), total = page.locator('#inv-total');
  const move = async (from, to, n) => {
    await sheet.getByRole('button', { name: 'Move…' }).click();
    await page.selectOption('#mv-from', from); await page.selectOption('#mv-to', to); await page.fill('#mv-n', String(n));
    await sheet.getByRole('button', { name: 'Move', exact: true }).click();
  };
  await move('storage', 'room:102', 2); await expect(total).toHaveText('Total 7 = 5 in rooms + 1 in storage + 1 damaged');
  await move('room:101', 'room:103', 1); await expect(total).toContainText('Total 7 = 5 in rooms');
  await expect(step(page, 'Room 103').locator('input')).toHaveValue('2');
  await move('room:103', 'storage', 2); await expect(total).toHaveText('Total 7 = 3 in rooms + 3 in storage + 1 damaged');
  await move('storage', 'room:101', 4);
  await expect(page.locator('#sheet-err')).toHaveText('Only 3 in Storage.');
  await page.selectOption('#mv-to', 'storage'); await sheet.getByRole('button', { name: 'Move', exact: true }).click();
  await expect(page.locator('#sheet-err')).toHaveText('From and To are the same place.');
  await drained(app);
  expect((await server(page, 'inventory_counts')).filter(c => c.itemId === 'it-bed').reduce((s, c) => s + c.count, 0)).toBe(7);
});

test('move with one half failing: nothing is lost or doubled, and the failed half is visible until it saves', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  // The first of the two writes is accepted, the second is refused.
  await page.evaluate(() => {
    const real = _sb.from.bind(_sb);
    _sb.from = t => { const q = real(t); if (t === 'inventory_counts') { const then = q.then.bind(q); q.then = (a, b) => (window.__broken && q._op === 'upsert' && q._payload.place === 'room:102' ? Promise.resolve({ error: { message: 'server busy', code: '53300' } }).then(a, b) : then(a, b)); } return q; };
    window.__broken = true; moveCount('it-bed', 'storage', 'room:102', 2); renderInventory();
  });
  await expect(page.locator('#sync-status')).toContainText('1 change NOT saved');
  await page.locator('#sync-status').click();
  await expect(page.locator('#outbox-review')).toContainText('Inventory count · Beds · Room 102 · 2');
  await expect(row(page, 'Beds').locator('.row-total')).toHaveText('7');
  await page.evaluate(async () => { window.__broken = false; await flushOutbox(); await flushOutbox(); });
  await drained(app);
  expect([await countOf(page, 'it-bed|storage'), await countOf(page, 'it-bed|room:102')]).toEqual([1, 2]);
});

test('move offline queues both halves and syncs to the same total', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await offline(app, page, ['inventory_counts']);
  await page.evaluate(() => moveCount('it-bed', 'room:101', 'room:103', 2));
  await expect.poll(async () => (await app.outbox()).length).toBe(2);
  await online(app, page); await drained(app);
  expect([await countOf(page, 'it-bed|room:101'), await countOf(page, 'it-bed|room:103')]).toEqual([0, 3]);
});

test('Checked today records the Manila date and can be undone', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await page.getByRole('button', { name: 'By room' }).click();
  await row(page, 'Room 101').locator('button').click();
  await page.getByRole('button', { name: 'Checked today' }).click();
  await expect(page.locator('#room-sheet')).toContainText('Last checked Dec 25, 2026');
  await drained(app);
  expect((await server(page, 'room_checks'))).toEqual([{ id: 'user-1|101', user_id: 'user-1', roomNumber: '101', checkedOn: TODAY }]);
  await page.getByRole('button', { name: 'UNDO' }).click();
  await expect(page.locator('#room-sheet')).toContainText('Last checked Dec 1, 2026');
});

test('starter items: by button only, untickable, and with no counts', async ({ app, page }) => {
  const rows = newRows(); rows.inventory_items = []; rows.inventory_counts = [];
  await boot(app, page, { rows, tab: 'inventory' });
  await page.getByRole('button', { name: 'Add common items' }).click();
  expect(await app.writeLog()).toEqual([]);
  await page.getByLabel('Foams').uncheck();
  await page.locator('#modal-box').getByRole('button', { name: 'Add', exact: true }).click();
  await drained(app);
  expect((await server(page, 'inventory_items')).map(i => i.name)).toEqual(['Beds', 'Pillows', 'Linens', 'Fans', 'Keys']);
  expect(await server(page, 'inventory_counts')).toEqual([]);
  await expect(page.locator('#inv-body').getByText('Not counted yet')).toHaveCount(5);
});

test('add, rename, refuse a duplicate, remove with undo', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await page.locator('#inv-add').click();
  await page.fill('#item-name', 'beds'); await page.locator('#modal-box').getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('#sheet-err')).toContainText('already on the list');
  await page.fill('#item-name', 'Blankets'); await page.locator('#modal-box').getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('#inv-total')).toHaveText('Not counted yet');
  page.once('dialog', d => d.accept());
  await page.evaluate(() => { openItemSheet('it-bed'); deleteItem('it-bed'); });
  await expect(row(page, 'Beds')).toHaveCount(0); await drained(app);
  expect(await server(page, 'inventory_counts')).toEqual([]);
  await page.evaluate(() => doUndo());
  await expect(row(page, 'Beds').locator('.row-total')).toHaveText('7'); await drained(app);
  expect(await server(page, 'inventory_counts')).toHaveLength(4);
});

test('a new tenant record for the same room keeps the items; a removed room keeps them visible until moved', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await page.evaluate(() => setInventoryView('room'));
  let asked = ''; page.on('dialog', d => { asked = d.message(); d.accept(); });
  await page.evaluate(() => { saveRoom({ number: '103', tenant: 'New Tenant', status: 'active', active: true }); deleteRoom('room-3'); renderInventory(); });
  expect(asked).not.toContain('Inventory');                                            // another record still has the number
  await expect(row(page, 'Room 103')).toContainText('New Tenant'); await expect(row(page, 'Room 103')).toContainText('Beds 1');
  await page.evaluate(() => { deleteRoom('room-1'); renderInventory(); });
  expect(asked).toContain('Inventory still lists 2 thing(s) in Room 101');
  await expect(row(page, 'Room 101')).toContainText('No longer in Rooms');
  await row(page, 'Room 101').locator('button').click();
  await page.getByRole('button', { name: 'Move everything' }).click();
  await expect(row(page, 'Room 101')).toHaveCount(0);
  await page.evaluate(() => setInventoryView('item'));
  await expect(row(page, 'Beds')).toContainText('1 in rooms + 5 in storage + 1 damaged');
});
