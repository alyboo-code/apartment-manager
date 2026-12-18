const { test, expect, seedRows } = require('./support/fixtures');
test.use({ serviceWorkers: 'block' });
async function project(app, page, input) {
  await app.authenticate(); await app.goto();
  return page.evaluate(x => deriveCashLedger(x.source, x.handovers || [], x.facts || [], x.month || '2027-01'), input);
}
const source = () => ({ bills:[{id:'b',period:'2026-12'}], payments:[], expenses:[], mortgages:[] });
test('cash follows actual dates and does not mutate bill-period references', async ({app,page}) => {
  const s=source(); s.payments=[{id:'p',billId:'b',date:'2027-01-05',amount:100.01}];
  const r=await project(app,page,{source:s,facts:[{id:'o',kind:'opening',date:'2027-01-01',amount:0}]});
  expect(r.verified).toBe(true); expect(r.remaining).toBe(10001); expect(r.rows[0].period).toBe('2026-12');
});
test('missing date never becomes creation date or bill period and prevents closing', async ({app,page}) => {
  const s=source(); s.payments=[{id:'p',billId:'b',createdAt:1,amount:12}];
  const r=await project(app,page,{source:s,facts:[{id:'o',kind:'opening',date:'2027-01-01',amount:0}]});
  expect(r.rows).toHaveLength(0); expect(r.undated).toHaveLength(1); expect(r.remaining).toBeNull();
});
test('personal expenses and partial reimbursement reduce cash only on repayment', async ({app,page}) => {
  const s=source(); s.expenses=[{id:'e',date:'2027-01-03',amount:75,description:'Repair'}];
  const facts=[{id:'o',kind:'opening',date:'2026-12-01',amount:200},{id:'a',kind:'annotation',sourceType:'expense',sourceId:'e',payer:'personal'},
    {id:'r',kind:'reimbursement',sourceId:'e',date:'2027-01-04',amount:25},{id:'m',kind:'remittance',date:'2027-01-05',amount:50}];
  const r=await project(app,page,{source:s,facts});
  expect(r.remaining).toBe(12500); expect(r.rows[0].owed).toBe(5000); expect(r.rows[0].reimbursementStatus).toBe('partial');
  expect(r.apartmentOutflows).toBe(7500);
});
test('unknown opening or payer and excessive reimbursements prevent closing', async ({app,page}) => {
  const s=source(); s.expenses=[{id:'e',date:'2027-01-03',amount:10}];
  const r=await project(app,page,{source:s,facts:[{id:'r',kind:'reimbursement',sourceId:'e',date:'2027-01-04',amount:11}]});
  expect(r.remaining).toBeNull(); expect(r.warnings.join(' ')).toContain('Funding unknown'); expect(r.warnings.join(' ')).toContain('Invalid reimbursement');
});
test('midmonth opening excludes earlier flows, future and deposit application do not inflate cash', async ({app,page}) => {
  const s=source(); s.payments=[{id:'early',date:'2027-01-02',amount:10},{id:'later',date:'2027-01-16',amount:20},
    {id:'future',date:'2027-02-01',amount:999},{id:'deposit',date:'2027-01-17',amount:100,mode:'Deposit Applied'}];
  const r=await project(app,page,{source:s,facts:[{id:'o',kind:'opening',date:'2027-01-15',amount:50}]});
  expect(r.remaining).toBe(7000); expect(r.rows).toHaveLength(3); expect(r.collections).toBe(3000);
});
function handover(extra={}) { return {id:'h',supersedes:null,payments:[{id:'p',amount:10,by:'caretaker',kind:'rent'}],expenses:[],collections:[],deductions:[],prior:0,cash:10,transfer:0,from:'2026-12-01',to:'2026-12-07',...extra}; }
test('linked canonical source counted once; discrepancy and reported extras remain separate', async ({app,page}) => {
  const s=source(); s.payments=[{id:'p',date:'2027-01-02',amount:10}];
  const h=handover({cash:8,collections:[{kind:'electricity',room:'',cycle:'',amount:30}],deductions:[{label:'Salary',amount:5}]});
  const r=await project(app,page,{source:s,handovers:[h],facts:[{id:'o',kind:'opening',date:'2026-12-01',amount:0}]});
  expect(r.collections).toBe(1000); expect(r.rows).toHaveLength(1); expect(r.reported).toHaveLength(2); expect(r.reported[0].allocation).toBe('unallocated'); expect(r.remaining).toBeNull();
});
test('cancelled/superseded extras excluded but independent canonical sources retained', async ({app,page}) => {
  const s=source(); s.payments=[{id:'p',date:'2027-01-02',amount:10}];
  const old=handover({collections:[{kind:'rent',amount:25,room:'',cycle:''}]});
  const cancel=handover({id:'cancel',supersedes:'h',payments:[],cash:0});
  const r=await project(app,page,{source:s,handovers:[old,cancel],facts:[{id:'o',kind:'opening',date:'2027-01-01',amount:0}]});
  expect(r.reported).toHaveLength(0); expect(r.remaining).toBe(1000);
});
test('snapshot mismatch and missing links never substitute canonical amounts', async ({app,page}) => {
  const s=source(); s.payments=[{id:'p',date:'2027-01-02',amount:11}];
  const r=await project(app,page,{source:s,handovers:[handover({expenses:[{id:'gone',amount:5,category:'Repairs'}]})]});
  expect(r.collections).toBe(1100); expect(r.reported[0].amount).toBe(500); expect(r.warnings.join(' ')).toContain('Snapshot mismatch'); expect(r.warnings.join(' ')).toContain('Missing linked');
});


async function openCash(app,page,change=()=>{}) {
 const r=seedRows();r.payments=[{id:'jan',user_id:'user-1',billId:'bill-1',date:'2027-01-05',amount:100.01,mode:'Cash',notes:''}];r.expenses=[];r.mortgages=[];r.cash_handovers=[];r.cash_ledger_events=[];change(r);
 await app.seed(r);await app.authenticate();await app.goto();await expect(page.locator('#app-root')).toBeVisible();
 await page.evaluate(()=>showTab('reports',navBtn('reports')));await page.selectOption('#rep-y','2027');await page.selectOption('#rep-m','0');
 await page.getByRole('button',{name:'Cash Ledger',exact:true}).click();await expect(page.locator('#rep-content')).toContainText('Opening at');await expect(page.locator('#rep-mode-btn')).toBeHidden();return r;
}
async function saveFact(page,kind,date,amount) {
 await page.evaluate(k=>openCashFact(k),kind);await page.locator('#cash-date').fill(date);await page.locator('#cash-amount').fill(String(amount));await page.locator('#cash-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);
 await expect.poll(()=>page.evaluate(()=>cashState.status)).toBe('ready');
}
test('Cash view keeps Billing and records only missing cash facts with corrected history and reload',async({app,page})=>{
 const original=await openCash(app,page);await saveFact(page,'opening','2027-01-01',0);await saveFact(page,'remittance','2027-01-06',30);
 expect(await page.evaluate(()=>cashProjection().remaining)).toBe(7001);
 let saved=await page.evaluate(()=>window.__TEST__.rows.cash_ledger_events);expect(saved).toHaveLength(2);expect((await app.db()).payments).toEqual(original.payments);
 await page.evaluate(id=>openCashCorrection(id),saved[1].id);await page.locator('#cash-amount').fill('40');await page.locator('#cash-note').fill('Correct received amount');await page.locator('#cash-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);
 await expect.poll(()=>page.evaluate(()=>cashProjection().remaining)).toBe(6001);expect(await page.evaluate(()=>cashFacts().length)).toBe(3);
 await page.evaluate(async()=>{cashState.status='idle';await loadCashFacts();});expect(await page.evaluate(()=>cashProjection().remaining)).toBe(6001);
 expect((await app.writeLog()).every(w=>w.table==='cash_ledger_events')).toBe(true);
 await page.getByRole('button',{name:'Billing report',exact:true}).click();await expect(page.locator('#rep-content')).toContainText('Total Billed');await expect(page.locator('#rep-mode-btn')).toBeVisible();
});
test('Cash payer review and partial reimbursement preserve expense and Messenger itemization',async({app,page})=>{
 const original=await openCash(app,page,r=>r.expenses=[{id:'repair',user_id:'user-1',date:'2027-01-07',amount:75,description:'Repair',category:'Repairs'}]);
 await saveFact(page,'opening','2027-01-01',0);
 await page.evaluate(()=>openCashFact('annotation','expense','repair'));await page.selectOption('#cash-payer','personal');await page.locator('#cash-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);
 await page.evaluate(()=>openCashFact('reimbursement','expense','repair'));await page.locator('#cash-date').fill('2027-01-08');await page.locator('#cash-amount').fill('25');await page.locator('#cash-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);
 await expect.poll(()=>page.evaluate(()=>cashProjection().remaining)).toBe(7501);
 const text=await page.evaluate(()=>cashMonthText(cashProjection()));expect(text).toContain('Repair');expect(text).toContain('personal funds');expect(text).toContain('₱50.00');expect(text).toContain('Repaid personal expense');expect(text).toContain('Jan 7 · Repairs – Repair: ₱75.00 (personal funds, still to repay ₱50.00)');expect(text).not.toContain('repair');expect(text).toContain('₱75.01');
 await page.evaluate(()=>{window.copiedCash='';copyText=(t)=>window.copiedCash=t;});await page.getByRole('button',{name:'Copy month for Messenger'}).click();expect(await page.evaluate(()=>window.copiedCash)).toBe(text);
 expect((await app.db()).expenses).toEqual(original.expenses);
});
test('cash read/save errors are visible and retry never claims offline success',async({app,page})=>{
 await openCash(app,page);await app.failTables(['cash_ledger_events'],'reject');await page.getByRole('button',{name:'Refresh',exact:true}).click();await expect(page.locator('#rep-content')).toContainText('Could not load cash records');await expect(page.locator('#rep-content')).not.toContainText('₱0.00');
 await app.clearFailures();await page.getByRole('button',{name:'Retry cash records'}).click();await expect(page.locator('#rep-content')).toContainText('Opening at');
 await page.evaluate(()=>openCashFact('opening'));await page.locator('#cash-date').fill('2027-01-01');await page.locator('#cash-amount').fill('0');await app.failTables(['cash_ledger_events'],'network');await page.locator('#cash-save').click();await expect(page.locator('#cash-save-status')).toContainText('Not saved or not confirmed');await expect(page.locator('#cash-save')).toBeEnabled();
 await app.clearFailures();await page.locator('#cash-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);expect(await page.evaluate(()=>window.__TEST__.rows.cash_ledger_events.length)).toBe(1);
});
test('reported lines need actual-date review or explicit source links, never guessed duplicate matches',async({app,page})=>{
 const s=source();s.payments=[{id:'p',date:'2027-01-02',amount:10}];
 const h=handover({cash:35,collections:[{kind:'electricity',amount:30,room:'',cycle:''}],deductions:[{label:'Salary',amount:5}]});
 const facts=[{id:'o',kind:'opening',date:'2027-01-01',amount:0},{id:'c',kind:'annotation',sourceType:'reported',sourceId:'h:collection:0',dateStatus:'confirmed',date:'2027-01-03'},{id:'d',kind:'annotation',sourceType:'reported',sourceId:'h:deduction:0',dateStatus:'confirmed',date:'2027-01-03',payer:'apartment'}];
 const r=await project(app,page,{source:s,handovers:[h],facts});expect(r.reported).toHaveLength(0);expect(r.remaining).toBe(3500);expect(r.collections).toBe(4000);expect(r.apartmentOutflows).toBe(500);
 const linked=await page.evaluate(x=>deriveCashLedger(x.s,[x.h],[{kind:'annotation',sourceType:'reported',sourceId:'h:collection:0',linkType:'payment',linkId:'p'}],'2027-01'),{s,h});expect(linked.rows).toHaveLength(1);expect(linked.warnings.join(' ')).toContain('Reported link amount differs');
});
test('historical imported collection date is flagged and future reimbursements do not alter earlier owed amounts',async({app,page})=>{
 const s=source();s.payments=[{id:'p',date:'2027-01-02',amount:10}];s.expenses=[{id:'e',date:'2027-01-01',amount:20}];
 const r=await project(app,page,{source:s,handovers:[handover({source:'imported'})],facts:[{kind:'annotation',sourceType:'expense',sourceId:'e',payer:'personal'},{kind:'reimbursement',sourceId:'e',date:'2027-02-01',amount:20}]});
 expect(r.warnings.join(' ')).toContain('Historical collection date');expect(r.rows.find(x=>x.sourceId==='e').owed).toBe(2000);
});
test('Cash controls and ledger reflow at supported widths and enlarged text',async({app,page},info)=>{
 await openCash(app,page);await saveFact(page,'opening','2027-01-01',0);
 for(const width of [320,360,390,768,1366,1600]){await page.setViewportSize({width,height:900});await page.screenshot({path:info.outputPath('cash-'+width+'.png'),fullPage:true});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);}
 await page.setViewportSize({width:390,height:900});await page.evaluate(()=>openCashFact('remittance'));await page.evaluate(()=>document.documentElement.style.fontSize='200%');
 expect(await page.locator('.cash-form').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);await page.screenshot({path:info.outputPath('cash-form-200.png')});await page.locator('#cash-save').scrollIntoViewIfNeeded();await expect(page.locator('#cash-save')).toBeVisible();await page.screenshot({path:info.outputPath('cash-form-bottom-200.png')});
 await page.evaluate(()=>{document.documentElement.style.fontSize='100%';closeModal();});await page.locator('details').last().locator('summary').click();for(const name of ['Correct','Cancel fact'])expect(await page.getByRole('button',{name,exact:true}).first().evaluate(e=>e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
 await page.evaluate(()=>openCashFact('annotation','payment','jan'));await page.evaluate(()=>document.documentElement.style.fontSize='200%');await page.locator('.cash-form h2').scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('cash-annotation-top-200.png')});await page.locator('#cash-separate').scrollIntoViewIfNeeded();expect(await page.locator('.cash-separate').evaluate(e=>e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);await page.screenshot({path:info.outputPath('cash-annotation-bottom-200.png')});
});


test('reported discrepancy, unallocated electricity and salary are visible without fabricated transactions',async({app,page})=>{
 const s=source();s.payments=[{id:'p',date:'2027-01-02',amount:104}];
 const h=handover({payments:[{id:'p',amount:100,by:'caretaker',kind:'rent'}],collections:[{kind:'electricity',room:'',cycle:'',amount:7548}],deductions:[{label:'Caretaker salary',amount:2000}],cash:5870});
 const r=await project(app,page,{source:s,handovers:[h],facts:[{kind:'opening',date:'2027-01-01',amount:0}]});
 expect(r.collections).toBe(10400);expect(r.reported.map(x=>x.amount)).toEqual([754800,200000]);expect(r.warnings.join(' ')).toContain('difference 222.00');expect(r.warnings.join(' ')).toContain('Snapshot mismatch');expect(r.remaining).toBeNull();expect(s.expenses).toEqual([]);
});
test('cancelled manual remittance retains history and removes active outflow',async({app,page})=>{
 await openCash(app,page);await saveFact(page,'opening','2027-01-01',0);await saveFact(page,'remittance','2027-01-03',30);
 const id=await page.evaluate(()=>cashCurrentFacts().find(x=>x.kind==='remittance').id);await page.evaluate(id=>cancelCashFact(id),id);await page.locator('#cash-note').fill('Not actually given');await page.locator('#cash-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);
 await expect.poll(()=>page.evaluate(()=>cashProjection().remaining)).toBe(10001);expect(await page.evaluate(()=>cashFacts().length)).toBe(3);
});
test('cash account change while saving cannot write or close another account editor',async({app,page})=>{
 await openCash(app,page);
 await page.evaluate(()=>{const q=_sb.from('cash_ledger_events'),proto=Object.getPrototypeOf(q),original=proto.then;window.releaseCash=null;proto.then=function(ok,bad){if(this._table==='cash_ledger_events'&&this._op==='select'&&this._filters.some(f=>f.col==='id'))return new Promise(resolve=>window.releaseCash=resolve).then(()=>original.call(this,ok,bad));return original.call(this,ok,bad);};});
 await page.evaluate(()=>openCashFact('opening'));await page.locator('#cash-date').fill('2027-01-01');await page.locator('#cash-amount').fill('0');await page.locator('#cash-save').click();await expect.poll(()=>page.evaluate(()=>!!window.releaseCash)).toBe(true);
 await page.evaluate(()=>{_session={user:{id:'user-2'}};renderReports();});await expect.poll(()=>page.evaluate(()=>cashState.owner==='user-2'&&cashState.status==='ready')).toBe(true);
 await page.evaluate(()=>openCashFact('remittance'));await page.locator('#cash-note').fill('Other account unsaved');await page.evaluate(()=>window.releaseCash());await page.waitForTimeout(50);
 expect(await page.evaluate(()=>window.__TEST__.rows.cash_ledger_events.length)).toBe(0);await expect(page.locator('#cash-note')).toHaveValue('Other account unsaved');await expect(page.locator('#cash-save')).toBeEnabled();
});


test('unknown insert response retries the same ID without double remittance',async({app,page})=>{
 await openCash(app,page);await saveFact(page,'opening','2027-01-01',0);
 await page.evaluate(()=>{const proto=Object.getPrototypeOf(_sb.from('cash_ledger_events')),original=proto.then;let once=true;proto.then=function(ok,bad){if(once&&this._table==='cash_ledger_events'&&this._op==='insert'){once=false;return original.call(this,res=>{if(res.error)return ok(res);return bad?bad(new TypeError('Failed to fetch')):Promise.reject(new TypeError('Failed to fetch'));},bad);}return original.call(this,ok,bad);};});
 await page.evaluate(()=>openCashFact('remittance'));await page.locator('#cash-date').fill('2027-01-06');await page.locator('#cash-amount').fill('30');await page.locator('#cash-save').click();await expect(page.locator('#cash-save-status')).toContainText('Not saved or not confirmed');
 expect(await page.evaluate(()=>window.__TEST__.rows.cash_ledger_events.length)).toBe(2);
 await page.evaluate(()=>{const r=window.__TEST__.rows.cash_ledger_events[1];r.entry=Object.fromEntries(Object.entries(r.entry).reverse());});
 await page.locator('#cash-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);expect(await page.evaluate(()=>window.__TEST__.rows.cash_ledger_events.length)).toBe(2);expect(await page.evaluate(()=>cashProjection().remaining)).toBe(7001);
});


test('paged event history includes a correction beyond the API ceiling and partial sources fail closed',async({app,page})=>{
 await openCash(app,page);
 await page.evaluate(()=>{window.__TEST__.readCap=1000;window.__TEST__.rows.cash_ledger_events=[{id:'a',user_id:'user-1',supersedes:null,entry:{version:1,kind:'opening',date:'2027-01-01',amount:100}},...Array.from({length:1000},(_,i)=>({id:'f'+String(i).padStart(4,'0'),user_id:'user-1',supersedes:null,entry:{version:1,kind:'remittance',date:'2028-01-01',amount:1}})),{id:'z',user_id:'user-1',supersedes:'a',entry:{version:1,kind:'opening',date:'2027-01-01',amount:200,note:'Correction'}}];refreshCashReport();});
 await expect.poll(()=>page.evaluate(()=>cashState.status)).toBe('ready');expect(await page.evaluate(()=>cashFacts().length)).toBe(1002);expect(await page.evaluate(()=>cashProjection().remaining)).toBe(30001);
 await page.evaluate(()=>{window.__TEST__.rows.payments.push({...window.__TEST__.rows.payments[0],id:'missing-from-loaded-db'});refreshCashReport();});
 await expect(page.locator('#rep-content')).toContainText('Source records are incomplete');await expect(page.getByRole('button',{name:'Copy month for Messenger'})).toHaveCount(0);
});

test('later page failure discards all cash history instead of certifying the first page',async({app,page})=>{
 await openCash(app,page);
 await page.evaluate(()=>{window.__TEST__.rows.cash_ledger_events=Array.from({length:501},(_,i)=>({id:String(i).padStart(4,'0'),user_id:'user-1',entry:{version:1,kind:'remittance',date:'2027-01-01',amount:1}}));const proto=Object.getPrototypeOf(_sb.from('cash_ledger_events')),original=proto.then;proto.then=function(ok,bad){if(this._table==='cash_ledger_events'&&this._range&&this._range[0]>0)return Promise.resolve({error:{message:'Second page failed'}}).then(ok,bad);return original.call(this,ok,bad);};refreshCashReport();});
 await expect(page.locator('#rep-content')).toContainText('Could not load cash records');expect(await page.evaluate(()=>cashState.rows.length)).toBe(0);
 expect(await page.getByRole('button',{name:'Retry cash records'}).evaluate(e=>e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
});

test('date edits invalidate source confirmation and duplicate candidates require exact separate confirmation',async({app,page})=>{
 await openCash(app,page);await saveFact(page,'opening','2027-01-01',0);
 await page.evaluate(()=>openCashFact('annotation','payment','jan'));await page.selectOption('#cash-date-status','confirmed');await page.locator('#cash-date').fill('2027-01-05');await page.locator('#cash-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);
 await page.evaluate(()=>db.payments[0].date='2027-02-05');expect(await page.evaluate(()=>cashProjection().warnings.join(' '))).toContain('Annotated source changed');expect(await page.evaluate(()=>cashProjection().remaining)).toBeNull();
 await page.evaluate(()=>{db.payments[0].date='2027-01-05';db.payments.push({...db.payments[0],id:'other'});window.__TEST__.rows.payments.push({...window.__TEST__.rows.payments[0],id:'other'});refreshCashReport();});await expect.poll(()=>page.evaluate(()=>cashState.status)).toBe('ready');expect(await page.evaluate(()=>cashProjection().warnings.join(' '))).toContain('Possible duplicate payment');
 await page.evaluate(()=>openCashFact('annotation','payment','jan'));await page.locator('#cash-separate').check();await page.locator('#cash-note').fill('Verified separate receipt');await page.locator('#cash-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);await expect.poll(()=>page.evaluate(()=>cashProjection().verified)).toBe(true);
 await page.evaluate(()=>db.payments.push({...db.payments[0],id:'third'}));expect(await page.evaluate(()=>cashProjection().warnings.join(' '))).toContain('Possible duplicate payment');
});

test('reported confirmed date alone cannot certify a matching canonical collection twice',async({app,page})=>{
 const s=source();s.payments=[{id:'p',date:'2027-01-02',amount:30}];const h=handover({payments:[],collections:[{kind:'electricity',amount:30,room:'',cycle:''}],cash:30});
 const facts=[{kind:'opening',date:'2027-01-01',amount:0},{kind:'annotation',sourceType:'reported',sourceId:'h:collection:0',dateStatus:'confirmed',date:'2027-01-02'}];const r=await project(app,page,{source:s,handovers:[h],facts});expect(r.warnings.join(' ')).toContain('Possible reported/canonical overlap');expect(r.remaining).toBeNull();
});


test('source count failure is visible and stale paged reads cannot restore the previous account',async({app,page})=>{
 await openCash(app,page);
 await page.evaluate(()=>{const proto=Object.getPrototypeOf(_sb.from('cash_ledger_events')),original=proto.then;proto.then=function(ok,bad){if(this._table==='payments'&&this._selectOptions&&this._selectOptions.head)return Promise.resolve({error:{message:'Count failed'}}).then(ok,bad);return original.call(this,ok,bad);};refreshCashReport();});await expect(page.locator('#rep-content')).toContainText('Could not load cash records');
 await page.reload();await expect(page.locator('#app-root')).toBeVisible();await page.evaluate(()=>{showTab('reports',navBtn('reports'));setCashReport(true);});await expect.poll(()=>page.evaluate(()=>cashState.status)).toBe('ready');
 await page.evaluate(()=>{window.__TEST__.rows.cash_ledger_events=Array.from({length:501},(_,i)=>({id:String(i).padStart(4,'0'),user_id:'user-1',entry:{version:1,kind:'remittance',date:'2027-01-01',amount:1}}));const proto=Object.getPrototypeOf(_sb.from('cash_ledger_events')),original=proto.then;window.releaseCashPage=null;proto.then=function(ok,bad){if(this._table==='cash_ledger_events'&&this._range&&this._range[0]>0)return new Promise(resolve=>window.releaseCashPage=resolve).then(()=>original.call(this,ok,bad));return original.call(this,ok,bad);};refreshCashReport();});await expect.poll(()=>page.evaluate(()=>!!window.releaseCashPage)).toBe(true);
 await page.evaluate(()=>{_session={user:{id:'user-2'}};renderReports();});await expect.poll(()=>page.evaluate(()=>cashState.owner==='user-2'&&cashState.status==='ready')).toBe(true);await page.evaluate(()=>window.releaseCashPage());await page.waitForTimeout(50);expect(await page.evaluate(()=>cashState.owner)).toBe('user-2');expect(await page.evaluate(()=>cashState.rows)).toEqual([]);
});


test('cash source selection escapes record IDs and descriptions instead of rendering stored markup',async({app,page})=>{
 const markup='<img src=x onerror="window.cashMarkupExecuted=true">',id='quoted"'+markup;
 await openCash(app,page,r=>{r.expenses=[{id:'e',user_id:'user-1',date:'2027-01-01',amount:10,category:'Repairs',description:'Repair'}];r.mortgages=[{id,user_id:'user-1',date:markup,amount:10}];});
 await page.evaluate(()=>openCashFact('annotation','expense','e'));await expect(page.locator('.cash-form img')).toHaveCount(0);await expect(page.locator('#cash-link')).toContainText(markup);expect(await page.locator('#cash-link option').last().getAttribute('value')).toBe('mortgage:'+id);expect(await page.evaluate(()=>window.cashMarkupExecuted)).toBeUndefined();
});


test('effective confirmed dates drive duplicate warnings and candidate-specific separate acknowledgement',async({app,page})=>{
 await openCash(app,page,r=>r.payments.push({...r.payments[0],id:'other-date',date:'2027-01-06'}));await saveFact(page,'opening','2027-01-01',0);
 await page.evaluate(()=>openCashFact('annotation','payment','other-date'));await page.selectOption('#cash-date-status','confirmed');await page.locator('#cash-date').fill('2027-01-05');await page.locator('#cash-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);await expect.poll(()=>page.evaluate(()=>cashState.status)).toBe('ready');expect(await page.evaluate(()=>cashProjection().warnings.join(' '))).toContain('Possible duplicate payment');expect(await page.evaluate(()=>cashProjection().remaining)).toBeNull();
 await page.evaluate(()=>openCashFact('annotation','payment','jan'));await page.locator('#cash-separate').check();await page.locator('#cash-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);await expect.poll(()=>page.evaluate(()=>cashProjection().verified)).toBe(true);expect(await page.evaluate(()=>cashProjection().remaining)).toBe(20002);
 const s=source();s.payments=[{id:'p',date:'2027-02-02',amount:10}];const h=handover({payments:[],collections:[{kind:'electricity',amount:10,room:'',cycle:''}],cash:10});
 const result=await page.evaluate(({s,h})=>deriveCashLedger(s,[h],[{kind:'opening',date:'2027-01-01',amount:100},{kind:'annotation',sourceType:'payment',sourceId:'p',dateStatus:'confirmed',date:'2027-01-02',sourceSnapshot:cashCanonical(s.payments[0])},{kind:'annotation',sourceType:'reported',sourceId:'h:collection:0',dateStatus:'confirmed',date:'2027-01-02'}],'2027-01'),{s,h});expect(result.warnings.join(' ')).toContain('Possible reported/canonical overlap');expect(result.remaining).toBeNull();
});
test('Messenger report is concise, grouped by bill month, and never exposes internal IDs',async({app,page})=>{
 const s={bills:[{id:'bill-dec-uuid-1',period:'2026-12',roomNumber:'R01'},{id:'bill-jan-uuid-2',period:'2027-01',roomNumber:'R02'},{id:'bill-feb-uuid-3',period:'2027-02',roomNumber:'R03'}],
  payments:[{id:'pay-uuid-aaa',billId:'bill-dec-uuid-1',date:'2027-01-05',amount:100},{id:'pay-uuid-bbb',billId:'bill-jan-uuid-2',date:'2027-01-06',amount:200},{id:'pay-uuid-ccc',billId:'bill-feb-uuid-3',date:'2027-01-07',amount:300}],
  expenses:[{id:'exp-uuid-ddd',date:'2027-01-08',amount:50,description:'Electricity (Building)'},{id:'exp-uuid-eee',date:'2027-01-09',amount:20,description:''}],mortgages:[]};
 const h={id:'ho-uuid-fff',supersedes:null,date:'2027-01-10',from:'2027-01-01',to:'2027-01-10',source:'imported',payments:[{id:'pay-uuid-aaa',amount:90,by:'caretaker',kind:'rent'}],expenses:[],collections:[{kind:'electricity',room:'',cycle:'',amount:75.48}],deductions:[{label:'Caretaker salary',amount:20}],prior:0,cash:150,transfer:0};
 const facts=[{id:'fact-uuid-ggg',kind:'remittance',date:'2027-01-11',amount:40}];
 await app.authenticate();await app.goto();const text=await page.evaluate(x=>cashMonthText(deriveCashLedger(x.s,[x.h],x.facts,'2027-01'),[x.h]),{s,h,facts});
 for(const id of ['uuid','bill-','pay-','exp-','ho-','fact-','payment:','expense:'])expect(text).not.toContain(id);
 expect(text).toContain("• For this month's bills: ₱200.00");expect(text).toContain("  - Paid Jan 6 · January 2027 bills: ₱200.00 (1 payment · Rooms R02)");
 expect(text).toContain("• For earlier months' bills: ₱100.00");
 expect(text).toContain('• Advance payments (future bills): ₱300.00');expect(text).toContain('  - Paid Jan 7 · February 2027 bills');
 expect(text).toContain('• Jan 8 · Electricity (Building): ₱50.00 (paid from: not confirmed)');expect(text).toContain('• Jan 9 · Expense: ₱20.00');
 expect(text).toContain('• Jan 10 · received ₱150.00');expect(text).toContain('Given to Mom:\n• Jan 11: ₱40.00');
 expect(text).toContain('• Remaining: Not verified yet');expect(text).toContain('Opening balance not set');expect(text).toContain('₱75.48 electricity reported by caretaker, not yet assigned to rooms');
 expect(text).toContain('Paid from apartment or personal funds not confirmed: 2 expenses');expect(text).toContain('1 record changed after a handover was recorded');expect(text).toContain('  - Paid Jan 5 (date from caretaker, not confirmed) · December 2026 bills');expect(text).toContain('Handover Jan 10: ₱4.52 more than expected');expect(text).toContain('₱20.00 Caretaker salary – reported by caretaker, not confirmed');expect(text).toContain('Details: Reports → Cash Ledger → Needs review in the app.');
 const lines=text.split('\n');expect(lines.length).toBeLessThanOrEqual(40);expect(lines.every(l=>l.length<=160)).toBe(true);
});
test('confirmed opening is the reconciliation start: earlier discrepancies are history and the balance verifies',async({app,page})=>{
 const s={bills:[{id:'b',period:'2026-11',roomNumber:'R01'},{id:'b2',period:'2026-12',roomNumber:'R02'}],payments:[{id:'p1',billId:'b',date:'2026-12-07',amount:100,mode:'Cash'},{id:'p2',billId:'b2',date:'2026-12-12',amount:200,mode:'Bank'}],expenses:[{id:'e',date:'2026-12-13',amount:50,description:'Repair'}],mortgages:[]};
 const h={id:'h',supersedes:null,date:'2026-12-07',from:'2026-12-01',to:'2026-12-07',source:'imported',payments:[{id:'p1',amount:100,by:'caretaker',kind:'rent'}],expenses:[],collections:[{kind:'electricity',room:'',cycle:'',amount:30}],deductions:[],prior:5,cash:140,transfer:0};
 const facts=[{id:'o',kind:'opening',date:'2026-12-10',amount:500},{id:'a',kind:'annotation',sourceType:'expense',sourceId:'e',payer:'apartment'},{id:'m',kind:'remittance',date:'2026-12-15',amount:100}];
 await app.authenticate();await app.goto();
 const out=await page.evaluate(x=>{const r=deriveCashLedger(x.s,[x.h],x.facts,'2026-12');return {r,text:cashMonthText(r,[x.h])};},{s,h,facts});const r=out.r;
 // 500 opening + 200 (p2) - 50 (repair) - 100 (given to Mom); p1 and the handover predate the opening and are not counted.
 expect(r.verified).toBe(true);expect(r.remaining).toBe(55000);expect(r.tracked).toBe(55000);expect(r.collections).toBe(30000);expect(r.caretakerHeld).toBe(0);expect(r.reportedUnverified).toBe(0);
 expect(r.issues.filter(i=>i.scope==='current')).toEqual([]);const before=r.issues.filter(i=>i.scope==='before').map(i=>i.text).join('\n');
 expect(before).toContain('Handover 2026-12-07: received ₱15.00 more than expected');expect(before).toContain('Tenant collection · Room R01 · 2026-12-07 · ₱100.00: date copied from the caretaker handover');expect(before).toContain('Reported electricity ₱30.00 (Handover 2026-12-07)');
 expect(r.warnings.length).toBe(r.issues.length);expect(before).not.toMatch(/\bp1\b|\bh:/);
 expect(out.text).toContain('• Remaining: ₱550.00');expect(out.text).toContain('Still to confirm (not verified):\n• Nothing outstanding');expect(out.text).toContain('older items before the opening date are kept in the app');
});
test('unresolved items from the opening onward block verification; tracked and caretaker-held funds are shown once',async({app,page})=>{
 const s={bills:[],payments:[{id:'c1',date:'2026-12-03',amount:100,mode:'Cash'},{id:'c2',date:'2026-12-04',amount:40,mode:'Cash'}],expenses:[{id:'e',date:'2026-12-06',amount:30,description:'Supplies'}],mortgages:[]};
 const h={id:'h2',supersedes:null,date:'2026-12-05',from:'2026-12-01',to:'2026-12-05',payments:[{id:'c2',amount:40,by:'caretaker',kind:'rent'}],expenses:[],collections:[],deductions:[],prior:0,cash:40,transfer:0};
 const opening={id:'o',kind:'opening',date:'2026-12-01',amount:0};
 await app.authenticate();await app.goto();
 const [a,b]=await page.evaluate(x=>[deriveCashLedger(x.s,[x.h],[x.opening],'2026-12'),deriveCashLedger(x.s,[x.h],[x.opening,{id:'f',kind:'annotation',sourceType:'expense',sourceId:'e',payer:'apartment'}],'2026-12')],{s,h,opening});
 // Unknown funding: 0 + 100 + 40 tracked, expense excluded and counted; handover cash is a transfer, never added.
 expect(a.verified).toBe(false);expect(a.remaining).toBeNull();expect(a.tracked).toBe(14000);expect(a.untracked).toBe(1);expect(a.collections).toBe(14000);expect(a.caretakerHeld).toBe(10000);
 expect(a.issues.filter(i=>i.scope==='current').map(i=>i.text)).toEqual(['Operating expense: Supplies · 2026-12-06 · ₱30.00: paid from apartment or personal funds not confirmed']);
 // Funding confirmed: 140 - 30 = 110, verified; caretaker-held (c1, not handed over) stays inside the same total.
 expect(b.verified).toBe(true);expect(b.remaining).toBe(11000);expect(b.tracked).toBe(11000);expect(b.caretakerHeld).toBe(10000);
});
test('fully reimbursed expense shows Reimbursed, not a button, and the review list has no internal IDs',async({app,page})=>{
 const id='9f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';
 await openCash(app,page,r=>r.expenses=[{id,user_id:'user-1',date:'2027-01-07',amount:75,description:'Repair',category:'Repairs'}]);
 const review=await page.locator('#rep-content details').first().innerText();expect(review).toContain('Operating expense: Repair · 2027-01-07 · ₱75.00: paid from apartment or personal funds not confirmed');expect(review).toContain('Opening balance not set');
 expect(review).not.toContain(id);expect(review).not.toMatch(/payment:\S|expense:\S|[0-9a-f]{8}-[0-9a-f]{4}-/);
 await saveFact(page,'opening','2027-01-01',0);
 await page.evaluate(i=>openCashFact('annotation','expense',i),id);await page.selectOption('#cash-payer','personal');await page.locator('#cash-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);
 await expect(page.getByRole('button',{name:'Reimburse',exact:true})).toHaveCount(1);
 await page.evaluate(i=>openCashFact('reimbursement','expense',i),id);await page.locator('#cash-date').fill('2027-01-08');await page.locator('#cash-amount').fill('75');await page.locator('#cash-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);
 await expect(page.getByRole('button',{name:'Reimburse',exact:true})).toHaveCount(0);await expect(page.locator('.cash-done')).toHaveText('Reimbursed');
 expect(await page.evaluate(()=>cashProjection().remaining)).toBe(2501);
});
test('structural and in-period items stay current even when a related date predates the opening',async({app,page})=>{
 await app.authenticate();await app.goto();
 const r=await page.evaluate(()=>{const s={bills:[],payments:[{id:'d',date:'2026-12-12',amount:10},{id:'d',date:'2026-12-02',amount:10},{id:'q',date:'2026-12-12',amount:25,mode:'Cash'}],expenses:[],mortgages:[]};
  const h={id:'h',supersedes:null,date:'2026-12-05',from:'2026-12-01',to:'2026-12-05',payments:[{id:'q',amount:20,by:'caretaker',kind:'rent'}],expenses:[],collections:[],deductions:[],prior:0,cash:20,transfer:0};
  const later={...h,id:'h2',date:'2027-01-05',from:'2027-01-01',to:'2027-01-05'};
  return [deriveCashLedger(s,[h],[{id:'o',kind:'opening',date:'2026-12-10',amount:0}],'2026-12'),deriveCashLedger({...s,payments:[s.payments[2]]},[later],[{id:'o',kind:'opening',date:'2026-12-10',amount:0}],'2026-12')];});
 // Duplicate ID is structural (current); a record dated after the opening that changed after an earlier handover is current.
 expect(r[0].issues.find(i=>i.key.startsWith('Duplicate canonical ID')).scope).toBe('current');expect(r[0].issues.find(i=>i.key.startsWith('Snapshot mismatch')).scope).toBe('current');expect(r[0].verified).toBe(false);
 // A handover after the viewed month does not reduce caretaker-held funds for that month.
 expect(r[1].caretakerHeld).toBe(2500);
});
