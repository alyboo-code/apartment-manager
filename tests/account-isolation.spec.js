// TASK-017: queued ops never sync under another account; the badge and panel agree; the ownerless
// legacy backup uploads only after the signed-in owner explicitly confirms it.
const {test,expect,seedRows}=require('./support/fixtures');
test.use({serviceWorkers:'block'});

async function boot(app,page,{userId='user-1',outbox,backup}={}) {
  await page.addInitScript(({outbox,backup})=>{
    if(!sessionStorage.getItem('t17-seeded')){sessionStorage.setItem('t17-seeded','1');
      if(outbox)localStorage.setItem('apt_outbox',JSON.stringify(outbox));
      if(backup)localStorage.setItem('apt_local_db',JSON.stringify(backup));}
  },{outbox,backup});
  await app.seed(seedRows());await app.authenticate(userId);await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
}
const user2Room={type:'upsert',table:'rooms',opId:'u2-room',gen:1,
  payload:{id:'room-x',user_id:'user-2',number:'999',tenant:'Queued by user-2',rent:9999,active:true,status:'active'}};
const appWrites=async app=>(await app.writeLog());

test('another account\'s queued upsert never syncs here and waits for its own account',async({app,page})=>{
  await boot(app,page,{outbox:[user2Room]});
  await page.evaluate(async()=>{await flushOutbox();await persistUpsert('expenses',{...db.expenses[0],amount:1300});});
  expect((await appWrites(app)).filter(w=>w.table==='rooms')).toEqual([]);
  expect((await app.outbox()).map(o=>o.opId)).toEqual(['u2-room']);
  // Badge and panel agree: this account's changes are saved; the other account's op is only counted.
  const badge=page.locator('#sync-status');
  await expect(badge).toHaveText('✓ Your changes are saved · 1 change held for another account');
  await expect(badge).not.toContainText('NOT saved');
  await badge.click();
  await expect(page.locator('#outbox-review')).toContainText('✓ Your changes are saved to the cloud.');
  await expect(page.locator('#outbox-review')).toContainText('1 queued change belongs to another account');
  await expect(page.locator('#outbox-review')).not.toContainText('Queued by user-2');
  // The held op does not freeze this account's refresh.
  await page.evaluate(()=>{closeModal();window.__TEST__.rows.rooms.find(r=>r.id==='room-2').tenant='Edited elsewhere';_lastRefresh=0;});
  await page.evaluate(async()=>{await refreshFromCloud();});
  expect((await app.db()).rooms.find(r=>r.id==='room-2').tenant).toBe('Edited elsewhere');
});

test('the owning account syncs its own queued op when it signs in on this device',async({app,page})=>{
  await boot(app,page,{userId:'user-2',outbox:[user2Room]});
  await expect.poll(async()=>(await app.outbox()).length).toBe(0);
  const w=(await appWrites(app)).find(x=>x.table==='rooms');
  expect(w.payload).toMatchObject({id:'room-x',user_id:'user-2',tenant:'Queued by user-2'});
});

test('ownerless legacy deletes apply only when they match this account; otherwise they are held, not dropped',async({app,page})=>{
  await boot(app,page,{outbox:[{type:'delete',table:'expenses',id:'exp-1'},{type:'delete',table:'rooms',id:'room-x'}]});
  await expect.poll(async()=>(await app.outbox()).length).toBe(1);
  const [held]=await app.outbox();
  expect(held).toMatchObject({type:'delete',table:'rooms',id:'room-x'});expect(held.hardError).toContain('no matching record in this account');
  const rows=await page.evaluate(()=>window.__TEST__.rows);
  expect(rows.expenses.find(e=>e.id==='exp-1')).toBeUndefined();               // this account's delete applied
  expect(rows.rooms.find(r=>r.id==='room-x').user_id).toBe('user-2');           // other account's row untouched
  const deletes=(await appWrites(app)).filter(w=>w.op==='delete');
  expect(deletes.every(d=>d.filters.some(f=>f.col==='user_id'&&f.val==='user-1'))).toBe(true);
  await expect(page.locator('#sync-status')).toContainText('1 change NOT saved');
});

test('new deletes queued for another account are not replayed under this account',async({app,page})=>{
  await boot(app,page,{outbox:[{type:'delete',table:'rooms',id:'room-x',owner:'user-2',opId:'u2-del',gen:1}]});
  await page.evaluate(async()=>{await flushOutbox();});
  expect((await appWrites(app)).filter(w=>w.op==='delete')).toEqual([]);
  expect((await app.outbox()).map(o=>o.opId)).toEqual(['u2-del']);
});

test('ownerless legacy backup is never uploaded without explicit confirmation by the signed-in owner',async({app,page})=>{
  const rows=seedRows();
  const backup={rooms:[{...rows.rooms[0],tenant:'From old backup'}],bills:[],payments:[],expenses:[],maintenance:[],mortgages:[],settings:rows.settings.config};
  await boot(app,page,{backup});
  const prompt=page.locator('#legacy-backup');
  await expect(prompt).toContainText('does not record which account it belongs to');
  await expect(prompt).toContainText('1 room (101)');await expect(prompt).toContainText('Signed in as landlord@test.dev');
  await expect(page.locator('#legacy-upload')).toBeDisabled();
  expect((await appWrites(app)).filter(w=>w.op==='upsert')).toEqual([]);         // nothing uploaded automatically
  // "Not my data" keeps it on the device, uploads nothing.
  await page.getByRole('button',{name:'Not my data — keep it on this device'}).click();
  expect(await page.evaluate(()=>localStorage.getItem('apt_local_db'))).not.toBeNull();
  expect((await appWrites(app)).filter(w=>w.op==='upsert')).toEqual([]);
  // Asked again on the next load; confirmed upload goes to the signed-in account only.
  await page.reload();await expect(prompt).toBeVisible();
  await page.locator('#legacy-owner-ok').check();await page.locator('#legacy-upload').click();
  await expect.poll(async()=>page.evaluate(()=>localStorage.getItem('apt_local_db'))).toBeNull();
  const ups=(await appWrites(app)).filter(w=>w.op==='upsert');
  expect(ups.length).toBeGreaterThan(0);expect(ups.every(w=>(w.payload.user_id)==='user-1')).toBe(true);
  expect(ups.every(w=>w.headers&&w.headers['X-Client-Info']==='supabase-js-web/2.108.2')).toBe(true);
  expect((await page.evaluate(()=>window.__TEST__.rows.rooms.find(r=>r.id==='room-1'))).tenant).toBe('From old backup');
});

test('a backup prompt opened for one account cannot upload after the session changes',async({app,page})=>{
  const rows=seedRows();
  await boot(app,page,{backup:{rooms:[rows.rooms[0]],bills:[],payments:[],expenses:[],maintenance:[],mortgages:[],settings:rows.settings.config}});
  await expect(page.locator('#legacy-backup')).toBeVisible();
  await page.locator('#legacy-owner-ok').check();
  await page.evaluate(()=>{_session={access_token:'t',user:{id:'user-2',email:'other@test.dev'}};});
  await page.locator('#legacy-upload').click();
  expect((await appWrites(app)).filter(w=>w.op==='upsert')).toEqual([]);
  expect(await page.evaluate(()=>localStorage.getItem('apt_local_db'))).not.toBeNull();
});
