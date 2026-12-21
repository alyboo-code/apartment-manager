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
 const text=await page.evaluate(()=>cashMonthText(cashProjection()));expect(text).toContain('• January 8 Repaid personal expense (Repairs – Repair): ₱25');expect(text).toContain('Paid with personal funds, to be repaid (not deducted yet):\n• January 7 Repairs – Repair: ₱50');expect(text).toContain('Total apartment funds held: ₱75.01');expect(text).not.toContain('repair');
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
test('confirmed opening is the reconciliation start: earlier discrepancies are history and the balance verifies',async({app,page})=>{
 const s={bills:[{id:'b',period:'2026-11',roomNumber:'R01'},{id:'b2',period:'2026-12',roomNumber:'R02'}],payments:[{id:'p1',billId:'b',date:'2026-12-07',amount:100,mode:'Cash'},{id:'p2',billId:'b2',date:'2026-12-12',amount:200,mode:'Bank'}],expenses:[{id:'e',date:'2026-12-13',amount:50,description:'Repair'}],mortgages:[]};
 const h={id:'h',supersedes:null,date:'2026-12-07',from:'2026-12-01',to:'2026-12-07',source:'imported',payments:[{id:'p1',amount:100,by:'caretaker',kind:'rent'}],expenses:[],collections:[{kind:'electricity',room:'',cycle:'',amount:30}],deductions:[],prior:5,cash:140,transfer:0};
 const facts=[{id:'o',kind:'opening',date:'2026-12-10',amount:500},{id:'a',kind:'annotation',sourceType:'expense',sourceId:'e',payer:'apartment'},{id:'m',kind:'remittance',date:'2026-12-15',amount:100}];
 await app.authenticate();await app.goto();
 const out=await page.evaluate(x=>{const r=deriveCashLedger(x.s,[x.h],x.facts,'2026-12');return {r,text:cashMonthText(r,[x.h],x.s,'2026-12-31')};},{s,h,facts});const r=out.r;
 // 500 opening + 200 (p2) - 50 (repair) - 100 (given to Mom); p1 and the handover predate the opening and are not counted.
 expect(r.verified).toBe(true);expect(r.remaining).toBe(55000);expect(r.tracked).toBe(55000);expect(r.collections).toBe(30000);expect(r.caretakerHeld).toBe(0);expect(r.reportedUnverified).toBe(0);
 expect(r.issues.filter(i=>i.scope==='current')).toEqual([]);const before=r.issues.filter(i=>i.scope==='before').map(i=>i.text).join('\n');
 expect(before).toContain('Handover 2026-12-07: received ₱15.00 more than expected');expect(before).toContain('Tenant collection · Room R01 · 2026-12-07 · ₱100.00: recorded on the caretaker handover date');expect(before).toContain('Reported electricity ₱30.00 (Handover 2026-12-07)');
 expect(r.warnings.length).toBe(r.issues.length);expect(before).not.toMatch(/\bp1\b|\bh:/);
 expect(out.text).toContain('Total apartment funds held: ₱550.00\nPrevious balance ₱500.00 + newly received ₱200.00 − deductions ₱150.00.\n\nThe ₱200.00 newly received consists of:\n• Bank: ₱200.00');expect(out.text).toContain('• December 15 Sent to Mom: ₱100');expect(out.text).not.toContain('December 7');expect(out.text).not.toContain('Note:');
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
const ARR=(stay)=>({version:1,stay,away:false,terms:{from:'2026-12',rentMode:'fixed',stay,rent:0,water:0,wifi:0,electricity:22,rentalDay:null,readingDay:25,electricityDay:25},rentHeld:true,rentalDue:null,readingDate:'2026-12-25',electricityDue:'2027-01-25',carryBlocked:true});
function familyFixture(){
 const bill=(id,roomId,roomNumber,tenantName,period,extra={})=>({id,roomId,roomNumber,tenantName,period,rent:0,electricity:0,water:0,wifi:0,extras:[],...extra});
 const s={rooms:[{id:'rm8',number:'R08',tenant:'Dee',deposit:2500,depositDate:'2026-12-21'},{id:'rm17',number:'R17',tenant:'',moveIn:null}],
  bills:[bill('b02n','rm2','R02','Ana','2026-11'),bill('b07n','rm7','R07','Ben','2026-11'),bill('b09n','rm9','R09','Cy','2026-11'),
   bill('b02','rm2','R02','Ana','2026-12'),bill('b07','rm7','R07','Ben','2026-12'),bill('b17','rm17','R17','Shop','2026-12'),
   bill('b03','rm3','R03','Guest','2026-12',{extras:[{label:'Stay',amount:3200}],arrangement:ARR('transient')}),bill('b06','rm6','R06','Guest','2026-12',{extras:[{label:'Stay',amount:500}],arrangement:ARR('transient')})],
  payments:[{id:'pay-old-uuid-1',billId:'b02n',date:'2026-12-07',amount:1000,mode:'Cash'},
   ...[['pay-a',4500,'b02'],['pay-b',3000,'b07'],['pay-c',8000,'b17','GCash'],['pay-d',1875,'b09n'],['pay-e',2500,'b03'],['pay-f',700,'b03'],['pay-g',500,'b06'],['pay-dep-uuid',2500,null]].map(([id,amount,billId,mode])=>({id,billId,date:'2026-12-21',amount,mode:mode||'Caretaker handover',notes:''}))],
  expenses:[{id:'exp-old-uuid',date:'2026-12-11',amount:999,description:'Before opening',category:'Repairs'}],mortgages:[]};
 const links=s.payments.slice(1).map(p=>({id:p.id,amount:p.amount,by:'caretaker',kind:p.billId?'rent':'bill'}));
 const first={id:'ho-v1-uuid',supersedes:null,date:'2026-12-20',from:'2026-12-20',to:'2026-12-20',source:'owner-receipt',payments:links,expenses:[],collections:[],deductions:[],prior:0,cash:99,transfer:0};
 const current={...first,id:'ho-v2-uuid',supersedes:'ho-v1-uuid',date:'2026-12-21',from:'2026-12-21',to:'2026-12-21',cash:15575,transfer:8000};
 const facts=[{id:'f-open',kind:'opening',date:'2026-12-19',amount:10000.5},{id:'f-dep',kind:'annotation',sourceType:'payment',sourceId:'pay-dep-uuid',dateStatus:'source',classification:'deposit'},{id:'f-exp',kind:'annotation',sourceType:'expense',sourceId:'exp-old-uuid',payer:'apartment',dateStatus:'source',classification:'ordinary'}];
 return {s,first,current,facts};
}
test('family update reconciles the example layout: opening first, grouped receipts once, deposit reserved, split only where recorded',async({app,page})=>{
 await app.authenticate();await app.goto();
 const out=await page.evaluate(x=>{const r=deriveCashLedger(x.s,[x.first,x.current],x.facts,'2026-12');return {r,text:cashMonthText(r,[x.current],x.s,'2026-12-21')};},familyFixture());
 // 10,000.50 opening + 23,575 receipts handed over Dec 21; the handover's own cash/transfer is never added again,
 // the superseded Dec 20 version is ignored, and the Dec 7 receipt and Dec 11 expense are inside the opening.
 expect(out.r.tracked).toBe(3357550);
 expect(out.text).toBe(`Apartment money update · December 21, 2026

Previous balance (December 19): ₱10,000.50
Already includes everything received and spent before that date.

Newly received: ₱23,575.00
Received from the caretaker on December 21: ₱23,575.00

December rent:
• R02 Ana: ₱4,500
• R07 Ben: ₱3,000
• R17 Shop: ₱8,000 via GCash*

November rent:
• R09 Cy: ₱1,875

Transient accommodation:
• R03: ₱2,500 + ₱700 = ₱3,200
• R06: ₱500

Refundable deposit:
• R08 Dee: ₱2,500

Deductions since opening: none recorded

Total apartment funds held: ₱33,575.50
Previous balance ₱10,000.50 + newly received ₱23,575.00.

The ₱23,575.00 newly received consists of:
• Physical cash: ₱15,575.00
• GCash: ₱8,000.00

Includes ₱2,500 reserved for refundable deposits.

*R17 provisionally assigned to December; November history is missing.`);
 expect(out.text).not.toMatch(/uuid|pay-|ho-v|exp-|confirm receiving|not recorded|cash count|split/);
 // Unknown tenant payment dates stay unknown in the app (never silently confirmed) and never ask to re-confirm the handover.
 const cur=out.r.issues.filter(i=>i.scope==='current').map(i=>i.text);expect(cur).toHaveLength(8);expect(cur.every(t=>t.endsWith("the tenant's own payment date is not recorded"))).toBe(true);expect(out.r.verified).toBe(false);
});
test('family update: opening-day boundary, deductions, personal expense and reimbursement, unknown funding, undated receipt, missing split',async({app,page})=>{
 await app.authenticate();await app.goto();
 const s={rooms:[],bills:[{id:'b1',roomId:'r1',roomNumber:'R01',tenantName:'Eve',period:'2026-12',rent:0,electricity:0,water:0,wifi:0,extras:[]}],
  payments:[{id:'p0',billId:'b1',date:'2026-12-09',amount:300,mode:'Cash'},{id:'p1',billId:'b1',date:'2026-12-10',amount:200,mode:'Cash'},{id:'p2',billId:'b1',date:'2026-12-12',amount:100,mode:'Other'},{id:'p3',billId:'b1',amount:40,mode:'Cash'}],
  expenses:[{id:'e1',date:'2026-12-11',amount:50,description:'Fix tap',category:'Repairs'},{id:'e2',date:'2026-12-13',amount:80,description:'Brooms',category:'Supplies'},{id:'e3',date:'2026-12-16',amount:20,description:'Bulbs',category:'Supplies'}],mortgages:[]};
 const facts=[{id:'o',kind:'opening',date:'2026-12-10',amount:1000},{id:'a1',kind:'annotation',sourceType:'expense',sourceId:'e1',payer:'apartment'},{id:'a2',kind:'annotation',sourceType:'expense',sourceId:'e2',payer:'personal'},
  {id:'r',kind:'reimbursement',sourceId:'e2',date:'2026-12-14',amount:30},{id:'m',kind:'remittance',date:'2026-12-15',amount:100}];
 const out=await page.evaluate(x=>{const r=deriveCashLedger(x.s,[],x.facts,'2026-12');return {r,text:cashMonthText(r,[],x.s,'2026-12-31')};},{s,facts});
 // 1,000 + 200 (opening day) + 100 - 50 - 30 - 100 = 1,120; the Dec 9 receipt is before the opening, Bulbs (funding unknown) is not deducted.
 expect(out.r.tracked).toBe(112000);
 expect(out.text).toContain('Apartment money update · December 31, 2026');expect(out.text).toContain('• R01 Eve: ₱200 + ₱100 = ₱300 (paid December 10, December 12)');expect(out.text).not.toContain('₱300 +');
 expect(out.text).toContain('Deductions since opening:\n• December 11 Repairs – Fix tap: ₱50\n• December 14 Repaid personal expense (Supplies – Brooms): ₱30\n• December 15 Sent to Mom: ₱100');
 expect(out.text).toContain('Paid with personal funds, to be repaid (not deducted yet):\n• December 13 Supplies – Brooms: ₱50');
 expect(out.text).toContain('Total apartment funds held: ₱1,120.00\nPrevious balance ₱1,000.00 + newly received ₱300.00 − deductions ₱180.00.');
 expect(out.text).toContain('The ₱300.00 newly received consists of:\n• Physical cash: ₱200.00\n• Other method: ₱100.00\n');
 expect(out.text).not.toMatch(/cash count|split is not recorded/);
 expect(out.text).toContain('Note: 1 expense (₱20) not deducted yet: funding not confirmed. 1 receipt (₱40) without a confirmed date is not included.');
 expect(out.text).not.toContain('from the caretaker');expect(out.text).not.toContain('provisionally');
});
test('family update without an opening lists the month and never invents a total',async({app,page})=>{
 await app.authenticate();await app.goto();
 const text=await page.evaluate(()=>{const s={rooms:[],bills:[{id:'b',roomId:'r',roomNumber:'R05',tenantName:'Gil',period:'2026-11',rent:0,electricity:0,water:0,wifi:0,extras:[]}],payments:[{id:'p',billId:'b',date:'2026-11-20',amount:900,mode:'Cash'}],expenses:[],mortgages:[]};
  return cashMonthText(deriveCashLedger(s,[],[],'2026-11'),[],s,'2026-12-21');});
 expect(text).toContain('Apartment money update · November 30, 2026');expect(text).toContain('Opening balance not set for November 2026, so the total held cannot be calculated yet.');
 expect(text).toContain('November rent:\n• R05 Gil: ₱900 (paid November 20)');expect(text).toContain('Received in November 2026: ₱900.00');expect(text).toContain('Deductions in November 2026: none recorded');expect(text).not.toMatch(/funds held|consists of/);
});
test('family update review cases: undated payments out, owner-received links, deposit refunds, later handovers, mixed methods',async({app,page})=>{
 await app.authenticate();await app.goto();
 const out=await page.evaluate(()=>{
  const bill={id:'b',roomId:'r',roomNumber:'R04',tenantName:'Hal',period:'2026-12',rent:0,electricity:0,water:0,wifi:0,extras:[]};
  const base={rooms:[],bills:[bill],mortgages:[]};
  // 1. An undated expense must be mentioned, never silently dropped.
  const s1={...base,payments:[{id:'p',billId:'b',date:'2026-12-05',amount:500,mode:'Cash'}],expenses:[{id:'e',amount:300,description:'Paint',category:'Repairs'}]};
  const t1=cashMonthText(deriveCashLedger(s1,[],[{id:'o',kind:'opening',date:'2026-12-01',amount:1000},{id:'a',kind:'annotation',sourceType:'expense',sourceId:'e',payer:'apartment'}],'2026-12'),[],s1,'2026-12-31');
  // 2. A handover entered in the app: caretaker link dated on the handover day, owner-received GCash link with its own date.
  const s2={...base,payments:[{id:'c',billId:'b',date:'2026-12-10',amount:500,mode:'Cash'},{id:'g',billId:'b',date:'2026-12-04',amount:900,mode:'GCash'}],expenses:[]};
  const h2={id:'h',supersedes:null,date:'2026-12-10',from:'2026-12-01',to:'2026-12-10',payments:[{id:'c',amount:500,by:'caretaker',kind:'rent'},{id:'g',amount:900,by:'owner',kind:'rent'}],expenses:[],collections:[],deductions:[],prior:0,cash:500,transfer:0};
  const t2=cashMonthText(deriveCashLedger(s2,[h2],[{id:'o',kind:'opening',date:'2026-12-01',amount:0}],'2026-12'),[h2],s2,'2026-12-31');
  // 3. A new deposit and a refund of an older deposit are both stated, never netted.
  const s3={...base,bills:[],payments:[{id:'d',date:'2026-12-06',amount:2500,mode:'Cash'}],expenses:[{id:'x',date:'2026-12-07',amount:2000,description:'Deposit back',category:'Deposit'}]};
  const f3=[{id:'o',kind:'opening',date:'2026-12-01',amount:5000},{id:'a1',kind:'annotation',sourceType:'payment',sourceId:'d',dateStatus:'source',classification:'deposit'},{id:'a2',kind:'annotation',sourceType:'expense',sourceId:'x',dateStatus:'source',classification:'depositRefund',payer:'apartment'}];
  const t3=cashMonthText(deriveCashLedger(s3,[],f3,'2026-12'),[],s3,'2026-12-31');
  // 4. A handover dated after the viewed month does not appear in that month's message.
  const h4={...h2,id:'h4',date:'2027-01-03',from:'2027-01-01',to:'2027-01-03',payments:[{id:'c',amount:500,by:'caretaker',kind:'rent'}]};
  const s4={...s2,payments:[s2.payments[0]]};
  const t4=cashMonthText(deriveCashLedger(s4,[h4],[{id:'o',kind:'opening',date:'2026-12-01',amount:0}],'2026-12'),[h4],s4,'2026-12-31');
  return {t1,t2,t3,t4};
 });
 expect(out.t1).toContain('Total apartment funds held: ₱1,500.00\nPrevious balance ₱1,000.00 + newly received ₱500.00.\n');expect(out.t1).toContain('Note: 1 payment out (₱300) without a confirmed date is not deducted.');
 expect(out.t2).toContain('Received from the caretaker on December 10: ₱500.00\n');expect(out.t2).not.toContain('not recorded');
 expect(out.t2).toContain('• R04 Hal: ₱900 via GCash + ₱500 = ₱1,400 (paid December 4, December 10)');
 expect(out.t3).toContain('Includes ₱2,500 reserved for refundable deposits.');expect(out.t3).toContain('₱2,000 of deposits was returned since December 1 (in deductions above).');
 expect(out.t3).toContain('• December 7 Refundable deposit returned: ₱2,000');expect(out.t3).toContain('Total apartment funds held: ₱5,500.00\nPrevious balance ₱5,000.00 + newly received ₱2,500.00 − deductions ₱2,000.00.');
 expect(out.t4).not.toContain('from the caretaker');expect(out.t4).toContain('• R04 Hal: ₱500 (paid December 10)');
});
test('family update ending: formula adapts to movements, breakdown is new receipts only, unproven methods are not guessed, mismatch warns',async({app,page})=>{
 await app.authenticate();await app.goto();
 const out=await page.evaluate(()=>{
  const bill={id:'b',roomId:'r',roomNumber:'R04',tenantName:'Hal',period:'2026-12',rent:0,electricity:0,water:0,wifi:0,extras:[]},o=d=>({id:'o',kind:'opening',date:'2026-12-01',amount:d});
  // Deductions only: no "+ newly received ₱0.00" term and no breakdown.
  const s1={rooms:[],bills:[bill],payments:[],mortgages:[],expenses:[{id:'e',date:'2026-12-05',amount:300,description:'Paint',category:'Repairs'}]};
  const t1=cashMonthText(deriveCashLedger(s1,[],[o(1000),{id:'a',kind:'annotation',sourceType:'expense',sourceId:'e',payer:'apartment'}],'2026-12'),[],s1,'2026-12-31');
  // No movement at all.
  const s2={rooms:[],bills:[],payments:[],expenses:[],mortgages:[]};
  const t2=cashMonthText(deriveCashLedger(s2,[],[o(800)],'2026-12'),[],s2,'2026-12-31');
  // Handover-mode receipt whose handover totals do not prove cash: method stays unrecorded; Maya and Check are kept as recorded.
  const s3={rooms:[],bills:[bill],expenses:[],mortgages:[],payments:[{id:'c',billId:'b',date:'2026-12-10',amount:500,mode:'Caretaker handover'},{id:'m',billId:'b',date:'2026-12-11',amount:200,mode:'Maya'},{id:'k',billId:'b',date:'2026-12-12',amount:300,mode:'Check'},{id:'q',billId:'b',date:'2026-12-13',amount:50,mode:'Cash'}]};
  const h3={id:'h',supersedes:null,date:'2026-12-10',from:'2026-12-01',to:'2026-12-10',payments:[{id:'c',amount:500,by:'caretaker',kind:'rent'}],expenses:[],collections:[],deductions:[],prior:0,cash:300,transfer:200};
  const r3=deriveCashLedger(s3,[h3],[o(0)],'2026-12'),t3=cashMonthText(r3,[h3],s3,'2026-12-31');
  // A total that does not equal the listed movements drops the formula and keeps a short warning.
  const t4=cashMonthText({...r3,tracked:r3.tracked+100},[h3],s3,'2026-12-31');
  // A legacy lowercase "cash" mode is not proof of physical cash.
  const s5={...s3,payments:[{id:'l',billId:'b',date:'2026-12-10',amount:70,mode:'cash'}]};
  const t5=cashMonthText(deriveCashLedger(s5,[],[o(0)],'2026-12'),[],s5,'2026-12-31');
  return {t1,t2,t3,t4,t5};
 });
 expect(out.t5).toContain('The ₱70.00 newly received consists of:\n• Method not recorded: ₱70.00');expect(out.t5).not.toContain('Physical cash');
 expect(out.t1).toContain('Total apartment funds held: ₱700.00\nPrevious balance ₱1,000.00 − deductions ₱300.00.');expect(out.t1).not.toMatch(/newly received ₱|consists of/);
 expect(out.t2).toContain('Total apartment funds held: ₱800.00\nSame as the previous balance; nothing received or deducted since.');expect(out.t2).not.toContain('Note:');
 expect(out.t3).toContain('Previous balance ₱0.00 + newly received ₱1,050.00.\n\nThe ₱1,050.00 newly received consists of:\n• Physical cash: ₱50.00\n• Maya: ₱200.00\n• Check: ₱300.00\n• Method not recorded: ₱500.00');
 expect(out.t3).not.toMatch(/Physical cash: ₱550|not a new cash count|split is not recorded/);
 expect(out.t4).toContain('Total apartment funds held: ₱1,051.00\n\nThe ₱1,050.00 newly received');expect(out.t4).not.toContain('Previous balance ₱0.00 +');
 expect(out.t4).toContain('Note: The total does not match the items listed above; it is being checked.');
});
