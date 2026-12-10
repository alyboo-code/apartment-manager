// TASK-019 / D-054 / D-055: weekly caretaker cash handover. Reference-only (never writes payments,
// bills, expenses or settings); stored insert-only in cash_handovers, checked by the database (modelled
// in tests/support/supabase-stub.js; the real SQL is tested against PostgreSQL in docs/sql/nonprod).
const {test,expect,seedRows,USER_ID,OTHER_USER_ID}=require('./support/fixtures');
test.use({serviceWorkers:'block'});

function rows() {
  const r=seedRows();
  const pay=(id,date,amount,mode)=>({id,user_id:USER_ID,billId:'bill-1',date,amount,mode,notes:'',createdAt:1});
  r.payments.push(pay('p-cash1','2026-12-06',4000,'Cash'),pay('p-cash2','2026-12-07',1500,'Cash'),
    pay('p-gcash','2026-12-08',3000,'GCash'),pay('p-old','2026-11-01',999,'Cash'));
  r.expenses.push({id:'e-sal',user_id:USER_ID,date:'2026-12-07',description:'Weekly salary',category:'Caretaker Salary',amount:2000,createdAt:1},
    {id:'e-rep',user_id:USER_ID,date:'2026-12-08',description:'Faucet',category:'Repairs',amount:500,createdAt:1});
  r.settings.config.reportedCashHandovers={'2026-12-07':{date:'2026-12-07',totalReportedCashReceived:12345,note:'imported'}};
  // Another account's handover with the same payment id: never shown, never blocks this account.
  r.cash_handovers=[{id:'foreign',user_id:OTHER_USER_ID,supersedes:null,created_at:'2026-12-01T00:00:00Z',entry:{id:'foreign',version:1,createdAt:1,supersedes:null,
    date:'2026-12-09',from:'2026-12-05',to:'2026-12-09',payments:[{id:'p-cash1',by:'caretaker',kind:'bill',amount:999}],expenses:[],prior:0,cash:77777,transfer:0,note:'other property'}}];
  return r;
}
const server=page=>page.evaluate(()=>JSON.parse(JSON.stringify(window.__TEST__.rows.cash_handovers||[])));
const mine=async page=>(await server(page)).filter(r=>r.user_id==='user-1');
async function boot(app,page,r=rows()) {
  await app.seed(r);await app.authenticate();await app.goto();await expect(page.locator('#app-root')).toBeVisible();
  await page.evaluate(()=>showTab('payments',navBtn('payments')));
  await expect(page.locator('#handover-card')).not.toContainText('Loading handovers');
}
async function openWeek(page) {
  await page.locator('#handover-card button',{hasText:'New handover'}).click();
  await page.locator('#ho-date').fill('2026-12-12');
  await page.locator('#ho-from').fill('2026-12-05');
  await page.locator('#ho-to').fill('2026-12-11');
}
async function save(page) { await page.locator('#ho-save').click(); await expect(page.locator('#overlay')).not.toHaveClass(/open/); }
// Simulates a second phone: writes straight to the server copy.
const otherDeviceInsert=(page,row)=>page.evaluate(row=>{(window.__TEST__.rows.cash_handovers||=[]).push({user_id:'user-1',created_at:new Date().toISOString(),...row});},row);
const entry=(id,pays,{sup=null,exps=[],cash=0}={})=>({id,supersedes:sup,entry:{id,version:1,createdAt:Date.now(),supersedes:sup,date:'2026-12-12',from:'2026-12-05',to:'2026-12-11',
  payments:pays.map(p=>({id:p,by:'owner',kind:'bill',amount:3000})),expenses:exps.map(e=>({id:e,amount:500,category:'Repairs'})),prior:0,cash,transfer:0,note:'other phone'}});
const snap=async app=>{const d=await app.db();return JSON.stringify({b:d.bills,p:d.payments,e:d.expenses,r:d.rooms,s:d.settings});};

test('worked example; one insert, no settings or financial writes; other account invisible',async({app,page})=>{
  await boot(app,page);
  const before=await snap(app);
  await openWeek(page);
  await expect(page.locator('#ho-pays .ho-line')).toHaveCount(3);            // p-old outside; foreign handover ignored
  await expect(page.locator('#ho-exps .ho-line')).toHaveCount(2);
  await expect(page.locator('[data-pay="p-gcash"] select[aria-label="Received by"]')).toHaveValue('owner');
  await page.locator('[data-pay="p-cash1"] select[aria-label="Collection type"]').selectOption('rent');
  await page.locator('[data-pay="p-cash2"] select[aria-label="Collection type"]').selectOption('electricity');
  await page.locator('#ho-prior').fill('1000');await page.locator('#ho-cash').fill('1500');await page.locator('#ho-transfer').fill('300');
  await page.locator('#ho-note').fill('R05 faucet still leaking');
  // Worked: caretaker 4000+1500=5500; expenses 2000 salary + 500 = 2500; earlier 1000 → expected 2000;
  // received 1500+300 = 1800 → short 200. GCash 3000 paid to the owner is outside expected.
  const sum=page.locator('#ho-summary');
  await expect(sum).toContainText('Expected handover₱2,000.00');await expect(sum).toContainText('Received (cash + transfer)₱1,800.00');
  await expect(sum).toContainText('DifferenceShort ₱200.00');await expect(sum).toContainText('Paid to you directly (not in expected)₱3,000.00');
  await expect(sum).toContainText('incl. salary ₱2,000.00');
  await save(page);
  const writes=await app.writeLog();
  expect(writes.map(w=>[w.op,w.table])).toEqual([['insert','cash_handovers']]);
  expect(writes[0].payload.user_id).toBe(USER_ID);
  const [row]=await mine(page);
  expect(row.entry).toMatchObject({version:1,supersedes:null,date:'2026-12-12',from:'2026-12-05',to:'2026-12-11',prior:1000,cash:1500,transfer:300,note:'R05 faucet still leaking'});
  expect(row.entry.payments).toEqual([{id:'p-cash1',by:'caretaker',kind:'rent',amount:4000},{id:'p-cash2',by:'caretaker',kind:'electricity',amount:1500},{id:'p-gcash',by:'owner',kind:'bill',amount:3000}]);
  expect(row.entry.expenses).toEqual([{id:'e-sal',amount:2000,category:'Caretaker Salary'},{id:'e-rep',amount:500,category:'Repairs'}]);
  expect(await snap(app)).toBe(before);                                       // bills, payments, expenses, rooms, settings untouched
  const sel=(await app.selectLog()).filter(q=>q.table==='cash_handovers');
  expect(sel.length).toBeGreaterThan(0);
  expect(sel.every(q=>q.filters.some(f=>f.col==='user_id'&&f.val===USER_ID))).toBe(true);
  await expect(page.locator('#tbl-handovers tbody tr')).toHaveCount(1);
  await expect(page.locator('#handover-history')).not.toContainText('other property');
  await expect(page.locator('#handover-history')).not.toContainText('77,777');
  await expect(page.locator('#tbl-handovers tbody tr')).toContainText('Short ₱200.00');
  await expect(page.locator('#tbl-handover-months tbody tr')).toContainText('₱1,800.00');
  await expect(page.locator('#tbl-handover-months tbody tr')).not.toContainText('12,345');
  await expect(page.locator('#handover-history')).toContainText('Imported report 2026-12-07: ₱12,345.00 reported received');
});

test('stale device: unrelated settings saves from an old copy can never remove handovers; handover saves never touch settings',async({app,page})=>{
  await boot(app,page);
  const staleSettings=await page.evaluate(()=>JSON.parse(JSON.stringify(db.settings)));   // a tab opened earlier
  await openWeek(page);await page.locator('#ho-cash').fill('2000');await save(page);
  // The old tab now saves a different setting from its outdated copy (whole settings row).
  await page.evaluate(async s=>{await persistUpsert('settings',{...s,name:'Renamed on old phone'});},staleSettings);
  // Another phone changed a setting on the server; the next handover save must not overwrite it.
  await page.evaluate(()=>{window.__TEST__.rows.settings={...window.__TEST__.rows.settings,config:{...window.__TEST__.rows.settings.config,wifi:999}};});
  await page.evaluate(async()=>{await loadDB();await loadHandovers();});
  expect(await mine(page)).toHaveLength(1);
  await expect(page.locator('#tbl-handovers tbody tr')).toHaveCount(1);
  await openWeek(page);
  await expect(page.locator('#ho-pays .ho-line')).toHaveCount(0);            // everything already handed over
  await page.locator('#ho-cash').fill('50');await save(page);
  const s=await page.evaluate(()=>window.__TEST__.rows.settings.config);
  expect(s.wifi).toBe(999);expect(s.name).toBe('Renamed on old phone');
  expect((await app.writeLog()).filter(w=>w.table==='settings').length).toBe(1);   // only the old tab's own save
  expect(await mine(page)).toHaveLength(2);
});

test('two devices: duplicate allocation and racing corrections are refused by the server',async({app,page})=>{
  await boot(app,page);
  await openWeek(page);
  await page.locator('[data-pay="p-gcash"] input[type=checkbox]').uncheck();
  await page.locator('[data-exp="e-rep"] input[type=checkbox]').uncheck();
  await page.locator('#ho-cash').fill('3000');await save(page);
  const first=(await mine(page))[0];
  // Device B (this page) prepares a handover with p-gcash; device A saves p-gcash first.
  await openWeek(page);
  await expect(page.locator('#ho-pays .ho-line')).toHaveCount(1);
  await otherDeviceInsert(page,entry('phone-a',['p-gcash']));
  const n=(await app.writeLog()).length;
  await page.locator('#ho-cash').fill('10');await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('Already in another handover: 1 item(s)');
  await expect(page.locator('#ho-status')).toContainText('Another device saved them first');
  expect((await app.writeLog()).slice(n).filter(w=>w.op!=='insert'||w.table!=='cash_handovers')).toEqual([]);
  expect((await mine(page)).map(r=>r.id).sort()).toEqual([first.id,'phone-a'].sort());
  // The form now shows only open items, and a repeated tap cannot save a different handover.
  await expect(page.locator('[data-pay="p-gcash"]')).toHaveCount(0);
  await expect(page.locator('#ho-save')).toBeDisabled();
  await page.locator('#ho-save').click({force:true});
  expect(await mine(page)).toHaveLength(2);
  await page.locator('#ho-note').fill('recount');await expect(page.locator('#ho-save')).toBeEnabled();
  await page.evaluate(()=>closeModal());
  await expect(page.locator('#tbl-handovers tbody tr')).toHaveCount(2);      // refreshed: phone A's handover shown
  // Racing corrections of the same handover: phone A corrects first, this device's correction is refused.
  await page.locator(`#tbl-handovers tr[data-ho="${first.id}"] button`,{hasText:'Correct'}).click();
  await otherDeviceInsert(page,entry('phone-a-fix',['p-cash1'],{sup:first.id,cash:1}));
  await page.locator('#ho-cash').fill('3100');await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('already corrected');
  await expect(page.locator('#ho-save')).toBeDisabled();
  const all=await mine(page);
  expect(all.find(r=>r.id===first.id)).toEqual(first);                       // corrected version kept byte-for-byte
  expect(all.filter(r=>r.supersedes===first.id).map(r=>r.id)).toEqual(['phone-a-fix']);
});

test('a lost server reply never duplicates: the retry is recognised as already saved',async({app,page})=>{
  await boot(app,page);
  await openWeek(page);await page.locator('#ho-cash').fill('1800');
  await page.evaluate(()=>{window.__TEST__.dropReply='cash_handovers';});
  await page.locator('#ho-save').click();
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);          // confirmed by the re-read
  expect(await mine(page)).toHaveLength(1);
  // Reply lost and the re-read also fails: the retry uses the same id and is recognised, not duplicated.
  await openWeek(page);await page.locator('#ho-cash').fill('5');
  await page.evaluate(()=>{window.__TEST__.dropReply='cash_handovers';window.__TEST__.failNextSelect='cash_handovers';});
  await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('tap Save to check again');
  expect(await mine(page)).toHaveLength(2);
  await page.locator('#ho-save').click();
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  expect(await mine(page)).toHaveLength(2);
  await expect(page.locator('#tbl-handovers tbody tr')).toHaveCount(2);
});

test('a mistaken handover is cancelled by a correction with a reason; the original stays stored',async({app,page})=>{
  await boot(app,page);
  await openWeek(page);await page.locator('#ho-cash').fill('1800');await save(page);
  await page.locator('#tbl-handovers button',{hasText:'Correct'}).click();
  for (const id of ['p-cash1','p-cash2','p-gcash']) await page.locator(`[data-pay="${id}"] input[type=checkbox]`).uncheck();
  for (const id of ['e-sal','e-rep']) await page.locator(`[data-exp="${id}"] input[type=checkbox]`).uncheck();
  await page.locator('#ho-cash').fill('0');
  await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('why this handover is cancelled');
  await page.locator('#ho-note').fill('Entered twice by mistake');await save(page);
  const list=await mine(page);
  expect(list).toHaveLength(2);expect(list[1].entry).toMatchObject({payments:[],expenses:[],cash:0,transfer:0,note:'Entered twice by mistake'});
  await expect(page.locator('#tbl-handovers tbody tr')).toContainText('Cancelled');
  await expect(page.locator('#tbl-handover-months tbody tr')).toHaveCount(0);     // not counted as a handover
  await openWeek(page);await expect(page.locator('#ho-pays .ho-line')).toHaveCount(3);   // items released
});

// After a failed save whose history re-read also failed, the next tap re-checks the server and never
// saves a list the owner has not seen, nor reports an amount the server does not hold.
const phoneA=page=>otherDeviceInsert(page,entry('phone-a',['p-cash1','p-cash2'],{cash:5500}));
test('offline save, then another device saves the same items: the retry tap stops and shows the open list',async({app,page})=>{
  await boot(app,page);await openWeek(page);await page.locator('#ho-cash').fill('5500');
  await app.failTables(['cash_handovers'],'network');
  await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('tap Save to check again');
  await app.clearFailures();await phoneA(page);
  await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('the list was refreshed with the latest handovers');
  await expect(page.locator('[data-pay="p-cash1"]')).toHaveCount(0);
  await expect(page.locator('#ho-save')).toBeDisabled();
  expect((await mine(page)).map(r=>r.id)).toEqual(['phone-a']);
});
test('refusal whose re-read fails: no unfiltered list is saved',async({app,page})=>{
  await boot(app,page);await openWeek(page);await page.locator('#ho-cash').fill('5500');
  await phoneA(page);
  await page.evaluate(()=>{window.__TEST__.failNextSelect='cash_handovers';});
  await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('Could not load the latest handovers');
  await page.locator('#ho-note').fill('x');await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('the list was refreshed with the latest handovers');
  await expect(page.locator('#ho-save')).toBeDisabled();
  expect((await mine(page)).map(r=>r.id)).toEqual(['phone-a']);
});
test('changing the period while history cannot be read shows no list, then re-checks before saving',async({app,page})=>{
  await boot(app,page);
  await openWeek(page);await page.locator('[data-pay="p-gcash"] input[type=checkbox]').uncheck();await page.locator('#ho-cash').fill('700');await save(page);
  await openWeek(page);await page.locator('#ho-cash').fill('3000');
  await app.failTables(['cash_handovers'],'network');
  await page.locator('#ho-save').click();                                   // offline: save and re-read fail
  await expect(page.locator('#ho-status')).toContainText('tap Save to check again');
  await app.clearFailures();
  await page.locator('#ho-from').fill('2026-12-01');
  await expect(page.locator('#ho-lines')).toContainText('Could not load the latest handovers');
  await expect(page.locator('#ho-pays')).toHaveCount(0);
  await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('the list was refreshed');
  await expect(page.locator('[data-pay="p-cash1"]')).toHaveCount(0);       // already in the first handover
  await expect(page.locator('[data-pay="p-gcash"]')).toHaveCount(1);
  expect(await mine(page)).toHaveLength(1);
});

test('history unreadable and nothing left open: the re-check never saves a list the owner has not seen',async({app,page})=>{
  await boot(app,page);
  await openWeek(page);await page.locator('#ho-cash').fill('8500');
  await app.failTables(['cash_handovers'],'network');
  await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('tap Save to check again');
  await otherDeviceInsert(page,entry('phone-a',['p-cash1','p-cash2','p-gcash'],{exps:['e-sal','e-rep'],cash:8500}));
  await page.locator('#ho-from').fill('2026-12-04');                          // list hidden while unreadable
  await expect(page.locator('#ho-summary')).toContainText('Totals appear when the latest handovers are loaded');
  await app.clearFailures();
  await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('the list was refreshed');
  await expect(page.locator('#ho-pays .ho-line')).toHaveCount(0);
  await expect(page.locator('#ho-save')).toBeDisabled();
  expect((await mine(page)).map(r=>r.id)).toEqual(['phone-a']);
});

test('lost reply, then the amount is edited: never reported saved with an amount the server does not hold',async({app,page})=>{
  await boot(app,page);await openWeek(page);await page.locator('#ho-cash').fill('5500');
  await page.evaluate(()=>{window.__TEST__.dropReply='cash_handovers';window.__TEST__.failNextSelect='cash_handovers';});
  await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('tap Save to check again');
  await page.locator('#ho-cash').fill('5000');await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('differs from what the form shows now');
  await expect(page.locator('#overlay')).toHaveClass(/open/);
  await expect(page.locator('#ho-save')).toBeDisabled();
  const rowsNow=await mine(page);expect(rowsNow).toHaveLength(1);expect(rowsNow[0].entry.cash).toBe(5500);
  await expect(page.locator('#tbl-handovers tbody tr')).toHaveCount(1);
});

test('overlapping history reads: an older reply never replaces newer history',async({app,page})=>{
  await boot(app,page);
  await otherDeviceInsert(page,entry('phone-a',['p-gcash']));
  await page.evaluate(async()=>{
    const orig=_sb.from.bind(_sb);let n=0;
    _sb.from=t=>{const q=orig(t);if(t!=='cash_handovers')return q;const k=++n,run=q._run.bind(q);
      q._run=()=>k===1?new Promise(r=>setTimeout(()=>r({data:[],error:null}),300)):run();return q;};
    try{await Promise.all([loadHandovers(),loadHandovers()]);}finally{_sb.from=orig;}
  });
  await expect(page.locator('#tbl-handovers tbody tr')).toHaveCount(1);
});

test('correction appends a version, keeps the original, releases only removed items',async({app,page})=>{
  await boot(app,page);
  await openWeek(page);await page.locator('#ho-cash').fill('1000');await save(page);
  const first=(await mine(page))[0];
  await page.locator('#tbl-handovers button',{hasText:'Correct'}).click();
  await expect(page.locator('#ho-cash')).toHaveValue('1000');
  await expect(page.locator('#ho-pays .ho-line')).toHaveCount(3);
  await page.locator('[data-exp="e-rep"] input[type=checkbox]').uncheck();
  await page.locator('#ho-cash').fill('2500');await save(page);
  const list=await mine(page);
  expect(list).toHaveLength(2);
  expect(list[0]).toEqual(first);
  expect(list[1]).toMatchObject({supersedes:first.id});expect(list[1].entry.cash).toBe(2500);
  expect(list[1].entry.expenses.map(e=>e.id)).toEqual(['e-sal']);
  await expect(page.locator('#tbl-handovers tbody tr')).toHaveCount(1);
  await expect(page.locator('#tbl-handovers')).toContainText('Corrected · 1 earlier version');
  await openWeek(page);
  await expect(page.locator('#ho-exps .ho-line')).toHaveCount(1);await expect(page.locator('[data-exp="e-rep"]')).toHaveCount(1);
  await expect(page.locator('#ho-pays .ho-line')).toHaveCount(0);
});

test('history amounts are preserved when payments and expenses are later edited or deleted',async({app,page})=>{
  await boot(app,page);
  await openWeek(page);await page.locator('#ho-cash').fill('1800');await save(page);
  const row=page.locator('#tbl-handovers tbody tr');
  const cells=async()=>row.locator('td').allTextContents();
  const before=await cells();
  // Edit a payment, edit an expense, delete another payment through the app's own paths.
  await page.evaluate(()=>{const p=db.payments.find(x=>x.id==='p-cash1');Object.assign(p,{amount:3999});persistUpsert('payments',p);
    addExpense({...db.expenses.find(e=>e.id==='e-sal'),amount:2500},'e-sal');deletePayment('p-cash2');renderHandovers();});
  await expect(row).toContainText('changed after this handover');
  const after=await cells();
  expect(after.slice(0,8)).toEqual(before.slice(0,8));                        // date..difference unchanged
  const stored=(await mine(page))[0].entry;
  expect(stored.payments.map(l=>l.amount)).toEqual([4000,1500,3000]);
  expect(stored.expenses.map(l=>l.amount)).toEqual([2000,500]);
  await page.evaluate(async()=>{await loadDB();await loadHandovers();});
  expect((await cells()).slice(0,8)).toEqual(before.slice(0,8));
  await expect(page.locator('#tbl-handover-months tbody tr')).toContainText('₱1,800.00');
});

test('a failed read shows an error (never an empty history) and blocks new handovers until retried',async({app,page})=>{
  await app.failTablesOnBoot(['cash_handovers'],'network');
  await boot(app,page);
  await expect(page.locator('#handover-history')).toContainText('Could not load handovers');
  await expect(page.locator('#handover-history')).not.toContainText('No handovers recorded yet');
  await page.locator('#handover-card button',{hasText:'New handover'}).click();
  await expect(page.locator('#ho-form')).toHaveCount(0);
  await app.clearFailures();
  await page.locator('#handover-history button',{hasText:'Retry'}).click();
  await expect(page.locator('#handover-history')).toContainText('No handovers recorded yet');
  // A failed save (offline) saves nothing and reports it.
  await openWeek(page);await page.locator('#ho-cash').fill('5');
  await app.failTables(['cash_handovers'],'network');
  await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('Not saved');
  expect(await mine(page)).toEqual([]);expect(await app.outbox()).toEqual([]);
});

test('period narrowing, correction defaults and malformed stored rows',async({app,page})=>{
  const r=rows();
  const bad={id:'bad-time',user_id:USER_ID,supersedes:null,created_at:'x',entry:{id:'bad-time',version:1,createdAt:1e20,supersedes:null,date:'2026-12-01',from:'2026-11-25',to:'2026-12-01',payments:[],expenses:[],prior:0,cash:5,transfer:0,note:''}};
  const v2={id:'v2-entry',user_id:USER_ID,supersedes:null,created_at:'x',entry:{version:2,payments:[],expenses:[]}};
  r.cash_handovers.push(bad,v2);
  r.settings.config.reportedCashHandovers={'2026-12-07':{totalReportedCashReceived:'n/a'}};
  await boot(app,page,r);
  await expect(page.locator('#handover-history')).toContainText('No handovers recorded yet');
  await expect(page.locator('#handover-history')).toContainText('see original record');
  await expect(page.locator('#handover-history')).not.toContainText('NaN');
  await openWeek(page);
  await page.locator('#ho-from').fill('2026-10-01');await expect(page.locator('[data-pay="p-old"]')).toHaveCount(1);
  await page.locator('#ho-from').fill('2026-12-05');await expect(page.locator('[data-pay="p-old"]')).toHaveCount(0);
  await page.locator('[data-pay="p-gcash"] input[type=checkbox]').uncheck();
  await page.locator('#ho-cash').fill('3000');
  await expect(page.locator('#ho-summary')).toContainText('Expected handover₱3,000.00');await expect(page.locator('#ho-summary')).toContainText('DifferenceBalanced');
  await save(page);
  await page.locator('#tbl-handovers button',{hasText:'Correct'}).click();
  await expect(page.locator('[data-pay="p-gcash"] input[type=checkbox]')).not.toBeChecked();
  await expect(page.locator('[data-pay="p-cash1"] input[type=checkbox]')).toBeChecked();
  const stored=await mine(page);
  expect(stored.find(x=>x.id==='bad-time')).toEqual(bad);expect(stored.find(x=>x.id==='v2-entry')).toEqual(v2);
});

for (const width of [320,360,375,390,412,430]) {
  test(`phone layout at ${width}px: history and monthly totals are cards, no sideways scrolling`,async({app,page})=>{
    await page.setViewportSize({width,height:800});
    await boot(app,page);
    await openWeek(page);
    expect(await page.evaluate(()=>{const m=document.getElementById('modal-box')||document.querySelector('#overlay .modal');return m.scrollWidth-m.clientWidth;})).toBeLessThanOrEqual(0);
    await page.locator('#ho-note').fill('A long note about the broken faucet in room five and the missing receipt for the paint');
    await page.locator('#ho-cash').fill('1800');await save(page);
    const r=await page.evaluate(()=>({page:document.documentElement.scrollWidth-document.documentElement.clientWidth,
      wraps:[...document.querySelectorAll('#handover-history .tbl-wrap')].map(w=>w.scrollWidth-w.clientWidth),
      display:getComputedStyle(document.querySelector('#tbl-handovers tbody tr')).display,
      labels:[...document.querySelectorAll('#tbl-handovers tbody td')].slice(0,8).map(td=>td.dataset.label)}));
    expect(r.page).toBeLessThanOrEqual(0);
    expect(Math.max(...r.wraps)).toBeLessThanOrEqual(0);
    expect(r.display).toBe('block');
    expect(r.labels).toEqual(['Date','Period','Collected by caretaker','Paid to you directly','Expenses & deductions','Expected','Received','Difference']);
  });
}
