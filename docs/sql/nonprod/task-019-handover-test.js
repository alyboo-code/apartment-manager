// Non-production: TASK-019 cash_handovers (docs/sql/task-019-cash-handovers.sql) against real PostgREST +
// PostgreSQL 17 with synthetic users. Needs the disposable stack (containers am-phase1-pg / am-phase1-rest,
// PostgREST on 55433) with the migration applied, @supabase/supabase-js, and the per-run JWT secret in .jwt
// next to this file. Never point it at a hosted project.
const { spawn } = require('child_process'), http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const { createClient } = require('@supabase/supabase-js');
const SECRET = fs.readFileSync(path.join(__dirname, '.jwt'), 'utf8').trim();
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (sub, role = 'authenticated') => { const h = b64({ alg:'HS256', typ:'JWT' }), p = b64({ ...(sub ? { sub } : {}), role, aud:role, exp:Math.floor(Date.now()/1000)+3600 });
  return `${h}.${p}.${crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`; };
const proxy = http.createServer((req, res) => { const up = http.request({ host:'127.0.0.1', port:55433, method:req.method, path:req.url.replace(/^\/rest\/v1/, ''), headers:{ ...req.headers, host:'127.0.0.1:55433' } }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); }); req.pipe(up); });
const out = []; let failed = 0; const check = (n, ok, d='') => { out.push(`${ok?'PASS':'FAIL'} ${n}${d?' — '+d:''}`); if (!ok) failed++; };
const client = sub => createClient('http://127.0.0.1:55434', 'anon-placeholder', { accessToken: async () => jwt(sub), auth:{ persistSession:false } });
const entry = (id, pays, exps = [], sup = null) => ({ id, user_id:A, supersedes:sup, entry:{ id, version:1, createdAt:Date.now(), supersedes:sup, date:'2026-12-12', from:'2026-12-05', to:'2026-12-11',
  payments: pays.map(p => ({ id:p, by:'caretaker', kind:'bill', amount:100 })), expenses: exps.map(e => ({ id:e, amount:10, category:'Repairs' })), prior:0, cash:90, transfer:0, note:'' } });
(async () => {
  await new Promise(r => proxy.listen(55434, '127.0.0.1', r));
  const a1 = client(A), a2 = client(A), b = client(B);
  const ins = await a1.from('cash_handovers').insert(entry('h1', ['p1','p2'], ['e1']));
  check('owner insert', !ins.error, ins.error && ins.error.message);
  // Two devices race for the same payment: exactly one wins.
  const [r1, r2] = await Promise.all([a1.from('cash_handovers').insert(entry('h2', ['p3'])), a2.from('cash_handovers').insert(entry('h3', ['p3','p4']))]);
  check('concurrent duplicate allocation: exactly one accepted', [r1, r2].filter(r => !r.error).length === 1, [r1, r2].map(r => r.error ? r.error.message : 'ok').join(' | '));
  const dup = await a2.from('cash_handovers').insert(entry('h4', ['p1']));
  check('allocated payment refused', !!dup.error && /Already in another handover/.test(dup.error.message), dup.error && dup.error.message);
  const dupE = await a2.from('cash_handovers').insert(entry('h4b', [], ['e1']));
  check('allocated expense refused', !!dupE.error && /Already in another handover/.test(dupE.error.message));
  // Corrections: first accepted (may reuse its own items, release e1), second correction of the same refused; racing corrections: one wins.
  const c1 = await a1.from('cash_handovers').insert(entry('h1c', ['p1','p2'], [], 'h1'));
  check('correction reuses own items', !c1.error, c1.error && c1.error.message);
  const c2 = await a2.from('cash_handovers').insert(entry('h1c2', ['p1'], [], 'h1'));
  check('second correction of same version refused', !!c2.error, c2.error && c2.error.message);
  const freed = await a2.from('cash_handovers').insert(entry('h5', [], ['e1']));
  check('item released by correction is allocatable', !freed.error, freed.error && freed.error.message);
  const [k1, k2] = await Promise.all([a1.from('cash_handovers').insert(entry('h1cc', ['p1'], [], 'h1c')), a2.from('cash_handovers').insert(entry('h1cd', ['p2'], [], 'h1c'))]);
  check('racing corrections: exactly one accepted', [k1, k2].filter(r => !r.error).length === 1, [k1, k2].map(r => r.error ? r.error.message : 'ok').join(' | '));
  // Append-only: no update, no delete, no upsert-overwrite.
  const before = await a1.from('cash_handovers').select('*').eq('user_id', A).order('id');
  const up = await a1.from('cash_handovers').update({ entry:{ payments:[], expenses:[] } }).eq('id', 'h1').select();
  const del = await a1.from('cash_handovers').delete().eq('id', 'h1').select();
  const ups = await a1.from('cash_handovers').upsert(entry('h1', [])).select();
  const after = await a1.from('cash_handovers').select('*').eq('user_id', A).order('id');
  check('update refused', !!up.error || (up.data || []).length === 0, up.error ? up.error.message : 'no rows');
  check('delete refused', !!del.error || (del.data || []).length === 0, del.error ? del.error.message : 'no rows');
  check('upsert cannot overwrite', !!ups.error, ups.error && ups.error.message);
  check('stored rows unchanged after overwrite attempts', JSON.stringify(before.data) === JSON.stringify(after.data), `${after.data.length} rows`);
  // Account isolation.
  const bRead = await b.from('cash_handovers').select('*');
  check('other account sees none', !bRead.error && bRead.data.length === 0, bRead.error ? bRead.error.message : `${bRead.data.length}`);
  const bForge = await b.from('cash_handovers').insert({ ...entry('hb', ['x']), user_id: A });
  check('other account cannot insert as owner', !!bForge.error, bForge.error && bForge.error.message);
  const bOwn = await b.from('cash_handovers').insert({ ...entry('hb2', ['p1']), user_id: B });
  check('same payment id in another account is independent', !bOwn.error, bOwn.error && bOwn.error.message);
  const bCorr = await b.from('cash_handovers').insert({ ...entry('hb3', ['zz'], [], 'h5'), user_id: B });
  check('cannot correct another account\'s handover', !!bCorr.error, bCorr.error && bCorr.error.message);
  // A real anon-role token (valid signature): table privileges are revoked from anon.
  const anonKey = jwt(null, 'anon'), anonC = createClient('http://127.0.0.1:55434', anonKey, { accessToken: async () => anonKey, auth:{ persistSession:false } });
  const anon = await anonC.from('cash_handovers').select('*'), anonIns = await anonC.from('cash_handovers').insert(entry('hanon', ['q9']));
  check('anonymous read denied', !!anon.error && /permission denied/.test(anon.error.message), anon.error ? anon.error.message : `${anon.data.length} rows`);
  check('anonymous insert denied', !!anonIns.error && /permission denied/.test(anonIns.error.message), anonIns.error && anonIns.error.message);
  // Forced overlap: a first device's save is still open (transaction holds the account lock and has
  // inserted p7) when a second device saves p7. The second must wait for the lock, then be refused.
  const sql = `BEGIN; SET LOCAL role authenticated; SELECT set_config('request.jwt.claims', '{"sub":"${A}","role":"authenticated"}', true);
    INSERT INTO public.cash_handovers (id, user_id, entry) VALUES ('hold1', '${A}', '{"payments":[{"id":"p7","by":"caretaker","kind":"bill","amount":100}],"expenses":[]}');
    SELECT pg_sleep(3); COMMIT;`;
  const holder = spawn('docker', ['exec', 'am-phase1-pg', 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', '-c', sql]);
  const held = new Promise(r => holder.on('exit', r));
  await new Promise(r => setTimeout(r, 1000));
  const t0 = Date.now(), late = await a2.from('cash_handovers').insert(entry('hold2', ['p7'])), waited = Date.now() - t0;
  const holderExit = await held;
  check('forced overlap: second save waits for the first, then is refused', holderExit === 0 && waited >= 1200 && !!late.error && /Already in another handover/.test(late.error.message),
    `holder exit ${holderExit}, waited ${waited} ms, ${late.error ? late.error.message : 'accepted'}`);
  console.log(out.join('\n')); console.log(failed ? `FAILED ${failed}` : 'ALL PASSED'); proxy.close(); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
