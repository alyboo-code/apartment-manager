// TASK-027 — loading reads every row, past Supabase's per-request row cap.
// A plain select returns at most the project's max rows (1,000 by default) with NO error, so the
// oldest rows silently vanished once a table grew. window.__TEST__.readCap models that server cap.
const { test, expect, seedRows } = require('./support/fixtures');

function manyBills(n) {
  const d = seedRows();
  for (let i = 0; i < n; i++) {
    const y = 2000 + Math.floor(i / 12), m = String(i % 12 + 1).padStart(2, '0');
    d.bills.push({ id: 'bulk-' + String(i).padStart(5, '0'), user_id: 'user-1', roomId: 'room-2', period: `${y}-${m}`,
      rent: 0, prevReading: 0, currReading: 0, kWh: 0, electricity: 0, persons: 1, water: 0, wifi: 0, prevBalance: 0,
      carryIn: 0, extras: [], totalDue: 1, paidAmount: 0, balance: 1, status: 'unpaid', tenantName: 'Ben Santos',
      roomNumber: '102', createdAt: 1 });
  }
  return d;
}
async function boot(app, page, rows, cap) {
  await page.addInitScript(c => { window.__TEST__ = window.__TEST__ || {}; window.__TEST__.readCap = c; }, cap);
  await app.seed(rows); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
}

for (const cap of [1000, 400]) {
  test(`all 2,502 bills load when the server caps a request at ${cap} rows`, async ({ app, page }) => {
    await boot(app, page, manyBills(2500), cap);
    const r = await page.evaluate(() => ({ bills: db.bills.length, unique: new Set(db.bills.map(b => b.id)).size,
      oldest: db.bills.some(b => b.id === 'bulk-00000'), newest: db.bills.some(b => b.id === 'bulk-02499'), june: !!getBill('room-1', '2026-06') }));
    expect(r).toEqual({ bills: 2502, unique: 2502, oldest: true, newest: true, june: true });
  });
}

test('every page of every table is still filtered by user_id', async ({ app, page }) => {
  await boot(app, page, manyBills(1500), 1000);
  const log = await app.selectLog();
  const bills = log.filter(s => s.table === 'bills');
  expect(bills.length).toBeGreaterThanOrEqual(2);
  for (const s of log.filter(s => ['rooms', 'bills', 'payments', 'expenses', 'maintenance', 'mortgages', 'cash_handovers'].includes(s.table)))
    expect(JSON.stringify(s)).toContain('user-1');
});

// Another device deletes one row and adds another between two page requests (for example an outbox
// replaying "reset bill" then "save bill"). Position paging would skip an untouched row; id paging cannot.
async function changeBetweenPages(page, change) {
  return page.evaluate(async change => {
    const real = _sb.from.bind(_sb); let calls = 0;
    _sb.from = t => {
      const q = real(t);
      if (t !== 'bills') return q;
      // Hook whichever call ends a page request (limit for id paging, range for position paging).
      const hit = () => {
        if (++calls === 2) {
          const rows = window.__TEST__.rows.bills;
          if (change.remove) rows.splice(rows.findIndex(b => b.id === change.remove), 1);
          if (change.add) rows.push({ ...rows.find(b => b.id === 'bulk-00000'), id: change.add });
        }
      };
      const limit = q.limit.bind(q), range = q.range.bind(q);
      q.limit = n => { hit(); return limit(n); };
      q.range = (a, b) => { hit(); return range(a, b); };
      return q;
    };
    try { await loadDB(); return { threw: false, ids: db.bills.map(b => b.id) }; }
    catch (e) { return { threw: true, detail: e.detail }; }
    finally { _sb.from = real; }
  }, change);
}

test('a delete plus an insert between pages never skips an untouched row', async ({ app, page }) => {
  await boot(app, page, manyBills(1500), 1000);
  const all = await page.evaluate(() => window.__TEST__.rows.bills.map(b => b.id));
  const r = await changeBetweenPages(page, { remove: 'bill-1', add: 'zzz-new' });
  expect(r.threw).toBe(false);
  // Every untouched row and the new row load; bill-1 was already read in page 1 before it was deleted.
  for (const id of all.filter(id => id !== 'bill-1')) expect(r.ids).toContain(id);
  expect(r.ids).toContain('zzz-new');
  expect(r.ids).toContain('bulk-00998'); // the row position paging skipped in review
  expect(new Set(r.ids).size).toBe(r.ids.length);
});

test('a row added mid-load before the boundary is not needed for completeness; untouched rows all load', async ({ app, page }) => {
  await boot(app, page, manyBills(1500), 1000);
  const all = await page.evaluate(() => window.__TEST__.rows.bills.map(b => b.id));
  const r = await changeBetweenPages(page, { add: 'aaa-early' }); // sorts before the page boundary
  expect(r.threw).toBe(false);
  for (const id of all) expect(r.ids).toContain(id);
  expect(new Set(r.ids).size).toBe(r.ids.length);
});

test('a short page before the count is reached refuses the load', async ({ app, page }) => {
  await boot(app, page, manyBills(1500), 1000);
  const r = await page.evaluate(async () => {
    const real = _sb.from.bind(_sb);
    _sb.from = t => { const q = real(t); if (t === 'payments') { const lim = q.limit.bind(q); q.limit = n => { const x = lim(n); const th = x.then.bind(x); x.then = (ok, ko) => th(res => ok({ ...res, data: [], count: 5 }), ko); return x; }; } return q; };
    try { await loadDB(); return { threw: false }; } catch (e) { return { threw: true, tables: e.tables, detail: e.detail }; } finally { _sb.from = real; }
  });
  expect(r).toMatchObject({ threw: true, tables: ['payments'] });
  expect(r.detail).toContain('5 more rows were counted but none returned');
});

test('cash handovers also load past the cap', async ({ app, page }) => {
  const rows = seedRows();
  rows.cash_handovers = Array.from({ length: 1201 }, (_, i) => ({ id: 'h' + String(i).padStart(5, '0'), user_id: 'user-1', supersedes: null,
    created_at: '2026-12-01T00:00:00Z', entry: { id: 'h' + i, version: 1, createdAt: 1, supersedes: null } }));
  await boot(app, page, rows, 1000);
  await page.evaluate(() => loadHandovers());
  await expect.poll(() => page.evaluate(() => _hoState.status === 'ready' ? _hoState.rows.length : _hoState.status)).toBe(1201);
});
