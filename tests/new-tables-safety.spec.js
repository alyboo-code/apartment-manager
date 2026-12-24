// TASK-036: release order, read failures, accounts, backup and restore, hostile text.
const { test, expect, OTHER_USER_ID } = require('./support/fixtures');
const { NEW_TABLES, mine, newRows, missing, boot, openTab, server, drained } = require('./support/new-tables');
test.use({ serviceWorkers: 'block' });

for (const code of ['PGRST205', '42P01']) {
  test(`missing tables (${code}): rooms and bills load, both features say not set up, and nothing is written`, async ({ app, page }) => {
    const rows = newRows(), failures = missing(NEW_TABLES);
    Object.values(failures).forEach(f => { f.code = code; });
    await boot(app, page, { rows, failures });
    await expect(page.locator('#dash-rooms')).toContainText('Ana Cruz');
    const loaded = await app.db();
    expect(loaded.rooms).toHaveLength(3); expect(loaded.bills).toHaveLength(2);
    expect(NEW_TABLES.map(t => loaded[t])).toEqual([null, null, null, null]);
    await openTab(page, 'maintenance');
    await expect(page.locator('#reminders-card')).toContainText('Reminders are not set up yet.');
    await expect(page.locator('#reminder-add')).toBeHidden();
    await openTab(page, 'inventory');
    await expect(page.locator('#inv-body')).toContainText('Inventory is not set up yet.');
    await expect(page.locator('#inv-body')).toContainText('This is not an empty list.');
    await expect(page.locator('#inv-add')).toBeHidden();
    await page.evaluate(() => { openReminderModal(); openStarterList('jobs'); openStarterList('items'); openItemForm(); openMove('', 'storage', '', 'item'); openItemSheet('it-bed'); openRoomSheet('101'); });
    await expect(page.locator('#overlay')).not.toHaveClass(/open/);
    expect(await app.writeLog()).toEqual([]);
    // Once the SQL has run, Check again picks the data up without a reload.
    await app.clearFailures();
    await page.getByRole('button', { name: 'Check again' }).click();
    await expect(page.locator('#inv-body')).toContainText('Beds');
  });
}

test('one missing inventory table makes all of Inventory not set up, reminders still work', async ({ app, page }) => {
  await boot(app, page, { failures: missing(['inventory_counts']), tab: 'inventory' });
  await expect(page.locator('#inv-body')).toContainText('not set up yet');
  await openTab(page, 'maintenance');
  await expect(page.locator('#reminders-card')).toContainText('Roof check');
});

for (const table of NEW_TABLES) for (const kind of ['network', 'reject']) {
  test(`any other read error on ${table} (${kind}) refuses the load`, async ({ app, page }) => {
    await page.addInitScript(([t, kind]) => { window.__TEST__ = { failures: { [t]: { kind } } }; }, [table, kind]);
    await app.seed(newRows()); await app.authenticate(); await app.goto();
    await expect(page.locator('#read-err-screen')).toBeVisible();
    await expect(page.locator('#app-root')).toBeHidden();
    expect((await app.db())).toBeUndefined();
  });
}

test('a failed refresh leaves the loaded reminders and counts on screen', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await app.failTables(['inventory_counts'], 'reject', 'boom');
  await page.evaluate(async () => { _lastRefresh = 0; await refreshFromCloud(); });
  await expect(page.locator('#inv-body')).toContainText('3 in rooms + 3 in storage + 1 damaged');
  await expect(page.locator('#toast')).toContainText('Could not refresh');
});

test('every read is filtered by user and another account\'s rows never load', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  const reads = (await app.selectLog()).filter(q => NEW_TABLES.includes(q.table));
  expect(new Set(reads.map(r => r.table)).size).toBe(4);
  expect(reads.every(r => r.filters.some(f => f.col === 'user_id' && f.val === 'user-1'))).toBe(true);
  await expect(page.locator('#inv-body')).not.toContainText('Other Landlord');
  const loaded = await app.db();
  expect(NEW_TABLES.flatMap(t => loaded[t]).every(r => r.user_id === 'user-1')).toBe(true);
});

test('another account\'s queued changes are neither shown, applied nor sent', async ({ app, page }) => {
  const op = (table, payload) => ({ type: 'upsert', table, opId: table, gen: 1, payload: { user_id: OTHER_USER_ID, ...payload } });
  await boot(app, page, { tab: 'inventory', outbox: [op('inventory_items', { id: 'foreign', name: 'Foreign Item' }), op('inventory_counts', { id: 'it-bed|storage', itemId: 'it-bed', place: 'storage', count: 99 })] });
  await expect(page.locator('#inv-body')).toContainText('3 in storage');
  await expect(page.locator('#inv-body')).not.toContainText('Foreign Item');
  await page.evaluate(() => setCount('it-bed', 'storage', 4));                         // same record id: the foreign op must survive
  await expect.poll(async () => (await server(page, 'inventory_counts')).find(c => c.id === 'it-bed|storage').count).toBe(4);
  expect((await app.outbox()).map(o => o.payload.user_id)).toEqual([OTHER_USER_ID, OTHER_USER_ID]);
  expect((await app.writeLog()).every(w => w.payload.user_id === 'user-1')).toBe(true);
});

test('signing out clears the just-done strip, the undo and typed to-do text', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await page.evaluate(() => { finishTodo('mnt-1'); deleteReminder('rem-roof'); });
  await page.fill('#todo-what', 'private text');
  await page.evaluate(() => doLogout());
  expect(await page.evaluate(() => [document.getElementById('todo-done').innerHTML, document.getElementById('todo-what').value, undoFn, _todoDone])).toEqual(['', '', null, null]);
});

async function restore(page, data, accept = true) {
  let asked = '';
  page.once('dialog', d => { asked = d.message(); accept ? d.accept() : d.dismiss(); });
  await page.evaluate(() => showBackupModal());
  await page.setInputFiles('#restore-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
  await page.getByRole('button', { name: 'Restore Backup' }).click();
  return () => asked;
}
const oldBackup = rows => ({ rooms: rows.rooms.slice(0, 1), bills: rows.bills, payments: rows.payments, expenses: [], maintenance: rows.maintenance.slice(0, 1), mortgages: [], settings: rows.settings.config });

test('an old backup without the new tables keeps reminders, their done history and inventory', async ({ app, page }) => {
  const rows = newRows();
  await boot(app, page, { rows });
  const before = await page.evaluate(ts => ts.map(t => JSON.stringify(window.__TEST__.rows[t])), NEW_TABLES);
  // Marked done on another device after this one loaded: kept as well.
  await page.evaluate(() => window.__TEST__.rows.maintenance.push({ id: 'elsewhere', user_id: 'user-1', reminderId: 'rem-tank', status: 'done', date: '2026-12-01', resolvedDate: '2026-12-01', category: 'Other', description: 'Septic tank' }));
  const asked = await restore(page, oldBackup(rows));
  await expect(page.locator('#toast')).toHaveText('Backup restored');
  expect(asked()).toContain('Reminders: not in this file, so what you have now is kept.');
  expect(asked()).toContain('Inventory: not in this file, so what you have now is kept.');
  expect(await page.evaluate(ts => ts.map(t => JSON.stringify(window.__TEST__.rows[t])), NEW_TABLES)).toEqual(before);
  expect((await app.writeLog()).filter(w => NEW_TABLES.includes(w.table))).toEqual([]);
  expect((await server(page, 'maintenance')).map(m => m.id).sort()).toEqual(['elsewhere', 'h-air', 'h-roof-1', 'h-roof-2', 'mnt-1']);
  await openTab(page, 'maintenance');
  await expect(page.locator('#reminders-card .row-item', { hasText: 'Septic tank' })).toContainText('Next: Dec 1, 2029');
});

test('an old backup restore stops before changing anything when the history cannot be read', async ({ app, page }) => {
  await boot(app, page);
  await app.failTables(['maintenance'], 'reject', 'boom');
  await restore(page, oldBackup(newRows()));
  await expect(page.locator('#toast')).toContainText('Restore not started');
  expect(await app.writeLog()).toEqual([]);
  expect((await app.db()).rooms).toHaveLength(3);
});

test('a new backup contains the new tables and restoring it replaces them', async ({ app, page }) => {
  await boot(app, page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => { showBackupModal(); downloadBackup(); })]);
  const data = JSON.parse(require('fs').readFileSync(await download.path(), 'utf8'));
  expect(NEW_TABLES.map(t => data[t].length)).toEqual([3, 2, 4, 1]);
  await page.evaluate(() => { closeModal(); setCount('it-bed', 'storage', 50); saveRow('inventory_items', { id: 'late', name: 'Added later' }); deleteReminder('rem-tank'); });
  await drained(app);
  await restore(page, data);
  await expect(page.locator('#toast')).toHaveText('Backup restored');
  const own = async t => (await server(page, t)).filter(r => r.user_id === 'user-1');
  expect((await own('inventory_items')).map(i => i.id).sort()).toEqual(['it-bed', 'it-pil']);
  expect((await own('inventory_counts')).find(c => c.id === 'it-bed|storage').count).toBe(3);
  expect(await own('maintenance_reminders')).toHaveLength(3);
  expect((await server(page, 'inventory_items')).some(i => i.id === 'it-other')).toBe(true);        // other account untouched
});

test('a new backup restored where the tables are missing skips them and the new column', async ({ app, page }) => {
  await boot(app, page, { failures: missing(NEW_TABLES) });
  const rows = newRows(), data = { ...oldBackup(rows), maintenance: rows.maintenance };
  NEW_TABLES.forEach(t => { data[t] = rows[t]; });
  const asked = await restore(page, data);
  await expect(page.locator('#toast')).toHaveText('Backup restored');
  expect(asked()).toContain('Inventory: skipped, because it is not set up yet.');
  const writes = await app.writeLog();
  expect(writes.some(w => NEW_TABLES.includes(w.table))).toBe(false);
  expect(writes.filter(w => w.table === 'maintenance' && w.op === 'upsert').length).toBe(4);
  expect(writes.every(w => !w.payload || !('reminderId' in w.payload))).toBe(true);
});

test('a backup taken before setup holds null, not empty lists, and broken rows are refused', async ({ app, page }) => {
  await boot(app, page, { failures: missing(NEW_TABLES) });
  expect(await page.evaluate(() => JSON.parse(JSON.stringify(db)).inventory_items)).toBeNull();
  await page.evaluate(() => showBackupModal());
  await page.setInputFiles('#restore-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...oldBackup(newRows()), inventory_items: [{ id: 'x' }] })) });
  await page.getByRole('button', { name: 'Restore Backup' }).click();
  await expect(page.locator('#toast')).toHaveText('That file is not a valid backup');
  expect(await app.writeLog()).toEqual([]);
});

test('hostile text in names, rooms and ids never runs and every control still works', async ({ app, page }) => {
  const evil = `');window.__pwned=1;//"><img src=x onerror="window.__pwned=1">`;
  const rows = newRows();
  rows.rooms[0].number = evil;
  rows.maintenance = [mine({ id: evil, date: '2026-12-01', roomId: 'room-1', category: 'Buy', description: evil, status: 'open', assignedTo: evil, notes: evil }),
    mine({ id: 'h' + evil, date: '2025-12-01', resolvedDate: '2025-12-01', roomId: '', category: 'Other', description: evil, status: 'done', assignedTo: evil, notes: evil, cost: 5, reminderId: evil })];
  rows.maintenance_reminders = [mine({ id: evil, job: evil, roomNumber: evil, everyMonths: 12 })];
  rows.inventory_items = [mine({ id: evil, name: evil })];
  rows.inventory_counts = [mine({ id: evil + '|x', itemId: evil, place: 'room:' + evil, count: 2 })];
  rows.room_checks = [];
  await boot(app, page, { rows });
  await page.locator('#dash-attention .row-main').click();
  await expect(page.locator('#modal-box')).toContainText('Last done: Dec 1, 2025');
  await page.locator('#modal-box').getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.locator('#rem-job')).toHaveValue(evil);
  await page.evaluate(() => closeModal());
  await openTab(page, 'maintenance');
  await page.locator('#todo-list').getByRole('button', { name: 'Mark done' }).click();
  await expect(page.locator('#todo-done')).toContainText(evil);
  await openTab(page, 'inventory');
  await page.locator('#inv-body .row-main').click();
  await page.locator('.step').last().getByRole('button', { name: 'One more' }).click();
  await page.evaluate(() => { closeModal(); setInventoryView('room'); });
  await page.locator('#inv-body .row-item', { hasText: 'onerror' }).first().locator('.row-main').click();
  await page.getByRole('button', { name: 'Checked today' }).click();
  await page.locator('#room-sheet').getByRole('button', { name: 'Move…' }).click();
  await expect(page.locator('#mv-to')).toHaveValue('room:' + evil);
  await page.evaluate(() => { closeModal(); deleteReminder(db.maintenance_reminders[0].id); });
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
  expect(await page.locator('img[src="x"]').count()).toBe(0);
  await expect(page.locator('#app-error')).toBeHidden();
});

for (const [width, scale] of [[360, 100], [390, 100], [360, 200], [1280, 100]]) {
  test(`layout at ${width}px, ${scale}% text: nothing spills sideways and controls are at least 44px`, async ({ app, page }) => {
    await page.setViewportSize({ width, height: 800 });
    const rows = newRows();
    rows.maintenance_reminders[0].job = 'Averyveryverylongunbrokenjobnamethatkeepsgoingandgoing check';
    rows.inventory_items[0].name = 'Averyveryverylongunbrokenitemnamethatkeepsgoingandgoing';
    await boot(app, page, { rows });
    await page.evaluate(s => { document.documentElement.style.fontSize = s + '%'; }, scale);
    const check = async (where, scope) => {
      const bad = await page.evaluate(([scope, width]) => {
        const out = [], vis = e => e.getClientRects().length;
        document.querySelectorAll(scope).forEach(root => {
          if (!vis(root)) return;
          const box = root.getBoundingClientRect();
          if (box.right > width + 1) out.push(`${scope} is ${Math.round(box.right)} wide`);
          if (root.scrollWidth > root.clientWidth + 1) out.push(`${scope} scrolls sideways ${root.scrollWidth}>${root.clientWidth}`);
          root.querySelectorAll('button, input:not([type=radio]):not([type=checkbox]), select, .todo-kind label').forEach(e => {
            const b = e.getBoundingClientRect();
            if (vis(e) && (b.height < 43.5 || b.width < 43.5)) out.push(`${e.className || e.id} ${e.textContent.trim().slice(0, 20)} ${Math.round(b.width)}x${Math.round(b.height)}`);
          });
        });
        return out;
      }, [scope, width]);
      expect(bad, where).toEqual([]);
    };
    await check('dashboard', '#dash-attention');
    await openTab(page, 'maintenance');
    await page.evaluate(() => finishTodo('mnt-1'));
    await check('to-do', '#todo-card'); await check('reminders', '#reminders-card');
    await openTab(page, 'inventory'); await check('by item', '#tab-inventory');
    await page.evaluate(() => setInventoryView('room')); await check('by room', '#tab-inventory');
    for (const open of ["openItemSheet('it-bed')", "openRoomSheet('101')", "openMove('it-bed','storage','','item')", "openReminderHistory('rem-roof')", "openReminderDone('rem-roof')", 'openReminderModal()', "openStarterList('jobs')", 'openItemForm()']) {
      await page.evaluate(code => (0, eval)(code), open);
      await check(open, '#modal-box');
    }
    if (scale === 100) expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
