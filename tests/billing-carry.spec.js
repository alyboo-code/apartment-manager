// TASK-031 — bill money settles to the centavo; a balance carried into a later bill is never paid twice.
const { test, expect, seedRows } = require('./support/fixtures');
const { propertyRows } = require('./support/phase1-fixtures');

const U = 'user-1';
// One bill: `charges` = this month's own charges (as rent), plus the carried previous balance.
function mk(id, roomId, period, charges, prevBalance = 0, paid = 0, extra = {}) {
  const totalDue = charges + prevBalance, balance = totalDue - paid;
  return { id, user_id: U, roomId, period, rent: charges, prevReading: 0, currReading: 0, kWh: 0, electricity: 0,
    persons: 1, water: 0, wifi: 0, prevBalance, carryIn: 0, extras: [], totalDue, paidAmount: paid, balance,
    status: balance <= 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid', tenantName: 'Ben Santos', roomNumber: '102',
    createdAt: 1750000000000, ...extra };
}
// Room 102: April 1,000 unpaid → May carries it (+1,500) → June carries May (+2,000).
function chainRows({ mayPrev = 1000 } = {}) {
  const d = seedRows();
  d.bills = [d.bills[0],
    mk('apr', 'room-2', '2026-04', 1000),
    mk('may', 'room-2', '2026-05', 1500, mayPrev),
    mk('jun', 'room-2', '2026-06', 2000, 1500 + mayPrev)];
  return d;
}
async function boot(app, page, rows) {
  await page.clock.setFixedTime(new Date('2026-07-20T22:00:00+08:00'));
  await app.seed(rows); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
}
const bills = (page) => page.evaluate(() => Object.fromEntries(db.bills.map(b => [b.id,
  { prevBalance: b.prevBalance, totalDue: b.totalDue, paidAmount: b.paidAmount, balance: b.balance, status: b.status }])));

test('a bill paid in full is paid even when its total has a float tail', async ({ app, page }) => {
  const d = seedRows();
  d.bills = [d.bills[0], mk('f', 'room-2', '2026-06', 0.1, 0, 0, { water: 0.2, totalDue: 0.1 + 0.2, balance: 0.1 + 0.2 })];
  await boot(app, page, d);
  await page.evaluate(() => addPayment({ billId: 'f', date: '2026-07-01', amount: 0.3, mode: 'Cash', notes: '' }));
  expect((await bills(page)).f).toMatchObject({ paidAmount: 0.3, balance: 0, status: 'paid' });
  const r = await page.evaluate(() => { const b = { rent: 1000.1, electricity: 0, water: 0.2, wifi: 0, prevBalance: 0, carryIn: 0,
    extras: [{ amount: 0.1 }, { amount: 0.2 }], paidAmount: 1000.6 }; retotalBill(b); return b; });
  expect(r).toMatchObject({ totalDue: 1000.6, balance: 0, status: 'paid' });
});

test('paying an older bill lowers every later bill that carried it, by the same amount, one row at a time', async ({ app, page }) => {
  await boot(app, page, chainRows());
  await page.evaluate(() => { window.__TEST__.writeLog.length = 0; addPayment({ billId: 'apr', date: '2026-07-01', amount: 1000, mode: 'Cash', notes: '' }); });
  let b = await bills(page);
  expect(b.apr).toMatchObject({ balance: 0, status: 'paid' });
  expect(b.may).toMatchObject({ prevBalance: 0, totalDue: 1500, balance: 1500, status: 'unpaid' });
  expect(b.jun).toMatchObject({ prevBalance: 1500, totalDue: 3500, balance: 3500, status: 'unpaid' });
  await expect.poll(async () => (await app.db()).bills.find(x => x.id === 'jun').balance).toBe(3500);
  const writes = (await app.writeLog()).filter(w => w.table === 'bills');
  expect(writes.map(w => w.payload.id).sort()).toEqual(['apr', 'jun', 'may']);
  expect(writes.every(w => !Array.isArray(w.payload) && w.payload.user_id === U)).toBe(true);

  // Deleting that payment puts the carried amounts back.
  const payId = await page.evaluate(() => db.payments.find(p => p.billId === 'apr').id);
  await page.evaluate((id) => deletePayment(id), payId);
  b = await bills(page);
  expect(b.may).toMatchObject({ prevBalance: 1000, totalDue: 2500, balance: 2500 });
  expect(b.jun).toMatchObject({ prevBalance: 2500, totalDue: 4500, balance: 4500 });
});

test('a hand-adjusted carry keeps its offset; only the change moves', async ({ app, page }) => {
  await boot(app, page, chainRows({ mayPrev: 1200 })); // May carried 1,200 although April owed 1,000
  await page.evaluate(() => addPayment({ billId: 'apr', date: '2026-07-01', amount: 400, mode: 'Cash', notes: '' }));
  const b = await bills(page);
  expect(b.apr).toMatchObject({ balance: 600, status: 'partial' });
  expect(b.may).toMatchObject({ prevBalance: 800, totalDue: 2300, balance: 2300 });
  expect(b.jun).toMatchObject({ prevBalance: 2300, totalDue: 4300, balance: 4300 });
});

test('the carry stops at a Phase 1 arrangement bill, whose previous balance is frozen', async ({ app, page }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00+08:00'));
  await app.seed(propertyRows()); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  const r = await page.evaluate(() => {
    const arr = computeBill('R01', '2026-12', 100, 150, 2).arrangement;
    db.rooms.push({ id: 't-room', number: 'T1', tenant: 'T', status: 'active', active: true });
    const mk = (id, period, rent, prevBalance, extra) => ({ id, roomId: 't-room', period, rent, electricity: 0, water: 0, wifi: 0,
      prevBalance, carryIn: 0, extras: [], totalDue: rent + prevBalance, paidAmount: 0, balance: rent + prevBalance, status: 'unpaid', ...extra });
    db.bills.push(mk('t1', '2026-10', 1000, 0), mk('t2', '2026-11', 500, 1000, { arrangement: { ...arr, carryBlocked: false } }));
    const blocked = arrangementOf(getBill('t-room', '2026-11')) !== null;
    addPayment({ billId: 't1', date: '2026-12-01', amount: 1000, mode: 'Cash', notes: '' });
    const t2 = getBill('t-room', '2026-11');
    return { blocked, t1: getBill('t-room', '2026-10').balance, t2: [t2.prevBalance, t2.balance] };
  });
  expect(r.blocked).toBe(true);
  expect(r.t1).toBe(0);
  expect(r.t2).toEqual([1000, 1500]); // unchanged
});

test('the payment form offers only the latest bill of a carried chain; Pay on an older one goes there', async ({ app, page }) => {
  await boot(app, page, chainRows());
  await page.evaluate(() => openPaymentModal());
  const values = await page.locator('#pay-bill option').evaluateAll(o => o.map(x => x.value));
  expect(values).toContain('jun');
  expect(values).not.toContain('apr'); expect(values).not.toContain('may');
  await page.evaluate(() => closeModal());

  await page.evaluate(() => openPaymentModal('apr'));
  await expect(page.locator('#pay-bill')).toHaveValue('jun');
  await expect(page.locator('#pay-amt')).toHaveValue('4500');
  await expect(page.locator('#pay-carried')).toContainText('April 2026 balance is included in the June 2026 bill');
  await page.evaluate(() => submitPayment(''));
  const b = await bills(page);
  expect(b.jun).toMatchObject({ balance: 0, status: 'paid' });
  expect(b.apr.balance).toBe(1000); // untouched: it was settled through June

  await page.evaluate(() => openPaymentModal('may'));
  await expect(page.locator('#pay-carried')).toContainText('nothing left to pay');
  await expect(page.locator('#pay-bill')).toHaveValue('');
});

test('editing an existing payment on an older bill is unchanged', async ({ app, page }) => {
  const d = chainRows();
  d.payments.push({ id: 'pa', user_id: U, billId: 'apr', date: '2026-04-20', amount: 200, mode: 'Cash', notes: '', createdAt: 1 });
  d.bills[1] = mk('apr', 'room-2', '2026-04', 1000, 0, 200);
  d.bills[2] = mk('may', 'room-2', '2026-05', 1500, 800);
  d.bills[3] = mk('jun', 'room-2', '2026-06', 2000, 2300);
  await boot(app, page, d);
  await page.evaluate(() => openPaymentModal(null, 'pa'));
  await expect(page.locator('#pay-bill')).toHaveValue('apr');
  await expect(page.locator('#pay-carried')).toHaveCount(0);
  await page.locator('#pay-amt').fill('300');
  await page.evaluate(() => submitPayment('pa'));
  const b = await bills(page);
  expect(b.apr).toMatchObject({ paidAmount: 300, balance: 700 });
  expect(b.may).toMatchObject({ prevBalance: 700, balance: 2200 });
  expect(b.jun).toMatchObject({ prevBalance: 2200, balance: 4200 });
});

test('overdue: one entry per carried chain, latest balance, days late from the oldest unpaid month', async ({ app, page }) => {
  const d = chainRows();
  // Room 101: a carry that does not cover the older bill (previous balance 0 < 4,120): both stay owed.
  d.bills.push(mk('r1-apr', 'room-1', '2026-04', 4120, 0, 0, { tenantName: 'Ana Cruz', roomNumber: '101' }),
               mk('r1-may', 'room-1', '2026-05', 3000, 0, 0, { tenantName: 'Ana Cruz', roomNumber: '101' }));
  await boot(app, page, d);
  const od = await page.evaluate(() => getOverdueBills(7).map(x => ({ bill: x.bill.id, from: x.from.id, days: x.daysLate, bal: x.bill.balance })));
  expect(od).toEqual([
    { bill: 'jun', from: 'apr', days: 76, bal: 4500 },
    { bill: 'r1-apr', from: 'r1-apr', days: 76, bal: 4120 },
    { bill: 'r1-may', from: 'r1-may', days: 45, bal: 3000 },
  ]);
  await expect(page.locator('#dash-overdue')).toContainText('April 2026 – June 2026');
  await expect(page.locator('#dash-overdue')).toContainText('Total: ₱11,620.00'); // 4,500 + 4,120 + 3,000, each peso once

  // Once June is paid, the room is no longer overdue even though April and May still show their old balances.
  await page.evaluate(() => { addPayment({ billId: 'jun', date: '2026-07-20', amount: 4500, mode: 'Cash', notes: '' }); renderDashboard(); });
  const left = await page.evaluate(() => getOverdueBills(7).map(x => x.bill.id));
  expect(left).toEqual(['r1-apr', 'r1-may']);
});

// ---- Review rework: the change moves only into a bill that really carried the old balance ----
test('out-of-order month: paying April leaves a May that never carried it unchanged', async ({ app, page }) => {
  const d = seedRows();
  d.bills = [mk('a', 'room-1', '2026-04', 4120), mk('m', 'room-1', '2026-05', 3000, 0)];
  await boot(app, page, d);
  await page.evaluate(() => addPayment({ billId: 'a', date: '2026-07-01', amount: 4120, mode: 'Cash', notes: '' }));
  const b = await bills(page);
  expect(b.a).toMatchObject({ balance: 0, status: 'paid' });
  expect(b.m).toMatchObject({ prevBalance: 0, totalDue: 3000, balance: 3000, status: 'unpaid' });
});

test('a charge added to April after May was made: April stays payable, and paying it settles the 1,000 May carried', async ({ app, page }) => {
  const d = seedRows();
  d.bills = [mk('a', 'room-2', '2026-04', 1200), mk('m', 'room-2', '2026-05', 500, 1000)]; // May carried the old 1,000
  await boot(app, page, d);
  await page.evaluate(() => openPaymentModal());
  const values = await page.locator('#pay-bill option').evaluateAll(o => o.map(x => x.value));
  expect(values).toEqual(expect.arrayContaining(['a', 'm']));
  await page.evaluate(() => closeModal());
  await page.evaluate(() => addPayment({ billId: 'a', date: '2026-07-01', amount: 1200, mode: 'Cash', notes: '' }));
  // TASK-034: before, May kept prev 1,000 (total 1,500), so the 1,000 was charged twice.
  expect((await bills(page)).m).toMatchObject({ prevBalance: 0, totalDue: 500, balance: 500, status: 'unpaid' });
});

test('an older payment made before this change can be deleted without charging it twice', async ({ app, page }) => {
  const d = seedRows();
  d.bills = [mk('a', 'room-2', '2026-04', 1000, 0, 1000), mk('m', 'room-2', '2026-05', 1500, 1000)]; // May kept the stale 1,000
  d.payments = [{ id: 'old', user_id: U, billId: 'a', date: '2026-04-30', amount: 1000, mode: 'Cash', notes: '', createdAt: 1 }];
  await boot(app, page, d);
  await page.evaluate(() => deletePayment('old'));
  const b = await bills(page);
  expect(b.a).toMatchObject({ balance: 1000, status: 'unpaid' });
  expect(b.m).toMatchObject({ prevBalance: 1000, totalDue: 2500, balance: 2500 });
});

test('a month with a "Not confirmed" due date does not hide the room from the overdue list', async ({ app, page }) => {
  const d = chainRows();
  d.settings.config.phase1Baseline = { version: 1, confirmedFrom: '2026-12', unreconciledPeriods: [], rentalDueCorrections: { apr: null } };
  await boot(app, page, d);
  const od = await page.evaluate(() => getOverdueBills(7).map(x => ({ bill: x.bill.id, from: x.from.id, days: x.daysLate, bal: x.bill.balance })));
  expect(od).toEqual([{ bill: 'jun', from: 'may', days: 45, bal: 4500 }]);
});

test('Phase 1: a legacy balance carried into an arrangement bill is paid there, then no longer chased', async ({ app, page }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T22:00:00+08:00'));
  await app.seed(propertyRows()); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  await page.evaluate(() => {
    const arr = computeBill('R01', '2026-12', 100, 150, 2).arrangement;
    db.rooms.push({ id: 't-room', number: 'T1', tenant: 'T', status: 'active', active: true });
    const mk = (id, period, rent, prevBalance, extra) => ({ id, roomId: 't-room', period, rent, electricity: 0, water: 0, wifi: 0,
      prevBalance, carryIn: 0, extras: [], totalDue: rent + prevBalance, paidAmount: 0, balance: rent + prevBalance, status: 'unpaid', ...extra });
    db.bills.push(mk('t1', '2026-10', 1000, 0), mk('t2', '2026-11', 500, 1000, { arrangement: { ...arr, carryBlocked: false } }));
  });
  let od = await page.evaluate(() => getOverdueBills(7).filter(x => x.room && x.room.id === 't-room').map(x => [x.bill.id, x.from.id, x.bill.balance]));
  expect(od).toEqual([['t2', 't1', 1500]]);
  await page.evaluate(() => openPaymentModal('t1'));
  await expect(page.locator('#pay-bill')).toHaveValue('t2');
  await expect(page.locator('#pay-amt')).toHaveValue('1500');
  await page.evaluate(() => submitPayment(''));
  od = await page.evaluate(() => getOverdueBills(7).filter(x => x.room && x.room.id === 't-room').length);
  expect(od).toBe(0);
  expect(await page.evaluate(() => [getBill('t-room', '2026-10').balance, getBill('t-room', '2026-11').balance])).toEqual([1000, 0]);
});

async function undatedOverdue(app, page, when, corrections) {
  const d = chainRows();
  d.settings.config.phase1Baseline = { version: 1, confirmedFrom: '2026-12', unreconciledPeriods: [], rentalDueCorrections: corrections };
  await page.clock.setFixedTime(new Date(when));
  await app.seed(d); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  return page.evaluate(() => getOverdueBills(7).map(x => ({ bill: x.bill.id, from: x.from.id, days: x.daysLate, bal: x.bill.balance })));
}
test('an undated May is walked through: on 8 Jul the room is listed from April, 64 days late', async ({ app, page }) => {
  expect(await undatedOverdue(app, page, '2026-07-08T22:00:00+08:00', { may: null })).toEqual([{ bill: 'jun', from: 'apr', days: 64, bal: 4500 }]);
});
test('undated May and June: the room stays listed from April, 76 days late', async ({ app, page }) => {
  expect(await undatedOverdue(app, page, '2026-07-20T22:00:00+08:00', { may: null, jun: null })).toEqual([{ bill: 'jun', from: 'apr', days: 76, bal: 4500 }]);
});

// ---- TASK-034: a next bill that carried only part of the older balance (lowered by hand) ----
// Room 102: April 1,000 unpaid; May carried only 800 of it (+1,500 → 2,300); June carries May (+2,000 → 4,300).
test('partial carry: paying April in full lowers May by the 800 it carried, and June with it', async ({ app, page }) => {
  await boot(app, page, chainRows({ mayPrev: 800 }));
  await page.evaluate(() => { window.__TEST__.writeLog.length = 0; addPayment({ billId: 'apr', date: '2026-07-01', amount: 1000, mode: 'Cash', notes: '' }); });
  const b = await bills(page);
  expect(b.apr).toMatchObject({ balance: 0, status: 'paid' });
  expect(b.may).toMatchObject({ prevBalance: 0, totalDue: 1500, balance: 1500, status: 'unpaid' });
  expect(b.jun).toMatchObject({ prevBalance: 1500, totalDue: 3500, balance: 3500, status: 'unpaid' });
  const writes = (await app.writeLog()).filter(w => w.table === 'bills');
  expect(writes.map(w => w.payload.id).sort()).toEqual(['apr', 'jun', 'may']);
  expect(writes.every(w => !Array.isArray(w.payload) && w.payload.user_id === U)).toBe(true);
});

test('partial carry: a payment first settles the 200 May did not carry, then the carried part', async ({ app, page }) => {
  await boot(app, page, chainRows({ mayPrev: 800 }));
  await page.evaluate(() => addPayment({ billId: 'apr', date: '2026-07-01', amount: 200, mode: 'Cash', notes: '' }));
  let b = await bills(page);
  expect(b.apr).toMatchObject({ balance: 800, status: 'partial' });
  expect(b.may).toMatchObject({ prevBalance: 800, totalDue: 2300 });           // unchanged
  // April's 800 is now exactly what May carried: April is carried, Pay goes to the latest bill (June).
  await page.evaluate(() => openPaymentModal('apr'));
  await expect(page.locator('#pay-bill')).toHaveValue('jun');
  await page.evaluate(() => closeModal());
  await page.evaluate(() => addPayment({ billId: 'apr', date: '2026-07-02', amount: 300, mode: 'Cash', notes: '' }));
  b = await bills(page);
  expect(b.apr).toMatchObject({ balance: 500 });
  expect(b.may).toMatchObject({ prevBalance: 500, totalDue: 2000, balance: 2000 });
  expect(b.jun).toMatchObject({ prevBalance: 2000, totalDue: 4000, balance: 4000 });
});

test('partial carry: an overpayment on April passes on as a credit, as for a full carry; deleting it keeps the room total', async ({ app, page }) => {
  await boot(app, page, chainRows({ mayPrev: 800 }));
  await page.evaluate(() => addPayment({ billId: 'apr', date: '2026-07-01', amount: 1200, mode: 'Cash', notes: '' }));
  let b = await bills(page);
  expect(b.apr).toMatchObject({ balance: -200, status: 'paid' });
  expect(b.may).toMatchObject({ prevBalance: -200, totalDue: 1300, balance: 1300 });  // room owes 1,300 + 2,000 = 3,300
  expect(b.jun).toMatchObject({ prevBalance: 1300, totalDue: 3300, balance: 3300 });
  let od = await page.evaluate(() => getOverdueBills(7).filter(x => x.bill.roomId === 'room-2').map(x => [x.bill.id, x.amount]));
  expect(od).toEqual([['jun', 3300]]);
  const payId = await page.evaluate(() => db.payments.find(p => p.billId === 'apr').id);
  await page.evaluate((id) => deletePayment(id), payId);
  b = await bills(page);
  // April is carried in full now (the 200 split is not restored); the room still owes 1,000 + 1,500 + 2,000 once.
  expect(b.apr).toMatchObject({ balance: 1000, status: 'unpaid' });
  expect(b.may).toMatchObject({ prevBalance: 1000, totalDue: 2500, balance: 2500 });
  expect(b.jun).toMatchObject({ prevBalance: 2500, totalDue: 4500, balance: 4500 });
  od = await page.evaluate(() => getOverdueBills(7).filter(x => x.bill.roomId === 'room-2').map(x => [x.bill.id, x.amount]));
  expect(od).toEqual([['jun', 4500]]);
});

test('partial carry: a rise in April is not moved into May', async ({ app, page }) => {
  const d = chainRows({ mayPrev: 800 });
  d.bills = d.bills.map(x => x.id === 'apr' ? mk('apr', 'room-2', '2026-04', 1000, 0, 100) : x); // April 1,000, 100 paid → 900
  d.payments = [{ id: 'p0', user_id: U, billId: 'apr', date: '2026-04-30', amount: 100, mode: 'Cash', notes: '', createdAt: 1 }];
  await boot(app, page, d);
  await page.evaluate(() => deletePayment('p0'));
  const b = await bills(page);
  expect(b.apr).toMatchObject({ balance: 1000 });
  expect(b.may).toMatchObject({ prevBalance: 800, totalDue: 2300, balance: 2300 });
});

test('partial carry: overdue, reminder and payment form ask only for the 200 May did not carry', async ({ app, page }) => {
  await boot(app, page, chainRows({ mayPrev: 800 }));
  const od = await page.evaluate(() => getOverdueBills(7).filter(x => x.bill.roomId === 'room-2').map(x => [x.bill.id, x.amount]).sort());
  expect(od).toEqual([['apr', 200], ['jun', 4300]]);                       // 4,500 owed in all, each peso once
  const msg = await page.evaluate(() => buildReminderMsg(db.bills.find(b => b.id === 'apr')));
  expect(msg).toContain('₱200.00');
  await page.evaluate(() => openPaymentModal('apr'));
  await expect(page.locator('#pay-bill')).toHaveValue('apr');
  await expect(page.locator('#pay-amt')).toHaveValue('200');
  await expect(page.locator('#pay-part-carried')).toContainText('₱800.00 of this balance is already in the May 2026 bill');
  await expect(page.locator('#pay-bill option[value="apr"]')).toContainText('Owed here: ₱200.00 of ₱1,000.00');
  // Typing over the amount and paying the full 1,000 still lowers May by 800.
  await page.locator('#pay-amt').fill('1000');
  await page.locator('.modal-ftr .btn-ok').click();
  const b = await bills(page);
  expect(b.may).toMatchObject({ prevBalance: 0, totalDue: 1500 });
});

test('partial carry into a Phase 1 arrangement bill: nothing is split, October stays owed in full (review must-fix)', async ({ app, page }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T22:00:00+08:00'));
  await app.seed(propertyRows()); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  await page.evaluate(() => {
    const arr = computeBill('R01', '2026-12', 100, 150, 2).arrangement;
    db.rooms.push({ id: 't-room', number: 'T1', tenant: 'T', status: 'active', active: true });
    const mk = (id, period, rent, prevBalance, extra) => ({ id, roomId: 't-room', period, rent, electricity: 0, water: 0, wifi: 0,
      prevBalance, carryIn: 0, extras: [], totalDue: rent + prevBalance, paidAmount: 0, balance: rent + prevBalance, status: 'unpaid', ...extra });
    db.bills.push(mk('t1', '2026-10', 1000, 0), mk('t2', '2026-11', 500, 800, { arrangement: { ...arr, carryBlocked: false } }));
  });
  const od = await page.evaluate(() => getOverdueBills(7).filter(x => x.room && x.room.id === 't-room').map(x => [x.bill.id, x.amount]).sort());
  expect(od).toEqual([['t1', 1000]]);                 // as on main: October in full, no 200 split
  expect(await page.evaluate(() => [ownBalance(getBill('t-room', '2026-10')), partCarriedNote(getBill('t-room', '2026-10'))])).toEqual([1000, '']);
  await page.evaluate(() => openPaymentModal('t1'));
  await expect(page.locator('#pay-amt')).toHaveValue('1000');
  await expect(page.locator('#pay-part-carried')).toHaveCount(0);
  await page.evaluate(() => submitPayment(''));
  expect(await page.evaluate(() => [getBill('t-room', '2026-10').balance, getBill('t-room', '2026-11').prevBalance, getBill('t-room', '2026-11').balance])).toEqual([0, 800, 1300]);
});
