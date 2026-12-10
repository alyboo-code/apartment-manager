// TASK-020 / D-056: historical handover reconciliation and owner cash receipts on the Dashboard.
// Synthetic figures only (the repository is public). Worked example used throughout:
//   recorded caretaker payments: rent 4,000 + 3,000, electricity 500           = 7,500
//   reported collections without a payment record: electricity 800 (unallocated)
//   collected by caretaker 8,300; other deductions 200 + 50; handed over earlier 1,000
//   expected 8,300 - 250 - 1,000 = 7,050; received cash 7,072 -> Over 22
const {test,expect,seedRows,USER_ID,OTHER_USER_ID}=require('./support/fixtures');
test.use({serviceWorkers:'block'});

const IMPORT_ID='import-2026-12-07';
function importedRow() {
  return {id:IMPORT_ID,user_id:USER_ID,supersedes:null,created_at:'2026-12-10T00:00:00Z',entry:{id:IMPORT_ID,version:2,createdAt:1765324800000,supersedes:null,
    date:'2026-12-07',from:'2026-11-01',to:'2026-12-07',source:'reportedCashHandovers:2026-12-07',
    payments:[{id:'h-rent1',by:'caretaker',kind:'rent',amount:4000},{id:'h-rent2',by:'caretaker',kind:'rent',amount:3000},{id:'h-elec1',by:'caretaker',kind:'electricity',amount:500}],
    expenses:[],collections:[{kind:'electricity',room:'',cycle:'',amount:800}],
    deductions:[{label:'Salary paid from collections',amount:200},{label:'Unverified charge',amount:50}],
    prior:1000,cash:7072,transfer:0,note:'Imported from the handwritten report'}};
}
function rows() {
  const r=seedRows();
  r.bills.push({id:'bill-n1',user_id:USER_ID,roomId:'room-1',period:'2026-11',rent:4000,prevReading:150,currReading:180,kWh:30,electricity:500,persons:2,water:0,wifi:0,
    prevBalance:0,carryIn:0,extras:[],totalDue:4500,paidAmount:4500,balance:0,status:'paid',tenantName:'Ana Cruz',roomNumber:'101',createdAt:1},
    {id:'bill-n2',user_id:USER_ID,roomId:'room-2',period:'2026-11',rent:3000,prevReading:230,currReading:240,kWh:10,electricity:170,persons:1,water:0,wifi:0,
    prevBalance:0,carryIn:0,extras:[],totalDue:3170,paidAmount:3000,balance:170,status:'partial',tenantName:'Ben Santos',roomNumber:'102',createdAt:1});
  const pay=(id,billId,amount)=>({id,user_id:USER_ID,billId,date:'2026-12-07',amount,mode:'Caretaker handover',notes:'',createdAt:1});
  r.payments.push(pay('h-rent1','bill-n1',4000),pay('h-rent2','bill-n2',3000),pay('h-elec1','bill-n1',500),
    {id:'p-new',user_id:USER_ID,billId:'bill-n2',date:'2026-12-09',amount:170,mode:'Cash',notes:'',createdAt:2});
  r.settings.config.reportedCashHandovers={'2026-12-07':{date:'2026-12-07',totalReportedCashReceived:7072,note:'imported'}};
  r.cash_handovers=[importedRow(),
    // Another account: never shown, never counted.
    {id:'foreign',user_id:OTHER_USER_ID,supersedes:null,created_at:'2026-12-01T00:00:00Z',entry:{id:'foreign',version:1,createdAt:1,supersedes:null,
      date:'2026-12-08',from:'2026-12-01',to:'2026-12-08',payments:[],expenses:[],prior:0,cash:77777,transfer:0,note:'other property'}}];
  return r;
}
const mine=async page=>(await page.evaluate(()=>JSON.parse(JSON.stringify(window.__TEST__.rows.cash_handovers||[])))).filter(r=>r.user_id===USER_ID);
const snap=async app=>{const d=await app.db();return JSON.stringify({b:d.bills,p:d.payments,e:d.expenses,r:d.rooms,s:d.settings});};
async function boot(app,page,r=rows()) {
  await app.seed(r);await app.authenticate();await app.goto();await expect(page.locator('#app-root')).toBeVisible();
}
async function dashboard(page,m,y) {
  await page.evaluate(([m,y])=>{showTab('dashboard',navBtn('dashboard'));document.getElementById('dash-m').value=String(m);document.getElementById('dash-y').value=String(y);renderDashboard();},[m,y]);
}
async function history(page) {
  await page.evaluate(()=>showTab('payments',navBtn('payments')));
  await expect(page.locator('#handover-card')).not.toContainText('Loading handovers');
}

test('worked example: imported handover in history and totals, once, never as revenue',async({app,page})=>{
  await boot(app,page);
  const before=await snap(app);
  await history(page);
  const row=page.locator('#tbl-handovers tbody tr');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('₱8,300.00');                     // collected by caretaker incl. unrecorded collection
  await expect(row).toContainText('₱250.00');                       // other deductions
  await expect(row).toContainText('handed over earlier ₱1,000.00');
  await expect(row).toContainText('₱7,050.00');                     // expected
  await expect(row).toContainText('Over ₱22.00');
  await expect(page.locator('#tbl-handover-months tbody tr')).toContainText('₱7,072.00');
  await expect(page.locator('#handover-history')).not.toContainText('Imported report 2026-12-07');   // not listed twice
  await expect(page.locator('#handover-history')).not.toContainText('77,777');
  // Dashboard, December: owner receipts shown on their own; tenant collections and profit unchanged by it.
  await dashboard(page,11,2026);
  const card=page.locator('#dash-receipts');
  await expect(card).toContainText('Cash received by you · December 2026');
  await expect(card.locator('.rcpt-val')).toHaveText('₱7,072.00');
  await expect(card).toContainText('Over ₱22.00 against expected');
  await expect(card).toContainText('Previous transfers reported in these handovers: ₱1,000.00');
  await expect(card).toContainText('All handovers to date: ₱7,072.00');
  await expect(card).not.toContainText('77,777');
  // November dashboard: tenant collections are the payments on November bills (7,500), not the handover.
  await dashboard(page,10,2026);
  await expect(page.locator('#dash-stats')).toContainText('₱7,670.00Tenant Collections');
  await expect(page.locator('#dash-receipts .rcpt-val')).toHaveText('₱0.00');
  await expect(page.locator('#dash-receipts')).toContainText('No handovers dated this month');
  expect(await snap(app)).toBe(before);
  expect((await app.writeLog()).length).toBe(0);
});

test('drill-down shows rent, electricity, unallocated collections, deductions, previous transfers and difference',async({app,page})=>{
  await boot(app,page);
  await dashboard(page,11,2026);
  await page.locator('#dash-receipts button',{hasText:'Details'}).click();
  const d=page.locator('#ho-details');
  await expect(d).toContainText('Rent₱7,000.00');
  await expect(d).toContainText('Room 101 · November 2026 bill₱4,000.00');
  await expect(d).toContainText('Room 102 · November 2026 bill₱3,000.00');
  await expect(d).toContainText('Electricity₱1,300.00');
  await expect(d).toContainText('Room not yet allocated to a reading cycle (no payment record)₱800.00');
  await expect(d).toContainText('Collected by caretaker₱8,300.00');
  await expect(d).toContainText('Less other deductions₱250.00');
  await expect(d).toContainText('Salary paid from collections₱200.00');
  await expect(d).toContainText('Less handed over earlier (previous transfers)₱1,000.00');
  await expect(d).toContainText('Expected handover₱7,050.00');
  await expect(d).toContainText('Received (cash ₱7,072.00 + transfer ₱0.00)₱7,072.00');
  await expect(d).toContainText('DifferenceOver ₱22.00');
  await expect(d).toContainText('₱800.00 is not yet allocated to a room and reading cycle');
});

test('payments in an earlier handover are never offered again; the next period starts after it',async({app,page})=>{
  await boot(app,page);await history(page);
  await page.locator('#handover-card button',{hasText:'New handover'}).click();
  await expect(page.locator('#ho-from')).toHaveValue('2026-12-08');
  await page.locator('#ho-from').fill('2026-11-01');await page.locator('#ho-to').fill('2026-12-10');
  await expect(page.locator('#ho-pays [data-pay]')).toHaveCount(1);
  await expect(page.locator('[data-pay="p-new"]')).toHaveCount(1);
  await expect(page.locator('[data-pay="p-new"] select[aria-label="Received by"]')).toHaveValue('caretaker');
  // A device that still offers an allocated payment is refused by the server.
  const err=await page.evaluate(async id=>{const e={id:'dup',version:1,createdAt:1,supersedes:null,date:'2026-12-10',from:'2026-12-01',to:'2026-12-10',
    payments:[{id,by:'caretaker',kind:'rent',amount:4000}],expenses:[],prior:0,cash:4000,transfer:0,note:''};
    const r=await _sb.from('cash_handovers').insert({id:'dup',user_id:_session.user.id,supersedes:null,entry:e});return r.error&&r.error.message;},'h-rent1');
  expect(err).toMatch(/Already in another handover/);
});

test('allocating historical electricity by room and reading cycle: correction only, no bill, payment or reading changes',async({app,page})=>{
  await boot(app,page);
  const before=await snap(app);
  await history(page);
  await page.locator('#tbl-handovers button',{hasText:'Correct'}).click();
  await expect(page.locator('#ho-extra')).toHaveAttribute('open','');
  await expect(page.locator('#ho-summary')).toContainText('not yet allocated to a room and reading cycle₱800.00');
  const l0=page.locator('#ho-cols [data-col="0"]');
  await l0.locator('select[aria-label="Room"]').selectOption('101');
  await l0.locator('input[aria-label="Reading cycle"]').fill('2026-10');
  await page.locator('#ho-cols [data-col="0"] input[aria-label="Amount"]').fill('550');
  await page.locator('#ho-extra button',{hasText:'Add collection'}).click();
  const l1=page.locator('#ho-cols [data-col="1"]');
  await l1.locator('select[aria-label="Room"]').selectOption('102');
  await l1.locator('input[aria-label="Reading cycle"]').fill('2026-11');
  // Room 102 already has a November bill: warn so the money is not counted twice.
  await expect(page.locator('#ho-cols [data-col="1"] .ho-warn')).toContainText('already has a bill for November 2026');
  await expect(page.locator('#ho-cols [data-col="0"] .ho-warn')).toHaveCount(0);
  await page.locator('#ho-cols [data-col="1"] input[aria-label="Amount"]').fill('250');
  const sum=page.locator('#ho-summary');
  await expect(sum).not.toContainText('not yet allocated');
  await expect(sum).toContainText('Expected handover₱7,050.00');
  await expect(sum).toContainText('DifferenceOver ₱22.00');
  await page.locator('#ho-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  const writes=await app.writeLog();
  expect(writes.map(w=>[w.op,w.table])).toEqual([['insert','cash_handovers']]);
  const stored=await mine(page);
  expect(stored.map(r=>r.id)).toContain(IMPORT_ID);                 // the imported version is kept
  const v=stored.find(r=>r.supersedes===IMPORT_ID);
  expect(v.entry).toMatchObject({version:2,source:'reportedCashHandovers:2026-12-07',prior:1000,cash:7072,
    collections:[{kind:'electricity',room:'101',cycle:'2026-10',amount:550},{kind:'electricity',room:'102',cycle:'2026-11',amount:250}],
    deductions:[{label:'Salary paid from collections',amount:200},{label:'Unverified charge',amount:50}]});
  expect(v.entry.payments.map(p=>p.id).sort()).toEqual(['h-elec1','h-rent1','h-rent2']);
  expect(await snap(app)).toBe(before);                             // bills, readings, payments, expenses, settings untouched
  await expect(page.locator('#tbl-handovers tbody tr')).toHaveCount(1);
  await expect(page.locator('#tbl-handovers tbody tr')).toContainText('Corrected · 1 earlier version');
  await page.locator('#tbl-handovers button',{hasText:'Details'}).click();
  await expect(page.locator('#ho-details')).toContainText('Room 101 · October 2026 reading (no payment record)₱550.00');
  await expect(page.locator('#ho-details')).not.toContainText('not yet allocated');
});

test('extra lines: blank lines ignored, a deduction amount needs a description, weekly handovers stay version 1',async({app,page})=>{
  await boot(app,page);await history(page);
  await page.locator('#handover-card button',{hasText:'New handover'}).click();
  await page.locator('#ho-to').fill('2026-12-10');
  await page.locator('#ho-extra summary').click();
  await page.locator('#ho-extra button',{hasText:'Add other deduction'}).click();
  await page.locator('#ho-deds [data-ded="0"] input[aria-label="Amount"]').fill('100');
  await expect(page.locator('#ho-summary')).toContainText('needs a description');
  await page.locator('#ho-deds [data-ded="0"] button[aria-label="Remove line"]').click();
  await page.locator('#ho-extra button',{hasText:'Add collection'}).click();    // left blank
  await page.locator('#ho-cash').fill('170');
  await expect(page.locator('#ho-summary')).toContainText('DifferenceBalanced');
  await page.locator('#ho-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  const v=(await mine(page)).find(r=>r.id!==IMPORT_ID);
  expect(v.entry).toMatchObject({version:1,collections:[],deductions:[],cash:170});
  expect(v.entry.source).toBeUndefined();
});

test('dashboard never shows zero receipts when the handover history cannot be read',async({app,page})=>{
  await boot(app,page);
  await app.failTables(['cash_handovers'],'network');
  await page.evaluate(()=>loadHandovers());
  await dashboard(page,11,2026);
  await expect(page.locator('#dash-receipts')).toContainText('Could not load handovers');
  await expect(page.locator('#dash-receipts .rcpt-val')).toHaveCount(0);
  await app.clearFailures();
  await page.locator('#dash-receipts button',{hasText:'Retry'}).click();
  await expect(page.locator('#dash-receipts .rcpt-val')).toHaveText('₱7,072.00');
});

for (const width of [320,360,375,390,412,430]) {
  test(`phone ${width}px: receipts card, details and allocation lines fit without sideways scrolling`,async({app,page})=>{
    await page.setViewportSize({width,height:800});
    await boot(app,page);await dashboard(page,11,2026);
    await expect(page.locator('#dash-receipts .rcpt-val')).toBeVisible();
    const over=()=>page.evaluate(()=>{const m=document.getElementById('modal-box')||document.querySelector('#overlay .modal');
      return {page:document.documentElement.scrollWidth-document.documentElement.clientWidth,modal:m?m.scrollWidth-m.clientWidth:0};});
    expect(await over()).toEqual({page:expect.any(Number),modal:expect.any(Number)});
    let o=await over();expect(o.page).toBeLessThanOrEqual(0);
    await page.locator('#dash-receipts button',{hasText:'Details'}).click();
    o=await over();expect(o.page).toBeLessThanOrEqual(0);expect(o.modal).toBeLessThanOrEqual(0);
    await page.locator('#overlay button',{hasText:'Correct'}).click();
    await page.locator('#ho-extra button',{hasText:'Add collection'}).click();
    o=await over();expect(o.page).toBeLessThanOrEqual(0);expect(o.modal).toBeLessThanOrEqual(0);
  });
}
