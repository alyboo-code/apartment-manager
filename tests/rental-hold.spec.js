// TASK-014: unknown rental due dates show "Not configured" and never borrow legacy rent or the 5th.
// Owner decision 2026-12-07: rent-bearing terms without a day bill utilities with rent held out;
// empty terms create no bill; months before the first term keep legacy billing.
const {test,expect,seedRows}=require('./support/fixtures');
const {propertyRows,management,terms}=require('./support/phase1-fixtures');
test.use({serviceWorkers:'block'});

function holdRows() {
  const rows=propertyRows();
  const get=n=>rows.rooms.find(r=>r.id===n);
  get('R08').management.terms=[terms({rentalDay:null,water:150,wifi:300})];   // rent-bearing, date unknown
  get('R05').management.terms=[];                                             // explicitly managed, no terms yet
  get('R16').management.terms=[terms({rentMode:'free',rent:0,rentalDay:null})]; // caretaker, free rent
  get('R02').management.terms=[terms({rentMode:'free',rent:0,rentalDay:null})]; // regular stay, free rent
  get('R06').management.terms=[terms({rentalDay:null})];                      // reserved
  get('R03').management.terms=[terms({rentalDay:null})];                      // vacant
  get('R10').management.terms=[];                                             // has a legitimate Nov bill
  return rows;
}
async function boot(app,page,rows=holdRows()) {
  await app.seed(rows);await app.authenticate();await app.goto();await expect(page.locator('#app-root')).toBeVisible();
}
async function openBilling(page) {
  await page.evaluate(()=>{document.getElementById('bill-m').value=11;document.getElementById('bill-y').value=2026;showTab('billing',navBtn('billing'));});
}

test('rent-bearing unknown due date: utilities bill, rent held out and never legacy',async({app,page})=>{
  await boot(app,page);
  const r=await page.evaluate(()=>({valid:managementOf(getRoom('R08'))!==null,held:billingHeld(getRoom('R08'),'2026-12'),
    bill:computeBill('R08','2026-12',100,150,2)}));
  expect(r.valid).toBe(true);expect(r.held).toBe(false);
  // Worked: 50 kWh x 22 = 1100; water 2 x 150 = 300; WiFi 300; rent held (0, excluded); total 1700.
  expect(r.bill).toMatchObject({rent:0,electricity:1100,water:300,wifi:300,prevBalance:0,totalDue:1700});
  expect(r.bill.arrangement).toMatchObject({rentHeld:true,rentalDue:null,readingDate:'2026-12-25',electricityDue:null});
  await openBilling(page);
  const card=page.locator('#bill-room-R08');
  await expect(card).toContainText('Rental schedule: Not configured');await expect(card).toContainText('Rent held');
  await page.locator('#curr-R08').fill('150');await page.locator('#prev-R08').fill('100');await page.locator('#curr-R08').dispatchEvent('input');
  await expect(page.locator('#s-total-R08')).toHaveText('₱1,700.00');await expect(card).toContainText('Not configured (held)');
  await page.locator('#bill-room-R08 button',{hasText:'Save Bill'}).click();
  await expect.poll(async()=>(await app.db()).bills.find(b=>b.roomId==='R08'&&b.period==='2026-12')?.totalDue).toBe(1700);
  await page.evaluate(async()=>{await loadDB();});
  const saved=await page.evaluate(()=>{const b=getBill('R08','2026-12');return {a:arrangementOf(b),label:dueDateInfo(b).dateLabel,html:buildBillHTML(b),msg:buildReminderMsg(b),
    again:computeBill('R08','2026-12',100,150,2).totalDue};});
  expect(saved.a.rentHeld).toBe(true);expect(saved.label).toBe('Not configured');expect(saved.again).toBe(1700);
  expect(saved.html).toContain('Not configured (held)');expect(saved.html).not.toContain('no rent due');expect(saved.html).not.toMatch(/5, 2027|January 5/);
  expect(saved.msg).toContain('Rent held');expect(saved.msg).not.toMatch(/days late|was due/i);
  const writes=await app.writeLog();
  expect(writes.every(w=>w.table==='bills'&&w.payload.roomId==='R08'&&w.payload.user_id==='user-1')).toBe(true);
});

test('managed room with empty terms is held: no bill, no inputs, skipped by Generate All and Quick Entry',async({app,page})=>{
  await boot(app,page);
  const r=await page.evaluate(()=>({valid:managementOf(getRoom('R05'))!==null,bill:computeBill('R05','2026-12',100,150,2),
    held:billingHeld(getRoom('R05'),'2026-12'),later:computeBill('R05','2027-03',100,150,2)}));
  expect(r).toEqual({valid:true,bill:null,held:true,later:null});
  await openBilling(page);
  const card=page.locator('#bill-room-R05');
  await expect(card).toContainText('Rental due date: Not configured');await expect(card).toContainText('On hold');
  await expect(page.locator('#curr-R05')).toHaveCount(0);
  await page.locator('#curr-R01').fill('150');await page.evaluate(()=>generateAllBills());
  await expect.poll(async()=>(await app.db()).bills.filter(b=>b.period==='2026-12').map(b=>b.roomId)).toEqual(['R01']);
  await page.evaluate(()=>openQuickEntry());
  await expect(page.locator('#qe-held')).toContainText('R05');await expect(page.locator('#qe-held')).toContainText('R10');
  await expect(page.locator('#qe-held')).not.toContainText('R08');
  await expect(page.locator('#qe-curr-R05')).toHaveCount(0);await expect(page.locator('#qe-curr-R08')).toHaveCount(1);
  await page.evaluate(()=>closeModal());
  const writes=await app.writeLog();
  expect(writes.every(w=>w.table==='bills'&&w.payload.roomId==='R01'&&w.payload.user_id==='user-1')).toBe(true);
});

test('months before the first term keep legacy billing; the term month onward is not legacy',async({app,page})=>{
  const rows=holdRows();rows.rooms.find(r=>r.id==='R07').management.terms=[terms({from:'2027-01',rentalDay:null})];
  await boot(app,page,rows);
  const r=await page.evaluate(()=>({dec:computeBill('R07','2026-12',100,150,2),jan:computeBill('R07','2027-01',100,150,2),
    decUnresolved:rentalUnresolved(getRoom('R07'),'2026-12'),janUnresolved:rentalUnresolved(getRoom('R07'),'2027-01')}));
  // December (before the first term): legacy room rent 3750, legacy rates; no arrangement.
  expect(r.dec.rent).toBe(3750);expect(r.dec.arrangement).toBeUndefined();expect(r.decUnresolved).toBe(false);
  // January: rent held, utilities from the terms.
  expect(r.jan).toMatchObject({rent:0,electricity:1100,arrangement:{rentHeld:true,rentalDue:null}});expect(r.janUnresolved).toBe(true);
});

test('Not configured shows on tenant card and bill sheet due column',async({app,page})=>{
  await boot(app,page);
  await page.evaluate(()=>showTab('tenants',navBtn('tenants')));
  await expect(page.locator('#tenants-content')).toContainText('Rental due: Not configured');
  await page.evaluate(()=>showTab('billsheet',document.querySelector('nav button[onclick*="billsheet"]')));
  await page.selectOption('#bs-y','2026');await page.selectOption('#bs-m','11');
  await page.locator('.bs-options summary').click();await page.check('#bs-col-dueDate');
  const due=num=>page.locator('#bs-table tbody tr',{hasText:num}).first().locator('[data-bs-column="dueDate"]');
  await expect(due('R08')).toHaveText('Not configured');await expect(due('R05')).toHaveText('Not configured');
  await expect(due('R07')).toHaveText('—');
  await page.check('#bs-room-details');
  const ref=num=>page.locator('#bs-table tbody tr',{hasText:num}).first().locator('[data-bs-column="roomRent"]');
  await expect(ref('R08')).toHaveText('Not configured');await expect(ref('R05')).toHaveText('Not configured');
  await expect(page.locator('.bs-held-note')).toHaveCount(0);
  await page.evaluate(async()=>{await saveBill(computeBill('R08','2026-12',100,150,2));renderBillSheet();});
  await expect(due('R08')).toContainText('Rental due: Not configured');await expect(ref('R08')).toHaveText('Not configured (held)');
  await expect(page.locator('#bs-table tbody tr',{hasText:'R08'}).first().locator('[data-bs-column="rent"]')).toHaveText('Not configured');
  await expect(page.locator('.bs-held-note')).toContainText('Rent totals exclude held rent');
});

test('rendered dashboard: empty-terms rooms are not demanded, counted or offered Generate',async({app,page})=>{
  await page.clock.install({time:new Date('2026-12-26T04:00:00Z')});
  await boot(app,page);
  await page.evaluate(()=>{document.getElementById('dash-m').value=11;document.getElementById('dash-y').value=2026;showTab('dashboard',navBtn('dashboard'));renderDashboard();});
  // The December missing-bill notice specifically (R08 also appears in a separate deposit reminder).
  const december=page.locator('#dash-notices > div',{hasText:/No\s+December 2026\s+bill yet/});
  await expect(december).toHaveCount(1);
  const text=await december.innerText();
  const listed=text.match(/Room (.*)\./)[1].split(', ');
  expect(listed).toContain('R07');expect(listed).toContain('R08');
  expect(listed).not.toContain('R05');expect(listed).not.toContain('R10');
  const held=page.locator('#dash-rooms tr',{hasText:'R05'});
  await expect(held).toContainText('On hold: arrangement terms not configured');await expect(held.locator('button',{hasText:'Generate'})).toHaveCount(0);
  await expect(page.locator('#dash-rooms tr',{hasText:'R08'}).locator('button',{hasText:'Generate'})).toHaveCount(1);
  await expect(page.locator('#dash-rooms tr',{hasText:'R07'}).locator('button',{hasText:'Generate'})).toHaveCount(1);
  // 15 eligible (R01-R17 less vacant R03/R14, reserved R06/R13, plus C01/C02); R05, R10 held -> 13.
  await expect(page.locator('#dash-stats')).toContainText('0/13');
  await page.evaluate(()=>showTab('tenants',navBtn('tenants')));
  await expect(page.locator('#tenants-content')).toContainText('Rent terms not configured');
});

test('caretaker and free-rent arrangements bill electricity without an invented rental date',async({app,page})=>{
  await boot(app,page);
  const r=await page.evaluate(()=>['R16','R02'].map(id=>computeBill(id,'2026-12',100,150,2)));
  // 50 kWh x ₱22 = ₱1,100; free rent 0; water 0 (included); WiFi 0.
  for (const b of r) {
    expect(b).toMatchObject({rent:0,electricity:1100,water:0,wifi:0,prevBalance:0,totalDue:1100});
    expect(b.arrangement).toMatchObject({rentalDue:null,readingDate:'2026-12-25',electricityDue:null});
  }
  await page.evaluate(async()=>{await saveBill(computeBill('R16','2026-12',100,150,2));});
  await page.evaluate(async()=>{await loadDB();});
  const saved=await page.evaluate(()=>{const b=getBill('R16','2026-12');return {a:arrangementOf(b),info:dueDateInfo(b),notice:arrangementNotice(b),html:buildBillHTML(b),msg:buildReminderMsg(b)};});
  expect(saved.a).not.toBeNull();expect(saved.info.dateLabel).toBe('Not configured');expect(saved.info.due).toBeNull();
  expect(saved.notice).toContain('Rental schedule: Not configured (no rent due)');expect(saved.html).toContain('Not configured');
  expect(saved.msg).not.toMatch(/days late|was due/i);
});

test('reserved and vacant arrangements never generate rental obligations',async({app,page})=>{
  await boot(app,page);
  const r=await page.evaluate(()=>['R06','R03','R13','R14'].map(id=>({bill:computeBill(id,'2026-12',100,150,2),held:billingHeld(getRoom(id),'2026-12')})));
  expect(r.every(x=>x.bill===null&&x.held===false)).toBe(true);
  await openBilling(page);
  for (const id of ['R06','R03']) await expect(page.locator(`#bill-room-${id}`)).toHaveCount(0);
});

test('legitimate historical bills on unresolved rooms are preserved exactly',async({app,page})=>{
  await boot(app,page);const before=(await app.db()).bills.find(b=>b.roomId==='R10'&&b.period==='2026-11');
  const r=await page.evaluate(async()=>{const c=computeBill('R10','2026-11',999,1000,9,true,true);await saveBill(c);return {c,held:billingHeld(getRoom('R10'),'2026-11')};});
  expect(r.held).toBe(false);
  const after=(await app.db()).bills.find(b=>b.roomId==='R10'&&b.period==='2026-11');
  expect(after).toEqual(before);expect(r.c.totalDue).toBe(5750);
});

test('legacy unmanaged account billing is unchanged',async({app,page})=>{
  await boot(app,page,seedRows());
  const r=await page.evaluate(()=>({bill:computeBill('room-1','2026-07',100,150,2),held:billingHeld(getRoom('room-1'),'2026-07'),info:dueDateInfo({period:'2026-07',balance:1})}));
  expect(r.held).toBe(false);
  expect(r.bill).toMatchObject({rent:5000,electricity:850,water:300,wifi:300,totalDue:6450});expect(r.bill.arrangement).toBeUndefined();
  expect(r.info.dateLabel).toContain('Aug 5, 2026');
  expect(await app.writeLog()).toEqual([]);
});

test('management form saves a blank rental day as Not configured; later months hold rent only',async({app,page})=>{
  await boot(app,page);
  await page.evaluate(()=>openManagementModal('R07'));
  await page.locator('#mg-from').fill('2027-01');await page.locator('#mg-rentalDay').fill('');await page.locator('#mg-readingDay').fill('25');
  await page.locator('#management-save').click();await expect(page.locator('#management-save-status')).toHaveText('Saved to cloud.');
  const room=(await app.db()).rooms.find(r=>r.id==='R07');
  expect(room.management.terms.at(-1)).toMatchObject({from:'2027-01',rentalDay:null});
  const r=await page.evaluate(()=>({dec:computeBill('R07','2026-12',100,150,2),jan:computeBill('R07','2027-01',100,150,2)}));
  expect(r.dec).toMatchObject({rent:3750,arrangement:{rentalDue:'2026-12-05'}});expect(r.jan).toMatchObject({rent:0,totalDue:1100,arrangement:{rentHeld:true,rentalDue:null}});
  // Invalid day is still rejected.
  await page.evaluate(()=>openManagementModal('R11'));
  await page.locator('#mg-from').fill('2027-01');await page.locator('#mg-rentalDay').fill('40');await page.locator('#mg-readingDay').fill('25');
  await page.locator('#management-save').click();await expect(page.locator('#management-save-status')).toContainText('Enter all amounts/days');
});
