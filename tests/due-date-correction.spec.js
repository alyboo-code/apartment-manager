// TASK-018 / D-053: correct the rental due date shown for an existing legacy bill without
// rewriting the bill or recalculating anything. Corrections live in phase1Baseline.rentalDueCorrections.
const {test,expect}=require('./support/fixtures');
const {propertyRows}=require('./support/phase1-fixtures');
test.use({serviceWorkers:'block'});

const FIN=['id','user_id','roomId','period','rent','prevReading','currReading','kWh','electricity','persons','water','wifi',
  'prevBalance','carryIn','extras','totalDue','paidAmount','balance','status','tenantName','roomNumber','createdAt'];
const pick=b=>Object.fromEntries(FIN.map(k=>[k,b[k]]));

async function boot(app,page,rows=propertyRows()) {
  await app.seed(rows);await app.authenticate();await app.goto();await expect(page.locator('#app-root')).toBeVisible();
}
async function openNovember(page) {
  await page.evaluate(()=>{document.getElementById('bill-m').value=10;document.getElementById('bill-y').value=2026;showTab('billing',navBtn('billing'));});
}
async function correct(page,room,{date,unknown=false}) {
  await page.locator(`#bill-room-${room} button`,{hasText:'Correct due date'}).click();
  if (date) await page.locator('#due-correct-date').fill(date);
  await page.locator('#due-correct-unknown').setChecked(unknown);
  await page.locator('#management-save').click();
  await expect(page.locator('#management-save-status')).toHaveText('Saved to cloud.');
  await page.evaluate(()=>closeModal());
}

test('corrected date is shown everywhere; only the settings row is written; amounts unchanged',async({app,page})=>{
  await boot(app,page);
  const before=await app.db();
  const recompute0=await page.evaluate(()=>JSON.stringify(computeBill('R02','2026-11',0,100,2)));
  await openNovember(page);
  await expect(page.locator('#bill-room-R02')).toContainText('Dec 5, 2026');
  await correct(page,'R02',{date:'2026-11-05'});
  const after=await app.db();
  expect(after.settings.phase1Baseline).toEqual({version:1,confirmedFrom:'2026-12',unreconciledPeriods:['2026-11'],
    rentalDueCorrections:{'historic-1':'2026-11-05'}});
  expect(after.bills.map(pick)).toEqual(before.bills.map(pick));
  expect(after.payments).toEqual(before.payments);
  expect(after.rooms).toEqual(before.rooms);
  const writes=await app.writeLog();
  expect(writes.length).toBeGreaterThan(0);
  expect(writes.every(w=>w.table==='settings'&&w.payload.user_id==='user-1')).toBe(true);
  expect(writes.at(-1).payload.config.phase1Baseline.rentalDueCorrections).toEqual({'historic-1':'2026-11-05'});
  expect(writes.at(-1).payload.config.name).toBe(before.settings.name);   // the rest of settings is kept
  await expect(page.locator('#bill-room-R02')).toContainText('Nov 5, 2026');
  await expect(page.locator('#bill-room-R02')).not.toContainText('Dec 5, 2026');
  const r=await page.evaluate(()=>{const b=getBill('R02','2026-11');return {label:dueDateInfo(b).dateLabel,html:buildBillHTML(b),msg:buildReminderMsg(b),
    recompute:JSON.stringify(computeBill('R02','2026-11',0,100,2)),other:dueDateInfo(getBill('R03','2026-11')).dateLabel};});
  expect(r.label).toBe('Nov 5, 2026');expect(r.html).toContain('November 5, 2026');expect(r.html).not.toContain('December 5, 2026');
  expect(r.msg).toContain('was due last Nov 5, 2026');
  expect(r.recompute).toBe(recompute0);                       // re-computing the existing bill is unchanged
  expect(r.other).toBe('Dec 5, 2026');                        // uncorrected bills keep the legacy date
  // Persists across a reload from the server.
  await page.evaluate(async()=>{await loadDB();});
  expect(await page.evaluate(()=>dueDateInfo(getBill('R02','2026-11')).dateLabel)).toBe('Nov 5, 2026');
});

test('Not confirmed: never late, never in overdue alerts, no "was due" wording; overdue uses corrected dates',async({app,page})=>{
  await boot(app,page);
  await openNovember(page);
  await correct(page,'R03',{unknown:true});
  await correct(page,'R04',{date:'2026-10-06'});
  const r=await page.evaluate(()=>{const u=getBill('R03','2026-11'),c=getBill('R04','2026-11');
    const today=new Date();today.setHours(0,0,0,0);
    return {label:dueDateInfo(u).dateLabel,late:dueDateInfo(u).daysLate,html:buildBillHTML(u),msg:buildReminderMsg(u),
      overdue:getOverdueBills(0).map(x=>({id:x.bill.id,late:x.daysLate})),
      expectLate:Math.floor((today-new Date(2026,9,6))/86400000)};});
  expect(r.label).toBe('Not confirmed');expect(r.late).toBe(0);
  expect(r.html).toContain('Not confirmed');expect(r.html).not.toContain('December 5');
  expect(r.msg).not.toMatch(/was due/);expect(r.msg).toContain('is still open');
  expect(r.overdue.some(x=>x.id==='historic-2')).toBe(false);
  expect(r.overdue.find(x=>x.id==='historic-3').late).toBe(r.expectLate);
  await expect(page.locator('#bill-room-R03')).toContainText('Rental due date: Not confirmed');
  // Re-opening shows the saved state; switching back to a date works.
  await page.locator('#bill-room-R03 button',{hasText:'Correct due date'}).click();
  await expect(page.locator('#due-correct-unknown')).toBeChecked();
  await page.evaluate(()=>closeModal());
  await correct(page,'R03',{date:'2026-11-29'});
  expect((await app.db()).settings.phase1Baseline.rentalDueCorrections).toEqual({'historic-2':'2026-11-29','historic-3':'2026-10-06'});
});

test('no control without confirmed starting balances; invalid stored values and arrangement bills are ignored',async({app,page})=>{
  const rows=propertyRows();
  rows.settings.config.phase1Baseline={...rows.settings.config.phase1Baseline,
    rentalDueCorrections:{'historic-4':'2026-02-30','historic-5':42,'historic-6':'2026-11-03'}};
  await boot(app,page,rows);
  const r=await page.evaluate(()=>{const b=getBill('R07','2026-11');
    const managed={...b,arrangement:phase1Snapshot(getRoom('R07'),'2026-12',null)};
    return {bad1:dueDateInfo(getBill('R05','2026-11')).dateLabel,bad2:dueDateInfo(getBill('R06','2026-11')).dateLabel,
      ok:dueDateInfo(b).dateLabel,arr:rentalDueCorrection(managed)};});
  expect(r).toEqual({bad1:'Dec 5, 2026',bad2:'Dec 5, 2026',ok:'Nov 3, 2026',arr:undefined});
  // Without a baseline the control is hidden and nothing can be saved.
  const none=propertyRows();delete none.settings.config.phase1Baseline;
  await boot(app,page,none);await openNovember(page);
  await expect(page.locator('#bill-room-R02')).toContainText('Dec 5, 2026');
  await expect(page.locator('button',{hasText:'Correct due date'})).toHaveCount(0);
  await page.evaluate(()=>{openDueCorrection('historic-1');});
  await expect(page.locator('#due-correct-date')).toHaveCount(0);
});

test('invalid input is refused and saving starting balances keeps corrections',async({app,page})=>{
  const rows=propertyRows();
  rows.settings.config.phase1Baseline={...rows.settings.config.phase1Baseline,rentalDueCorrections:{'historic-1':null}};
  await boot(app,page,rows);await openNovember(page);
  await page.locator('#bill-room-R07 button',{hasText:'Correct due date'}).click();
  await page.locator('#due-correct-date').fill('');
  await page.locator('#management-save').click();
  await expect(page.locator('#management-save-status')).toHaveText('Enter a date, or tick Not confirmed.');
  expect(await app.writeLog()).toEqual([]);
  await page.evaluate(()=>{closeModal();openBaselineModal();});
  await page.locator('#management-save').click();
  await expect(page.locator('#management-save-status')).toHaveText('Saved to cloud.');
  expect((await app.db()).settings.phase1Baseline).toEqual({version:1,confirmedFrom:'2026-12',unreconciledPeriods:['2026-11'],
    rentalDueCorrections:{'historic-1':null}});
});
