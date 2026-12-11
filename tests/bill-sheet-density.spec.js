// Compact bill sheet density: desktop default, sticky header/totals, zebra rows, truncated
// notes with click-to-expand. Mobile cards and every total must stay exactly as before.
const { test, expect, seedRows } = require('./support/fixtures');

const LONG_NOTE = 'Tenant reported a leaking faucet in the bathroom; caretaker to check on Saturday and buy a replacement washer if needed.';

function twentyOneRooms() {
  const data = seedRows();
  data.rooms = data.rooms.filter(r => r.user_id !== 'user-1');
  data.bills = []; data.payments = [];
  for (let i = 1; i <= 21; i++) {
    const n = String(100 + i), kWh = 20 + i, elec = kWh * 17, total = 5000 + elec + 150;
    const paid = i % 3 === 0 ? total : i % 3 === 1 ? 0 : 2000;
    data.rooms.push({ id: 'r' + i, user_id: 'user-1', number: n, tenant: i === 7 ? 'Maria Concepcion de los Santos-Villanueva' : 'Tenant ' + i,
      type: 'regular', persons: 1, rent: 5000, wifi: false, status: 'active', active: true });
    data.bills.push({ id: 'b' + i, user_id: 'user-1', roomId: 'r' + i, period: '2026-06', rent: 5000,
      prevReading: 1000 + i, currReading: 1000 + i + kWh, kWh, electricity: elec, persons: 1, water: 150, wifi: 0,
      prevBalance: 0, carryIn: 0, extras: [], totalDue: total, paidAmount: paid, balance: total - paid,
      status: paid === total ? 'paid' : paid ? 'partial' : 'unpaid', tenantName: data.rooms.at(-1).tenant, roomNumber: n, createdAt: 1750000000000 });
    if (paid) data.payments.push({ id: 'p' + i, user_id: 'user-1', billId: 'b' + i, date: '2026-06-05', amount: paid, mode: 'Cash', notes: '', createdAt: 1750000000000 });
  }
  data.settings.config = { ...data.settings.config, billSheetNotes: [
    { roomNumber: '103', period: '2026-06', text: LONG_NOTE }, { roomNumber: '110', period: '2026-06', text: 'Paid late' }] };
  return data;
}

async function open(app, page, width = 1366, height = 768) {
  await page.setViewportSize({ width, height });
  await app.seed(twentyOneRooms());
  await app.authenticate();
  await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  await page.evaluate(() => showTab('billsheet', document.querySelector('nav button[onclick*="billsheet"]')));
  await page.selectOption('#bs-y', '2026');
  await page.selectOption('#bs-m', '5');
  await page.locator('.bs-options summary').click();
  await page.check('#bs-col-prevReading');
  await page.check('#bs-col-currReading');
  await page.locator('.bs-options summary').click();
}
const body = page => page.locator('#bs-table tbody tr');
const rowHeights = page => body(page).evaluateAll(rows => rows.map(r => r.getBoundingClientRect().height));

test('compact is the desktop default with 21 rooms: 28-32px rows, sticky header and totals, zebra rows', async ({ app, page }, testInfo) => {
  await open(app, page);
  await expect(body(page)).toHaveCount(21);
  await expect(page.locator('#bs-compact')).toBeChecked();
  const heights = await rowHeights(page);
  const singleLine = heights.filter((h, i) => i !== 6);   // row 7 has a two-line long tenant name
  for (const h of singleLine) { expect(h).toBeGreaterThanOrEqual(28); expect(h).toBeLessThanOrEqual(32); }
  const fontSize = await page.locator('#bs-table tbody td').first().evaluate(td => parseFloat(getComputedStyle(td).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(13);
  // Totals are unchanged by density.
  const total = await page.locator('#bs-table tfoot td[data-bs-column="totalDue"]').textContent();
  await page.screenshot({ path: testInfo.outputPath('compact-1366x768.png'), fullPage: true });

  const zebra = await body(page).evaluateAll(rows => rows.slice(0, 2).map(r => getComputedStyle(r.cells[2]).backgroundColor));
  expect(zebra[0]).not.toBe(zebra[1]);

  // Scroll the page: the header pins to the top of the window and totals to the bottom.
  await expect(page.locator('#tab-billsheet .tbl-wrap')).not.toHaveClass(/bs-hscroll/);
  const edge = () => page.evaluate(() => ({ th: document.querySelector('#bs-table thead th').getBoundingClientRect().top,
    foot: document.querySelector('#bs-table tfoot td').getBoundingClientRect().bottom,
    lastRow: [...document.querySelectorAll('#bs-table tbody tr')].at(-1).getBoundingClientRect().bottom,
    firstRow: document.querySelector('#bs-table tbody tr').getBoundingClientRect().top }));
  await page.evaluate(() => window.scrollTo(0, 0));
  let pos = await edge();
  expect(pos.lastRow).toBeGreaterThan(768);                    // rows run below the window...
  expect(Math.abs(pos.foot - 768)).toBeLessThanOrEqual(1);     // ...but totals stay on screen
  await page.screenshot({ path: testInfo.outputPath('compact-top.png') });
  await page.evaluate(() => window.scrollTo(0, document.querySelector('#bs-table tbody tr:nth-child(6)').getBoundingClientRect().top + scrollY));
  pos = await edge();
  expect(pos.firstRow).toBeLessThan(0);
  expect(Math.abs(pos.th)).toBeLessThanOrEqual(1);             // header pinned at the top
  await page.screenshot({ path: testInfo.outputPath('compact-scrolled.png') });

  // A sheet too wide for the window becomes its own scroll box, still with no page overflow.
  await page.setViewportSize({ width: 800, height: 600 });
  await page.check('#bs-room-details');
  await expect(page.locator('#tab-billsheet .tbl-wrap')).toHaveClass(/bs-hscroll/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const wrap = page.locator('#tab-billsheet .tbl-wrap');
  await wrap.evaluate(el => { el.scrollIntoView(); el.scrollTop = 200; });
  const inner = await wrap.evaluate(el => ({ box: el.getBoundingClientRect().top, th: el.querySelector('thead th').getBoundingClientRect().top }));
  expect(Math.abs(inner.th - inner.box)).toBeLessThanOrEqual(2);
  await page.screenshot({ path: testInfo.outputPath('narrow-800-scrollbox.png') });
  await page.uncheck('#bs-room-details');
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(page.locator('#tab-billsheet .tbl-wrap')).not.toHaveClass(/bs-hscroll/);

  // Comfortable view keeps every column and total, and the choice survives a reload on this device.
  const headers = await page.locator('#bs-table thead th').allTextContents();
  await page.uncheck('#bs-compact');
  expect(Math.max(...await rowHeights(page))).toBeGreaterThan(32);
  await expect(body(page).nth(2).locator('.bs-note-text')).not.toHaveAttribute('role', 'button');
  expect(await page.locator('#bs-table thead th').allTextContents()).toEqual(headers);
  expect(await page.locator('#bs-table tfoot td[data-bs-column="totalDue"]').textContent()).toBe(total);
  await page.screenshot({ path: testInfo.outputPath('comfortable-1366x768.png'), fullPage: true });
  expect(await page.evaluate(() => localStorage.getItem('apt_bs_density'))).toBe('comfortable');
  await page.check('#bs-compact');
  expect(await page.evaluate(() => localStorage.getItem('apt_bs_density'))).toBeNull();
});

test('compact notes truncate to one line, expand on click or keyboard, and edit through a labelled icon', async ({ app, page }, testInfo) => {
  await open(app, page, 1600, 1000);
  const row = body(page).nth(2);
  const text = row.locator('.bs-note-text');
  await expect(text).toHaveText(LONG_NOTE);
  const collapsed = await text.evaluate(el => ({ h: el.getBoundingClientRect().height, clipped: el.scrollWidth > el.clientWidth }));
  expect(collapsed.clipped).toBe(true);
  expect((await row.boundingBox()).height).toBeLessThanOrEqual(32);
  await expect(text).toHaveAttribute('title', LONG_NOTE);
  await text.click();
  await expect(text).toHaveAttribute('aria-expanded', 'true');
  expect((await row.boundingBox()).height).toBeGreaterThan(40);
  await page.screenshot({ path: testInfo.outputPath('note-expanded.png'), fullPage: true });
  await page.evaluate(() => renderBillSheet());   // a background re-render keeps it open
  await expect(text).toHaveAttribute('aria-expanded', 'true');
  await text.press('Enter');
  await expect(text).toHaveAttribute('aria-expanded', 'false');

  const edit = row.locator('.bs-note-edit');
  await expect(edit).toHaveAccessibleName('Edit note');
  await expect(body(page).nth(0).locator('.bs-note-edit')).toHaveAccessibleName('Add note');
  const size = await edit.boundingBox();
  expect(size.height).toBeLessThanOrEqual(26);
  await edit.click();
  await expect(page.locator('#bs-note-text')).toHaveValue(LONG_NOTE);
});

test('mobile cards are unchanged: no compact toggle, full note text and the worded note button', async ({ app, page }, testInfo) => {
  await open(app, page, 390, 844);
  await expect(page.locator('#bs-compact')).toBeHidden();
  const row = body(page).nth(2);
  expect(await row.locator('.bs-note-edit').innerText()).toBe('Edit note');
  await expect(row.locator('.bs-note-icon')).toBeHidden();
  expect((await row.locator('.bs-note-edit').boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await row.locator('.bs-note-text').evaluate(el => getComputedStyle(el).whiteSpace)).toBe('pre-wrap');
  await expect(row.locator('.bs-note-text')).not.toHaveAttribute('role', 'button');   // nothing to expand on cards
  await expect(row.locator('.bs-note-text')).not.toHaveAttribute('tabindex', '0');
  expect(await page.locator('#bs-table thead').evaluate(el => getComputedStyle(el).position)).toBe('absolute');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('mobile-390.png'), fullPage: true });
});
