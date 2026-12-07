const {execFileSync}=require('child_process');
const {test,expect,seedRows}=require('./support/fixtures');
const {management,terms}=require('./support/phase1-fixtures');
const OLD_COMMIT='8dec264';
// Execute the immutable pre-Phase1 application, never a hand-reconstructed old client.
const oldHTML=execFileSync('git',['show',`${OLD_COMMIT}:index.html`],{encoding:'utf8'});
test.use({serviceWorkers:'block'});

for(const populated of [false,true]) {
  test(`old client ${OLD_COMMIT}: ${populated?'populated':'null'} additive metadata survives read and ordinary room edit`,async({app,page})=>{
    const rows=seedRows();
    for(let i=4;i<=8;i++) rows.rooms.push({...rows.rooms[0],id:`opaque-${i}`,number:`fixture-${i}`});
    let opaqueIndex=0;
    for(const room of rows.rooms) {
      // Exactly eight nonempty opaque rows, including the separately owned fixture row.
      room.data={opaque:[++opaqueIndex,0,false,null],nested:{unknown:'retain'}};
      room.management=populated?{version:1,unknownFutureKey:{keep:true},terms:[]}:null;
    }
    for(const bill of rows.bills) bill.arrangement=populated?{version:1,rentalDue:'2027-02-19',unknown:[0,false]}:null;
    const before=JSON.parse(JSON.stringify(rows));
    expect(rows.rooms.filter(r=>r.data && Object.keys(r.data).length)).toHaveLength(8);
    await app.seed(rows);await app.authenticate();
    // Same test-only SRI removal and CDN stub as the shared fixture; disk HTML stays unchanged.
    await page.route('**/index.html',route=>route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:oldHTML.replace(
      /(<script[^>]*cdn\.jsdelivr\.net[^>]*>)/i,
      tag=>tag.replace(/\s+integrity="[^"]*"/i,'').replace(/\s+crossorigin="[^"]*"/i,''))}));
    await app.goto();await expect(page.locator('#app-root')).toBeVisible();
    const loaded=await app.db();
    expect(loaded.rooms).toHaveLength(7);
    expect(loaded.rooms.every(r=>r.user_id==='user-1')).toBeTruthy();
    expect(loaded.rooms.find(r=>r.id==='room-1')).toMatchObject({data:before.rooms[0].data,management:before.rooms[0].management});
    expect(loaded.bills).toEqual(before.bills);
    expect(await app.writeLog()).toEqual([]);
    for(const query of await app.selectLog()) expect(query.filters).toContainEqual({col:'user_id',val:'user-1'});

    await page.evaluate(()=>saveRoom({phone:'fixture updated'},'room-1'));
    await expect.poll(async()=>(await app.writeLog()).length).toBe(1);
    const writes=await app.writeLog();
    expect(writes[0]).toMatchObject({op:'upsert',table:'rooms',payload:{...before.rooms[0],phone:'fixture updated'}});
    expect(await page.evaluate(()=>window.__TEST__.rows)).toEqual({
      ...before,rooms:before.rooms.map(r=>r.id==='room-1'?{...r,phone:'fixture updated'}:r)});
    await page.evaluate(()=>loadDB());
    const reloaded=await app.db();
    expect(reloaded.rooms.find(r=>r.id==='room-1')).toEqual({...before.rooms[0],phone:'fixture updated'});
    expect(reloaded.bills).toEqual(before.bills);expect(reloaded.payments).toEqual(before.payments);
    expect(await app.outbox()).toEqual([]);
  });
}

test('TASK-014: unresolved rental day never uses legacy rent or the legacy 5th',async({app,page})=>{
  const rows=seedRows();rows.rooms[0].management=management({terms:[]});
  rows.rooms[1].management=management({terms:[terms({rentalDay:null})]});
  await app.seed(rows);await app.authenticate();await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  const result=await page.evaluate(()=>({
    emptyAccepted:managementOf(getRoom('room-1'))!==null,
    nullTermsAccepted:validTerms(getRoom('room-2').management.terms[0]),
    nullManagement:managementOf(getRoom('room-2'))!==null,
    bills:['room-1','room-2'].map(id=>computeBill(id,'2027-02',100,150,2)),
    held:['room-1','room-2'].map(id=>billingHeld(getRoom(id),'2027-02'))
  }));
  expect(result.emptyAccepted).toBe(true);expect(result.nullTermsAccepted).toBe(true);
  expect(result.nullManagement).toBe(true);
  // Empty terms: no bill. Null rental day: utilities only, rent held; neither uses legacy rent 5000/4500 or the 5th.
  expect(result.bills[0]).toBeNull();expect(result.held).toEqual([true,false]);
  expect(result.bills[1]).toMatchObject({rent:0,arrangement:{rentHeld:true,rentalDue:null}});
  expect(await app.writeLog()).toEqual([]);
});
