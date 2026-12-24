// ============================================================================
//  Supabase test double
// ============================================================================
// Served in place of the jsDelivr CDN script, so `index.html` runs unmodified
// against a client we fully control.
//
// WHY A STUB RATHER THAN A REAL TEST PROJECT:
//
//   1. The bugs worth testing here are FAILURE modes — a dropped connection
//      mid-read, one table out of seven rejecting, the server refusing a write.
//      You cannot ask a real Supabase project to fail on command, on the fourth
//      of seven parallel queries, deterministically, every run.
//   2. No credentials in the repo, and no shared remote state two runs can race
//      over.
//   3. The suite runs offline in about a second.
//
// THE CONTRACT THIS MUST HONOUR — get these wrong and the tests lie:
//
//   * Queries RESOLVE, they do not throw. A failed select gives
//     `{ data: null, error }`. This is the single most important behaviour
//     here; it is the root of Hard Rule 4 and the entire reason TASK-001
//     exists. A stub that threw would make the buggy code look correct.
//   * A query builder is thenable and chainable: `.select().eq().eq()` and
//     `.delete().eq().eq()` each resolve only when awaited.
//   * `.maybeSingle()` resolves `{ data: <row|null>, error }` — not an array.
//   * A genuine network failure surfaces as a `TypeError` (that is what fetch
//     throws), which is precisely what `classifyWriteError()` keys on to tell
//     "offline" apart from "rejected".
//
// Control it from a test via `window.__TEST__` (see tests/support/fixtures.js).
// ============================================================================

(function () {
  'use strict';

  const TABLES = ['rooms', 'bills', 'payments', 'expenses', 'maintenance', 'mortgages', 'settings'];

  // ---- Control surface -----------------------------------------------------
  const __TEST__ = (window.__TEST__ = window.__TEST__ || {});
  __TEST__.session = __TEST__.session || null;
  __TEST__.rows = __TEST__.rows || {};          // table -> row[]  (settings: single row or null)
  __TEST__.failures = __TEST__.failures || {};  // table -> {kind:'network'|'reject', message?}
  __TEST__.authFailure = __TEST__.authFailure || null;
  __TEST__.selectLog = __TEST__.selectLog || []; // {table, filters}
  __TEST__.writeLog = __TEST__.writeLog || [];   // {op, table, payload|id, filters}

  for (const t of TABLES) if (!(t in __TEST__.rows)) __TEST__.rows[t] = t === 'settings' ? null : [];

  // A PostgREST-shaped rejection: what a real server sends for a bad column,
  // an RLS denial, a constraint violation. Note it is a plain object, NOT an
  // Error — classifyWriteError() relies on that to distinguish it from fetch's
  // TypeError.
  function postgrestError(message, hint, code) {
    const e = { message: message || 'permission denied', details: null, hint: hint || null, code: code || '42501' };
    return e;
  }

  // What fetch throws when the network is genuinely unreachable.
  function networkError() {
    return new TypeError('Failed to fetch');
  }

  // Resolve the configured outcome for a table, or null if it should succeed.
  function failureFor(table) {
    const f = __TEST__.failures[table];
    if (!f) return null;
    return f;
  }

  // Browser fixture only. Real ownership/concurrency rules are separately exercised in PostgreSQL.
  function ledgerInsertError(list,row) {
    const deny=message=>({message,code:'P0001'}), e=row.entry||{};
    if(row.user_id!==__TEST__.userId)return deny('Owner mismatch');
    const active=list.filter(r=>r.user_id===row.user_id&&!list.some(n=>n.supersedes===r.id));
    if(row.supersedes&&!active.some(r=>r.id===row.supersedes))return deny('Correction target unavailable');
    if(e.kind==='annotation'&&active.some(r=>r.id!==row.supersedes&&r.entry.kind==='annotation'&&r.entry.sourceType===e.sourceType&&r.entry.sourceId===e.sourceId))return deny('Existing fact must be corrected');
    if(e.kind==='opening'&&active.some(r=>r.id!==row.supersedes&&r.entry.kind==='opening'&&r.entry.date===e.date))return deny('Existing opening');
    if(e.kind==='reimbursement'){
      const expense=(__TEST__.rows.expenses||[]).find(x=>x.id===e.sourceId&&x.user_id===row.user_id);
      const annotation=active.find(r=>r.entry.kind==='annotation'&&r.entry.sourceType==='expense'&&r.entry.sourceId===e.sourceId);
      const spent=active.filter(r=>r.id!==row.supersedes&&r.entry.kind==='reimbursement'&&r.entry.sourceId===e.sourceId).reduce((n,r)=>n+r.entry.amount,0);
      if(!expense||!annotation||annotation.entry.payer!=='personal'||spent+e.amount>expense.amount)return deny('Reimbursement exceeds personal expense');
    }
    return null;
  }

  // Opt-in model of docs/sql/phase1-stale-client-guard.sql (__TEST__.staleGuard = true): a write
  // whose effective X-Client-Info lacks apt-manager-phase1/<n>=1+ is refused with P0001 when it
  // touches a managed room, an arrangement bill, a payment on one, or changes the baseline.
  // The real trigger is tested against PostgreSQL in docs/sql/nonprod; this mirrors its rules.
  function staleGuardError(q) {
    if (!__TEST__.staleGuard || q._op === 'select') return null;
    const info = (q._headers && q._headers['X-Client-Info']) ||
      (((__TEST__.createClientOptions || {}).global || {}).headers || {})['X-Client-Info'] || '';
    const m = /apt-manager-phase1\/([0-9]+)/.exec(info);
    if (m && +m[1] >= 1) return null;
    const rows = t => (Array.isArray(__TEST__.rows[t]) ? __TEST__.rows[t] : []);
    const idf = q._filters.find(f => f.col === 'id');
    const id = q._payload && q._payload.id !== undefined ? q._payload.id : idf && idf.val;
    const old = rows(q._table).find(r => r.id === id);
    const managedRoom = rid => rows('rooms').some(r => r.id === rid && r.management);
    const protectedBill = bid => rows('bills').some(b => b.id === bid && (b.arrangement || managedRoom(b.roomId)));
    const p = q._op === 'delete' ? null : q._payload;
    let hit = false;
    if (q._table === 'rooms') hit = !!((old && old.management) || (p && p.management));
    else if (q._table === 'bills') hit = !!((old && (old.arrangement || managedRoom(old.roomId))) || (p && (p.arrangement || managedRoom(p.roomId))));
    else if (q._table === 'payments') hit = !!((old && protectedBill(old.billId)) || (p && protectedBill(p.billId)));
    else if (q._table === 'settings') {
      const cur = __TEST__.rows.settings, before = cur && cur.config && cur.config.phase1Baseline;
      const after = p && p.config && p.config.phase1Baseline;
      hit = cur ? JSON.stringify(before) !== JSON.stringify(after) : !!after;
    }
    return hit ? { message: 'Outdated Apartment Manager version: reload the app to update. Nothing was saved.',
      details: null, hint: 'Phase 1 arrangements can only be changed from the current app version.', code: 'P0001' } : null;
  }

  // Model of docs/sql/task-019-cash-handovers.sql (the real SQL is tested against PostgreSQL by
  // docs/sql/nonprod/task-019-handover-test.js): owner-only, insert-only; no item in two current handovers; one correction each.
  function handoverInsertError(list, row) {
    const deny = message => ({ message, details: null, hint: null, code: 'P0001' });
    if (row.user_id !== __TEST__.userId) return { message: 'new row violates row-level security policy for table "cash_handovers"', details: null, hint: null, code: '42501' };
    const own = list.filter(r => r.user_id === row.user_id);
    if (row.supersedes) {
      if (!own.some(r => r.id === row.supersedes)) return deny('Handover to correct was not found');
      if (list.some(r => r.supersedes === row.supersedes)) return deny('This handover was already corrected');
    }
    const keys = e => [...(e.payments || []).map(l => 'p:' + l.id), ...(e.expenses || []).map(l => 'e:' + l.id)];
    const mine = new Set(keys(row.entry || {}));
    const clash = own.filter(h => h.id !== row.supersedes && !list.some(s => s.supersedes === h.id))
      .reduce((n, h) => n + keys(h.entry || {}).filter(k => mine.has(k)).length, 0);
    return clash ? deny(`Already in another handover: ${clash} item(s)`) : null;
  }

  // ---- Query builder -------------------------------------------------------
  class Query {
    constructor(table) {
      this._table = table;
      this._filters = [];
      this._op = null;
      this._payload = null;
      this._single = false;
    }

    // After delete()/upsert(), select() asks for the affected rows back (Prefer: return=representation).
    select(cols, options) { this._selectOptions=options; if (this._op === 'delete' || this._op === 'upsert') { this._returning = true; return this; } this._op = 'select'; this._cols = cols; return this; }
    upsert(payload, opts) { this._op = 'upsert'; this._payload = payload; this._opts = opts; return this; }
    delete() { this._op = 'delete'; return this; }
    insert(payload) { this._op = 'insert'; this._payload = payload; return this; }
    update(payload) { this._op = 'update'; this._payload = payload; return this; }

    eq(col, val) { this._filters.push({ col, val }); return this; }
    // postgrest-js PostgrestBuilder.setHeader: per-request header (recorded only when used).
    setHeader(name, value) { this._headers = { ...(this._headers || {}), [name]: value }; return this; }
    // postgrest-js: cancelling is recorded only; a hung request in a test stays hung.
    abortSignal(signal) { this._signal=signal; return this; }
    order(col) { this._order=col; return this; }
    range(from,to) { this._range=[from,to]; return this; }
    limit(n) { this._limit=n; return this; }
    // Keyset paging: compared with the same ordering order() uses.
    gt(col, val) { this._gt=[col,val]; return this; }

    maybeSingle() { this._single = true; return this; }
    single() { this._single = true; return this; }

    _run() {
      const table = this._table;
      const fail = failureFor(table);

      if (this._op === 'select') {
        __TEST__.selectLog.push({ table, filters: this._filters.slice() });
      } else {
        __TEST__.writeLog.push({
          op: this._op,
          table,
          payload: this._payload,
          filters: this._filters.slice(),
          ...(this._headers ? { headers: this._headers } : {}),
        });
      }

      const guard = staleGuardError(this);
      if (guard && !fail) return Promise.resolve({ error: guard });

      // writesOnly: the read path still works while writes fail (e.g. a flaky upload).
      if (fail && !(fail.writesOnly && this._op === 'select')) {
        // THE CRITICAL BEHAVIOUR: reads resolve with an error rather than
        // throwing, exactly as the real client does.
        if (this._op === 'select') {
          return Promise.resolve({
            data: null,
            error: fail.kind === 'network'
              ? { message: fail.message || 'TypeError: Failed to fetch', details: null, hint: null, code: '' }
              : postgrestError(fail.message, fail.hint, fail.code),
          });
        }
        // Writes: a network failure THROWS (fetch rejects) so that
        // classifyWriteError() sees a TypeError; a server rejection resolves
        // with { error }, which persistUpsert() re-throws itself.
        if (fail.kind === 'network') return Promise.reject(networkError());
        return Promise.resolve({ error: postgrestError(fail.message, fail.hint, fail.code) });
      }

      if (this._op === 'select' && __TEST__.failNextSelect === table) {
        __TEST__.failNextSelect = null;
        return Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch', details: null, hint: null, code: '' } });
      }
      if (this._op === 'select') {
        let rows = __TEST__.rows[table];
        if (this._single) {
          const list = Array.isArray(rows) ? rows : (rows ? [rows] : []);
          const row = list.find(r => r && this._filters.every(f => r[f.col] === f.val)) || null;
          return Promise.resolve({ data: row ? { ...row } : null, error: null });
        }
        rows = Array.isArray(rows) ? rows : (rows ? [rows] : []);
        // Apply eq filters so user_id scoping is genuinely exercised, not assumed.
        for (const f of this._filters) rows = rows.filter(r => r && r[f.col] === f.val);
        if(this._gt)rows=rows.filter(r=>String(r[this._gt[0]]).localeCompare(String(this._gt[1]))>0);
        const count=rows.length;
        if(this._order)rows=rows.slice().sort((a,b)=>String(a[this._order]).localeCompare(String(b[this._order])));
        if(this._range)rows=rows.slice(this._range[0],this._range[1]+1);
        if(Number.isInteger(this._limit))rows=rows.slice(0,this._limit);
        if(__TEST__.readCap)rows=rows.slice(0,__TEST__.readCap);
        return Promise.resolve({ data: this._selectOptions&&this._selectOptions.head?null:rows.map(r => ({ ...r })), ...(this._selectOptions&&this._selectOptions.count?{count}:{}), error: null });
      }

      if (['cash_handovers','cash_ledger_events'].includes(table) && this._op !== 'insert') {
        return Promise.resolve({ error: { message: 'permission denied for table cash_handovers', details: null, hint: null, code: '42501' } });
      }
      if (this._op === 'insert') {
        const list = __TEST__.rows[table] || (__TEST__.rows[table] = []);
        for (const row of [].concat(this._payload)) {
          if (list.some(r => r.id === row.id)) return Promise.resolve({ error: { message: 'duplicate key value violates unique constraint', details: null, hint: null, code: '23505' } });
          const err = table === 'cash_handovers' ? handoverInsertError(list, row) : table==='cash_ledger_events' ? ledgerInsertError(list,row) : null;
          if (err) return Promise.resolve({ error: err });
          // Store jsonb the way PostgreSQL returns it: object keys shorter first, then bytewise.
          const jsonb = v => Array.isArray(v) ? v.map(jsonb) : v && typeof v === 'object'
            ? Object.fromEntries(Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)).map(k => [k, jsonb(v[k])])) : v;
          list.push(JSON.parse(JSON.stringify({ created_at: new Date().toISOString(), ...row, ...(table === 'cash_handovers' ? { entry: jsonb(row.entry) } : {}) })));
        }
        // Simulates a reply lost on the way back: the server stored the row, the client sees a network error.
        if (__TEST__.dropReply === table) { __TEST__.dropReply = null; return Promise.resolve({ error: { message: 'Failed to fetch', details: null, hint: null, code: '' } }); }
        return Promise.resolve({ error: null });
      }

      if (this._op === 'upsert') {
        const payload = this._payload;
        if (table === 'settings') {
          __TEST__.rows.settings = { ...payload };
        } else {
          const list = __TEST__.rows[table] || (__TEST__.rows[table] = []);
          const i = list.findIndex(r => r.id === payload.id);
          if (i >= 0) list[i] = { ...payload }; else list.push({ ...payload });
        }
        return Promise.resolve({ error: null });
      }

      if (this._op === 'delete') {
        const list = __TEST__.rows[table];
        let removed = [];
        if (Array.isArray(list)) {
          const match = r => this._filters.every(f => r[f.col] === f.val);
          removed = list.filter(match);
          __TEST__.rows[table] = list.filter(r => !match(r));
        }
        return Promise.resolve(this._returning ? { data: removed.map(r => ({ id: r.id })), error: null } : { error: null });
      }

      return Promise.resolve({ data: null, error: null });
    }

    // Thenable: the query only fires when awaited, like the real client.
    then(onFulfilled, onRejected) { return this._run().then(onFulfilled, onRejected); }
    catch(onRejected) { return this._run().catch(onRejected); }
    finally(cb) { return this._run().finally(cb); }
  }

  // ---- Client --------------------------------------------------------------
  window.supabase = {
    createClient(url, key, options) {
      __TEST__.createClientArgs = { url, key };
      __TEST__.createClientOptions = options;
      return {
        auth: {
          async getSession() {
            return { data: { session: __TEST__.session }, error: null };
          },
          onAuthStateChange(cb) {
            __TEST__._authCb = cb;
            return { data: { subscription: { unsubscribe() {} } } };
          },
          async signInWithPassword({ email, password }) {
            if (__TEST__.authFailure) {
              return { data: { session: null, user: null }, error: { message: __TEST__.authFailure } };
            }
            __TEST__.session = {
              access_token: 'test-token',
              user: { id: __TEST__.userId || 'user-1', email },
            };
            if (__TEST__._authCb) __TEST__._authCb('SIGNED_IN', __TEST__.session);
            return { data: { session: __TEST__.session, user: __TEST__.session.user }, error: null };
          },
          async signOut() {
            __TEST__.session = null;
            if (__TEST__._authCb) __TEST__._authCb('SIGNED_OUT', null);
            return { error: null };
          },
        },
        from(table) { return new Query(table); },
      };
    },
  };
})();
