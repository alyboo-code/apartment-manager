const {test,expect}=require('./support/fixtures');
test.use({serviceWorkers:'block'});
test('qualification: November obligations paid in December, corrections and cross-month cash reconcile without source mutations',async({app,page})=>{
 await app.authenticate();await app.goto();
 const result=await page.evaluate(()=>{
  const source={bills:[{id:'nov',period:'2026-11',totalDue:2000,paidAmount:2000,balance:0}],payments:[{id:'nov-receipt',billId:'nov',date:'2026-12-05',amount:2000},{id:'early',date:'2026-11-10',amount:1000}],expenses:[{id:'nov-exp',date:'2026-11-20',amount:200,description:'November repair paid December'},{id:'early-exp',date:'2026-11-15',amount:50,description:'Earlier repair'},{id:'personal',date:'2026-12-06',amount:100,description:'Personally funded repair'}],mortgages:[]};
  const before=JSON.stringify(source),facts=[{id:'opening',kind:'opening',date:'2026-11-01',amount:500},{id:'exp',kind:'annotation',sourceType:'expense',sourceId:'nov-exp',dateStatus:'confirmed',date:'2026-12-03',payer:'apartment'},{id:'early-funding',kind:'annotation',sourceType:'expense',sourceId:'early-exp',payer:'apartment'},{id:'personal-funding',kind:'annotation',sourceType:'expense',sourceId:'personal',payer:'personal'},{id:'mom',kind:'remittance',date:'2026-12-10',amount:1000},{id:'repay',kind:'reimbursement',sourceId:'personal',date:'2026-12-12',amount:40}];
  const h={id:'weekly',supersedes:null,from:'2026-12-01',to:'2026-12-07',payments:[{id:'nov-receipt',amount:2000,by:'caretaker',kind:'rent'}],expenses:[{id:'nov-exp',amount:200}],collections:[],deductions:[],cash:1800,transfer:0,prior:0};
  const corrected={...h,id:'weekly-corrected',supersedes:'weekly'};
  const nov=deriveCashLedger(source,[h,corrected],facts,'2026-11'),dec=deriveCashLedger(source,[h,corrected],facts,'2026-12'),separateOpening=deriveCashLedger(source,[h,corrected],[...facts,{id:'dec-opening',kind:'opening',date:'2026-12-01',amount:nov.remaining/100}],'2026-12');
  return {nov,dec,separateOpening,text:cashMonthText(dec,[corrected],source,'2026-12-31'),unchanged:JSON.stringify(source)===before};
 });
 expect(result.unchanged).toBe(true);expect(result.nov.warnings).toEqual([]);expect(result.nov.collections).toBe(100000);expect(result.nov.remaining).toBe(145000);expect(result.dec.collections).toBe(200000);expect(result.dec.remaining).toBe(221000);expect(result.separateOpening.remaining).toBe(result.dec.remaining);
 expect(result.dec.rows.find(r=>r.sourceId==='nov-receipt').period).toBe('2026-11');expect(result.dec.rows.find(r=>r.sourceId==='nov-exp').cash).toBe(-20000);expect(result.dec.rows.find(r=>r.sourceId==='personal').owed).toBe(6000);expect(result.dec.apartmentOutflows).toBe(124000);
 expect(result.text).toContain('November repair paid December');expect(result.text).toContain('Sent to Mom');expect(result.text).toContain('Repaid personal expense');expect(result.text).toContain('₱2,210.00');
});
test('qualification: uncertain historical dates prevent certified balances and remain in Messenger report',async({app,page})=>{
 await app.authenticate();await app.goto();const r=await page.evaluate(()=>{const x=deriveCashLedger({bills:[],payments:[{id:'unknown',amount:100}],expenses:[],mortgages:[]},[],[{kind:'opening',date:'2026-12-01',amount:0}],'2026-12');return {x,text:cashMonthText(x,[],{bills:[],payments:[{id:'unknown',amount:100}],expenses:[],rooms:[]},'2026-12-31')};});expect(r.x.remaining).toBeNull();expect(r.x.undated).toHaveLength(1);expect(r.text).toContain('1 receipt (₱100) without a confirmed date is not included.');expect(r.text).toContain('Total apartment funds held: ₱0.00\nSame as the previous balance');expect(r.text).not.toContain('cash count');
});
