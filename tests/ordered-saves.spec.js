// TASK-036 rework: maintenance, reminder and inventory saves when the connection hangs, fails or storage is full.
const { test, expect } = require('./support/fixtures');
const { NEW_TABLES, mine, newRows, missing, boot, openTab, server, drained, offline } = require('./support/new-tables');
test.use({ serviceWorkers: 'block' });

// The next `times` writes to `table` get no reply until release(n, reach): reach = the server applies it only then.
const hang = (page, table, times = 1) => page.evaluate(([table, times]) => {
  if (typeof ORDERED_WAIT !== 'undefined') Object.assign(ORDERED_WAIT, { badge: 100, reply: 400, retry: 60000 });
  const real = _sb.from.bind(_sb); let left = times; window.__hung = [];
  _sb.from = t => { const q = real(t); if (t !== table) return q;
    const then = q.then.bind(q);
    q.then = (a, b) => { if (q._op === 'select' || left <= 0) return then(a, b); left--;
      return new Promise(r => window.__hung.push(r)).then(() => q._run()).then(a, b); };
    return q; };
}, [table, times]);
const release = (page, i = 0) => page.evaluate(i => __hung[i](), i);
const bed = async (page, place = 'storage') => (await server(page, 'inventory_counts')).find(c => c.id === `it-bed|${place}`).count;
const badge = page => page.locator('#sync-status');

test('a save with no reply shows as pending and does not hold back later saves of any kind', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await hang(page, 'inventory_counts');
  await page.evaluate(() => { setCount('it-bed', 'storage', 9); });
  await page.evaluate(() => { setCount('it-bed', 'damaged', 4); saveMaintenance({ date: '2026-12-25', description: 'second', status: 'open', cost: 0 }); db.bills[0].notes = 'X'; persistUpsert('bills', db.bills[0]); });
  await expect(badge(page)).toContainText('1 change pending');
  expect(await bed(page, 'damaged')).toBe(4);
  expect((await server(page, 'maintenance')).some(m => m.description === 'second')).toBe(true);
  expect((await server(page, 'bills'))[0].notes).toBe('X');
  expect((await app.outbox()).map(o => o.payload.count)).toEqual([9]);
});

test('a save with no reply is retried without a reload or another tap', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await hang(page, 'inventory_counts');
  await page.evaluate(() => { if (typeof ORDERED_WAIT !== 'undefined') ORDERED_WAIT.retry = 200; setCount('it-bed', 'storage', 9); });
  await drained(app);
  expect(await bed(page)).toBe(9);
  await expect(badge(page)).toContainText('All changes saved');
});

test('a late reply never leaves the older value on the server', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await hang(page, 'inventory_counts');
  await page.evaluate(() => { setCount('it-bed', 'storage', 8); });
  await page.evaluate(() => { setCount('it-bed', 'storage', 9); });
  await expect.poll(() => bed(page)).toBe(9); // the newer one got through
  await drained(app);
  await release(page);                        // only now does the older one reach the server
  await expect.poll(() => bed(page)).toBe(9);
  await page.waitForTimeout(200);
  expect(await bed(page)).toBe(9);
  expect(await app.outbox()).toEqual([]);
});

test('a late reply does not remove or refuse a newer change that is still waiting', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await hang(page, 'inventory_counts', 2);
  await page.evaluate(() => { setCount('it-bed', 'storage', 8); });
  await page.evaluate(() => { setCount('it-bed', 'storage', 9); });
  await expect.poll(() => page.evaluate(() => __hung.length)).toBe(2);
  await release(page, 0);
  await expect.poll(() => bed(page)).toBe(9);
  await drained(app);
  await release(page, 1);
  await page.waitForTimeout(200);
  expect(await bed(page)).toBe(9);
});

test('a deleted entry stays deleted when its earlier save arrives late', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await hang(page, 'maintenance');
  await page.evaluate(() => { saveMaintenance({ cost: 7 }, 'h-air'); });
  await page.evaluate(() => { deleteMaintenance('h-air'); });
  await expect.poll(async () => (await server(page, 'maintenance')).some(m => m.id === 'h-air')).toBe(false);
  await drained(app);
  await release(page);
  await page.waitForTimeout(300);
  expect((await server(page, 'maintenance')).some(m => m.id === 'h-air')).toBe(false);
  expect(await app.outbox()).toEqual([]);
});

test('a stuck expense does not hold back a count', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await app.failTables('expenses', 'network');
  await page.evaluate(() => persistUpsert('expenses', { ...db.expenses[0], amount: 1 }));
  await app.clearFailures();
  await hang(page, 'expenses', 99);
  await page.evaluate(() => { flushOutbox(); });
  await page.evaluate(() => { setCount('it-bed', 'storage', 9); });
  await expect.poll(() => bed(page)).toBe(9);
});

for (const [name, failure] of [['offline', { kind: 'network', writesOnly: true }], ['refused', { kind: 'reject', message: 'nope', writesOnly: true }]]) {
  test(`restore with writes ${name} tries each row about once`, async ({ app, page }) => {
    await boot(app, page);
    const { rows, sent, queued } = await page.evaluate(async failure => {
      const many = (list, n) => Array.from({ length: n }, (_, i) => ({ ...list[0], id: 'r' + i }));
      db.bills = many(db.bills, 40); db.maintenance = many(db.maintenance, 60); db.maintenance_reminders = many(db.maintenance_reminders, 20);
      db.inventory_counts = Array.from({ length: 60 }, (_, i) => ({ id: `it-bed|room:${i}`, itemId: 'it-bed', place: `room:${i}`, count: 1 }));
      const lists = ['rooms', 'bills', 'payments', 'expenses', 'maintenance', 'mortgages', ...ADDED_TABLES];
      __TEST__.failures = Object.fromEntries([...lists, 'settings'].map(t => [t, failure])); __TEST__.writeLog.length = 0;
      await bulkReplaceCloud({});
      await new Promise(r => setTimeout(r, 200));
      return { rows: lists.reduce((n, t) => n + db[t].length, 1), sent: __TEST__.writeLog.length, queued: loadOutbox().length };
    }, failure);
    expect(queued).toBe(rows);
    expect(sent).toBe(rows);
  });
}

test('restore: refused maintenance rows are not re-sent for every other row; an online restore sends each row once', async ({ app, page }) => {
  await boot(app, page);
  const run = failures => page.evaluate(async failures => {
    db.maintenance = Array.from({ length: 60 }, (_, i) => ({ ...db.maintenance[0], id: 'm' + i }));
    __TEST__.failures = failures; __TEST__.writeLog.length = 0;
    await bulkReplaceCloud({});
    await new Promise(r => setTimeout(r, 200));
    const lists = ['rooms', 'bills', 'payments', 'expenses', 'maintenance', 'mortgages', ...ADDED_TABLES];
    return { rows: lists.reduce((n, t) => n + db[t].length, 1), maintenance: __TEST__.writeLog.filter(w => w.table === 'maintenance').length, sent: __TEST__.writeLog.length };
  }, failures);
  const online = await run({});
  expect(online.sent).toBe(online.rows);
  expect((await run({ maintenance: { kind: 'reject', message: 'nope', writesOnly: true } })).maintenance).toBe(60);
});

test('another tab saved a newer count: this tab does not send its old copy', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  const count = await page.evaluate(async () => {
    const real = _sb.from.bind(_sb);
    _sb.from = t => { const q = real(t), then = q.then.bind(q); q.then = (a, b) => new Promise(r => setTimeout(r, 100)).then(() => then(a, b)); return q; };
    const op = (id, place, count) => ({ type: 'upsert', table: 'inventory_counts', opId: id, payload: { id: `it-bed|${place}`, itemId: 'it-bed', place, count, user_id: _session.user.id } });
    writeOutbox([op('first', 'damaged', 2), op('old', 'storage', 4)]);
    const flush = flushOutbox();
    await new Promise(r => setTimeout(r, 30));
    // The other tab replaces the queued copy, sends 9 and removes it.
    writeOutbox(loadOutbox().filter(o => o.opId !== 'old')); __TEST__.rows.inventory_counts.find(c => c.id === 'it-bed|storage').count = 9;
    await flush; await new Promise(r => setTimeout(r, 300));
    return __TEST__.rows.inventory_counts.find(c => c.id === 'it-bed|storage').count;
  });
  expect(count).toBe(9);
});

test('full storage: the older queued copy never replays, and an offline save says it is not stored', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await offline(app, page, ['inventory_counts']);
  await page.evaluate(() => { setCount('it-bed', 'storage', 4); });
  await expect(badge(page)).toContainText('1 change pending');
  await page.evaluate(() => { let s = 'x'.repeat(1 << 20), i = 0; while (s.length) { try { localStorage.setItem('fill' + i++, s); } catch { s = s.slice(0, s.length >> 1); } } });
  // A wider place name, so the replacement cannot fit where the old copy was.
  await page.evaluate(() => { const row = { ...countRow('it-bed', 'storage'), count: 9, note: 'y'.repeat(4000) }; persistUpsert('inventory_counts', row); });
  await expect(page.locator('#toast')).toContainText('storage is full');
  await expect(badge(page)).toContainText('1 change');
  await page.context().setOffline(false); await app.clearFailures();
  await page.evaluate(() => flushOutbox());
  await expect.poll(() => bed(page)).toBe(9);
  await page.evaluate(() => flushOutbox());
  expect(await bed(page)).toBe(9);
  await expect(badge(page)).not.toContainText('pending');
});

test('uploading very old device data does not replace a newer waiting edit of the same repair', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await offline(app, page, ['maintenance']);
  await page.evaluate(() => { saveMaintenance({ cost: 77 }, 'h-air'); });
  await expect(badge(page)).toContainText('pending');
  await page.evaluate(() => persistUpsert('maintenance', { ...db.maintenance.find(m => m.id === 'h-air'), cost: 1 }, { gen: 0, quiet: true, bulk: true }));
  await page.context().setOffline(false); await app.clearFailures(); await page.evaluate(() => flushOutbox()); await drained(app);
  expect((await server(page, 'maintenance')).find(m => m.id === 'h-air').cost).toBe(77);
});

test('quick taps and moves never flash the badge', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  const seen = await page.evaluate(async () => {
    const real = _sb.from.bind(_sb), el = document.getElementById('sync-status'), seen = [];
    _sb.from = t => { const q = real(t), then = q.then.bind(q); q.then = (a, b) => new Promise(r => setTimeout(r, 60)).then(() => then(a, b)); return q; };
    new MutationObserver(() => { if (el.style.display !== 'none') seen.push(el.textContent); }).observe(el, { attributes: true, childList: true });
    for (let i = 0; i < 5; i++) { setCount('it-bed', 'storage', 4 + i); await new Promise(r => setTimeout(r, 25)); }
    moveCount('it-bed', 'storage', 'room:102', 2); await new Promise(r => setTimeout(r, 500));
    return seen;
  });
  expect(seen).toEqual([]);
  expect([await bed(page), await bed(page, 'room:102')]).toEqual([6, 2]);
  expect(await app.outbox()).toEqual([]);
});

// ---- Check again ----
const again = page => page.getByRole('button', { name: 'Check again' }).click();
test('Check again: missing, unreadable, blocked by an unsaved change, and ready each say so', async ({ app, page }) => {
  await boot(app, page, { failures: missing(NEW_TABLES), tab: 'inventory' });
  const toast = page.locator('#toast');
  await again(page);
  await expect(toast).toContainText('Still not set up');
  for (const [failure, text] of [[{ kind: 'network' }, 'Could not refresh'], [{ kind: 'reject', message: 'denied' }, 'denied']]) {
    await page.evaluate(f => { __TEST__.failures = { ...f }; }, { rooms: failure });
    await again(page);
    await expect(toast).toContainText(text);
    await expect(toast).not.toContainText('not set up');
  }
  // The tables exist now, but a refused expense is waiting: nothing was checked.
  await page.evaluate(() => { __TEST__.failures = { expenses: { kind: 'reject', message: 'nope', writesOnly: true } }; return persistUpsert('expenses', db.expenses[0]); });
  await again(page);
  await expect(toast).toContainText('Not checked');
  await expect(toast).not.toContainText('not set up');
  // Once it can be saved, the same tap saves it and checks.
  await page.evaluate(() => { __TEST__.failures = {}; });
  await again(page);
  await expect(page.locator('#inv-body')).toContainText('Beds');
  await expect(toast).toContainText('ready');
});
test('Check again on Inventory says it is ready even when reminders are still missing', async ({ app, page }) => {
  await boot(app, page, { failures: missing(NEW_TABLES), tab: 'inventory' });
  await page.evaluate(f => { __TEST__.failures = f; }, missing(['maintenance_reminders']));
  await again(page);
  await expect(page.locator('#toast')).toContainText('Inventory is ready');
  await openTab(page, 'maintenance');
  await page.evaluate(() => toast('')); await again(page);
  await expect(page.locator('#toast')).toContainText('Still not set up');
});

// ---- Reopened entries ----
const lastRoof = page => page.evaluate(() => { const s = reminderState(getReminder('rem-roof')); return [s.last, s.due]; });
const reopen = async (page, id, status = 'open') => {
  await page.evaluate(id => openMaintenanceModal(id), id);
  await page.selectOption('#mt-status', status);
  await page.locator('#modal-box').getByRole('button', { name: 'Save' }).click();
};
for (const [name, status, finish] of [
  ['the to-do Done', 'open', page => page.locator('#todo-list').getByRole('button', { name: 'Mark done: x' }).click()],
  ['Done in the log', 'in-progress', page => page.locator('#maint-body tr[data-id="h-roof-2"]').getByRole('button', { name: '✓ Done' }).click()],
  ['the Edit form', 'open', page => reopen(page, 'h-roof-2', 'done')],
]) test(`reopened then done again with ${name}: the reminder counts from today, also after a reload`, async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  expect(await lastRoof(page)).toEqual(['2025-12-20', '2026-12-20']);
  await reopen(page, 'h-roof-2', status);
  expect(await lastRoof(page)).toEqual(['2025-01-10', '2026-01-10']); // the reopened one no longer counts
  await finish(page);
  expect(await lastRoof(page)).toEqual(['2026-12-25', '2027-12-25']);
  await drained(app);
  const row = (await server(page, 'maintenance')).find(m => m.id === 'h-roof-2');
  expect([row.status, row.resolvedDate, row.cost]).toEqual(['done', '2026-12-25', 2500]);
});
test('dates stay put when an entry was not reopened', async ({ app, page }) => {
  const rows = newRows();
  rows.maintenance.push(mine({ id: 'typed', date: '2026-12-01', roomId: '', category: 'Other', description: 'typed ahead', status: 'open', resolvedDate: '2026-12-05', cost: 0 }));
  await boot(app, page, { rows, tab: 'maintenance' });
  await reopen(page, 'h-roof-2', 'done');                                  // plain edit of a done entry
  expect(await lastRoof(page)).toEqual(['2025-12-20', '2026-12-20']);
  await page.evaluate(() => finishTodo('typed'));                          // a date the owner typed themselves
  expect(await page.evaluate(() => db.maintenance.find(m => m.id === 'typed').resolvedDate)).toBe('2026-12-05');
  await page.evaluate(() => openReminderDone('rem-roof')); await page.fill('#done-date', '2026-12-10'); // back-dated Done
  await page.locator('#modal-box').getByRole('button', { name: 'Save' }).click();
  expect((await lastRoof(page))[0]).toBe('2026-12-10');
});
test('a linked entry an older app version reopened with its old date still records today; Undo puts it back', async ({ app, page }) => {
  const rows = newRows(); Object.assign(rows.maintenance.find(m => m.id === 'h-roof-2'), { status: 'open' });
  await boot(app, page, { rows, tab: 'maintenance' });
  await page.evaluate(() => finishTodo('h-roof-2'));
  expect((await lastRoof(page))[0]).toBe('2026-12-25');
  await page.evaluate(() => undoTodo());
  expect(await page.evaluate(() => { const m = db.maintenance.find(m => m.id === 'h-roof-2'); return [m.status, m.resolvedDate]; })).toEqual(['open', '2025-12-20']);
  await reopen(page, 'h-roof-2', 'done');
  expect((await lastRoof(page))[0]).toBe('2026-12-25');
});

// ---- Small ones ----
test('Done on a to-do does not open the phone keyboard', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await page.locator('#todo-list .btn-out').first().click();
  await expect(page.locator('#todo-cost')).toBeVisible();
  expect(await page.evaluate(() => [document.activeElement.tagName, !!document.activeElement.closest('#todo-done')])).toEqual(['DIV', true]);
});
test('the Edit form says which date moves the reminder, for linked entries only', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await page.evaluate(() => openMaintenanceModal('h-roof-2'));
  await expect(page.locator('#mt-resolved-hint')).toContainText('Roof check');
  await expect(page.locator('#mt-resolved')).toHaveAttribute('aria-describedby', 'mt-resolved-hint');
  for (const id of ['mnt-1', '']) {
    await page.evaluate(id => openMaintenanceModal(id || null), id);
    await expect(page.locator('#mt-resolved')).toBeVisible();
    await expect(page.locator('#mt-resolved-hint')).toHaveCount(0);
  }
});
test('an old backup restored while a done entry is still waiting keeps showing its date', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await offline(app, page, ['maintenance']);
  await page.evaluate(() => { addReminderDone(getReminder('rem-tank'), '2026-12-24', 0, ''); deleteMaintenance('h-roof-2'); });
  await expect(badge(page)).toContainText('2 changes pending');
  await page.context().setOffline(false);
  await page.evaluate(() => { __TEST__.failures = { maintenance: { kind: 'network', writesOnly: true } }; });
  const file = await page.evaluate(() => { const d = JSON.parse(JSON.stringify(db)); ADDED_TABLES.forEach(t => delete d[t]); d.maintenance = d.maintenance.filter(m => !m.reminderId); return JSON.stringify(d); });
  page.on('dialog', d => d.accept());
  await page.evaluate(() => showBackupModal());
  await page.locator('#restore-file').setInputFiles({ name: 'old.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await page.evaluate(() => { __TEST__.failures = {}; restoreBackup(); });
  await expect(page.locator('#toast')).toContainText('Backup restored');
  expect(await page.evaluate(() => reminderState(getReminder('rem-tank')).last)).toBe('2026-12-24');
  expect((await lastRoof(page))[0]).toBe('2025-01-10'); // the waiting delete is respected
  await drained(app);
  expect((await server(page, 'maintenance')).filter(m => m.reminderId === 'rem-tank').length).toBe(1);
});
test('changing a room number says plainly what stays behind and leads to moving it', async ({ app, page }) => {
  await boot(app, page, { tab: 'rooms' });
  const rename = async (to, extra) => {
    await page.evaluate(() => openRoomModal('room-1'));
    await page.fill('#rm-num', to); if (extra) await page.fill('#rm-notes', extra);
    await page.locator('#modal-box').getByRole('button', { name: /Save|Update/ }).click();
  };
  await rename('101', 'only a note');
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  await rename('105');
  const box = page.locator('#modal-box');
  await expect(box).toContainText('still listed under Room 101');
  await expect(box).toContainText('2 things'); await expect(box).toContainText('1 reminder');
  await box.getByRole('button', { name: 'Show Room 101' }).click();
  await page.selectOption('#clear-to', 'room:105');
  await page.getByRole('button', { name: 'Move everything' }).click();
  await drained(app);
  expect([await bed(page, 'room:101'), await bed(page, 'room:105')]).toEqual([0, 2]);
  await rename('106');
  await rename('107');                                                     // from 106: nothing is listed there
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
});
