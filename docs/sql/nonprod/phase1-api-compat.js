// Non-production API compatibility test: real supabase-js 2.108.2 (the app's pinned version)
// against real PostgREST + PostgreSQL 17 with the canonical owner-only RLS. Synthetic data only.
// Usage: PHASE1_TEST_JWT_SECRET=... node phase1-api-compat.js pre|post
const http = require('http'), crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const phase = process.argv[2];
// Disposable local PostgREST JWT secret, generated per run; never a real project secret.
const SECRET = process.env.PHASE1_TEST_JWT_SECRET;
if (!SECRET) { console.error('Set PHASE1_TEST_JWT_SECRET to the disposable PostgREST secret'); process.exit(2); }
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(sub, role = 'authenticated') {
  const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ sub, role, aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 });
  return `${h}.${p}.${crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`;
}
// Kong-equivalent: strip /rest/v1 and forward to PostgREST.
const proxy = http.createServer((req, res) => {
  const up = http.request({ host: '127.0.0.1', port: 55433, method: req.method, path: req.url.replace(/^\/rest\/v1/, ''), headers: { ...req.headers, host: '127.0.0.1:55433' } },
    r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  req.pipe(up);
});
const same = (x, y) => require('util').isDeepStrictEqual(x, y);
const results = []; let failed = 0;
function check(name, ok, detail = '') { results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) failed++; }
const client = sub => createClient('http://127.0.0.1:55434', 'anon-placeholder', { accessToken: async () => jwt(sub), auth: { persistSession: false } });

(async () => {
  await new Promise(r => proxy.listen(55434, '127.0.0.1', r));
  const a = client(A), b = client(B);
  const rooms = await a.from('rooms').select('*').eq('user_id', A);
  check('owner read is scoped and complete', !rooms.error && rooms.data.length === 21, rooms.error ? rooms.error.message : `${rooms.data.length} rows`);
  const foreign = await a.from('rooms').select('*').eq('user_id', B);
  check('RLS hides other owner rows even when asked', !foreign.error && foreign.data.length === 0);
  const r01 = rooms.data.find(r => r.id === 'r01');
  if (phase === 'pre') {
    check('pre: management column absent from select *', r01 && !('management' in r01));
    const bad = await a.from('rooms').upsert({ ...r01, management: { version: 1 } }, { onConflict: 'id' });
    check('pre: write with new field is rejected loudly (no silent strip)', !!bad.error, bad.error && `${bad.error.code} ${bad.error.message}`);
    const after = await a.from('rooms').select('*').eq('id', 'r01').single();
    check('pre: rejected write changed nothing', same(after.data, r01));
  } else {
    check('post: select * exposes both new columns as null', r01 && r01.management === null && (await a.from('bills').select('*').eq('user_id', A)).data.every(x => x.arrangement === null));
    check('post: opaque rooms.data preserved', rooms.data.filter(r => r.data && Object.keys(r.data).length).length === 8 && rooms.data.find(r => r.id === 'r09').data === null);
    // New client: explicitly unresolved arrangements round-trip exactly (JSON null kept).
    const mgmt = { version: 1, occupancy: 'occupied', stay: 'regular', history: false, away: false, depositDeadline: '', terms: [
      { from: '2026-12', rentMode: 'fixed', stay: 'regular', rent: 3750, water: 0, wifi: 0, electricity: 22, rentalDay: null, readingDay: 25, electricityDay: null }] };
    let w = await a.from('rooms').upsert({ ...r01, management: mgmt }, { onConflict: 'id' });
    check('post: new client writes unresolved management', !w.error, w.error && w.error.message);
    let got = (await a.from('rooms').select('*').eq('id', 'r01').single()).data;
    check('post: rentalDay null round-trips exactly', same(got.management, mgmt) && got.management.terms[0].rentalDay === null);
    const empty = { ...mgmt, terms: [] };
    w = await a.from('rooms').upsert({ ...rooms.data.find(r => r.id === 'r02'), management: empty }, { onConflict: 'id' });
    check('post: empty-terms management accepted', !w.error);
    // Old client that loaded before migration: its payload has no management key at all.
    const { management, ...oldShape } = got;
    w = await a.from('rooms').upsert({ ...oldShape, tenant: 'Old phone edit' }, { onConflict: 'id' });
    got = (await a.from('rooms').select('*').eq('id', 'r01').single()).data;
    check('post: old-client upsert omitting management keeps it', !w.error && got.tenant === 'Old phone edit' && same(got.management, mgmt) && same(got.data, r01.data));
    // Old client that loaded AFTER migration but before configuration resubmits management:null — a known overwrite.
    w = await a.from('rooms').upsert({ ...oldShape, management: null }, { onConflict: 'id' });
    got = (await a.from('rooms').select('*').eq('id', 'r01').single()).data;
    check('post: (limitation confirmed) stale loaded null overwrites newer management', !w.error && got.management === null);
    await a.from('rooms').upsert({ ...oldShape, management: mgmt }, { onConflict: 'id' });
    // Free-rent bill snapshot with no rental date.
    const bill = (await a.from('bills').select('*').eq('id', 'bill1').single()).data;
    const arr = { version: 1, terms: { ...mgmt.terms[0], rentMode: 'free', rent: 0 }, stay: 'caretaker', away: false, carryBlocked: true, rentalDue: null, readingDate: '2026-12-25', electricityDue: null };
    const nb = { ...bill, id: 'bill-free', period: '2026-12', rent: 0, arrangement: arr };
    w = await a.from('bills').upsert(nb, { onConflict: 'id' });
    got = (await a.from('bills').select('*').eq('id', 'bill-free').single()).data;
    check('post: free-rent bill with null rentalDue round-trips', !w.error && same(got.arrangement, arr));
    await a.from('bills').delete().eq('id', 'bill-free').eq('user_id', A);
    // Rent-bearing terms with no rental day: utilities billed, rent held out (TASK-014 owner decision).
    const held = { ...arr, terms: { ...mgmt.terms[0] }, stay: 'regular', rentHeld: true };
    w = await a.from('bills').upsert({ ...bill, id: 'bill-held', period: '2026-12', rent: 0, electricity: 1100, water: 0, wifi: 0, totalDue: 1100, balance: 1100, arrangement: held }, { onConflict: 'id' });
    got = (await a.from('bills').select('*').eq('id', 'bill-held').single()).data;
    check('post: rent-held bill (rentHeld true, rentalDue null) round-trips', !w.error && same(got.arrangement, held) && Number(got.rent) === 0);
    await a.from('bills').delete().eq('id', 'bill-held').eq('user_id', A);
    // Cross-owner writes.
    w = await a.from('rooms').upsert({ id: 'evil', user_id: B, number: 'X', management: mgmt }, { onConflict: 'id' });
    check('post: insert claiming another owner is rejected', !!w.error && w.error.code === '42501', w.error && w.error.code);
    w = await a.from('rooms').upsert({ id: 'b-room', user_id: A, number: 'hijack', management: mgmt }, { onConflict: 'id' });
    const bRoom = (await b.from('rooms').select('*').eq('id', 'b-room').single()).data;
    check('post: upsert onto another owner\'s id cannot take it over', !!w.error && bRoom.user_id === B && bRoom.number === 'R01' && bRoom.management === null, w.error && w.error.code);
    const d = await a.from('rooms').delete().eq('id', 'b-room').eq('user_id', B).select();
    const still = (await b.from('rooms').select('id').eq('id', 'b-room')).data;
    check('post: cross-owner delete affects nothing', (!d.error && d.data.length === 0 || !!d.error) && still.length === 1);
    const s = await a.from('settings').select('*').eq('user_id', A).maybeSingle();
    w = await a.from('settings').upsert({ ...s.data, config: { ...s.data.config, phase1Baseline: { version: 1, confirmedFrom: '2026-12', unreconciledPeriods: ['2026-11'] } } }, { onConflict: 'user_id' });
    check('post: settings upsert (prospective Dec 2026 baseline) accepted', !w.error, w.error && w.error.message);
  }
  console.log(results.join('\n')); console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
  proxy.close(); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
