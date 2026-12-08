// Non-production test of docs/sql/phase1-stale-client-guard.sql (TASK-015). Synthetic data only.
// Real supabase-js 2.108.2 (the app's pinned version) -> /rest/v1 proxy -> PostgREST -> PostgreSQL 17,
// after phase1-migration.sql and the guard have committed.
// Usage: PHASE1_TEST_JWT_SECRET=... node phase1-stale-client-guard-test.js
const http = require('http'), crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const SECRET = process.env.PHASE1_TEST_JWT_SECRET;
if (!SECRET) { console.error('Set PHASE1_TEST_JWT_SECRET to the disposable PostgREST secret'); process.exit(2); }
const A = '11111111-1111-4111-8111-111111111111';
const LEGACY = 'supabase-js-web/2.108.2';                       // exactly what the 8dec264 client sends
const CURRENT = 'supabase-js-web/2.108.2 apt-manager-phase1/1'; // index.html APT_CLIENT_INFO
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(sub) {
  const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ sub, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 });
  return `${h}.${p}.${crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`;
}
const seen = [];
const proxy = http.createServer((req, res) => {
  seen.push(req.headers['x-client-info']);
  const up = http.request({ host: '127.0.0.1', port: 55433, method: req.method, path: req.url.replace(/^\/rest\/v1/, ''), headers: { ...req.headers, host: '127.0.0.1:55433' } },
    r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  req.pipe(up);
});
const results = []; let failed = 0;
const check = (name, ok, detail = '') => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) failed++; };
const client = info => createClient('http://127.0.0.1:55434', 'anon-placeholder', { accessToken: async () => jwt(A), auth: { persistSession: false }, global: { headers: { 'X-Client-Info': info } } });
const rejected = r => !!r.error && r.error.code === 'P0001' && /Outdated Apartment Manager version/.test(r.error.message);

(async () => {
  await new Promise(r => proxy.listen(55434, '127.0.0.1', r));
  const legacy = client(LEGACY), current = client(CURRENT);
  const mgmt = { version: 1, occupancy: 'occupied', stay: 'regular', history: false, away: false, depositDeadline: '', terms: [
    { from: '2026-12', rentMode: 'fixed', stay: 'regular', rent: 3750, water: 0, wifi: 0, electricity: 22, rentalDay: null, readingDay: 25, electricityDay: null }] };
  const rooms = (await current.from('rooms').select('*').eq('user_id', A)).data;
  const r08 = rooms.find(r => r.id === 'r08'), r07 = rooms.find(r => r.id === 'r07');

  // Before configuration nothing is protected: the old app keeps working.
  let w = await legacy.from('rooms').upsert({ ...r07, tenant: 'Legacy edit' }, { onConflict: 'id' });
  check('legacy client edits an unmanaged room', !w.error, w.error && w.error.message);
  check('server saw the legacy header unchanged', seen.at(-1) === LEGACY, seen.at(-1));

  // Current client configures R08 (marker accepted end to end).
  w = await current.from('rooms').upsert({ ...r08, management: mgmt }, { onConflict: 'id' });
  check('current client writes management', !w.error, w.error && w.error.message);
  check('server saw the marker header', seen.at(-1) === CURRENT, seen.at(-1));

  // Stale writers against the managed room.
  const { management, ...preMigrationShape } = r08;
  w = await legacy.from('rooms').upsert({ ...preMigrationShape, tenant: 'Old phone' }, { onConflict: 'id' });
  check('legacy upsert omitting management is rejected', rejected(w), w.error && w.error.message);
  w = await legacy.from('rooms').upsert({ ...r08, management: null }, { onConflict: 'id' });
  check('legacy upsert clearing management is rejected', rejected(w), w.error && w.error.message);
  w = await legacy.from('rooms').delete().eq('id', 'r08').eq('user_id', A);
  check('legacy delete of a managed room is rejected', rejected(w), w.error && w.error.message);
  // Outbox replay of an op queued by an old app version: current client with per-request legacy header.
  w = await current.from('rooms').upsert({ ...r08, management: null }, { onConflict: 'id' }).setHeader('X-Client-Info', LEGACY);
  check('replayed old queued op (setHeader legacy) is rejected', rejected(w), w.error && w.error.message);
  let now = (await current.from('rooms').select('*').eq('id', 'r08').single()).data;
  check('managed room unchanged after all stale attempts', now.tenant === r08.tenant && JSON.stringify(now.management.terms[0].rentalDay) === 'null');

  // Rent-held bill for the managed room.
  const bill = (await current.from('bills').select('*').eq('id', 'bill1').single()).data;
  const held = { ...bill, id: 'held-dec', roomId: 'r08', period: '2026-12', rent: 0, electricity: 1100, water: 0, wifi: 0, prevBalance: 0,
    totalDue: 1100, paidAmount: 0, balance: 1100, status: 'unpaid', arrangement: { version: 1, rentHeld: true, rentalDue: null } };
  w = await legacy.from('bills').upsert({ ...held, arrangement: null, rent: 3750, totalDue: 4850, balance: 4850 }, { onConflict: 'id' });
  check('legacy new bill for a managed room is rejected', rejected(w), w.error && w.error.message);
  w = await current.from('bills').upsert(held, { onConflict: 'id' });
  check('current client saves the rent-held bill', !w.error, w.error && w.error.message);
  const { arrangement, ...oldBillShape } = held;
  w = await legacy.from('bills').upsert({ ...oldBillShape, rent: 3750, totalDue: 4850, balance: 4850 }, { onConflict: 'id' });
  check('legacy re-save adding legacy rent to the held bill is rejected', rejected(w), w.error && w.error.message);
  w = await legacy.from('bills').delete().eq('id', 'held-dec').eq('user_id', A);
  check('legacy delete (reset) of the held bill is rejected', rejected(w), w.error && w.error.message);
  w = await legacy.from('payments').upsert({ id: 'pay-held', user_id: A, billId: 'held-dec', amount: 1100, date: '2026-12-26', mode: 'Cash' }, { onConflict: 'id' });
  check('legacy payment against the held bill is rejected', rejected(w), w.error && w.error.message);
  now = (await current.from('bills').select('*').eq('id', 'held-dec').single()).data;
  check('held bill unchanged (rent 0, total 1100, rentHeld)', Number(now.rent) === 0 && Number(now.totalDue) === 1100 && now.arrangement.rentHeld === true);

  // Unmanaged legacy records still work for the old app.
  w = await legacy.from('payments').upsert({ id: 'pay-legacy', user_id: A, billId: 'bill7', amount: 100, date: '2026-12-26', mode: 'Cash' }, { onConflict: 'id' });
  check('legacy payment on an unmanaged bill still works', !w.error, w.error && w.error.message);
  w = await legacy.from('bills').upsert({ ...(await current.from('bills').select('*').eq('id', 'bill7').single()).data, status: 'partial' }, { onConflict: 'id' });
  check('legacy edit of an unmanaged bill still works', !w.error, w.error && w.error.message);

  // Settings baseline (December 2026 prospective, November unreconciled).
  const s0 = (await current.from('settings').select('*').eq('user_id', A).single()).data;
  const baseline = { version: 1, confirmedFrom: '2026-12', unreconciledPeriods: ['2026-11'] };
  w = await current.from('settings').upsert({ ...s0, config: { ...s0.config, phase1Baseline: baseline } }, { onConflict: 'user_id' });
  check('current client saves the December 2026 baseline', !w.error, w.error && w.error.message);
  w = await legacy.from('settings').upsert({ ...s0, config: { ...s0.config, water: 0 } }, { onConflict: 'user_id' });
  check('legacy settings write dropping the baseline is rejected', rejected(w), w.error && w.error.message);
  const s1 = (await current.from('settings').select('*').eq('user_id', A).single()).data;
  w = await legacy.from('settings').upsert({ ...s1, config: { ...s1.config, water: 0 } }, { onConflict: 'user_id' });
  check('legacy settings write preserving the baseline still works', !w.error, w.error && w.error.message);

  console.log(results.join('\n')); console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
  proxy.close(); setTimeout(() => process.exit(failed ? 1 : 0), 50);
})().catch(e => { console.error(e); process.exit(2); });
