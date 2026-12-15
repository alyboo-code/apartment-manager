const { test, expect } = require('./support/fixtures');
test.use({ serviceWorkers: 'block' });
async function project(app, page, input) {
  await app.authenticate(); await app.goto();
  return page.evaluate(x => deriveCashLedger(x.source, x.handovers || [], x.facts || [], x.month || '2027-01'), input);
}
const source = () => ({ bills:[{id:'b',period:'2026-12'}], payments:[], expenses:[], mortgages:[] });
test('cash follows actual dates and does not mutate bill-period references', async ({app,page}) => {
  const s=source(); s.payments=[{id:'p',billId:'b',date:'2027-01-05',amount:100.01}];
  const r=await project(app,page,{source:s,facts:[{id:'o',kind:'opening',date:'2027-01-01',amount:0}]});
  expect(r.verified).toBe(true); expect(r.remaining).toBe(10001); expect(r.rows[0].period).toBe('2026-12');
});
test('missing date never becomes creation date or bill period and prevents closing', async ({app,page}) => {
  const s=source(); s.payments=[{id:'p',billId:'b',createdAt:1,amount:12}];
  const r=await project(app,page,{source:s,facts:[{id:'o',kind:'opening',date:'2027-01-01',amount:0}]});
  expect(r.rows).toHaveLength(0); expect(r.undated).toHaveLength(1); expect(r.remaining).toBeNull();
});
test('personal expenses and partial reimbursement reduce cash only on repayment', async ({app,page}) => {
  const s=source(); s.expenses=[{id:'e',date:'2027-01-03',amount:75,description:'Repair'}];
  const facts=[{id:'o',kind:'opening',date:'2026-12-01',amount:200},{id:'a',kind:'annotation',sourceType:'expense',sourceId:'e',payer:'personal'},
    {id:'r',kind:'reimbursement',sourceId:'e',date:'2027-01-04',amount:25},{id:'m',kind:'remittance',date:'2027-01-05',amount:50}];
  const r=await project(app,page,{source:s,facts});
  expect(r.remaining).toBe(12500); expect(r.rows[0].owed).toBe(5000); expect(r.rows[0].reimbursementStatus).toBe('partial');
  expect(r.apartmentOutflows).toBe(7500);
});
test('unknown opening or payer and excessive reimbursements prevent closing', async ({app,page}) => {
  const s=source(); s.expenses=[{id:'e',date:'2027-01-03',amount:10}];
  const r=await project(app,page,{source:s,facts:[{id:'r',kind:'reimbursement',sourceId:'e',date:'2027-01-04',amount:11}]});
  expect(r.remaining).toBeNull(); expect(r.warnings.join(' ')).toContain('Funding unknown'); expect(r.warnings.join(' ')).toContain('Invalid reimbursement');
});
test('midmonth opening excludes earlier flows, future and deposit application do not inflate cash', async ({app,page}) => {
  const s=source(); s.payments=[{id:'early',date:'2027-01-02',amount:10},{id:'later',date:'2027-01-16',amount:20},
    {id:'future',date:'2027-02-01',amount:999},{id:'deposit',date:'2027-01-17',amount:100,mode:'Deposit Applied'}];
  const r=await project(app,page,{source:s,facts:[{id:'o',kind:'opening',date:'2027-01-15',amount:50}]});
  expect(r.remaining).toBe(7000); expect(r.rows).toHaveLength(3); expect(r.collections).toBe(3000);
});
function handover(extra={}) { return {id:'h',supersedes:null,payments:[{id:'p',amount:10,by:'caretaker',kind:'rent'}],expenses:[],collections:[],deductions:[],prior:0,cash:10,transfer:0,from:'2026-12-01',to:'2026-12-07',...extra}; }
test('linked canonical source counted once; discrepancy and reported extras remain separate', async ({app,page}) => {
  const s=source(); s.payments=[{id:'p',date:'2027-01-02',amount:10}];
  const h=handover({cash:8,collections:[{kind:'electricity',room:'',cycle:'',amount:30}],deductions:[{label:'Salary',amount:5}]});
  const r=await project(app,page,{source:s,handovers:[h],facts:[{id:'o',kind:'opening',date:'2027-01-01',amount:0}]});
  expect(r.collections).toBe(1000); expect(r.rows).toHaveLength(1); expect(r.reported).toHaveLength(2); expect(r.reported[0].allocation).toBe('unallocated'); expect(r.remaining).toBeNull();
});
test('cancelled/superseded extras excluded but independent canonical sources retained', async ({app,page}) => {
  const s=source(); s.payments=[{id:'p',date:'2027-01-02',amount:10}];
  const old=handover({collections:[{kind:'rent',amount:25,room:'',cycle:''}]});
  const cancel=handover({id:'cancel',supersedes:'h',payments:[],cash:0});
  const r=await project(app,page,{source:s,handovers:[old,cancel],facts:[{id:'o',kind:'opening',date:'2027-01-01',amount:0}]});
  expect(r.reported).toHaveLength(0); expect(r.remaining).toBe(1000);
});
test('snapshot mismatch and missing links never substitute canonical amounts', async ({app,page}) => {
  const s=source(); s.payments=[{id:'p',date:'2027-01-02',amount:11}];
  const r=await project(app,page,{source:s,handovers:[handover({expenses:[{id:'gone',amount:5,category:'Repairs'}]})]});
  expect(r.collections).toBe(1100); expect(r.reported[0].amount).toBe(500); expect(r.warnings.join(' ')).toContain('Snapshot mismatch'); expect(r.warnings.join(' ')).toContain('Missing linked');
});
