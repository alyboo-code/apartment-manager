// TASK-016: failed-save recovery. Rejected, pending and saved changes are distinct; one rejected op
// can be reviewed, copied and discarded without touching saved records or other queued ops; an
// outdated-version refusal is never retried endlessly; the legacy backup upload is judged as legacy.
const {test,expect,seedRows}=require('./support/fixtures');
const {propertyRows}=require('./support/phase1-fixtures');
test.use({serviceWorkers:'block'});

const LEGACY='supabase-js-web/2.108.2';
const OUTDATED=/Outdated Apartment Manager version/;

// Boot with the server-side stale-client guard modelled, an optional pre-existing outbox and an
// optional legacy full-db backup (apt_local_db) left by a pre-TASK-015 app.
async function boot(app,page,{rows=propertyRows(),outbox,backup,dialogs}={}) {
  await page.addInitScript(({outbox,backup})=>{
    window.__TEST__=window.__TEST__||{};window.__TEST__.staleGuard=true;
    if(!sessionStorage.getItem('t16-seeded')){sessionStorage.setItem('t16-seeded','1');
      if(outbox)localStorage.setItem('apt_outbox',JSON.stringify(outbox));
      if(backup)localStorage.setItem('apt_local_db',JSON.stringify(backup));}
    // Capture clipboard writes so "Copy details" is observable.
    window.__copied=[];
    try{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.__copied.push(t);}}});}catch(e){}
  },{outbox,backup});
  const seen=dialogs||[];
  page.on('dialog',d=>{seen.push(d.message());d.accept();});
  await app.seed(rows);await app.authenticate();await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  return seen;
}
const serverRow=async(app,table,id)=>(await app.page.evaluate(([t,i])=>{const r=window.__TEST__.rows[t];
  return JSON.parse(JSON.stringify(Array.isArray(r)?r.find(x=>x.id===i)||null:r));},[table,id]));
const writesTo=async(app,table,id)=>(await app.writeLog()).filter(w=>w.table===table&&
  ((w.payload&&w.payload.id===id)||w.filters.some(f=>f.col==='id'&&f.val===id)));
// TASK-017: the ownerless legacy backup uploads only after the signed-in owner confirms it.
async function confirmLegacyUpload(page) {
  await expect(page.locator('#legacy-backup')).toBeVisible();
  await page.locator('#legacy-owner-ok').check();await page.locator('#legacy-upload').click();
}
const card=(page,text)=>page.locator('#outbox-review .ob-item',{hasText:text});

test('an outdated queued room edit is refused once, shown as NOT saved, and never retried endlessly',async({app,page})=>{
  const rows=propertyRows();const r07=rows.rooms.find(r=>r.id==='R07');
  await boot(app,page,{rows,outbox:[
    {type:'upsert',table:'rooms',payload:{...r07,management:null,tenant:'Old phone edit'}},        // pre-TASK-015 op
    {type:'upsert',table:'expenses',payload:{...rows.expenses[0],amount:1300}},                   // legacy, unmanaged
    {type:'upsert',table:'rooms',payload:{...rows.rooms.find(r=>r.id==='R09'),tenant:'Current edit'},gen:1}]});
  await expect.poll(async()=>(await app.outbox()).length).toBe(1);
  const [op]=await app.outbox();
  expect(op).toMatchObject({table:'rooms',outdated:true});expect(op.hardError).toMatch(OUTDATED);expect(op.gen).toBeUndefined();
  expect((await serverRow(app,'expenses','exp-1')).amount).toBe(1300);              // legacy workflow kept
  expect((await serverRow(app,'rooms','R09')).tenant).toBe('Current edit');
  expect(await serverRow(app,'rooms','R07')).toEqual(r07);                           // managed room untouched
  const before=(await writesTo(app,'rooms','R07')).length;expect(before).toBe(1);
  expect((await writesTo(app,'rooms','R07'))[0].headers).toEqual({'X-Client-Info':LEGACY});
  for(let i=0;i<3;i++) await page.evaluate(async()=>{await flushOutbox();await persistUpsert('expenses',{...db.expenses[0]});});
  expect((await writesTo(app,'rooms','R07')).length).toBe(before);                   // no endless retry
  const badge=page.locator('#sync-status');
  await expect(badge).toContainText('1 change NOT saved');await expect(badge).toHaveClass(/err/);
  // A never-retried outdated op does not freeze cloud refresh for the rest of the session.
  await page.evaluate(()=>{window.__TEST__.rows.rooms.find(r=>r.id==='R10').tenant='Changed on another device';_lastRefresh=0;});
  await page.evaluate(async()=>{await refreshFromCloud();});
  expect((await app.db()).rooms.find(r=>r.id==='R10').tenant).toBe('Changed on another device');
});

test('review shows the affected room, lets the owner copy it, and discards only after confirmation',async({app,page})=>{
  const rows=propertyRows();const r07=rows.rooms.find(r=>r.id==='R07');
  const dialogs=[];
  await boot(app,page,{rows,dialogs,outbox:[{type:'upsert',table:'rooms',payload:{...r07,management:null,tenant:'Old phone edit'}}]});
  await page.locator('#sync-status').click();
  const item=card(page,'Room R07 · Old phone edit');
  await expect(item).toBeVisible();await expect(item).toHaveClass(/failed/);
  await expect(item).toContainText('outdated app version');await expect(item).toContainText('will not be retried');
  await item.locator('summary').click();await expect(item.locator('pre')).toContainText('"tenant": "Old phone edit"');
  await expect(item.locator('pre')).not.toContainText('user_id');
  await item.getByRole('button',{name:'Copy details'}).click();
  const copied=await page.evaluate(()=>window.__copied);
  expect(copied).toHaveLength(1);expect(copied[0]).toContain('Room R07 · Old phone edit');expect(copied[0]).toContain('Outdated Apartment Manager version');
  // Dismissing the confirmation keeps the op.
  page.removeAllListeners('dialog');page.once('dialog',d=>{dialogs.push(d.message());d.dismiss();});
  await item.getByRole('button',{name:'Discard…'}).click();
  await expect.poll(()=>dialogs.length).toBe(1);expect(dialogs[0]).toContain('nothing already saved is deleted');
  expect(await app.outbox()).toHaveLength(1);
  // Accepting removes only that local op; no server delete; the saved record is reloaded.
  page.once('dialog',d=>d.accept());
  const selectsBefore=(await app.selectLog()).length;
  await item.getByRole('button',{name:'Discard…'}).click();
  await expect.poll(async()=>(await app.outbox()).length).toBe(0);
  expect((await app.writeLog()).filter(w=>w.op==='delete')).toEqual([]);
  expect(await serverRow(app,'rooms','R07')).toEqual(r07);
  const sel=(await app.selectLog()).slice(selectsBefore).find(s=>s.table==='rooms');
  expect(sel.filters).toEqual([{col:'user_id',val:'user-1'},{col:'id',val:'R07'}]);
  expect((await app.db()).rooms.find(r=>r.id==='R07')).toEqual(r07);
  await expect(page.locator('#outbox-review')).toContainText('All changes are saved to the cloud');
});

test('multiple queued ops: discarding one keeps the others and re-applies a pending edit to the same room',async({app,page})=>{
  const rows=propertyRows();const r07=rows.rooms.find(r=>r.id==='R07');const bill=rows.bills.find(b=>b.roomId==='R08');
  // Writes fail (offline-style) but reads work, so the current-version edit stays pending.
  await page.addInitScript(()=>{window.__TEST__=window.__TEST__||{};window.__TEST__.failures={};});
  await boot(app,page,{rows,outbox:[
    {type:'upsert',table:'rooms',payload:{...r07,management:null,tenant:'Old phone edit'}},
    {type:'upsert',table:'bills',payload:{...bill,rent:9999,totalDue:9999}}]});
  await expect.poll(async()=>(await app.outbox()).filter(o=>o.outdated).length).toBe(2);
  await page.evaluate(()=>{window.__TEST__.failures={rooms:{kind:'network',writesOnly:true}};});
  await page.evaluate(async()=>{await persistUpsert('rooms',{...getRoom('R07'),tenant:'Pending current edit'});});
  let q=await app.outbox();expect(q).toHaveLength(3);
  const pending=q.find(o=>!o.hardError);expect(pending).toMatchObject({gen:1,table:'rooms'});
  await page.locator('#sync-status').click();
  await expect(page.locator('#sync-status')).toContainText('2 changes NOT saved · 1 pending');
  await expect(page.locator('#outbox-review .ob-item.failed')).toHaveCount(2);
  const pend=page.locator('#outbox-review .ob-item.pending');
  await expect(pend).toHaveCount(1);await expect(pend).toContainText('Room R07 · Pending current edit');
  await expect(pend.getByRole('button',{name:'Discard…'})).toHaveCount(0);           // only rejected ops are discardable
  await card(page,'Room R07 · Old phone edit').getByRole('button',{name:'Discard…'}).click();
  await expect.poll(async()=>(await app.outbox()).length).toBe(2);
  q=await app.outbox();
  expect(q.map(o=>o.opId).sort()).toEqual([pending.opId,q.find(o=>o.table==='bills').opId].sort());
  expect((await app.db()).rooms.find(r=>r.id==='R07').tenant).toBe('Pending current edit'); // not overwritten
  expect(await serverRow(app,'rooms','R07')).toEqual(r07);
  // Back online: the pending edit saves, the outdated bill op is still not retried.
  const billWrites=(await writesTo(app,'bills',bill.id)).length;
  await app.clearFailures();await page.evaluate(async()=>{await flushOutbox();});
  q=await app.outbox();expect(q).toHaveLength(1);expect(q[0].table).toBe('bills');
  expect((await serverRow(app,'rooms','R07')).tenant).toBe('Pending current edit');
  expect((await writesTo(app,'bills',bill.id)).length).toBe(billWrites);
});

test('financial records: refused bill, payment and bill delete are labelled and discarding never deletes saved data',async({app,page})=>{
  const rows=propertyRows();const bill=rows.bills.find(b=>b.roomId==='R08');
  const pay={id:'pay-old',billId:bill.id,amount:4000,date:'2026-12-26',mode:'Cash',createdAt:2};
  await boot(app,page,{rows,outbox:[
    {type:'upsert',table:'bills',payload:{...bill,rent:9999,totalDue:9999,balance:9999}},
    {type:'upsert',table:'payments',payload:pay},
    {type:'delete',table:'bills',id:bill.id}]});
  await expect.poll(async()=>(await app.outbox()).filter(o=>o.outdated).length).toBe(3);
  await page.locator('#sync-status').click();
  await expect(card(page,'Bill · Room R08 · November 2026 · total ₱9,999.00')).toBeVisible();
  await expect(card(page,'Payment · ₱4,000.00 on 2026-12-26 · Room R08 · November 2026')).toBeVisible();
  await expect(card(page,'Delete: Bill · Room R08 · November 2026 · total ₱5,750.00')).toBeVisible();
  for(const t of ['Delete: Bill','Payment ·','Bill · Room R08 · November 2026 · total ₱9,999.00']) {
    await card(page,t).getByRole('button',{name:'Discard…'}).click();
    await expect(card(page,t)).toHaveCount(0);
  }
  expect(await app.outbox()).toEqual([]);
  const writes=await app.writeLog();
  expect(writes.filter(w=>w.op==='delete').length).toBe(1);                         // only the refused legacy delete itself
  expect(await serverRow(app,'bills',bill.id)).toEqual(bill);
  expect(await serverRow(app,'payments','pay-old')).toBeNull();
  const local=await app.db();
  expect(local.bills.find(b=>b.id===bill.id)).toEqual(bill);                        // saved bill kept, legacy totals not applied
  expect(local.payments.find(p=>p.id==='pay-old')).toBeUndefined();                 // never-saved payment not shown as real
});

test('offline recovery: pending, then saved; a failed reload after discard is never treated as an empty record',async({app,page,context})=>{
  const rows=seedRows();
  await boot(app,page,{rows,outbox:[{type:'upsert',table:'rooms',payload:{...rows.rooms[0],management:{version:1,terms:[]},tenant:'Old'}}]});
  await expect.poll(async()=>(await app.outbox()).length).toBe(1);
  await context.setOffline(true);await app.failTables(['expenses'],'network');
  await page.evaluate(async()=>{await persistUpsert('expenses',{...db.expenses[0],amount:1500});});
  const badge=page.locator('#sync-status');
  await expect(badge).toContainText('1 change NOT saved · 1 pending');
  await badge.click();
  await expect(page.locator('#outbox-review .ob-item.pending')).toContainText('Waiting for a connection');
  // Discard the refused op while the server is unreachable: removed locally, local copy kept.
  await app.failTables(['rooms'],'network');
  await card(page,'Room 101 · Old').getByRole('button',{name:'Discard…'}).click();
  await expect.poll(async()=>(await app.outbox()).length).toBe(1);
  await expect(page.locator('#toast')).toContainText('could not be loaded');
  expect((await app.db()).rooms.find(r=>r.id==='room-1')).toBeTruthy();
  await context.setOffline(false);await app.clearFailures();
  await page.evaluate(async()=>{await flushOutbox();});
  expect(await app.outbox()).toEqual([]);
  await expect(badge).toHaveText('✓ All changes saved');await expect(badge).toHaveClass(/ok/);
  await expect(page.locator('#outbox-review')).toContainText('All changes are saved to the cloud');
  expect((await serverRow(app,'expenses','exp-1')).amount).toBe(1500);
});

test('a non-version server rejection is still retried automatically and can be discarded',async({app,page})=>{
  await boot(app,page,{rows:seedRows()});
  await app.failTables(['maintenance'],'reject','column "x" does not exist');
  await page.evaluate(async()=>{await persistUpsert('maintenance',{...db.maintenance[0],notes:'retry me'});});
  const n=(await app.writeLog()).filter(w=>w.table==='maintenance').length;
  await page.evaluate(async()=>{await flushOutbox();await flushOutbox();});
  expect((await app.writeLog()).filter(w=>w.table==='maintenance').length).toBe(n+2);
  const [op]=await app.outbox();expect(op.outdated).toBeUndefined();expect(op.hardError).toContain('does not exist');
  await page.locator('#sync-status').click();
  const item=card(page,'Maintenance · Leaky faucet');
  await expect(item).toContainText('retried automatically');
  await app.clearFailures();
  await item.getByRole('button',{name:'Discard…'}).click();
  await expect.poll(async()=>(await app.outbox()).length).toBe(0);
  expect((await app.db()).maintenance[0].notes).toBe('');                           // server copy restored
});

test('legacy backup upload is judged as the old app: managed data refused and held for review, unmanaged data saved',async({app,page})=>{
  const rows=propertyRows();const r08=rows.rooms.find(r=>r.id==='R08');const bill=rows.bills.find(b=>b.roomId==='R08');
  const {management,...oldShape}=r08;
  const backup={rooms:[{...oldShape,tenant:'Backup tenant',rent:3750}],bills:[{...bill,rent:3750,totalDue:9000}],
    payments:[{id:'bk-pay',billId:bill.id,amount:500,date:'2026-12-01',mode:'Cash'}],
    expenses:[{id:'bk-exp',date:'2026-12-02',description:'Backup expense',category:'Repairs',amount:250}],maintenance:[],mortgages:[],
    settings:{...rows.settings.config,phase1Baseline:undefined,electricity:17}};
  const earlier={type:'upsert',table:'rooms',payload:{...rows.rooms.find(r=>r.id==='R07'),user_id:'user-1',management:null},hardError:'Outdated Apartment Manager version',outdated:true,opId:'earlier'};
  await boot(app,page,{rows,backup,outbox:[earlier]});
  await confirmLegacyUpload(page);
  await expect.poll(async()=>page.evaluate(()=>localStorage.getItem('apt_local_db'))).toBeNull();
  const backupWrites=(await app.writeLog()).filter(w=>['rooms','bills','payments','expenses','settings'].includes(w.table)&&w.op==='upsert');
  expect(backupWrites.length).toBeGreaterThanOrEqual(5);
  expect(backupWrites.every(w=>w.headers&&w.headers['X-Client-Info']===LEGACY)).toBe(true);   // never the trusted marker
  expect(await serverRow(app,'rooms','R08')).toEqual(r08);
  expect(await serverRow(app,'bills',bill.id)).toEqual(bill);
  expect(await serverRow(app,'payments','bk-pay')).toBeNull();
  expect((await serverRow(app,'settings')).config.phase1Baseline).toEqual(rows.settings.config.phase1Baseline);
  expect((await serverRow(app,'expenses','bk-exp')).amount).toBe(250);
  const q=await app.outbox();
  const fromBackup=q.filter(o=>o.opId!=='earlier');
  expect(fromBackup.map(o=>o.table).sort()).toEqual(['bills','payments','rooms','settings']);
  expect(fromBackup.every(o=>o.outdated&&o.gen===undefined&&OUTDATED.test(o.hardError))).toBe(true);
  await expect(page.locator('#toast')).toContainText('4 older changes were NOT saved');          // this upload only
  await expect(page.locator('#sync-status')).toContainText('5 changes NOT saved');
  // Reload/flush never launders them: still refused under the legacy identity, not retried.
  const n=(await app.writeLog()).length;
  await page.evaluate(async()=>{await flushOutbox();});
  expect((await app.writeLog()).length).toBe(n);
});

test('legacy backup for an unmanaged (pre-Phase 1) account still uploads in full',async({app,page})=>{
  const rows=seedRows();rows.settings.config={...rows.settings.config};
  const backup={...rows,rooms:rows.rooms.filter(r=>r.user_id==='user-1').map(r=>({...r,tenant:r.tenant+' (backup)'})),settings:rows.settings.config};
  await boot(app,page,{rows,backup});
  await confirmLegacyUpload(page);
  await expect.poll(async()=>page.evaluate(()=>localStorage.getItem('apt_local_db'))).toBeNull();
  expect(await app.outbox()).toEqual([]);
  expect((await serverRow(app,'rooms','room-1')).tenant).toBe('Ana Cruz (backup)');
  await expect(page.locator('#toast')).toContainText('Older offline changes synced');
});

test("another account's queued changes on this device are never shown, copied, discarded or re-applied",async({app,page})=>{
  const rows=seedRows();
  await boot(app,page,{rows,outbox:[{type:'upsert',table:'rooms',
    payload:{...rows.rooms[0],id:'u2-room',user_id:'user-2',tenant:'Secret Tenant of user-2',management:{version:1,terms:[]}}}]});
  await page.evaluate(async()=>{await flushOutbox();});
  expect((await app.writeLog()).filter(w=>w.table==='rooms')).toEqual([]);          // TASK-017: held, never sent under user-1
  // Settings writes are refused (reads still work): one queued for user-2, one for the signed-in user.
  await page.evaluate(async()=>{window.__TEST__.failures={settings:{kind:'reject',writesOnly:true,message:'permission denied'}};
    const q=loadOutbox();q.push({type:'upsert',table:'settings',opId:'u2-settings',gen:1,hardError:'permission denied',
      payload:{user_id:'user-2',config:{...db.settings,electricity:999,name:'OTHER ACCOUNT'}}});writeOutbox(q);
    await persistUpsert('settings',{...db.settings,electricity:18});});
  expect(await app.outbox()).toHaveLength(3);
  await page.locator('#sync-status').click();
  const panel=page.locator('#outbox-review');
  await expect(panel).toContainText('2 queued changes belong to another account');
  await expect(panel.locator('.ob-item')).toHaveCount(1);
  await expect(panel).not.toContainText('Secret Tenant');await expect(panel).not.toContainText('OTHER ACCOUNT');
  // Foreign ops cannot be copied or discarded even if called directly.
  await page.evaluate(async()=>{await copyOutboxOp('u2-settings');await discardOutboxOp('u2-settings');});
  expect(await page.evaluate(()=>window.__copied)).toEqual([]);
  await card(page,'Settings').getByRole('button',{name:'Discard…'}).click();
  await expect.poll(async()=>(await app.outbox()).length).toBe(2);
  const settings=(await app.db()).settings;
  expect(settings.electricity).toBe(17);expect(settings.name).toBe('Test Apartments');             // never user-2's config
  expect((await app.outbox()).every(o=>(o.payload||{}).user_id==='user-2')).toBe(true);
});

test('queued deletes record their owner; an open details section survives a sync re-render',async({app,page})=>{
  await boot(app,page,{rows:seedRows()});
  await app.failTables(['expenses'],'reject','permission denied');
  await page.evaluate(async()=>{await persistDelete('expenses','exp-1');});
  const [op]=await app.outbox();expect(op).toMatchObject({type:'delete',owner:'user-1'});
  await page.locator('#sync-status').click();
  const item=card(page,'Delete: Expense · Plumbing');
  await item.locator('summary').click();await expect(item.locator('details')).toHaveAttribute('open','');
  await page.evaluate(async()=>{await flushOutbox();});
  await expect(item.locator('details')).toHaveAttribute('open','');
});
