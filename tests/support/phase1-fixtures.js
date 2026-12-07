// Explicit synthetic configuration only; never imported by the application.
const {seedRows,USER_ID,OTHER_USER_ID}=require('./fixtures');
const terms=(overrides={})=>({from:'2026-12',rentMode:'fixed',rent:3750,water:0,wifi:0,
  electricity:22,rentalDay:5,readingDay:25,electricityDay:null,...overrides});
const management=(overrides={})=>({version:1,occupancy:'occupied',stay:'regular',history:false,
  away:false,depositDeadline:'',terms:[terms()],...overrides});
function propertyRows() {
  const rows=seedRows();
  rows.rooms=[];
  for(let i=1;i<=17;i++) rows.rooms.push({id:`R${String(i).padStart(2,'0')}`,user_id:USER_ID,
    number:`R${String(i).padStart(2,'0')}`,tenant:`Fixture tenant ${i}`,type:'regular',persons:2,
    rent:3750,wifi:false,active:true,status:'active',data:{opaque:['retained',0,false],nested:{version:99}},
    management:management()});
  const get=n=>rows.rooms.find(r=>r.id===n);
  ['R03','R14'].forEach(n=>{get(n).tenant='';get(n).management.occupancy='vacant';});
  ['R06','R13'].forEach(n=>{get(n).tenant='Reservation';get(n).management.occupancy='reserved';});
  get('R04').management.stay='transient';get('R04').notes='Reported 2500 received; electricity unreconciled. Context only.';
  get('R06').notes='Reported 1000 downpayment. Context only.';
  get('R08').moveIn='2026-11-30';get('R08').management.depositDeadline='2026-12-15';
  get('R15').tenant='Reymart';get('R16').management=management({stay:'caretaker',terms:[terms({rentMode:'free',rent:0,water:0})]});
  get('R17').tenant='Tiangge';get('R17').rent=10000;get('R17').management.terms=[terms({rent:10000,water:0,rentalDay:19})];
  ['R01','R09'].forEach(n=>get(n).management.terms=[terms({rentMode:'per-person',rent:1875})]);
  rows.rooms.push({id:'old-R13',user_id:USER_ID,number:'R13',tenant:'Reymart',status:'moved-out',
    active:false,persons:1,rent:3500,management:management({history:true})});
  ['C01','C02','C03'].forEach((n,i)=>rows.rooms.push({id:n,user_id:USER_ID,number:n,tenant:i===2?'Salon':`Commercial fixture ${i}`,
    status:'active',active:true,rent:15000,persons:1,management:management({occupancy:i===2?'vacant':'occupied',terms:[terms({rent:15000})]})}));
  rows.bills=rows.rooms.slice(0,17).map((r,i)=>({id:`historic-${i}`,user_id:USER_ID,roomId:r.id,period:'2026-11',
    rent:3750,prevReading:0,currReading:100,kWh:100,electricity:1700,persons:2,water:300,wifi:0,
    prevBalance:0,carryIn:0,extras:[],totalDue:5750,paidAmount:0,balance:5750,status:'unpaid',
    tenantName:`Historical fixture ${i}`,roomNumber:r.number,createdAt:1}));
  rows.bills.push({...rows.bills[0],id:'old-R13-bill',roomId:'old-R13',tenantName:'Reymart',roomNumber:'R13'});
  rows.payments=Array.from({length:7},(_,i)=>({id:`receipt-${i}`,user_id:USER_ID,billId:i===6?'missing-bill':i===0?'old-R13-bill':`historic-${i}`,
    amount:i===6?4250:4000,date:'2026-11-20',mode:'Cash',createdAt:1}));
  rows.payments.push(...Array.from({length:7},(_,i)=>({id:`foreign-orphan-${i}`,user_id:OTHER_USER_ID,billId:'missing',amount:99})));
  rows.settings.config={...rows.settings.config,phase1Baseline:{version:1,confirmedFrom:'2026-12',unreconciledPeriods:['2026-11']}};
  return rows;
}
module.exports={propertyRows,management,terms};
