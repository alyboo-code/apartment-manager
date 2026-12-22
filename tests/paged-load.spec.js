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

test('rows changing mid-load refuse the load instead of showing a partial list', async ({ app, page }) => {
  await boot(app, page, manyBills(1500), 1000);
  const before = await page.evaluate(() => db.bills.length);
  const r = await page.evaluate(async () => {
    const real = _sb.from.bind(_sb); let calls = 0;
    _sb.from = t => {
      const q = real(t);
      if (t !== 'bills') return q;
      const range = q.range.bind(q);
      q.range = (a, b) => { if (++calls === 2) window.__TEST__.rows.bills.push({ ...window.__TEST__.rows.bills[0], id: 'arrived-mid-read' }); return range(a, b); };
      return q;
    };
    try { await loadDB(); return { threw: false }; }
    catch (e) { return { threw: true, isReadFailure: !!e.isReadFailure, tables: e.tables, detail: e.detail }; }
    finally { _sb.from = real; }
  });
  expect(r).toMatchObject({ threw: true, isReadFailure: true, tables: ['bills'] });
  expect(r.detail).toContain('rows changed while loading');
  expect(await page.evaluate(() => db.bills.length)).toBe(before); // the on-screen db is not swapped
});

test('a short page before the count is reached refuses the load', async ({ app, page }) => {
  await boot(app, page, manyBills(1500), 1000);
  const r = await page.evaluate(async () => {
    const real = _sb.from.bind(_sb);
    _sb.from = t => { const q = real(t); if (t === 'payments') { const sel = q.select.bind(q); q.select = (c, o) => { const x = sel(c, o); const th = x.then.bind(x); x.then = (ok, ko) => th(res => ok({ ...res, data: [], count: 5 }), ko); return x; }; } return q; };
    try { await loadDB(); return { threw: false }; } catch (e) { return { threw: true, tables: e.tables, detail: e.detail }; } finally { _sb.from = real; }
  });
  expect(r).toMatchObject({ threw: true, tables: ['payments'] });
  expect(r.detail).toContain('loaded 0 of 5 rows');
});

test('cash handovers also load past the cap', async ({ app, page }) => {
  const rows = seedRows();
  rows.cash_handovers = Array.from({ length: 1201 }, (_, i) => ({ id: 'h' + String(i).padStart(5, '0'), user_id: 'user-1', supersedes: null,
    created_at: '2026-12-01T00:00:00Z', entry: { id: 'h' + i, version: 1, createdAt: 1, supersedes: null } }));
  await boot(app, page, rows, 1000);
  await page.evaluate(() => loadHandovers());
  await expect.poll(() => page.evaluate(() => _hoState.status === 'ready' ? _hoState.rows.length : _hoState.status)).toBe(1201);
});
