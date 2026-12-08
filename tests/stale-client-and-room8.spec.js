// TASK-015: stale-client marker/outbox replay, Room 8 property rules, December 2026 prospective start.
const {test,expect}=require('./support/fixtures');
const {propertyRows,terms}=require('./support/phase1-fixtures');
test.use({serviceWorkers:'block'});

// Room 8 property rules (owner, 2026-12-07): electricity by meter; water included in rent (₱0 separate);
// Wi-Fi unavailable (₱0); rental due date not configured -> rent held. Synthetic rent/tenant values.
function room8Rows() {
  const rows=propertyRows();const r08=rows.rooms.find(r=>r.id==='R08');
  r08.rent=3750; // legacy room rent exists and must NOT be used
  r08.wifi=false;
  r08.management.terms=[terms({from:'2026-12',rentMode:'fixed',rent:3750,water:0,wifi:0,electricity:22,rentalDay:null,readingDay:25,electricityDay:null})];
  return rows;
}
async function boot(app,page,rows) {
  await page.clock.install({time:new Date('2026-12-07T04:00:00Z')});
  await app.seed(rows);await app.authenticate();await app.goto();await expect(page.locator('#app-root')).toBeVisible();
}

test('client sends the generation marker; new outbox ops are stamped, old queued ops replay as legacy',async({app,page})=>{
  await boot(app,page,room8Rows());
  const info=await page.evaluate(()=>window.__TEST__.createClientOptions.global.headers['X-Client-Info']);
  expect(info).toBe('supabase-js-web/2.108.2 apt-manager-phase1/1');
  await page.evaluate(()=>{localStorage.setItem('apt_outbox',JSON.stringify([
    {type:'upsert',table:'rooms',payload:{...getRoom('R07'),user_id:'user-1',tenant:'queued by old app'}},
    {type:'upsert',table:'rooms',payload:{...getRoom('R09'),user_id:'user-1',tenant:'queued by this app'},gen:1}]));});
  await page.evaluate(async()=>{await flushOutbox();});
  const writes=(await app.writeLog()).filter(w=>w.table==='rooms');
  const old=writes.find(w=>w.payload.id==='R07'),current=writes.find(w=>w.payload.id==='R09');
  expect(old.headers).toEqual({'X-Client-Info':'supabase-js-web/2.108.2'});
  expect(current.headers).toBeUndefined();
  expect(await app.outbox()).toEqual([]);
  // A failed write queued by this version carries gen 1.
  await app.failTables(['rooms'],'network');
  await page.evaluate(async()=>{await persistUpsert('rooms',{...getRoom('R11'),tenant:'offline edit'});});
  const q=await app.outbox();expect(q).toHaveLength(1);expect(q[0].gen).toBe(1);
});

test('Room 8: meter electricity only, water and Wi-Fi ₱0, rent held, no invented date or legacy rent',async({app,page})=>{
  await boot(app,page,room8Rows());
  const r=await page.evaluate(()=>({bill:computeBill('R08','2026-12',1200,1290,2),notice:arrangementNotice(computeBill('R08','2026-12',1200,1290,2)),
    held:billingHeld(getRoom('R08'),'2026-12'),unresolved:rentalUnresolved(getRoom('R08'),'2026-12')}));
  // Worked: 1290 - 1200 = 90 kWh x ₱22 = ₱1,980. Water ₱0 (included). Wi-Fi ₱0 (unavailable). Rent held.
  // Previous balance ₱0: November is unreconciled, so nothing carries automatically into December.
  expect(r.bill).toMatchObject({rent:0,kWh:90,electricity:1980,water:0,wifi:0,prevBalance:0,carryIn:0,totalDue:1980,balance:1980});
  expect(r.bill.arrangement).toMatchObject({rentHeld:true,rentalDue:null,readingDate:'2026-12-25',electricityDue:null,carryBlocked:true});
  expect(r.held).toBe(false);expect(r.unresolved).toBe(true);
  expect(r.notice).toContain('Rental schedule: Not configured');expect(r.notice).not.toMatch(/2026-12-0\d|2027-01-05|no rent due/);
  // Rendered billing card: the legacy ₱3,750 rent never appears as rent.
  await page.evaluate(()=>{document.getElementById('bill-m').value=11;document.getElementById('bill-y').value=2026;showTab('billing',navBtn('billing'));});
  await page.locator('#prev-R08').fill('1200');await page.locator('#curr-R08').fill('1290');await page.locator('#curr-R08').dispatchEvent('input');
  await expect(page.locator('#s-total-R08')).toHaveText('₱1,980.00');await expect(page.locator('#s-water-R08')).toHaveText('₱0.00');await expect(page.locator('#s-wifi-R08')).toHaveText('₱0.00');
  await expect(page.locator('#bill-room-R08')).toContainText('Not configured (held)');await expect(page.locator('#bill-room-R08')).not.toContainText('₱3,750');
  await page.locator('#bill-room-R08 button',{hasText:'Save Bill'}).click();
  await expect.poll(async()=>(await app.db()).bills.find(b=>b.roomId==='R08'&&b.period==='2026-12')?.totalDue).toBe(1980);
  const saved=(await app.db()).bills.find(b=>b.roomId==='R08'&&b.period==='2026-12');
  expect(saved).toMatchObject({rent:0,electricity:1980,water:0,wifi:0,prevBalance:0});
  expect((await app.writeLog()).filter(w=>w.table==='bills').every(w=>w.payload.user_id==='user-1'&&w.payload.roomId==='R08')).toBe(true);
  const print=await page.evaluate(()=>buildBillHTML(getBill('R08','2026-12')));
  expect(print).toContain('Not configured');expect(print).not.toMatch(/₱3,750|January 5|no rent due/);
});

test('December 2026 is prospective: November unchanged, not recalculated, not carried; earlier start rejected',async({app,page})=>{
  await boot(app,page,room8Rows());
  const before=(await app.db()).bills.filter(b=>b.period==='2026-11');
  const r=await page.evaluate(async()=>{const nov=computeBill('R08','2026-11',0,999,9);await saveBill(nov);recomputeBillsFrom('2026-11');
    return {nov,baseline:baselineOf(),dec:computeBill('R08','2026-12',100,150,2)};});
  expect(r.baseline).toEqual({version:1,confirmedFrom:'2026-12',unreconciledPeriods:['2026-11']});
  expect(r.nov.totalDue).toBe(5750);expect(r.dec.prevBalance).toBe(0);expect(r.dec.arrangement.carryBlocked).toBe(true);
  expect((await app.db()).bills.filter(b=>b.period==='2026-11')).toEqual(before);
  // Configuring November (retrospective) is refused by the form.
  await page.evaluate(()=>openManagementModal('R07'));
  await page.locator('#mg-from').fill('2026-11');await page.locator('#mg-readingDay').fill('25');
  await page.locator('#management-save').click();
  await expect(page.locator('#management-save-status')).toContainText('prospective month');
  expect((await app.db()).rooms.find(x=>x.id==='R07').management.terms.every(t=>t.from>='2026-12')).toBe(true);
});
