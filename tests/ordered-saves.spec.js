// TASK-036 rework: maintenance, reminder and inventory saves when the connection hangs, fails or storage is full.
const { test, expect } = require('./support/fixtures');
const { NEW_TABLES, mine, newRows, missing, boot, openTab, server, drained, offline } = require('./support/new-tables');
test.use({ serviceWorkers: 'block' });

// The next `times` writes to `table` get no reply until release(n, reach): reach = the server applies it only then.
const hang = (page, table, times = 1) => page.evaluate(([table, times]) => {
  if (typeof ORDERED_WAIT !== 'undefined') Object.assign(ORDERED_WAIT, { badge: 100, reply: 400, giveUp: 60000, retry: 60000 });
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
  await page.evaluate(() => { if (typeof ORDERED_WAIT !== 'undefined') Object.assign(ORDERED_WAIT, { giveUp: 600, retry: 200 }); setCount('it-bed', 'storage', 9); });
  await drained(app);
  expect(await bed(page)).toBe(9);
  await expect(badge(page)).toContainText('All changes saved');
});

// ---- Every combination of two changes to one record (state table in docs/ARCHITECTURE.md) ----
// A scripted server for one maintenance record: each write takes `ms`, then does what its script entry says.
const OUTCOMES = {
  success: { apply: true },
  'reply lost, applied': { apply: true, lost: 'TypeError' },
  'reply lost, applied (as supabase-js reports it)': { apply: true, lost: 'resolved' },
  'never arrived': { lost: 'TypeError' },
  refusal: { refuse: true },
};
const script = page => page.evaluate(() => {
  const real = _sb.from.bind(_sb); window.__s = { plan: [], sent: 0, open: 0, maxOpen: 0, lies: [] };
  _sb.from = t => { const q = real(t); if (t !== 'maintenance') return q;
    const then = q.then.bind(q);
    q.then = (a, b) => { if (q._op === 'select') return then(a, b);
      const step = __s.plan.shift() || { ms: 5, apply: true }; __s.sent++; __s.maxOpen = Math.max(__s.maxOpen, ++__s.open);
      return new Promise(r => setTimeout(r, step.ms)).then(async () => {
        __s.open--;
        if (step.apply) await q._run();
        if (step.lost === 'TypeError') throw new TypeError('Failed to fetch');
        if (step.lost) return { error: { message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' } };
        return { error: step.refuse ? { message: 'nope', code: '42501' } : null };
      }).then(a, b); };
    return q; };
  // Whenever the app says everything is saved, the server must hold what the screen shows and nothing may be under way.
  const row = list => { const r = list.find(m => m.id === 'h-air'); return r ? r.cost : 'deleted'; };
  window.__state = () => ({ screen: row(db.maintenance), server: row(__TEST__.rows.maintenance), queue: loadOutbox().length, open: __s.open });
  new MutationObserver(() => { const el = document.getElementById('sync-status'), s = __state();
    if (/All changes saved/.test(el.textContent) && el.style.display !== 'none' && (s.screen !== s.server || s.open || s.queue)) __s.lies.push(s);
  }).observe(document.getElementById('sync-status'), { attributes: true, childList: true });
});
for (const first of ['upsert', 'delete']) for (const second of ['upsert', 'delete']) for (const late of [true, false]) {
  test(`${first} then ${second}, the first one ${late ? 'settling late' : 'answered at once'}: the newest change always ends on the server`, async ({ app, page }) => {
    await boot(app, page, { tab: 'maintenance' });
    await script(page);
    const wrong = await page.evaluate(async ([first, second, late, outcomes]) => {
      Object.assign(ORDERED_WAIT, { badge: 10, reply: 40, giveUp: 5000, retry: 60 });
      const bad = [], base = { ...db.maintenance.find(m => m.id === 'h-air') };
      const change = (kind, cost) => {
        db.maintenance = db.maintenance.filter(m => m.id !== 'h-air');
        if (kind === 'delete') return persistDelete('maintenance', 'h-air');
        const row = { ...base, cost }; db.maintenance.push(row); return persistUpsert('maintenance', row);
      };
      for (const [n1, o1] of Object.entries(outcomes)) for (const [n2, o2] of Object.entries(outcomes)) for (const gap of [1, 60]) {
        __TEST__.rows.maintenance = [...__TEST__.rows.maintenance.filter(m => m.id !== 'h-air'), { ...base }];
        writeOutbox([]); Object.assign(__s, { sent: 0, maxOpen: 0, plan: [{ ms: late ? 100 : 5, ...o1 }, { ms: 5, ...o2 }] });
        change(first, 8);
        await new Promise(r => setTimeout(r, gap));
        change(second, 9);
        const t0 = performance.now();
        const refused = () => loadOutbox().some(o => o.hardError);
        while (performance.now() - t0 < 1500 && (loadOutbox().length || __s.open)) {
          if (refused() && !__s.open) { // a refusal is shown, then retried by the next save, focus or reload
            if (!/NOT saved/.test(document.getElementById('sync-status').textContent)) bad.push([n1, n2, gap, 'refusal not shown']);
            await flushOutbox();
          }
          await new Promise(r => setTimeout(r, 5));
        }
        await new Promise(r => setTimeout(r, 120));
        const s = __state(), want = second === 'delete' ? 'deleted' : 9;
        if (s.server !== want || s.screen !== want || s.queue || s.open || __s.sent > 5) bad.push([n1, n2, gap, { ...s, sent: __s.sent }]);
        if (__s.maxOpen > 1) bad.push([n1, n2, gap, 'two requests for one record at once']);
      }
      return { bad, lies: __s.lies };
    }, [first, second, late, OUTCOMES]);
    expect(wrong).toEqual({ bad: [], lies: [] });
  });
}

test('while an older save has no answer, the newer one waits and is never called saved', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await hang(page, 'inventory_counts');
  await page.evaluate(() => { setCount('it-bed', 'storage', 8); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { setCount('it-bed', 'storage', 9); });
  await page.waitForTimeout(700);
  await expect(badge(page)).toContainText('1 change pending');
  expect((await app.outbox()).map(o => o.payload.count)).toEqual([9]);
  // The older one reaches the server only now, and its reply is lost.
  await page.evaluate(() => { __TEST__.rows.inventory_counts.find(c => c.id === 'it-bed|storage').count = 8; __TEST__.failures = { inventory_counts: { kind: 'network', writesOnly: true } }; __hung[0](); });
  await page.waitForTimeout(100);
  await expect(badge(page)).toContainText('1 change pending');
  await page.evaluate(() => { __TEST__.failures = {}; ORDERED_WAIT.retry = 100; return flushOutbox(); });
  await drained(app);
  expect(await bed(page)).toBe(9);
});

test('a save that never gets an answer is given up and cancelled, then the newest is sent', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await hang(page, 'inventory_counts');
  await page.evaluate(() => { const f = _sb.from; window.__signals = []; _sb.from = t => { const q = f(t); if (q.abortSignal) { const a = q.abortSignal.bind(q); q.abortSignal = s => { __signals.push(s); return a(s); }; } return q; };
    ORDERED_WAIT.giveUp = 900; setCount('it-bed', 'storage', 8); });
  await page.evaluate(() => { setCount('it-bed', 'storage', 9); });
  await drained(app);
  expect(await bed(page)).toBe(9);
  expect(await page.evaluate(() => __signals.map(s => s.aborted))).toEqual([true, false]);
});

test('reload while the older save has no answer: the newest change is still sent', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await hang(page, 'maintenance');
  await page.evaluate(() => { saveMaintenance({ cost: 8 }, 'h-air'); });
  await page.evaluate(() => { deleteMaintenance('h-air'); });
  expect((await app.outbox()).map(o => o.type)).toEqual(['delete']);
  await page.waitForTimeout(600);
  expect((await app.outbox()).map(o => o.type)).toEqual(['delete']); // not called saved while the first is unanswered
  await page.reload();
  await expect(page.locator('#app-root')).toBeVisible();
  expect(await page.evaluate(() => db.maintenance.some(m => m.id === 'h-air'))).toBe(false);
  await drained(app);
});

test('sign-out while a save has no answer: nothing goes out as the next account, and the owner gets it later', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await hang(page, 'inventory_counts');
  await page.evaluate(() => { setCount('it-bed', 'storage', 8); });
  await page.evaluate(() => { setCount('it-bed', 'storage', 9); });
  const login = id => page.evaluate(async id => { await doLogout(); __TEST__.userId = id; document.getElementById('login-email').value = 'a@test.dev'; document.getElementById('login-pass').value = 'x'; await doLogin(); }, id);
  await login('user-2');
  await page.evaluate(() => { __TEST__.writeLog.length = 0; });
  await release(page); await page.waitForTimeout(300);
  expect((await app.writeLog()).map(w => w.payload.count)).toEqual([8]); // only the one already on its way
  expect((await app.outbox()).map(o => o.payload.count)).toEqual([9]);
  await login('user-1');
  await drained(app);
  expect(await bed(page)).toBe(9);
});

test('a lost reply, as supabase-js reports it, is pending and retried by itself, not shown as refused', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await script(page);
  await page.evaluate(() => { Object.assign(ORDERED_WAIT, { badge: 10, retry: 600 }); __s.plan = [{ ms: 5, apply: true, lost: 'resolved' }]; saveMaintenance({ cost: 8 }, 'h-air'); });
  await expect(badge(page)).toContainText('1 change pending');
  expect((await app.outbox())[0].hardError).toBeUndefined();
  await drained(app);
  expect(await page.evaluate(() => __s.sent)).toBe(2);
});

test('every reply slower than the wait: two quick taps settle by themselves with two requests', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await script(page);
  await page.evaluate(() => { Object.assign(ORDERED_WAIT, { badge: 10, reply: 50, retry: 50 }); __s.plan = Array.from({ length: 200 }, () => ({ ms: 150, apply: true }));
    saveMaintenance({ cost: 8 }, 'h-air'); saveMaintenance({ cost: 9 }, 'h-air'); });
  await drained(app);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => ({ ...__state(), sent: __s.sent }))).toEqual({ screen: 9, server: 9, queue: 0, open: 0, sent: 2 });
});

test('a change whose retry comes due during a long retry round is still retried', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await page.evaluate(() => { Object.assign(ORDERED_WAIT, { reply: 300, giveUp: 500, retry: 200 }); });
  await offline(app, page, ['maintenance']);
  await page.evaluate(() => { for (let i = 0; i < 4; i++) saveMaintenance({ date: '2026-12-25', description: 'q' + i, status: 'open', cost: 0 }); });
  await expect(badge(page)).toContainText('4 changes pending');
  await page.context().setOffline(false); await app.clearFailures();
  // The first repair and the count get no answer; the other repairs are slow, so the round outlasts the retry timer.
  await page.evaluate(() => { const f = _sb.from.bind(_sb), n = {}; _sb.from = t => { const q = f(t), then = q.then.bind(q);
    q.then = (a, b) => { if (q._op === 'select' || !['maintenance', 'inventory_counts'].includes(t)) return then(a, b);
      n[t] = (n[t] || 0) + 1; return n[t] === 1 ? new Promise(() => {}) : new Promise(r => setTimeout(r, 280)).then(() => then(a, b)); }; return q; };
    flushOutbox(); });
  await page.waitForTimeout(100);
  await page.evaluate(() => { setCount('it-bed', 'storage', 9); });
  await drained(app);
  expect(await bed(page)).toBe(9);
});

// ---- Browser storage that throws ----
for (const blocked of ['everything', 'reading', 'writing']) {
  test(`storage blocked for ${blocked}: changes are sent, and called saved only when the server accepts them`, async ({ app, page }) => {
    await page.addInitScript(blocked => {
      const no = () => { throw new DOMException('blocked', 'SecurityError'); };
      if (blocked !== 'writing') Storage.prototype.getItem = no;
      if (blocked !== 'reading') Storage.prototype.setItem = no;
    }, blocked);
    await boot(app, page, { tab: 'maintenance' });
    const run = cost => page.evaluate(async cost => {
      Object.assign(ORDERED_WAIT, { retry: 60000 });
      const entry = db.maintenance.find(m => m.id === 'h-roof-1');
      const results = [await persistUpsert('maintenance', { id: 'new', date: '2026-12-25', description: 'new', status: 'open', cost }),
        await persistUpsert('maintenance', { ...db.maintenance.find(m => m.id === 'h-air'), cost }), await persistUpsert('inventory_counts', { ...countRow('it-bed', 'storage'), count: cost })];
      if (entry) deleteMaintenance('h-roof-1');
      await new Promise(r => setTimeout(r, 100));
      return results;
    }, cost);
    const onServer = async () => { const m = await server(page, 'maintenance'); return [(m.find(x => x.id === 'new') || {}).cost, m.find(x => x.id === 'h-air').cost, await bed(page), m.some(x => x.id === 'h-roof-1')]; };
    await page.evaluate(() => { __TEST__.failures = Object.fromEntries(['maintenance', 'inventory_counts'].map(t => [t, { kind: 'reject', message: 'nope', writesOnly: true }])); });
    expect(await run(6)).toEqual([false, false, false]);
    expect(await onServer()).toEqual([undefined, 0, 3, true]);
    await expect(badge(page)).toContainText('4 changes NOT saved');
    await badge(page).click();
    await expect(page.locator('#outbox-review .ob-item')).toHaveCount(4);
    await page.evaluate(() => { closeModal(); __TEST__.failures = {}; return flushOutbox(); });
    await expect.poll(onServer).toEqual([6, 6, 6, false]);
    await expect(badge(page)).not.toContainText('NOT saved');
    expect(await run(7)).toEqual([true, true, true]);
    expect(await onServer()).toEqual([7, 7, 7, false]);
  });
}
test('storage blocked and no connection: the owner is told it is not saved', async ({ app, page }) => {
  await boot(app, page, { tab: 'inventory' });
  await page.evaluate(() => { Storage.prototype.getItem = Storage.prototype.setItem = () => { throw new DOMException('blocked', 'SecurityError'); }; __TEST__.failures = { inventory_counts: { kind: 'network' } }; setCount('it-bed', 'storage', 9); });
  await expect(page.locator('#toast')).toContainText('NOT saved');
  await expect(badge(page)).toContainText('1 change pending');
  await page.evaluate(() => { __TEST__.failures = {}; return flushOutbox(); });
  await expect.poll(() => bed(page)).toBe(9);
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
test('an unlinked repair that is reopened also records the new date when it is done', async ({ app, page }) => {
  const rows = newRows();
  rows.maintenance.push(mine({ id: 'plain', date: '2026-01-05', roomId: '', category: 'Other', description: 'plain', status: 'done', resolvedDate: '2026-01-06', cost: 0 }));
  await boot(app, page, { rows, tab: 'maintenance' });
  await reopen(page, 'plain');
  expect(await page.evaluate(() => db.maintenance.find(m => m.id === 'plain').resolvedDate)).toBe('');
  await page.evaluate(() => finishTodo('plain'));
  expect(await page.evaluate(() => db.maintenance.find(m => m.id === 'plain').resolvedDate)).toBe('2026-12-25');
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
