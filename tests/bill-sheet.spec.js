const { test, expect, seedRows } = require('./support/fixtures');
const withoutPreferences = data => { const copy=structuredClone(data);delete copy.settings.billSheetPreferences;return copy; };
const nonPreferenceWrites = log => log.filter(w=>!(w.table==='settings'&&w.payload.config.billSheetPreferences));

function reportRows() {
  const data = seedRows();
  data.rooms[0].tenant = 'Replacement name';
  data.rooms[1].status = 'moved-out';
  data.rooms[1].moveOut = '2026-06-30';
  data.rooms.push(
    { id: 'old-103', user_id: 'user-1', number: '103', tenant: 'Former tenant', status: 'moved-out', moveOut: '2026-05-31', rent: 8000 },
    { id: 'older-103', user_id: 'user-1', number: '103', tenant: 'Older tenant', status: 'inactive', rent: 7000 },
    { id: 'old-101', user_id: 'user-1', number: '101', tenant: 'Old 101', status: 'inactive' },
    { id: 'unbilled', user_id: 'user-1', number: '105', tenant: 'Unbilled tenant', status: 'active' },
    { id: 'inactive-billed', user_id: 'user-1', number: '106', tenant: 'Inactive tenant', status: 'inactive' },
  );
  data.bills.push({ id: 'bill-3', user_id: 'user-1', roomId: 'inactive-billed', period: '2026-06',
    rent: 1200, prevReading: 0, kWh: 0, electricity: 0, water: 0, wifi: 0, prevBalance: 0,
    totalDue: 1200, balance: 1200, paidAmount: 0, status: 'unpaid', tenantName: 'Saved tenant', roomNumber: '106' });
  return data;
}

async function openReport(app, page, data = reportRows()) {
  await app.seed(data);
  await app.authenticate();
  await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  await page.evaluate(() => showTab('billsheet', document.querySelector('nav button[onclick*="billsheet"]')));
  await page.selectOption('#bs-y', '2026');
  await page.selectOption('#bs-m', '5');
}
const rows = page => page.locator('#bs-table tbody tr');
const rowFor = (page, room) => rows(page).filter({ has: page.locator('td[data-bs-column="room"] strong', { hasText: new RegExp('^' + room + '$') }) });
const footer = page => page.locator('#bs-table tfoot');

async function showReadings(page) {
  await page.locator('.bs-options summary').click();
  await page.check('#bs-col-prevReading');
  await page.check('#bs-col-currReading');
}

test('vacancy toggle adds physical rooms once and preserves historical bills, totals and data', async ({ app, page }) => {
  await openReport(app, page);
  const before = await app.db();
  const writes = await app.writeLog();
  const summary = await page.locator('.bs-screen-header').innerText();
  const totals = await footer(page).innerText();
  await expect(rows(page)).toHaveCount(4);
  await expect(rowFor(page, '102')).toContainText('Moved Out');
  await expect(rowFor(page, '106')).toContainText('Saved tenant');
  await expect(rowFor(page, '106')).toContainText('Inactive');
  await expect(rowFor(page, '101')).toContainText('Ana Cruz');
  await expect(rowFor(page, '105')).toContainText('No bill generated');
  await expect(footer(page).locator('[data-bs-column="totalDue"]')).toHaveText('₱12,660.00');
  await expect(footer(page).locator('[data-bs-column="balance"]')).toHaveText('₱6,360.00');
  await page.check('#bs-include-vacant');
  await expect(rows(page)).toHaveCount(5);
  await expect(rowFor(page, '103')).toHaveCount(1);
  await expect(rowFor(page, '103')).toContainText('Vacant');
  await expect(rowFor(page, '103')).not.toContainText('Former tenant');
  expect(await footer(page).innerText()).toBe(totals);
  // Only row-count/scope text changes in the summary, never the saved financial summary.
  expect((await page.locator('.bs-screen-header').innerText()).split('Total kWh:')[1]).toBe(summary.split('Total kWh:')[1]);
  await page.uncheck('#bs-include-vacant');
  await expect(rows(page)).toHaveCount(4);
  expect(withoutPreferences(await app.db())).toEqual(withoutPreferences(before));
  expect(nonPreferenceWrites(await app.writeLog())).toEqual(nonPreferenceWrites(writes));
  await expect(page.locator('#bs-printable')).not.toContainText('Other Landlord Tenant');
});

test('optional readings use only saved values, retain zero, and follow the selected period', async ({ app, page }) => {
  const data = reportRows();
  data.bills[0].prevReading = 100.125;
  data.bills[0].currReading = 150.375;
  data.bills.push({ ...data.bills[0], id: 'bill-july', period: '2026-07', prevReading: 150, currReading: 175 });
  await openReport(app, page, data);
  await expect(page.locator('#bs-table th[data-bs-column="prevReading"]')).toHaveCount(0);
  await showReadings(page);
  await expect(rowFor(page, '101').locator('[data-bs-column="prevReading"]')).toHaveText('100.125');
  await expect(rowFor(page, '101').locator('[data-bs-column="currReading"]')).toHaveText('150.375');
  await expect(rowFor(page, '106').locator('[data-bs-column="prevReading"]')).toHaveText('0');
  await expect(rowFor(page, '106').locator('[data-bs-column="currReading"]')).toHaveText('—');
  await expect(footer(page).locator('[data-bs-column="prevReading"]')).toHaveText('—');
  await page.selectOption('#bs-m', '6');
  await expect(rowFor(page, '101').locator('[data-bs-column="currReading"]')).toHaveText('175');
  await page.evaluate(() => { showTab('dashboard'); showTab('billsheet'); });
  await expect(page.locator('#bs-col-currReading')).toBeChecked();
  await expect(rowFor(page, '101').locator('[data-bs-column="currReading"]')).toHaveText('175');
});

test('column combinations keep headers, no-bill rows and totals aligned, including none selected', async ({ app, page }) => {
  await openReport(app, page);
  await showReadings(page);
  await page.check('#bs-include-vacant');
  await expect(page.locator('#bs-table th')).toHaveCount(15);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.locator('#bs-table th[data-bs-column="currReading"]').click();
  expect(errors).toEqual([]);
  const columns = page.locator('#bs-column-options input[type="checkbox"]');
  for (const checkbox of await columns.all()) {
    await checkbox.uncheck();
    const widths = await page.locator('#bs-table tr').evaluateAll(trs => trs.map(tr => [...tr.children].reduce((sum, cell) => sum + cell.colSpan, 0)));
    expect(widths.every(n => n === widths[0])).toBe(true);
  }
  await expect(page.locator('#bs-table th')).toHaveCount(2);
  await expect(rowFor(page, '103')).toContainText('No bill generated');
  await page.check('#bs-col-balance');
  await expect(footer(page).locator('[data-bs-column="balance"]')).toHaveText('₱6,360.00');
});

test('an all-vacant month can show the full inventory without inventing charges', async ({ app, page }) => {
  const data = seedRows();
  data.rooms = data.rooms.filter(r => r.user_id === 'user-1').map(r => ({ ...r, status: 'inactive' }));
  data.bills = []; data.payments = [];
  await openReport(app, page, data);
  await expect(page.locator('#billsheet-content')).toContainText('No occupied or billed rooms');
  await page.check('#bs-include-vacant');
  await expect(rows(page)).toHaveCount(2);
  await expect(footer(page).locator('[data-bs-column="totalDue"]')).toHaveText('₱0.00');
  await expect(rows(page).locator('.badge')).toHaveText(['Vacant', 'Vacant']);
  await page.uncheck('#bs-include-vacant');
  await expect(page.locator('#bs-table')).toHaveCount(0);
});

test('print uses the selected columns and vacancy rows and hides controls even on mobile', async ({ app, page }, testInfo) => {
  await openReport(app, page);
  await showReadings(page);
  await page.uncheck('#bs-col-wifi');
  await page.check('#bs-include-vacant');
  const before = await page.locator('#bs-table').innerText();
  await page.evaluate(() => {
    window.print = () => {
      window.__printed = { table: document.getElementById('bs-table').innerText,
        mode: document.body.classList.contains('printing-billsheet') };
    };
    printBillSheet();
  });
  const printed = await page.evaluate(() => window.__printed);
  expect(printed).toEqual({ table: before, mode: true });
  await expect(page.locator('#bs-table th[data-bs-column="wifi"]')).toHaveCount(0);
  await expect(page.locator('#bs-table th[data-bs-column="prevReading"]')).toHaveCount(1);
  await expect(page.locator('body')).not.toHaveClass(/printing-billsheet/);
  for (const width of [360, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const targets = await page.locator('.bs-options label, .bs-options summary').evaluateAll(elements =>
      elements.map(el => ({ height: el.getBoundingClientRect().height, width: el.getBoundingClientRect().width })));
    expect(targets.every(target => target.height >= 44 && target.width >= 44)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('bill-sheet-' + width + '.png'), fullPage: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.body.classList.add('printing-billsheet'));
  await expect(page.locator('.bs-options')).toBeHidden();
  await expect(page.locator('#bs-table thead')).toBeVisible();
  expect(await page.locator('#bs-table thead').evaluate(el => getComputedStyle(el).position)).toBe('static');
  expect(await rowFor(page, '103').evaluate(el => getComputedStyle(el).display)).toBe('table-row');
});

test('room details include vacant inventory with configured rent and dated historical readings, never future data', async ({ app, page }) => {
  const data = reportRows();
  data.rooms.find(r => r.id === 'old-103').moveOut = '2026-05-31';
  data.rooms.find(r => r.id === 'inactive-billed').rent = 4000;
  data.bills.find(b => b.id === 'bill-3').rent = 0;
  data.bills.push(
    { ...data.bills[0], id: 'history-103', roomId: 'older-103', period: '2026-04', currReading: 765.125 },
    { ...data.bills[0], id: 'future-103', roomId: 'old-103', period: '2026-07', currReading: 999 },
  );
  await openReport(app, page, data);
  const before = await app.db(), writes = await app.writeLog(), totals = await footer(page).innerText();
  await page.check('#bs-room-details');
  await expect(page.locator('#bs-include-vacant')).toBeChecked();
  await expect(rowFor(page, '103').locator('[data-bs-column="roomRent"]')).toHaveText('₱8,000.00');
  await expect(rowFor(page, '103').locator('[data-bs-column="lastReading"]')).toHaveText('765.125 (April 2026)');
  await expect(rowFor(page, '106').locator('[data-bs-column="rent"]')).toHaveText('₱0.00');
  await expect(rowFor(page, '106').locator('[data-bs-column="roomRent"]')).toHaveText('₱4,000.00');
  await expect(rowFor(page, '105').locator('[data-bs-column="lastReading"]')).toHaveText('—');
  await expect(footer(page).locator('[data-bs-column="roomRent"]')).toHaveText('—');
  await page.uncheck('#bs-room-details');
  expect(await footer(page).innerText()).toBe(totals);
  expect(withoutPreferences(await app.db())).toEqual(withoutPreferences(before)); expect(nonPreferenceWrites(await app.writeLog())).toEqual(nonPreferenceWrites(writes));
});

test('desktop bill sheet uses available width and fits every original column with readings', async ({ app, page }, testInfo) => {
  await openReport(app, page);
  await showReadings(page);
  await page.check('#bs-room-details');
  for (const width of [1366, 1600]) {
    await page.setViewportSize({ width, height: 1000 });
    const geometry = await page.locator('#bs-table').evaluate(table => ({
      mainWidth: document.querySelector('main').getBoundingClientRect().width,
      scrollWidth: table.parentElement.scrollWidth, clientWidth: table.parentElement.clientWidth,
    }));
    expect(geometry.mainWidth).toBeGreaterThan(width - 40);
    expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth + 1);
    await page.screenshot({ path: testInfo.outputPath('wide-' + width + '.png'), fullPage: true });
  }
  await page.evaluate(() => showTab('dashboard'));
  expect(await page.locator('main').evaluate(el => el.getBoundingClientRect().width)).toBeLessThanOrEqual(1200);
});


async function editNote(page, room, text) {
  await rowFor(page, room).locator('.bs-note-edit').click();
  await page.locator('#bs-note-text').fill(text);
  await page.locator('#bs-note-save').click();
}

test('monthly notes save for vacant rooms without creating bills; reload, print, clear and account isolation', async ({ app, page }, testInfo) => {
  await openReport(app, page);
  await page.check('#bs-room-details');
  const before = await app.db();
  const totals = await footer(page).innerText();
  const text = 'Meter replaced\n<img src=x onerror="window.noteInjected=true">';
  await editNote(page, '103', text);
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  await expect(rowFor(page, '103').locator('.bs-note-text')).toHaveText(text);
  await expect(rowFor(page, '103').locator('img')).toHaveCount(0);
  expect(await page.evaluate(() => window.noteInjected)).toBeUndefined();
  const after = await app.db();
  for (const key of ['rooms', 'bills', 'payments']) expect(after[key]).toEqual(before[key]);
  const { billSheetNotes, ...settings } = after.settings;
  expect(settings).toEqual(before.settings);
  expect(billSheetNotes).toEqual([{ roomNumber: '103', period: '2026-06', text }]);
  const writes = await app.writeLog();
  expect(writes.filter(w=>w.payload.config.billSheetNotes)).toHaveLength(1);
  expect(writes[0].table).toBe('settings'); expect(writes[0].payload.user_id).toBe('user-1');
  expect(await footer(page).innerText()).toBe(totals);
  // Reload from the stubbed server, not the current in-memory settings.
  await page.evaluate(async () => { db.settings = { ...db.settings, billSheetNotes: [] }; await loadDB(); renderBillSheet(); });
  await expect(rowFor(page, '103').locator('.bs-note-text')).toHaveText(text);
  await page.selectOption('#bs-m', '6');
  await expect(rowFor(page, '103').locator('.bs-note-text')).toHaveText('');
  await editNote(page, '103', 'July repair');
  await page.selectOption('#bs-m', '5');
  await expect(rowFor(page, '103').locator('.bs-note-text')).toHaveText(text);
  for (const width of [360, 390, 768, 1366, 1600]) {
    await page.setViewportSize({width,height:1000});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path:testInfo.outputPath('notes-details-'+width+'.png'),fullPage:true});
  }
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.body.classList.add('printing-billsheet'));
  await page.screenshot({path:testInfo.outputPath('notes-print.png'),fullPage:true});
  await expect(rowFor(page, '103').locator('.bs-note-edit')).toBeHidden();
  await expect(page.locator('#toast')).toBeHidden();
  await expect(rowFor(page, '103').locator('.bs-note-text')).toBeVisible();
  await expect(rowFor(page, '103').locator('[data-bs-column="roomRent"]')).toHaveText('₱8,000.00');
  await page.evaluate(() => document.body.classList.remove('printing-billsheet'));
  await page.emulateMedia({ media: 'screen' });
  await editNote(page, '103', '');
  expect((await app.db()).settings.billSheetNotes).toEqual([{roomNumber:'103',period:'2026-07',text:'July repair'}]);
  await page.evaluate(async () => { _session = {user:{id:'user-2'}}; await loadDB(); renderBillSheet(); });
  expect(await page.evaluate(() => getBillSheetNote('103', '2026-07'))).toBe('');
  await expect(page.locator('#bs-table')).not.toContainText('July repair');
});

for (const kind of ['network', 'reject']) {
  test('note '+kind+' failure keeps editable text and accurately queues the change', async ({ app, page }) => {
    await openReport(app, page);
    await page.check('#bs-include-vacant');
    await app.failTables(['settings'], kind);
    await editNote(page, '103', 'Awaiting repair');
    await expect(page.locator('#overlay')).toHaveClass(/open/);
    await expect(page.locator('#bs-note-save')).toBeEnabled();
    await expect(page.locator('#bs-note-status')).toContainText(kind === 'network' ? 'waiting to sync' : 'server rejected');
    await expect(page.locator('#bs-note-text')).toHaveValue('Awaiting repair');
    const queue = await app.outbox();
    expect(queue).toHaveLength(1);
    expect(queue[0].table).toBe('settings'); expect(queue[0].payload.user_id).toBe('user-1');
    expect(Boolean(queue[0].hardError)).toBe(kind === 'reject');
    await app.clearFailures();
    await page.evaluate(async () => { await flushOutbox(); await loadDB(); renderBillSheet(); });
    expect(await app.outbox()).toHaveLength(0);
    await expect(rowFor(page, '103').locator('.bs-note-text')).toHaveText('Awaiting repair');
  });
}

test('canceling a note editor never writes or changes existing room notes', async ({ app, page }, testInfo) => {
  await openReport(app, page);
  const before = await app.db(), writes = await app.writeLog();
  await rowFor(page, '101').locator('.bs-note-edit').click();
  await page.locator('#bs-note-text').fill('Not saved');
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:testInfo.outputPath('note-editor-390.png')});
  await expect(page.locator('#bs-note-text')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('#bs-note-save')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#bs-note-text')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(rowFor(page,'101').locator('.bs-note-edit')).toBeFocused();
  expect(withoutPreferences(await app.db())).toEqual(withoutPreferences(before)); expect(nonPreferenceWrites(await app.writeLog())).toEqual(nonPreferenceWrites(writes));
});


test('a note editor opened by one account cannot save after the session changes', async ({ app, page }) => {
  await openReport(app, page);
  await rowFor(page,'101').locator('.bs-note-edit').click();
  await page.locator('#bs-note-text').fill('Private account-one note');
  const writes = await app.writeLog();
  await page.evaluate(async () => { _session = {user:{id:'user-2'}}; await loadDB(); });
  await page.locator('#bs-note-save').click();
  expect(nonPreferenceWrites(await app.writeLog())).toEqual(nonPreferenceWrites(writes));
  expect((await app.db()).settings.billSheetNotes).toBeUndefined();
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
});


test('retrying a newer note drains older queued settings first and never restores stale text', async ({ app, page }) => {
  await openReport(app, page);
  await page.check('#bs-include-vacant');
  await app.failTables(['settings'], 'network');
  await editNote(page, '103', 'OLD offline note');
  await page.locator('#bs-note-text').fill('NEW retry note');
  await page.locator('#bs-note-save').click();
  await expect(page.locator('#bs-note-status')).toContainText('This edit is not saved yet');
  await expect(page.locator('#bs-note-text')).toHaveValue('NEW retry note');
  expect((await app.outbox())[0].payload.config.billSheetNotes[0].text).toBe('OLD offline note');
  await app.clearFailures();
  await page.locator('#bs-note-save').click();
  await expect(page.locator('#overlay')).not.toHaveClass(/open/);
  expect(await app.outbox()).toHaveLength(0);
  await page.evaluate(async () => { await loadDB(); renderBillSheet(); });
  await expect(rowFor(page, '103').locator('.bs-note-text')).toHaveText('NEW retry note');
});


test('offline storage failure never claims that a note was saved', async ({ app, page }) => {
  await openReport(app, page);
  await app.failTables(['settings'], 'network');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'apt_outbox') throw new DOMException('Storage full', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await editNote(page, '101', 'Keep this unsaved draft');
  await expect(page.locator('#overlay')).toHaveClass(/open/);
  await expect(page.locator('#bs-note-status')).toContainText('Not saved to cloud or offline storage');
  await expect(page.locator('#bs-note-text')).toHaveValue('Keep this unsaved draft');
  await expect(page.locator('#bs-note-save')).toBeEnabled();
  expect(await app.outbox()).toHaveLength(0);
  await expect(page.locator('#toast')).toContainText('Note not saved');
});


test('dragging columns preserves every row/total association, notes and hidden-column order without writes', async ({ app, page }) => {
  await openReport(app,page); await showReadings(page); await page.check('#bs-room-details');
  const before=await app.db(), writes=await app.writeLog();
  const money=await rowFor(page,'101').locator('[data-bs-column="totalDue"]').innerText();
  await page.locator('#bs-table th[data-bs-column="totalDue"]').dragTo(page.locator('#bs-table th[data-bs-column="room"]'));
  await expect(page.locator('#bs-table th').first()).toHaveAttribute('data-bs-column','totalDue');
  await expect(rowFor(page,'101').locator('[data-bs-column="totalDue"]')).toHaveText(money);
  await expect(footer(page).locator('[data-bs-column="totalDue"]')).toHaveText('₱12,660.00');
  const order=await page.locator('#bs-table th').evaluateAll(es=>es.map(e=>e.dataset.bsColumn));
  for(const tr of await page.locator('#bs-table tbody tr, #bs-table tfoot tr').all()) {
    expect(await tr.locator('td').evaluateAll(es=>es.map(e=>e.dataset.bsColumn))).toEqual(order);
  }
  await page.uncheck('#bs-col-totalDue'); await page.check('#bs-col-totalDue');
  await expect(page.locator('#bs-table th').first()).toHaveAttribute('data-bs-column','totalDue');
  await page.selectOption('#bs-m','6'); await page.selectOption('#bs-m','5');
  await page.evaluate(()=>{showTab('dashboard');showTab('billsheet');});
  await expect(page.locator('#bs-table th').first()).toHaveAttribute('data-bs-column','totalDue');
  await page.locator('#bs-table th[data-bs-column="tenant"]').focus();
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(page.locator('#bs-table th[data-bs-column="tenant"]')).toBeFocused();
  await page.locator('#bs-column-options').scrollIntoViewIfNeeded();
  await page.locator('[data-bs-layout="tenant"]').scrollIntoViewIfNeeded();
  await page.locator('.bs-grip[data-bs-move="room"]').dragTo(page.locator('.bs-grip[data-bs-move="tenant"]'));
  const finalKeys=await page.locator('#bs-table th').evaluateAll(es=>es.map(e=>e.dataset.bsColumn));
  expect(finalKeys.indexOf('room')).toBeLessThan(finalKeys.indexOf('tenant'));
  await expect(rowFor(page,'101').locator('[data-bs-column="rent"]')).toHaveText('₱5,000.00');
  await page.waitForTimeout(300); // Let the deliberate post-drag click guard expire.
  await page.locator('#bs-table th[data-bs-column="totalDue"]').click();
  await expect(page.locator('#bs-table th[data-bs-column="totalDue"]')).toHaveAttribute('data-dir','asc');
  expect(withoutPreferences(await app.db())).toEqual(withoutPreferences(before)); expect(nonPreferenceWrites(await app.writeLog())).toEqual(nonPreferenceWrites(writes));
});

test('width controls, Auto-fit and Reset preserve field choices and print keeps key order', async ({ app,page },testInfo)=>{
  await openReport(app,page); await showReadings(page); await page.check('#bs-room-details');
  const before=await app.db(), writes=await app.writeLog();
  const natural=await page.locator('#bs-table').evaluate(el=>el.getBoundingClientRect().width);
  await page.locator('#bs-width-tenant').fill('220'); await page.locator('#bs-width-tenant').press('Tab');
  expect(await page.locator('#bs-table th[data-bs-column="tenant"]').evaluate(el=>el.getBoundingClientRect().width)).toBeCloseTo(220,0);
  await page.locator('#bs-width-totalDue').fill('64'); await page.locator('#bs-width-totalDue').press('Tab');
  expect(await page.locator('#bs-table tbody td[data-bs-column="totalDue"]').evaluateAll(es=>es.every(e=>e.scrollWidth<=e.clientWidth+1))).toBe(true);
  await page.getByRole('button',{name:'Move Notes left',exact:true}).click();
  const order=await page.locator('#bs-table th').evaluateAll(es=>es.map(e=>e.dataset.bsColumn));
  await page.emulateMedia({media:'print'}); await page.evaluate(()=>document.body.classList.add('printing-billsheet'));
  expect(await page.locator('#bs-table th').evaluateAll(es=>es.map(e=>e.dataset.bsColumn))).toEqual(order);
  await expect(page.locator('.bs-layout-tools')).toBeHidden();
  await page.screenshot({path:testInfo.outputPath('layout-print.png'),fullPage:true});
  await page.emulateMedia({media:'screen'}); await page.evaluate(()=>document.body.classList.remove('printing-billsheet'));
  await page.getByRole('button',{name:'Auto-fit columns',exact:true}).click();
  expect(await page.locator('#bs-table').evaluate(el=>el.getBoundingClientRect().width)).toBeCloseTo(natural,0);
  await page.getByRole('button',{name:'Reset layout',exact:true}).click();
  await expect(page.locator('#bs-table th').first()).toHaveAttribute('data-bs-column','room');
  expect(withoutPreferences(await app.db())).toEqual(withoutPreferences(before)); expect(nonPreferenceWrites(await app.writeLog())).toEqual(nonPreferenceWrites(writes));
  for(const width of [360,390,768,1366,1600]) {
    await page.setViewportSize({width,height:1000});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:testInfo.outputPath('layout-'+width+'.png'),fullPage:true});
  }
});


test('a smaller column selection packs to its content instead of stretching empty space', async ({app,page})=>{
  await openReport(app,page);
  await page.setViewportSize({width:1600,height:1000});
  await page.locator('.bs-options summary').click();
  for(const key of ['electricity','water','wifi','prevBalance','paidAmount','balance','status','notes']) await page.uncheck('#bs-col-'+key);
  const sizes=await page.locator('#bs-table').evaluate(table=>({table:table.getBoundingClientRect().width,available:table.parentElement.clientWidth}));
  expect(sizes.table).toBeLessThan(sizes.available*0.8);
  await expect(rowFor(page,'101').locator('[data-bs-column="totalDue"]')).toHaveText('₱6,300.00');
});


test('widths chosen on mobile remeasure readable desktop columns on widening', async ({app,page})=>{
  await openReport(app,page); await showReadings(page); await page.check('#bs-room-details');
  const before=await app.db(),writes=await app.writeLog();
  await page.setViewportSize({width:390,height:1000});
  await page.locator('#bs-width-tenant').fill('220'); await page.locator('#bs-width-tenant').press('Tab');
  await page.locator('#bs-width-totalDue').fill('64'); await page.locator('#bs-width-totalDue').press('Tab');
  await page.setViewportSize({width:1366,height:1000});
  await expect.poll(()=>page.locator('#bs-table th[data-bs-column="tenant"]').evaluate(el=>el.getBoundingClientRect().width)).toBeCloseTo(220,0);
  const amounts=page.locator('#bs-table tbody td[data-bs-column="rent"], #bs-table tbody td[data-bs-column="totalDue"], #bs-table tbody td[data-bs-column="paidAmount"], #bs-table tfoot td[data-bs-column="totalDue"]');
  expect(await amounts.evaluateAll(es=>es.every(el=>el.scrollWidth<=el.clientWidth+1))).toBe(true);
  await expect(rowFor(page,'101').locator('[data-bs-column="totalDue"]')).toHaveText('₱6,300.00');
  await page.setViewportSize({width:390,height:1000});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.setViewportSize({width:1366,height:1000});
  await expect.poll(()=>amounts.evaluateAll(es=>es.every(el=>el.scrollWidth<=el.clientWidth+1))).toBe(true);
  expect(withoutPreferences(await app.db())).toEqual(withoutPreferences(before)); expect(nonPreferenceWrites(await app.writeLog())).toEqual(nonPreferenceWrites(writes));
});


test('column panel reflows its controls at mobile enlarged text',async({app,page},testInfo)=>{
  await openReport(app,page);await page.setViewportSize({width:360,height:1000});
  await page.locator('.bs-options summary').click();
  await page.evaluate(()=>document.documentElement.style.fontSize='200%');
  const panel=page.locator('#bs-column-options');
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  const bounds=await panel.boundingBox();expect(bounds.x+bounds.width).toBeLessThanOrEqual(360);
  for(const button of await page.locator('[data-bs-layout="room"] button').all()) {
    const box=await button.boundingBox();expect(box.x+box.width).toBeLessThanOrEqual(bounds.x+bounds.width);
    expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await page.screenshot({path:testInfo.outputPath('layout-zoom200.png'),fullPage:true});
});

test('optional due date and security deposit preserve saved bills, tenancy identity and missing values', async ({app,page}) => {
  const data=reportRows();
  data.rooms[0].deposit=7000; data.rooms[0].advance=9000;
  data.rooms[1].deposit=0;
  data.rooms.find(r=>r.id==='old-103').deposit=8000;
  data.rooms.find(r=>r.id==='unbilled').deposit=2300;
  data.rooms.push({id:'new-102',user_id:'user-1',number:'102',tenant:'New tenant',status:'active',deposit:9900});
  data.bills.push({...data.bills[0],id:'december-bill',period:'2026-12'});
  await openReport(app,page,data);
  const before=await app.db(),writes=await app.writeLog();
  const total=await footer(page).locator('[data-bs-column="totalDue"]').innerText();
  await expect(page.locator('#bs-table th[data-bs-column="dueDate"]')).toHaveCount(0);
  await expect(page.locator('#bs-table th[data-bs-column="deposit"]')).toHaveCount(0);
  await page.locator('.bs-options summary').click();
  await page.check('#bs-col-dueDate'); await page.check('#bs-col-deposit');
  await page.check('#bs-include-vacant');
  const dueCell=row=>row.locator('[data-bs-column="dueDate"]');
  const depCell=row=>row.locator('[data-bs-column="deposit"]');
  await expect(dueCell(rowFor(page,'101'))).toHaveText('Jul 5, 2026');
  await expect(depCell(rowFor(page,'101'))).toHaveText('₱7,000.00');
  const old102=rows(page).filter({hasText:'Ben Santos'}),new102=rows(page).filter({hasText:'New tenant'});
  await expect(depCell(old102)).toHaveText('₱0.00');
  await expect(depCell(new102)).toHaveText('₱9,900.00');
  await expect(dueCell(new102)).toHaveText('—');
  await expect(depCell(rowFor(page,'106'))).toHaveText('—');
  await expect(depCell(rowFor(page,'103'))).toHaveText('—');
  await expect(depCell(rowFor(page,'105'))).toHaveText('₱2,300.00');
  await expect(dueCell(rowFor(page,'105'))).toHaveText('—');
  await expect(footer(page).locator('[data-bs-column="deposit"]')).toHaveText('—');
  await expect(footer(page).locator('[data-bs-column="dueDate"]')).toHaveText('—');
  await expect(footer(page).locator('[data-bs-column="totalDue"]')).toHaveText(total);
  for(const missing of [null,'','not a number']) {
    await page.evaluate(value=>{db.rooms.find(r=>r.id==='inactive-billed').deposit=value;renderBillSheet();},missing);
    await expect(depCell(rowFor(page,'106'))).toHaveText('—');
  }
  await page.evaluate(()=>{delete db.rooms.find(r=>r.id==='inactive-billed').deposit;renderBillSheet();});
  await page.selectOption('#bs-m','11');
  await expect(dueCell(rowFor(page,'101'))).toHaveText('Jan 5, 2027');
  await page.selectOption('#bs-m','5');
  await page.evaluate(()=>{showTab('dashboard');showTab('billsheet');});
  await expect(page.locator('#bs-col-deposit')).toBeChecked();
  expect(withoutPreferences(await app.db())).toEqual(withoutPreferences(before));expect(nonPreferenceWrites(await app.writeLog())).toEqual(nonPreferenceWrites(writes));
});

test('room reference selections remain independent across master toggles and navigation',async({app,page})=>{
  await openReport(app,page); await page.locator('.bs-options summary').click();
  const before=await app.db(),writes=await app.writeLog();
  await expect(page.locator('#bs-col-roomRent')).toBeChecked();
  await expect(page.locator('#bs-col-lastReading')).toBeChecked();
  await page.uncheck('#bs-col-roomRent'); // Choices can be edited with the master off.
  await page.check('#bs-room-details');
  await expect(page.locator('#bs-table th[data-bs-column="roomRent"]')).toHaveCount(0);
  await expect(page.locator('#bs-table th[data-bs-column="lastReading"]')).toHaveCount(1);
  await page.uncheck('#bs-room-details');await page.check('#bs-room-details');
  await expect(page.locator('#bs-table th[data-bs-column="roomRent"]')).toHaveCount(0);
  await expect(page.locator('#bs-table th[data-bs-column="lastReading"]')).toHaveCount(1);
  await page.check('#bs-col-roomRent');await page.uncheck('#bs-col-lastReading');
  await page.uncheck('#bs-room-details');
  await expect(page.locator('#bs-table th[data-bs-column="roomRent"]')).toHaveCount(0);
  await page.check('#bs-room-details');
  await expect(page.locator('#bs-table th[data-bs-column="roomRent"]')).toHaveCount(1);
  await expect(page.locator('#bs-table th[data-bs-column="lastReading"]')).toHaveCount(0);
  await page.selectOption('#bs-m','6');await page.selectOption('#bs-m','5');
  await page.evaluate(()=>{showTab('dashboard');showTab('billsheet');});
  await expect(page.locator('#bs-col-roomRent')).toBeChecked();
  await expect(page.locator('#bs-col-lastReading')).not.toBeChecked();
  expect(withoutPreferences(await app.db())).toEqual(withoutPreferences(before));expect(nonPreferenceWrites(await app.writeLog())).toEqual(nonPreferenceWrites(writes));
});

test('new optional fields reorder, resize and print with aligned values and responsive controls',async({app,page},testInfo)=>{
  const data=reportRows();data.rooms[0].deposit=12345;
  await openReport(app,page,data);await page.locator('.bs-options summary').click();
  await page.check('#bs-col-dueDate');await page.check('#bs-col-deposit');await page.check('#bs-room-details');
  await page.locator('#bs-col-deposit').focus();await page.keyboard.press('Space');
  await expect(page.locator('#bs-col-deposit')).toBeFocused();
  await expect(page.locator('#bs-table th[data-bs-column="deposit"]')).toHaveCount(0);
  await page.keyboard.press('Space');
  const contrast=await page.locator('.bs-options details > p').evaluate(el=>{
    const rgb=color=>color.match(/[\d.]+/g).slice(0,3).map(Number);
    const luminance=color=>rgb(color).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
    let parent=el,background;
    while(parent){background=getComputedStyle(parent).backgroundColor;if(background!=='rgba(0, 0, 0, 0)')break;parent=parent.parentElement;}
    const a=luminance(getComputedStyle(el).color),b=luminance(background||'rgb(255,255,255)');
    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  });
  expect(contrast).toBeGreaterThanOrEqual(4.5);
  const before=await app.db(),writes=await app.writeLog();
  await page.locator('#bs-table th[data-bs-column="deposit"]').dragTo(page.locator('#bs-table th[data-bs-column="room"]'));
  await expect(page.locator('#bs-table th').first()).toHaveAttribute('data-bs-column','deposit');
  await page.locator('#bs-table th[data-bs-column="dueDate"]').focus();await page.keyboard.press('Alt+ArrowLeft');
  await page.locator('#bs-width-deposit').fill('180');await page.locator('#bs-width-deposit').press('Tab');
  await page.locator('#bs-width-dueDate').fill('64');await page.locator('#bs-width-dueDate').press('Tab');
  expect(await page.locator('#bs-table td[data-bs-column="dueDate"]').evaluateAll(es=>es.every(e=>e.scrollWidth<=e.clientWidth+1))).toBe(true);
  const order=await page.locator('#bs-table th').evaluateAll(es=>es.map(e=>e.dataset.bsColumn));
  for(const tr of await page.locator('#bs-table tbody tr,#bs-table tfoot tr').all()) expect(await tr.locator('td').evaluateAll(es=>es.map(e=>e.dataset.bsColumn))).toEqual(order);
  await page.uncheck('#bs-col-deposit');await page.check('#bs-col-deposit');
  await expect(page.locator('#bs-table th').first()).toHaveAttribute('data-bs-column','deposit');
  await page.selectOption('#bs-m','6');await page.selectOption('#bs-m','5');
  await expect(page.locator('#bs-width-deposit')).toHaveValue('180');
  await expect(rowFor(page,'101').locator('[data-bs-column="deposit"]')).toHaveText('₱12,345.00');
  for(const width of [320,360,390,768,1366,1600]) {
    await page.setViewportSize({width,height:1000});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await expect(rowFor(page,'101').locator('[data-bs-column="deposit"]')).toHaveAttribute('data-label','Security deposit (reference)');
    await expect(rowFor(page,'101').locator('[data-bs-column="dueDate"]')).toHaveAttribute('data-label','Due date');
    await page.screenshot({path:testInfo.outputPath('optional-'+width+'.png'),fullPage:true});
  }
  await page.emulateMedia({media:'print'});await page.evaluate(()=>document.body.classList.add('printing-billsheet'));
  expect(await page.locator('#bs-table th').evaluateAll(es=>es.map(e=>e.dataset.bsColumn))).toEqual(order);
  await expect(rowFor(page,'101').locator('[data-bs-column="deposit"]')).toHaveText('₱12,345.00');
  await expect(page.locator('.bs-options')).toBeHidden();
  await page.screenshot({path:testInfo.outputPath('optional-print.png'),fullPage:true});
  await page.emulateMedia({media:'screen'});await page.evaluate(()=>document.body.classList.remove('printing-billsheet'));
  await page.setViewportSize({width:360,height:1000});
  await page.evaluate(()=>document.documentElement.style.fontSize='200%');
  expect(await page.locator('#bs-column-options').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.locator('[data-bs-layout="deposit"]').scrollIntoViewIfNeeded();
  const target=await page.locator('[data-bs-layout="deposit"] label').first().boundingBox();
  expect(target.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({path:testInfo.outputPath('optional-zoom200.png'),fullPage:true});
  await page.evaluate(()=>document.documentElement.style.fontSize='');
  await page.getByRole('button',{name:'Auto-fit columns',exact:true}).click();
  await expect(page.locator('#bs-width-deposit')).toHaveValue('');
  await page.getByRole('button',{name:'Reset layout',exact:true}).click();
  await expect(page.locator('#bs-table th').first()).toHaveAttribute('data-bs-column','room');
  await expect(page.locator('#bs-col-deposit')).toBeChecked();
  expect(withoutPreferences(await app.db())).toEqual(withoutPreferences(before));expect(nonPreferenceWrites(await app.writeLog())).toEqual(nonPreferenceWrites(writes));
});


test.describe('cloud display preferences',()=>{
  test.use({serviceWorkers:'block'});
  const synced=page=>expect(page.locator('#bs-preferences-status')).toHaveText('Settings synced across your devices.');
  const server=page=>page.evaluate(()=>structuredClone(window.__TEST__.rows.settings));
  async function holdNextSettings(page) {
    await page.evaluate(()=>{
      window.settingsGates=[];window.holdSettings=true;
      if(window.gatedSettings)return;window.gatedSettings=true;
      const from=_sb.from.bind(_sb);
      _sb.from=table=>{const query=from(table),then=query.then.bind(query);query.then=(ok,fail)=>{
        if(table==='settings'&&query._op==='upsert'&&window.holdSettings){window.holdSettings=false;return new Promise(resolve=>settingsGates.push(resolve)).then(()=>then(ok,fail));}
        return then(ok,fail);
      };return query;};
    });
  }
  const release=page=>page.evaluate(()=>settingsGates.shift()());
  async function cloudReload(page) {
    const remote=await server(page);
    await page.addInitScript(settings=>{window.__TEST__=window.__TEST__||{};window.__TEST__.rows=window.__TEST__.rows||{};window.__TEST__.rows.settings=settings;},remote);
    // Put the latest server snapshot in the same seed initializer used by the fixture.
    await page.evaluate(async()=>{await loadDB();renderBillSheet();});
  }

  test('another fresh browser loads synced layout; stale local cache never overwrites cloud; notes/rates stay intact',async({app,page,browser})=>{
    const data=reportRows();data.settings.config.billSheetNotes=[{roomNumber:'101',period:'2026-06',text:'Keep note'}];
    await openReport(app,page,data);await page.locator('.bs-options summary').click();
    const before=await app.db();
    await page.check('#bs-col-dueDate');await page.check('#bs-col-deposit');await page.check('#bs-room-details');await page.uncheck('#bs-col-roomRent');
    await page.getByRole('button',{name:'Move Tenant left',exact:true}).click();
    await page.locator('#bs-width-deposit').fill('180');await page.locator('#bs-width-deposit').press('Tab');await synced(page);
    const remote=await server(page),prefs=remote.config.billSheetPreferences;
    expect(Object.keys(prefs).sort()).toEqual(['includeVacant','order','selected','showDetails','version','widths']);
    expect(withoutPreferences(await app.db())).toEqual(withoutPreferences(before));
    expect((await app.writeLog()).every(w=>w.table==='settings'&&w.payload.user_id==='user-1')).toBe(true);
    const context=await browser.newContext({serviceWorkers:'block'}),other=await context.newPage();
    const fs=require('fs'),path=require('path');
    await other.route('**/index.html',async route=>{const res=await route.fetch();await route.fulfill({body:(await res.text()).replace(/(<script[^>]*cdn\.jsdelivr\.net[^>]*>)/i,t=>t.replace(/\s+integrity="[^"]*"/i,'').replace(/\s+crossorigin="[^"]*"/i,'')),contentType:'text/html'});});
    await other.route('**/cdn.jsdelivr.net/**',route=>route.fulfill({body:fs.readFileSync(path.join(__dirname,'support/supabase-stub.js'),'utf8'),contentType:'application/javascript'}));
    await other.route('**/*.supabase.co/**',route=>route.abort());
    await other.addInitScript(({data,remote})=>{window.__TEST__={rows:{...data,settings:remote},session:{user:{id:'user-1'}},userId:'user-1'};localStorage.setItem('apt_bill_sheet_preferences:user-1',JSON.stringify({version:1,selected:{deposit:false}}));},{data,remote});
    await other.goto('http://127.0.0.1:4173/index.html');await expect(other.locator('#app-root')).toBeVisible();
    await other.evaluate(()=>showTab('billsheet'));await other.selectOption('#bs-y','2026');await other.selectOption('#bs-m','5');
    await expect(other.locator('#bs-col-deposit')).toBeChecked();await expect(other.locator('#bs-col-roomRent')).not.toBeChecked();
    await expect(other.locator('#bs-width-deposit')).toHaveValue('180');await expect(other.locator('[data-bs-layout]').first()).toHaveAttribute('data-bs-layout','tenant');
    await expect(rowFor(other,'101').locator('.bs-note-text')).toHaveText('Keep note');
    expect(await other.evaluate(()=>window.__TEST__.writeLog)).toEqual([]);
    await other.reload();await expect(other.locator('#app-root')).toBeVisible();await other.evaluate(()=>showTab('billsheet'));
    await expect(other.locator('#bs-col-deposit')).toBeChecked();await context.close();
    await page.getByRole('button',{name:'Auto-fit columns',exact:true}).click();await synced(page);
    expect((await server(page)).config.billSheetPreferences.widths).toEqual({});
    await page.getByRole('button',{name:'Reset layout',exact:true}).click();await synced(page);
    expect((await server(page)).config.billSheetPreferences.order[0]).toBe('room');
  });

  test('rapid edits coalesce after an acknowledged write; preference then note and note then preference preserve both',async({app,page})=>{
    await openReport(app,page);await page.locator('.bs-options summary').click();await holdNextSettings(page);
    await page.check('#bs-col-deposit');await expect.poll(()=>page.evaluate(()=>settingsGates.length)).toBe(1);
    await page.check('#bs-col-dueDate');await page.uncheck('#bs-col-deposit');await page.check('#bs-col-deposit');
    await rowFor(page,'101').getByRole('button',{name:'Add note'}).click();await page.locator('#bs-note-text').fill('First note');await page.locator('#bs-note-save').click();
    await release(page);await synced(page);await expect(page.locator('#overlay')).not.toHaveClass(/open/);
    let remote=await server(page);expect(remote.config.billSheetPreferences.selected.deposit).toBe(true);expect(remote.config.billSheetPreferences.selected.dueDate).toBe(true);expect(remote.config.billSheetNotes[0].text).toBe('First note');
    await holdNextSettings(page);await rowFor(page,'101').getByRole('button',{name:'Edit note'}).click();await page.locator('#bs-note-text').fill('Second note');await page.locator('#bs-note-save').click();await expect.poll(()=>page.evaluate(()=>settingsGates.length)).toBe(1);
    await page.evaluate(()=>{document.getElementById('bs-col-deposit').checked=false;changeBillSheetPreferences();db.settings={...db.settings,electricity:19};});
    await release(page);await synced(page);await expect(page.locator('#overlay')).not.toHaveClass(/open/);
    await cloudReload(page);remote=await server(page);expect(remote.config.billSheetPreferences.selected.deposit).toBe(false);expect(remote.config.billSheetNotes[0].text).toBe('Second note');expect(remote.config.electricity).toBe(19);
    const rows=await app.db();expect(rows.bills[0].totalDue).toBe(6300);
  });

  test('canceling a queued note never saves a replacement editor draft',async({app,page})=>{
    await openReport(app,page);await page.locator('.bs-options summary').click();await holdNextSettings(page);
    await page.check('#bs-col-deposit');await expect.poll(()=>page.evaluate(()=>settingsGates.length)).toBe(1);
    await rowFor(page,'101').getByRole('button',{name:'Add note'}).click();
    await page.locator('#bs-note-text').fill('Submitted original');await page.locator('#bs-note-save').click();
    await expect(page.locator('#bs-note-save')).toBeDisabled();await expect(page.locator('#bs-note-status')).toHaveText('Saving note…');
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    await rowFor(page,'102').getByRole('button',{name:'Add note'}).click();await page.locator('#bs-note-text').fill('Unsubmitted replacement');
    await release(page);await synced(page);await page.evaluate(()=>billSheetSettingsWrites);
    await expect(page.locator('#overlay')).toHaveClass(/open/);await expect(page.locator('#bs-note-text')).toHaveValue('Unsubmitted replacement');
    expect((await server(page)).config.billSheetNotes||[]).toEqual([]);
    await page.locator('#bs-note-save').click();await expect(page.locator('#overlay')).not.toHaveClass(/open/);
    expect((await server(page)).config.billSheetNotes).toEqual([{roomNumber:'102',period:'2026-06',text:'Unsubmitted replacement'}]);
  });

  test('an in-flight note completion leaves a replacement editor untouched',async({app,page})=>{
    await openReport(app,page);await holdNextSettings(page);
    await rowFor(page,'101').getByRole('button',{name:'Add note'}).click();await page.locator('#bs-note-text').fill('Original submitted note');await page.locator('#bs-note-save').click();
    await expect.poll(()=>page.evaluate(()=>settingsGates.length)).toBe(1);
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    await rowFor(page,'102').getByRole('button',{name:'Add note'}).click();await page.locator('#bs-note-text').fill('New unsaved draft');
    await release(page);await page.evaluate(()=>billSheetSettingsWrites);
    await expect(page.locator('#overlay')).toHaveClass(/open/);await expect(page.locator('#bs-note-text')).toHaveValue('New unsaved draft');
    await expect(page.locator('#bs-note-save')).toBeEnabled();
    expect((await server(page)).config.billSheetNotes).toEqual([{roomNumber:'101',period:'2026-06',text:'Original submitted note'}]);
  });

  test('offline older snapshot drains before latest draft; normal cloud refresh never resets unsaved choices',async({app,page})=>{
    await openReport(app,page);await page.locator('.bs-options summary').click();await app.failTables('settings','network');
    await page.check('#bs-col-deposit');await expect(page.locator('#bs-preferences-status')).toContainText('waiting to sync');
    await page.check('#bs-col-dueDate');await page.uncheck('#bs-col-deposit');await expect(page.locator('#bs-preferences-status')).toContainText('waiting to sync');
    await page.evaluate(async()=>{db.settings={...db.settings,billSheetPreferences:{version:1,selected:{deposit:true,dueDate:false}}};renderBillSheet();});
    await expect(page.locator('#bs-col-deposit')).not.toBeChecked();await expect(page.locator('#bs-col-dueDate')).toBeChecked();
    await app.clearFailures();await page.evaluate(()=>window.dispatchEvent(new Event('online')));await synced(page);
    const remote=await server(page);expect(remote.config.billSheetPreferences.selected.deposit).toBe(false);expect(remote.config.billSheetPreferences.selected.dueDate).toBe(true);expect(await app.outbox()).toHaveLength(0);
    await page.evaluate(()=>{window.__TEST__.rows.settings.config.billSheetPreferences={version:1,selected:{deposit:true,dueDate:false}};});await cloudReload(page);
    await expect(page.locator('#bs-col-deposit')).toBeChecked();await expect(page.locator('#bs-col-dueDate')).not.toBeChecked();
  });

  test('account switch during delayed save never updates the next account UI or settings',async({app,page})=>{
    await openReport(app,page);await page.locator('.bs-options summary').click();await holdNextSettings(page);
    await page.check('#bs-col-deposit');await expect.poll(()=>page.evaluate(()=>settingsGates.length)).toBe(1);
    await page.evaluate(async()=>{await doLogout();window.__TEST__.userId='user-2';window.__TEST__.rows.settings={user_id:'user-2',config:{name:'Second',electricity:25}};document.getElementById('login-email').value='second@test.dev';document.getElementById('login-pass').value='fixture';await doLogin();showTab('billsheet');});
    await expect(page.locator('#bs-col-deposit')).not.toBeChecked();await expect(page.locator('#bs-preferences-status')).toHaveText('');
    await release(page);await page.evaluate(()=>billSheetSettingsWrites);
    expect((await app.db()).settings).toEqual({name:'Second',electricity:25});await expect(page.locator('#bs-preferences-status')).toHaveText('');
    const writes=await app.writeLog();expect(writes).toHaveLength(1);expect(writes[0].payload.user_id).toBe('user-1');
    await page.check('#bs-col-dueDate');await synced(page);expect((await server(page)).user_id).toBe('user-2');
    expect((await server(page)).config.name).toBe('Second');
  });

  for(const kind of ['reject','network-quota'])test('cloud preference failure status is truthful: '+kind,async({app,page},testInfo)=>{
    await openReport(app,page);await page.locator('.bs-options summary').click();
    if(kind==='network-quota')await page.evaluate(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='apt_outbox')throw new DOMException('Full','QuotaExceededError');return set.call(this,key,value);};});
    await app.failTables('settings',kind==='reject'?'reject':'network');await page.check('#bs-col-deposit');
    await expect(page.locator('#bs-preferences-status')).toContainText(kind==='reject'?'server rejected':'not saved to cloud or offline storage');
    await expect(page.locator('#bs-preferences-retry')).toBeVisible();await page.setViewportSize({width:390,height:1000});
    await expect(rowFor(page,'101').locator('[data-bs-column="deposit"]')).toHaveAttribute('data-label','Security deposit (reference)');
    await page.screenshot({path:testInfo.outputPath('cloud-'+kind+'-390.png'),fullPage:true});
    await app.clearFailures();await page.locator('#bs-preferences-retry').click();await synced(page);await expect(page.locator('#bs-preferences-retry')).toBeHidden();
    expect((await server(page)).config.billSheetPreferences.selected.deposit).toBe(true);
  });

  test('malformed cloud settings sanitize safely; no old browser settings are uploaded',async({app,page})=>{
    const data=reportRows();data.settings.config.billSheetPreferences={version:1,order:['tenant','tenant','unknown'],selected:{room:false,deposit:true,rent:'no'},widths:{tenant:220,deposit:601,balance:'90'}};
    await openReport(app,page,data);await expect(page.locator('#bs-col-deposit')).toBeChecked();await expect(page.locator('#bs-col-rent')).toBeChecked();
    await expect(page.locator('[data-bs-layout]').first()).toHaveAttribute('data-bs-layout','tenant');await expect(page.locator('#bs-width-tenant')).toHaveValue('220');await expect(page.locator('#bs-width-deposit')).toHaveValue('');
    expect(await app.writeLog()).toEqual([]);
    await page.evaluate(()=>{db.settings.billSheetPreferences={version:2};renderBillSheet();});await expect(page.locator('#bs-col-deposit')).not.toBeChecked();await expect(page.locator('#bs-preferences-status')).toContainText('Using defaults');
    await expect(page.locator('#bs-table th[data-bs-column="room"]')).toHaveCount(1);
  });
});
