// TASK-019 / D-054: weekly caretaker cash handover. Reference-only: it never writes payments, bills
// or expenses; corrections append a new version and keep the old one.
const {test,expect,seedRows,USER_ID}=require('./support/fixtures');
test.use({serviceWorkers:'block'});

function rows() {
  const r=seedRows();
  const pay=(id,date,amount,mode)=>({id,user_id:USER_ID,billId:'bill-1',date,amount,mode,notes:'',createdAt:1});
  r.payments.push(pay('p-cash1','2026-12-06',4000,'Cash'),pay('p-cash2','2026-12-07',1500,'Cash'),
    pay('p-gcash','2026-12-08',3000,'GCash'),pay('p-old','2026-11-01',999,'Cash'));
  r.expenses.push({id:'e-sal',user_id:USER_ID,date:'2026-12-07',description:'Weekly salary',category:'Caretaker Salary',amount:2000,createdAt:1},
    {id:'e-rep',user_id:USER_ID,date:'2026-12-08',description:'Faucet',category:'Repairs',amount:500,createdAt:1});
  r.settings.config.reportedCashHandovers={'2026-12-07':{date:'2026-12-07',totalReportedCashReceived:12345,note:'imported'}};
  return r;
}
async function boot(app,page,r=rows()) {
  await app.seed(r);await app.authenticate();await app.goto();await expect(page.locator('#app-root')).toBeVisible();
  await page.evaluate(()=>showTab('payments',navBtn('payments')));
}
async function openWeek(page) {
  await page.locator('#handover-card button',{hasText:'New handover'}).click();
  await page.locator('#ho-date').fill('2026-12-12');
  await page.locator('#ho-from').fill('2026-12-05');
  await page.locator('#ho-to').fill('2026-12-11');
}
const snap=async app=>{const d=await app.db();return JSON.stringify({b:d.bills,p:d.payments,e:d.expenses,r:d.rooms});};

test('worked example: expected, received and difference; only settings written; records unchanged',async({app,page})=>{
  await boot(app,page);
  const before=await snap(app);
  await openWeek(page);
  await expect(page.locator('#ho-pays .ho-line')).toHaveCount(3);            // p-old is outside the period
  await expect(page.locator('#ho-exps .ho-line')).toHaveCount(2);
  // Defaults: Cash -> caretaker, GCash -> paid to me directly.
  await expect(page.locator('[data-pay="p-gcash"] select[aria-label="Received by"]')).toHaveValue('owner');
  await page.locator('[data-pay="p-cash1"] select[aria-label="Collection type"]').selectOption('rent');
  await page.locator('[data-pay="p-cash2"] select[aria-label="Collection type"]').selectOption('electricity');
  await page.locator('#ho-prior').fill('1000');
  await page.locator('#ho-cash').fill('1500');
  await page.locator('#ho-transfer').fill('300');
  await page.locator('#ho-note').fill('R05 faucet still leaking');
  // Worked: caretaker 4000+1500=5500; expenses 2000 salary + 500 = 2500; earlier 1000
  // expected 5500-2500-1000 = 2000; received 1500+300 = 1800; short 200. GCash 3000 is outside expected.
  const sum=page.locator('#ho-summary');
  await expect(sum).toContainText('Expected handover₱2,000.00');
  await expect(sum).toContainText('Received (cash + transfer)₱1,800.00');
  await expect(sum).toContainText('DifferenceShort ₱200.00');
  await expect(sum).toContainText('Paid to you directly (not in expected)₱3,000.00');
  await expect(sum).toContainText('incl. salary ₱2,000.00');
  await page.locator('#ho-save').click();
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  const writes=await app.writeLog();
  expect(writes.length).toBe(1);
  expect(writes[0]).toMatchObject({table:'settings'});expect(writes[0].payload.user_id).toBe(USER_ID);
  const saved=writes[0].payload.config.cashHandovers;
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({version:1,supersedes:null,date:'2026-12-12',from:'2026-12-05',to:'2026-12-11',prior:1000,cash:1500,transfer:300,
    note:'R05 faucet still leaking'});
  expect(saved[0].payments).toEqual([{id:'p-cash1',by:'caretaker',kind:'rent',amount:4000},{id:'p-cash2',by:'caretaker',kind:'electricity',amount:1500},
    {id:'p-gcash',by:'owner',kind:'bill',amount:3000}]);
  expect(saved[0].expenses).toEqual([{id:'e-sal',amount:2000,category:'Caretaker Salary'},{id:'e-rep',amount:500,category:'Repairs'}]);
  expect(writes[0].payload.config.reportedCashHandovers).toEqual(rows().settings.config.reportedCashHandovers);  // imported record kept
  expect(await snap(app)).toBe(before);                                       // payments, bills, expenses, rooms untouched
  const hist=page.locator('#tbl-handovers tbody tr');
  await expect(hist).toHaveCount(1);
  await expect(hist).toContainText('Short ₱200.00');
  await expect(page.locator('#tbl-handover-months')).toContainText('December 2026');
  await expect(page.locator('#handover-history')).toContainText('Imported report 2026-12-07: ₱12,345.00 reported received');
  // The imported report is not in the monthly totals (received column shows only 1,800).
  await expect(page.locator('#tbl-handover-months tbody tr')).toContainText('₱1,800.00');
  await expect(page.locator('#tbl-handover-months tbody tr')).not.toContainText('12,345');
  // Survives a reload from the server.
  await page.evaluate(async()=>{await loadDB();renderHandovers();});
  await expect(page.locator('#tbl-handovers tbody tr')).toHaveCount(1);
});

test('payments and expenses cannot be allocated twice, including from another device',async({app,page})=>{
  await boot(app,page);
  await openWeek(page);
  await page.locator('[data-pay="p-gcash"] input[type=checkbox]').uncheck();
  await page.locator('[data-exp="e-rep"] input[type=checkbox]').uncheck();
  await page.locator('#ho-cash').fill('3000');
  await page.locator('#ho-save').click();
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  // A second handover for the same week only offers what is still unallocated.
  await openWeek(page);
  await expect(page.locator('#ho-pays .ho-line')).toHaveCount(1);
  await expect(page.locator('[data-pay="p-gcash"]')).toHaveCount(1);
  await expect(page.locator('#ho-exps .ho-line')).toHaveCount(1);
  // Meanwhile another device allocates p-gcash: the save is refused, nothing written.
  // Clone first: the stub stores the uploaded row by reference, so the server copy must be independent.
  await page.evaluate(()=>{window.__TEST__.rows.settings=JSON.parse(JSON.stringify(window.__TEST__.rows.settings));const c=window.__TEST__.rows.settings.config;
    c.cashHandovers=[...(c.cashHandovers||[]),{id:'other-device',version:1,createdAt:1,supersedes:null,date:'2026-12-12',from:'2026-12-05',to:'2026-12-11',
      payments:[{id:'p-gcash',by:'owner',kind:'bill',amount:3000}],expenses:[],prior:0,cash:0,transfer:0,note:''}];});
  const n=(await app.writeLog()).length;
  await page.locator('#ho-cash').fill('10');
  await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('already in another handover');
  expect((await app.writeLog()).length).toBe(n);
  // After reopening, the other device's handover is kept and p-gcash is no longer offered.
  await page.evaluate(()=>closeModal());
  await page.evaluate(async()=>{await loadDB();});
  await openWeek(page);
  await expect(page.locator('[data-pay="p-gcash"]')).toHaveCount(0);
});

test('correction appends a new version, keeps the old one, and frees nothing twice',async({app,page})=>{
  await boot(app,page);
  await openWeek(page);
  await page.locator('#ho-cash').fill('1000');
  await page.locator('#ho-save').click();
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  const first=(await app.db()).settings.cashHandovers[0];
  await page.locator('#tbl-handovers button',{hasText:'Correct'}).click();
  await expect(page.locator('#ho-cash')).toHaveValue('1000');
  await expect(page.locator('#ho-pays .ho-line')).toHaveCount(3);            // its own items stay selectable
  await page.locator('[data-exp="e-rep"] input[type=checkbox]').uncheck();
  await page.locator('#ho-cash').fill('2500');
  await page.locator('#ho-save').click();
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  const list=(await app.db()).settings.cashHandovers;
  expect(list).toHaveLength(2);
  expect(list[0]).toEqual(first);                                              // original kept byte-for-byte
  expect(list[1]).toMatchObject({supersedes:first.id,cash:2500});
  expect(list[1].expenses.map(e=>e.id)).toEqual(['e-sal']);
  await expect(page.locator('#tbl-handovers tbody tr')).toHaveCount(1);
  await expect(page.locator('#tbl-handovers')).toContainText('Corrected · 1 earlier version');
  // The released expense is available to a new handover; corrected items are not.
  await openWeek(page);
  await expect(page.locator('#ho-exps .ho-line')).toHaveCount(1);
  await expect(page.locator('[data-exp="e-rep"]')).toHaveCount(1);
  await expect(page.locator('#ho-pays .ho-line')).toHaveCount(0);
});

test('later payment edits are flagged, invalid input refused, phone layout fits',async({app,page})=>{
  await page.setViewportSize({width:390,height:844});
  await boot(app,page);
  await openWeek(page);
  await page.locator('#ho-cash').fill('-5');
  await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toHaveText('Enter valid dates and amounts (0 or more).');
  expect(await app.writeLog()).toEqual([]);
  const overflow=await page.evaluate(()=>{const m=document.querySelector('#overlay .modal')||document.getElementById('ho-form');return m.scrollWidth-m.clientWidth;});
  expect(overflow).toBeLessThanOrEqual(0);
  await page.locator('#ho-cash').fill('2000');
  await page.locator('#ho-save').click();
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  await page.evaluate(()=>{db.payments.find(p=>p.id==='p-cash1').amount=3999;renderHandovers();});
  await expect(page.locator('#tbl-handovers')).toContainText('changed after this handover');
  // The stored snapshot is unchanged.
  expect((await app.db()).settings.cashHandovers[0].payments.find(l=>l.id==='p-cash1').amount).toBe(4000);
});

test('rework: a failed server re-read saves nothing and keeps the other device\'s handover',async({app,page})=>{
  await boot(app,page);
  await openWeek(page);
  await page.locator('#ho-cash').fill('100');
  await app.failTables(['settings'],'network');
  const n=(await app.writeLog()).length;
  await page.locator('#ho-save').click();
  await expect(page.locator('#ho-status')).toContainText('could not check the latest handovers');
  expect((await app.writeLog()).slice(n).filter(w=>w.table==='settings')).toEqual([]);
  expect(await app.outbox()).toEqual([]);
  expect((await app.db()).settings.cashHandovers).toBeUndefined();
  await app.clearFailures();
  await page.locator('#ho-save').click();                                    // retry once online
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  expect((await app.db()).settings.cashHandovers).toHaveLength(1);
});

test('rework: narrowing the period drops out-of-period items; corrections do not pre-tick new items',async({app,page})=>{
  await boot(app,page);
  await openWeek(page);
  await page.locator('#ho-from').fill('2026-10-01');
  await expect(page.locator('[data-pay="p-old"]')).toHaveCount(1);
  await page.locator('#ho-from').fill('2026-12-05');
  await expect(page.locator('[data-pay="p-old"]')).toHaveCount(0);
  await page.locator('[data-pay="p-gcash"] input[type=checkbox]').uncheck();
  await page.locator('#ho-cash').fill('3000');
  // Worked: caretaker 4000+1500 = 5500; expenses 2500; expected 3000; received 3000 → Balanced.
  await expect(page.locator('#ho-summary')).toContainText('Expected handover₱3,000.00');
  await expect(page.locator('#ho-summary')).toContainText('DifferenceBalanced');
  await page.locator('#ho-save').click();
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  expect((await app.db()).settings.cashHandovers[0].payments.map(l=>l.id)).toEqual(['p-cash1','p-cash2']);
  await page.locator('#tbl-handovers button',{hasText:'Correct'}).click();
  await expect(page.locator('[data-pay="p-gcash"] input[type=checkbox]')).not.toBeChecked();
  await expect(page.locator('[data-pay="p-cash1"] input[type=checkbox]')).toBeChecked();
  await page.locator('#ho-from').fill('2026-12-07');                         // the original item stays listed
  await expect(page.locator('[data-pay="p-cash1"]')).toHaveCount(1);
});

test('rework: malformed stored entries do not break the tab and are carried through unchanged',async({app,page})=>{
  const r=rows();
  const bad={id:'bad-time',version:1,createdAt:1e20,supersedes:null,date:'2026-12-01',from:'2026-11-25',to:'2026-12-01',payments:[],expenses:[],prior:0,cash:5,transfer:0,note:''};
  const fix={...bad,id:'fixed',createdAt:2,supersedes:'bad-time',cash:6};
  const future={id:'v2-entry',version:2,whatever:true};
  r.settings.config.cashHandovers=[bad,fix,future];
  r.settings.config.reportedCashHandovers={'2026-12-07':{totalReportedCashReceived:'n/a'}};
  await boot(app,page,r);
  await expect(page.locator('#pay-body')).toBeAttached();
  await expect(page.locator('#handover-history')).toContainText('see original record');
  await expect(page.locator('#handover-history')).not.toContainText('NaN');
  await expect(page.locator('#tbl-handovers tbody tr')).toHaveCount(1);       // only the valid one is shown
  await openWeek(page);
  await page.locator('#ho-cash').fill('1');
  await page.locator('#ho-save').click();
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  const saved=(await app.db()).settings.cashHandovers;
  expect(saved.slice(0,3)).toEqual([bad,fix,future]);
  expect(saved).toHaveLength(4);
});
