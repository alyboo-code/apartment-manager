// TASK-025 — re-rendering the Billing grid must not wipe other rooms' unsaved input.
// Save Bill, Save All, Reset, payments and charges all call renderBilling(), which rebuilds every
// room card. Unsaved edits in rooms that action did not save must survive the rebuild.
const { test, expect } = require('./support/fixtures');

// July 2026: the seeded June bills give room 101 a previous reading of 150 and room 102 one of 230.
async function openJuly(app, page) {
  await app.seed(); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  await page.evaluate(() => {
    document.getElementById('bill-m').value = 6; document.getElementById('bill-y').value = 2026;
    showTab('billing', navBtn('billing'));
  });
  await expect(page.locator('#curr-room-1')).toBeVisible();
  await expect(page.locator('#prev-room-1')).toHaveValue('150');
}
const julyBill = (page, room) => page.evaluate(r => {
  const b = getBill(r, '2026-07'); return b ? { curr: b.currReading, persons: b.persons } : null;
}, room);

test('Save Bill for one room keeps the other room\'s typed reading, persons and WiFi', async ({ app, page }) => {
  await openJuly(app, page);
  await page.locator('#curr-room-2').fill('260');
  await page.locator('#persons-room-2').fill('3');
  await page.locator('#wifi-room-2').check();
  const typedTotal = await page.locator('#s-total-room-2').textContent();
  await page.locator('#curr-room-1').fill('200');
  await page.evaluate(() => saveSingleBill('room-1'));
  await expect.poll(() => julyBill(page, 'room-1')).toEqual({ curr: 200, persons: 2 });
  // Room 101 now shows its saved bill.
  await expect(page.locator('#bill-room-room-1 .badge.b-unpaid')).toBeVisible();
  await expect(page.locator('#curr-room-1')).toHaveValue('200');
  // Room 102 is unsaved and keeps everything typed, with its summary recomputed from it.
  await expect(page.locator('#curr-room-2')).toHaveValue('260');
  await expect(page.locator('#persons-room-2')).toHaveValue('3');
  await expect(page.locator('#wifi-room-2')).toBeChecked();
  await expect(page.locator('#kwh-room-2')).toHaveText('30');
  await expect(page.locator('#s-total-room-2')).toHaveText(typedTotal);
  expect(await julyBill(page, 'room-2')).toBeNull();
  // The kept input is still unsaved, so a background refresh stays held (TASK-005).
  expect(await page.evaluate(() => billingGridDirty())).toBe(true);
});

test('Save All keeps the reading of a room it skipped for being lower than the previous one', async ({ app, page }) => {
  await openJuly(app, page);
  await page.locator('#curr-room-1').fill('210');
  await page.locator('#curr-room-2').fill('220'); // lower than 230: skipped
  await page.evaluate(() => generateAllBills());
  await expect.poll(() => julyBill(page, 'room-1')).toEqual({ curr: 210, persons: 2 });
  expect(await julyBill(page, 'room-2')).toBeNull();
  await expect(page.locator('#curr-room-1')).toHaveValue('210');
  await expect(page.locator('#curr-room-2')).toHaveValue('220');
  await expect(page.locator('#meterwarn-room-2')).toContainText('LOWER than previous');
});

test('Reset clears only the reset room; the other room keeps its typed input', async ({ app, page }) => {
  page.on('dialog', d => d.accept());
  await openJuly(app, page);
  await page.locator('#curr-room-1').fill('200');
  await page.evaluate(() => saveSingleBill('room-1'));
  await expect.poll(() => julyBill(page, 'room-1')).not.toBeNull();
  await page.locator('#curr-room-1').fill('999'); // edited after saving, then reset
  await page.locator('#curr-room-2').fill('250');
  await page.evaluate(() => resetBill('room-1', '2026-07'));
  expect(await julyBill(page, 'room-1')).toBeNull();
  await expect(page.locator('#curr-room-1')).toHaveValue('');
  await expect(page.locator('#curr-room-2')).toHaveValue('250');
});

test('a payment re-render keeps typed readings in every room', async ({ app, page }) => {
  await openJuly(app, page);
  await page.locator('#curr-room-1').fill('200');
  await page.evaluate(() => saveSingleBill('room-1'));
  await expect.poll(() => julyBill(page, 'room-1')).not.toBeNull();
  await page.locator('#persons-room-1').fill('4'); // an edit to a saved bill, not yet re-saved
  await page.locator('#curr-room-2').fill('250');
  await page.evaluate(() => fixBillBalance(getBill('room-1', '2026-07').id));
  await expect(page.locator('#persons-room-1')).toHaveValue('4');
  await expect(page.locator('#curr-room-2')).toHaveValue('250');
});

test('changing the month does not carry typed input into another month', async ({ app, page }) => {
  await openJuly(app, page);
  await page.locator('#curr-room-2').fill('260');
  await page.selectOption('#bill-m', '7'); // August
  await expect(page.locator('#curr-room-2')).toHaveValue('');
  await page.selectOption('#bill-m', '6'); // back to July: the earlier unsaved edit is gone, as before
  await expect(page.locator('#curr-room-2')).toHaveValue('');
  expect(await page.evaluate(() => billingGridDirty())).toBe(false);
});

test('a plain re-render with nothing typed leaves the grid clean', async ({ app, page }) => {
  await openJuly(app, page);
  await page.evaluate(() => renderBilling());
  expect(await page.evaluate(() => billingGridDirty())).toBe(false);
  await expect(page.locator('#prev-room-2')).toHaveValue('230');
});

test('typed input is never restored for a different signed-in user', async ({ app, page }) => {
  await openJuly(app, page);
  await page.locator('#curr-room-2').fill('260');
  await page.evaluate(() => { _session = { ..._session, user: { ..._session.user, id: 'someone-else' } }; renderBilling(); });
  await expect(page.locator('#curr-room-2')).toHaveValue('');
});

test('a room saved through Quick Entry shows the saved reading, not the older grid input', async ({ app, page }) => {
  await openJuly(app, page);
  await page.locator('#curr-room-2').fill('260');
  await page.locator('#curr-room-1').fill('205'); // another room, untouched by Quick Entry
  await page.evaluate(() => openQuickEntry());
  await page.locator('#qe-curr-room-2').fill('270');
  await page.evaluate(() => saveQuickEntry());
  await expect.poll(() => julyBill(page, 'room-2')).toEqual({ curr: 270, persons: 1 });
  await expect(page.locator('#curr-room-2')).toHaveValue('270');
  await expect(page.locator('#curr-room-1')).toHaveValue('205');
  // Save All now saves 101's typed reading and leaves 102 at Quick Entry's 270.
  await page.evaluate(() => generateAllBills());
  await expect.poll(() => julyBill(page, 'room-1')).toEqual({ curr: 205, persons: 2 });
  expect(await julyBill(page, 'room-2')).toEqual({ curr: 270, persons: 1 });
});

test('a bill that arrives while the Billing tab is hidden replaces the older typed reading', async ({ app, page }) => {
  await openJuly(app, page);
  await page.locator('#curr-room-2').fill('260');
  await page.locator('#curr-room-1').fill('205');
  await page.evaluate(() => showTab('dashboard', navBtn('dashboard')));
  // What a background refresh would deliver from another device: room 102's July bill at 280.
  await page.evaluate(() => {
    const june = getBill('room-2', '2026-06');
    db.bills.push({ ...june, id: 'bill-other-device', period: '2026-07', prevReading: 230, currReading: 280, kWh: 50 });
  });
  await page.evaluate(() => showTab('billing', navBtn('billing')));
  await expect(page.locator('#curr-room-2')).toHaveValue('280');
  await expect(page.locator('#curr-room-1')).toHaveValue('205'); // unchanged underneath: kept
});

test('an input rendered with a non-numeric value is not treated as an edit', async ({ app, page }) => {
  await openJuly(app, page);
  await page.evaluate(() => { getRoom('room-2').persons = undefined; renderBilling(); });
  expect(await page.evaluate(() => billingGridEdits([]).length)).toBe(0);
  expect(await page.evaluate(() => billingGridDirty())).toBe(false);
});

test('when a room\'s bill changes underneath, none of that room\'s older typed values come back', async ({ app, page }) => {
  await openJuly(app, page);
  await expect(page.locator('#persons-room-2')).toHaveValue('1');
  await page.locator('#curr-room-2').fill('260');
  await page.locator('#persons-room-2').fill('4');
  await page.locator('#wifi-room-2').check();
  await page.locator('#prev-room-2').fill('231');
  await page.evaluate(() => showTab('dashboard', navBtn('dashboard')));
  // Another device's July bill for 102: reading 280, persons 1, no WiFi (as a refresh would deliver it).
  const other = await page.evaluate(() => {
    const june = getBill('room-2', '2026-06');
    const b = { ...june, id: 'bill-other-device', period: '2026-07', prevReading: 230, currReading: 280, kWh: 50,
      persons: 1, wifi: 0, electricity: 850, water: 150, totalDue: 10660, balance: 10660, paidAmount: 0 };
    db.bills.push(b); return { ...b };
  });
  await page.evaluate(() => showTab('billing', navBtn('billing')));
  await expect(page.locator('#curr-room-2')).toHaveValue('280');
  await expect(page.locator('#persons-room-2')).toHaveValue('1');
  await expect(page.locator('#wifi-room-2')).not.toBeChecked();
  await expect(page.locator('#prev-room-2')).toHaveValue('230');
  // Save All with a reading for 101 re-saves 102 from what is shown: the other device's values.
  await page.locator('#curr-room-1').fill('200');
  await page.evaluate(() => generateAllBills());
  await expect.poll(() => julyBill(page, 'room-1')).toEqual({ curr: 200, persons: 2 });
  const b = await page.evaluate(() => { const x = getBill('room-2', '2026-07'); return { curr: x.currReading, persons: x.persons, water: x.water, wifi: x.wifi }; });
  expect(b).toEqual({ curr: 280, persons: 1, water: 150, wifi: 0 });
  expect(other.persons).toBe(1);
});
