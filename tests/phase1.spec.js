const {test,expect,seedRows}=require('./support/fixtures');
const {propertyRows}=require('./support/phase1-fixtures');
test.use({serviceWorkers:'block'});
async function boot(app,page,rows=propertyRows()) {
  await app.seed(rows);await app.authenticate();await app.goto();await expect(page.locator('#app-root')).toBeVisible();
}
async function fillArrangement(page,from='2027-01') {
  await page.locator('#mg-from').fill(from);await page.locator('#mg-rentalDay').fill('19');await page.locator('#mg-readingDay').fill('25');
}
test('explicit setup preserves synthetic baseline, IDs, snapshots, opaque data and all receipts',async({app,page})=>{
  await boot(app,page);
  const before=await app.db();expect(before.rooms).toHaveLength(21);expect(before.bills).toHaveLength(18);
  expect(before.payments).toHaveLength(7);expect(before.payments.reduce((n,p)=>n+p.amount,0)).toBe(28250);
  await page.evaluate(()=>openManagementModal('R17'));await fillArrangement(page);await page.locator('#mg-water').fill('0');await page.locator('#mg-wifi').fill('0');
  await page.locator('#management-save').click();await expect(page.locator('#management-save-status')).toHaveText('Saved to cloud.');
  const after=await app.db();expect(after.bills).toEqual(before.bills);expect(after.payments).toEqual(before.payments);
  expect(after.rooms).toHaveLength(21);expect(after.rooms.find(r=>r.id==='R17').data).toEqual(before.rooms.find(r=>r.id==='R17').data);
  const writes=await app.writeLog();expect(writes.every(w=>w.table==='rooms' && w.payload.user_id==='user-1')).toBeTruthy();
  expect(await page.evaluate(()=>window.__TEST__.rows.payments.filter(p=>!window.__TEST__.rows.bills.some(b=>b.id===p.billId)).length)).toBe(8);
});
test('current tenants, history, vacant availability and reservation are independent',async({app,page})=>{
  await boot(app,page);await page.evaluate(()=>showTab('tenants',navBtn('tenants')));
  await expect(page.locator('#tenants-content')).toContainText('Current tenants');await expect(page.locator('#tenants-content')).toContainText('Tenant history');
  const state=await page.evaluate(()=>({current:db.rooms.filter(r=>isCurrentRoom(r)&&r.tenant==='Reymart').map(r=>r.id),
    vacancy:getOccupancy('2026-12').vacant.map(r=>r.number),reserved:getOccupancy('2026-12').reserved,
    rejected:computeBill('R06','2026-12',0,1,1),old:getBill('old-R13','2026-11')}));
  expect(state.current).toEqual(['R15']);expect(state.vacancy).toEqual(['C03','R03','R14']);expect(state.reserved).toEqual(['R06','R13']);expect(state.rejected).toBeNull();expect(state.old.tenantName).toBe('Reymart');
});
test('worked bills: per-person, included water, caretaker and unreconciled carry',async({app,page})=>{
  await boot(app,page);const b=await page.evaluate(()=>['R01','R17','R16','R09'].map(id=>computeBill(id,'2026-12',100,150,2)));
  expect(b[0]).toMatchObject({rent:3750,electricity:1100,water:0,wifi:0,prevBalance:0,totalDue:4850});
  expect(b[1]).toMatchObject({rent:10000,electricity:1100,water:0,wifi:0,totalDue:11100});
  expect(b[2]).toMatchObject({rent:0,electricity:1100,water:0,wifi:0,totalDue:1100});
  expect(b[3]).toMatchObject({rent:3750,electricity:1100,water:0,wifi:0,totalDue:4850});
  expect(b[1].arrangement).toMatchObject({away:false,rentalDue:'2026-12-19',readingDate:'2026-12-25',electricityDue:null,carryBlocked:true});
});
test('explicit charged-water arrangement stays configurable without changing included-water property defaults',async({app,page})=>{
  await boot(app,page);
  const result=await page.evaluate(()=>{getRoom('R01').management.terms[0].water=150;return computeBill('R01','2026-12',100,150,2);});
  expect(result).toMatchObject({rent:3750,electricity:1100,water:300,wifi:0,totalDue:5150});
});

test('snapshot terms and explicit away survive reload, room edits and rate recompute',async({app,page})=>{
  await boot(app,page);await page.evaluate(async()=>{await saveBill(computeBill('R17','2026-12',100,150,2));});
  const before=(await app.db()).bills.find(b=>b.roomId==='R17'&&b.period==='2026-12');await page.evaluate(async()=>{await loadDB();});
  const result=await page.evaluate(()=>{getRoom('R17').management.terms.push({...getRoom('R17').management.terms[0],from:'2027-01',rent:20000,water:900,electricity:99,rentalDay:1});
    db.settings.water=999;db.settings.electricity=999;recomputeBillsFrom('2026-12');
    return {bill:computeBill('R17','2026-12',100,150,2),newBill:computeBill('R17','2027-01',150,151,2)};});
  expect(result.bill).toMatchObject({totalDue:before.totalDue,rent:10000,water:0,arrangement:{away:false,rentalDue:'2026-12-19'}});
  expect(result.newBill.rent).toBe(20000);expect(result.newBill.arrangement.rentalDue).toBe('2027-01-01');
});
test('Manila dates clamp February/leap/year rollover and electricity schedule stays separate',async({app,page})=>{
  await boot(app,page);const result=await page.evaluate(()=>({normal:calendarDate('2027-02',31),leap:calendarDate('2028-02',31),roll:calendarDate('2026-12',31,1),
    now:manilaToday(),today:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}));
  expect(result.normal).toBe('2027-02-28');expect(result.leap).toBe('2028-02-29');expect(result.roll).toBe('2027-01-31');expect(result.now).toBe(result.today);
});
test('new reminders/print do not claim unallocated components paid or overdue',async({app,page})=>{
  await boot(app,page);const result=await page.evaluate(()=>{const b=computeBill('R17','2026-12',0,50,1);b.id='new';b.paidAmount=100;b.balance-=100;db.bills.push(b);
    return {msg:buildReminderMsg(b),info:dueDateInfo(b),overdue:getOverdueBills(-10000).some(x=>x.bill.id==='new'),html:buildBillHTML(b)};});
  expect(result.msg).toContain('Needs review');expect(result.msg).toContain('Electricity deadline: Not confirmed');expect(result.msg).not.toMatch(/was due|days late|rent is paid|electricity is paid/i);
  expect(result.overdue).toBeFalsy();expect(result.html).toContain('2026-12-19');expect(result.html).toContain('Not confirmed');
});
test('legacy and malformed metadata keep account legacy billing and no setup writes',async({app,page})=>{
  const rows=seedRows();rows.rooms[0].management={version:2};rows.rooms[1].management={version:1,terms:[{from:'2026-12',water:'0'}]};
  await boot(app,page,rows);const result=await page.evaluate(()=>({a:managementOf(getRoom('room-1')),b:managementOf(getRoom('room-2')),bill:computeBill('room-1','2026-07',100,150,2)}));
  expect(result.a).toBeNull();expect(result.b).toBeNull();expect(result.bill).toMatchObject({rent:5000,electricity:850,water:300,wifi:300,totalDue:6450});
  expect(result.bill.arrangement).toBeUndefined();expect(await app.writeLog()).toEqual([]);
});
test('historical legacy bill is unchanged by opt-in and resave',async({app,page})=>{
  await boot(app,page);const before=(await app.db()).bills[0];const after=await page.evaluate(async()=>{getRoom('R01').tenant='Changed current name';getRoom('R01').number='Changed current number';await saveBill(computeBill('R01','2026-11',999,1000,99,true,true));return getBill('R01','2026-11');});expect(after).toEqual(before);
});
test('missing metadata column rejects loudly, retains draft and never writes fake fallback',async({app,page},testInfo)=>{
  await boot(app,page);await page.evaluate(()=>openManagementModal('R17'));await fillArrangement(page);
  await app.failTables('rooms','reject',"Could not find the 'management' column in schema cache");
  await page.locator('#management-save').click();await expect(page.locator('#management-save-status')).toContainText('Not saved');
  await expect(page.locator('#mg-from')).toHaveValue('2027-01');expect((await app.db()).rooms.find(r=>r.id==='R17').management.terms).toHaveLength(1);
  const q=await app.outbox();expect(q.some(x=>x.table==='rooms'&&x.hardError&&x.payload.management)).toBeTruthy();
  await expect(page.locator('#sync-status')).toContainText('NOT saved');
  await page.locator('#management-save').scrollIntoViewIfNeeded();await page.screenshot({path:testInfo.outputPath('rejected-save.png')});
});
test('baseline save merges settings and guard is account specific',async({app,page})=>{
  await boot(app,page);const before=(await app.db()).settings;await page.evaluate(()=>openBaselineModal());
  await page.locator('#baseline-from').fill('2026-11');await page.locator('#baseline-unreconciled').fill('');await page.locator('#management-save').click();
  await expect(page.locator('#management-save-status')).toHaveText('Saved to cloud.');
  const after=(await app.db()).settings;expect({...after,phase1Baseline:before.phase1Baseline}).toEqual(before);
  expect(await page.evaluate(()=>computeBill('R01','2026-12',100,150,2).prevBalance)).toBe(5750);
});
test('prospective required month and duplicate physical current records are rejected',async({app,page})=>{
  await boot(app,page);await page.evaluate(()=>openManagementModal('R17'));await page.locator('#management-save').click();
  await expect(page.locator('#management-save-status')).toContainText('prospective');
  await page.evaluate(()=>{db.rooms.push({...getRoom('R17'),id:'duplicate'});});await fillArrangement(page);await page.locator('#management-save').click();
  await expect(page.locator('#management-save-status')).toContainText('Another current');expect(await app.writeLog()).toEqual([]);
});
test('pending outbox prevents stale configuration overwriting newer rows',async({app,page})=>{
  // This account's pending op blocks; another account's held op (TASK-017: never synced here) does not.
  await boot(app,page);await page.evaluate(()=>{openManagementModal('R17');localStorage.setItem('apt_outbox',JSON.stringify([{type:'upsert',table:'rooms',payload:{id:'pending-own',user_id:'user-1'}}]));});
  await fillArrangement(page);await page.locator('#management-save').click();await expect(page.locator('#management-save-status')).toContainText('Resolve pending sync');expect(await app.writeLog()).toEqual([]);
  await page.evaluate(()=>{localStorage.setItem('apt_outbox',JSON.stringify([{type:'upsert',table:'rooms',payload:{id:'foreign',user_id:'user-2'}}]));});
  await page.locator('#management-save').click();
  await expect.poll(async()=>(await app.writeLog()).filter(w=>w.table==='rooms'&&w.payload.id==='R17').length).toBe(1);
  expect((await app.writeLog()).some(w=>w.payload&&w.payload.id==='foreign')).toBe(false);
});

test('zero global water and WiFi rates save and reload without fallback',async({app,page})=>{
  await boot(app,page,seedRows());await page.evaluate(()=>{showSettingsModal();});
  await page.locator('#set-water').fill('0');await page.locator('#set-wifi').fill('0');
  await page.evaluate(()=>{offerRecomputeAfterRateChange=()=>{};saveSettings();});
  await page.evaluate(async()=>{await loadDB();});expect((await app.db()).settings).toMatchObject({water:0,wifi:0});
});

for(const timezoneId of ['UTC','America/Los_Angeles']) test.describe(`property calendar in ${timezoneId}`,()=>{
  test.use({timezoneId});
  test('Manila is next day/year while browser date differs',async({app,page})=>{
    await boot(app,page);await page.clock.setFixedTime(new Date('2026-12-31T17:00:00Z'));
    expect(await page.evaluate(()=>manilaToday())).toBe('2027-01-01');
    const info=await page.evaluate(()=>{const b=computeBill('R17','2027-02',0,1,1);return dueDateInfo(b);});expect(info.dateLabel).toBe('2027-02-19');expect(info.daysLate).toBe(0);
  });
});

test('queued baseline does not touch a replacement editor or a switched account',async({app,page})=>{
  await boot(app,page);
  await page.evaluate(()=>{window.releaseLane=null;queueBillSheetSettingsWrite(_session.user.id,()=>new Promise(resolve=>window.releaseLane=resolve));openBaselineModal();});
  await page.locator('#baseline-from').fill('2027-01');await page.locator('#management-save').click();
  await page.evaluate(()=>{openManagementModal('R17');window.releaseLane();});
  await expect(page.locator('#mg-from')).toBeVisible();expect(await app.writeLog()).toEqual([]);
  await page.evaluate(()=>{window.releaseLane=null;queueBillSheetSettingsWrite(_session.user.id,()=>new Promise(resolve=>window.releaseLane=resolve));openBaselineModal();});
  await page.locator('#baseline-from').fill('2027-01');await page.locator('#management-save').click();
  await page.evaluate(()=>{_session={user:{id:'user-2'}};db=newDB();openModal('<p>Next account</p>');window.releaseLane();});
  await expect(page.locator('#modal-box')).toHaveText('Next account');expect(await app.writeLog()).toEqual([]);expect((await app.db()).settings.phase1Baseline).toBeUndefined();
});

test('billing preview and quick entry use the same snapshot arithmetic and print rate labels',async({app,page})=>{
  await boot(app,page);await page.evaluate(()=>{document.getElementById('bill-m').value=11;document.getElementById('bill-y').value=2026;showTab('billing',navBtn('billing'));});
  await page.locator('#curr-R17').fill('150');await page.locator('#curr-R17').dispatchEvent('input');
  await expect(page.locator('#s-total-R17')).toHaveText('₱11,100.00');await expect(page.locator('#away-R17')).not.toBeChecked();
  await page.evaluate(()=>openQuickEntry());await page.locator('#qe-curr-R17').fill('150');await page.locator('#qe-curr-R17').dispatchEvent('input');
  await expect(page.locator('#qe-total-R17')).toHaveText('₱11,100.00');
  const html=await page.evaluate(()=>buildBillHTML(computeBill('R17','2026-12',100,150,2)));expect(html).toContain('× ₱22');expect(html).toContain('× ₱0');
});

test('legacy transfer and settlement cannot mutate opted-in or unavailable records',async({app,page})=>{
  const rows=propertyRows();rows.rooms[0].management=undefined;
  await boot(app,page,rows);const before=await app.db();await page.evaluate(()=>{openTransferModal('R17');confirmSettlement('R17');
    openModal('<input id="tr-amt" value="100"><select id="tr-target"><option value="R06">Reserved</option></select>');executeTransfer('R01');
    document.getElementById('tr-target').innerHTML='<option value="R03">Vacant</option>';executeTransfer('R01');
    document.getElementById('tr-target').innerHTML='<option value="old-R13">History</option>';executeTransfer('R01');});
  expect(await app.db()).toEqual(before);expect(await app.writeLog()).toEqual([]);
});

test('prospective caretaker stay does not change earlier unbilled financial terms',async({app,page})=>{
  await page.clock.install({time:new Date('2026-12-07T04:00:00Z')});
  await boot(app,page);await page.evaluate(()=>openManagementModal('R17'));await fillArrangement(page);
  await page.locator('#mg-stay').selectOption('caretaker');await page.locator('#management-save').click();await expect(page.locator('#management-save-status')).toHaveText('Saved to cloud.');
  const result=await page.evaluate(()=>({dec:computeBill('R17','2026-12',0,50,2),jan:computeBill('R17','2027-01',0,50,2),decCaretaker:billingCaretaker(getRoom('R17'),'2026-12')}));
  expect(result.dec.rent).toBe(10000);expect(result.decCaretaker).toBeFalsy();expect(result.jan.rent).toBe(0);expect(result.jan.water).toBe(0);
  await page.evaluate(()=>showTab('tenants',navBtn('tenants')));
  const card=page.locator('#tenants-content .card').filter({hasText:'Tiangge'});
  await expect(card).toContainText('₱10,000.00 / month');await expect(card).toContainText('Occupied · Regular');
  await expect(card).not.toContainText('Free rent');await expect(card).not.toContainText('Caretaker');
  expect(await page.evaluate(()=>isCaretaker(getRoom('R17')))).toBe(false);
  await page.clock.setSystemTime(new Date('2027-01-01T04:00:00Z'));
  await page.evaluate(()=>showTab('tenants',navBtn('tenants')));
  await expect(card).toContainText('Free rent');await expect(card).toContainText('Occupied · Caretaker');
  expect(await page.evaluate(()=>isCaretaker(getRoom('R17')))).toBe(true);

});

test('rendered management, current/history, billing, schedules and print fit supported widths',async({app,page},testInfo)=>{
  await boot(app,page);
  await page.evaluate(async()=>{await saveBill(computeBill('R17','2026-12',100,150,2));});
  for(const width of [320,360,390,768,1366,1600]) {
    await page.setViewportSize({width,height:900});
    await page.evaluate(()=>{showTab('tenants',navBtn('tenants'));openManagementModal('R17');});
    const form=page.locator('.management-form');
    expect(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
    expect(await form.locator('input[type="number"]').evaluateAll(es=>es.every(e=>parseFloat(getComputedStyle(e).fontSize)>=16))).toBeTruthy();
    await page.screenshot({path:testInfo.outputPath(`management-${width}.png`)});
    await page.evaluate(()=>{closeModal();showTab('tenants',navBtn('tenants'));window.scrollTo(0,0);});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
    await page.screenshot({path:testInfo.outputPath(`tenants-${width}.png`)});
    await page.evaluate(()=>{document.getElementById('bill-m').value=11;document.getElementById('bill-y').value=2026;showTab('billing',navBtn('billing'));document.getElementById('bill-room-R17').scrollIntoView();});
    await page.screenshot({path:testInfo.outputPath(`billing-${width}.png`)});
  }
  await page.setViewportSize({width:390,height:900});await page.evaluate(()=>{showTab('tenants',navBtn('tenants'));openManagementModal('R17');document.documentElement.style.fontSize='200%';});
  expect(await page.locator('.management-form').evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,overflow:[...el.querySelectorAll('*')].filter(x=>x.getBoundingClientRect().right>el.getBoundingClientRect().right+1).map(x=>({tag:x.tagName,id:x.id,right:x.getBoundingClientRect().right,width:x.clientWidth,scroll:x.scrollWidth}))}))).toMatchObject({overflow:[]});
  await page.screenshot({path:testInfo.outputPath('management-200.png')});
  await page.locator('#management-save').scrollIntoViewIfNeeded();await page.screenshot({path:testInfo.outputPath('management-bottom-200.png')});
  await page.evaluate(()=>{document.documentElement.style.fontSize='';closeModal();document.getElementById('bs-m').value=11;document.getElementById('bs-y').value=2026;showTab('billsheet',navBtn('billsheet'));document.getElementById('bs-col-dueDate').checked=true;renderBillSheet();});
  await expect(page.locator('#billsheet-content')).toContainText('Electricity payment due: Not confirmed');
  await page.screenshot({path:testInfo.outputPath('schedules-mobile.png')});
  await page.setViewportSize({width:1366,height:900});await page.screenshot({path:testInfo.outputPath('schedules-desktop.png')});
  await page.evaluate(()=>{document.getElementById('print-area').innerHTML=buildBillHTML(getBill('R17','2026-12'));});await page.emulateMedia({media:'print'});
  await page.screenshot({path:testInfo.outputPath('bill-print.png'),fullPage:true});
});
