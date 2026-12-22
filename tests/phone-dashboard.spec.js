// TASK-030 — on phones the Dashboard shows one compact row per room and the first 5 overdue rooms.
const { test, expect, seedRows } = require('./support/fixtures');

// 14 rooms; November 2026 billed and unpaid (17 days late on 22 Dec), October paid.
function fourteenRooms() {
  const d = seedRows(); const u = 'user-1';
  d.rooms = []; d.bills = []; d.payments = [];
  for (let i = 1; i <= 14; i++) {
    const id = 'room-' + i, num = String(100 + i), tenant = 'Tenant Number ' + i;
    d.rooms.push({ id, user_id: u, number: num, tenant, type: 'regular', persons: 2, rent: 5000, wifi: true, status: 'active', active: true, phone: i % 2 ? '0917' : '', email: '' });
    for (const [p, paid] of [['2026-10', true], ['2026-11', false]]) {
      const total = 5000 + 1530 + 600;
      d.bills.push({ id: `b-${i}-${p}`, user_id: u, roomId: id, period: p, rent: 5000, prevReading: 1000, currReading: 1090, kWh: 90, electricity: 1530,
        persons: 2, water: 300, wifi: 300, prevBalance: 0, carryIn: 0, extras: [], totalDue: total, paidAmount: paid ? total : 0,
        balance: paid ? 0 : total, status: paid ? 'paid' : 'unpaid', tenantName: tenant, roomNumber: num, createdAt: 1 });
    }
  }
  return d;
}
async function boot(app, page) {
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00+08:00'));
  await app.seed(fourteenRooms()); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  await page.evaluate(() => { document.getElementById('dash-m').value = 10; document.getElementById('dash-y').value = 2026; renderDashboard(); }); // November
}
const shot = (page, name) => process.env.SHOT_DIR ? page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true }) : null;

for (const [w, h] of [[360, 740], [390, 844]]) {
  test.describe(`phone ${w}px`, () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });

    test('rooms are compact rows with room, tenant, status, balance and Pay; overdue shows 5 then Show all', async ({ app, page }) => {
      await boot(app, page);
      const rows = page.locator('#dash-rooms tr');
      await expect(rows).toHaveCount(14);
      const r = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('#dash-rooms tr')];
        const h = rows.map(x => x.getBoundingClientRect().height);
        const btns = [...document.querySelectorAll('#dash-rooms .dr-act .btn, #dash-overdue .dr-act .btn, #dash-overdue .od-more')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect());
        return { maxRow: Math.max(...h), docH: document.documentElement.scrollHeight, overflow: document.documentElement.scrollWidth > innerWidth,
          minBtnH: Math.min(...btns.map(b => b.height)), minBtnW: Math.min(...btns.map(b => b.width)),
          dueShown: getComputedStyle(document.querySelector('#dash-rooms .dr-due')).display !== 'none',
          odVisible: [...document.querySelectorAll('#dash-overdue tbody tr')].filter(x => x.offsetParent).length };
      });
      expect(r.maxRow).toBeLessThanOrEqual(110); // was ~290 px per room as a stacked card
      expect(r.overflow).toBe(false);
      expect(r.minBtnH).toBeGreaterThanOrEqual(44); expect(r.minBtnW).toBeGreaterThanOrEqual(44);
      expect(r.dueShown).toBe(false);
      expect(r.odVisible).toBe(5);
      const first = rows.first();
      await expect(first).toContainText('101'); await expect(first).toContainText('Tenant Number 1');
      await expect(first).toContainText('unpaid'); await expect(first).toContainText('₱7,130.00');
      await expect(first.getByRole('button', { name: /Pay/ })).toBeVisible();
      console.log(`phone ${w}: dashboard height ${r.docH}px, tallest room row ${r.maxRow}px`);
      await shot(page, `dash-${w}`);

      const more = page.getByRole('button', { name: 'Show all 14 overdue' });
      await expect(more).toHaveAttribute('aria-expanded', 'false');
      await more.click();
      await expect(page.locator('#dash-overdue tbody tr:visible')).toHaveCount(14);
      await expect(page.getByRole('button', { name: 'Show fewer' })).toHaveAttribute('aria-expanded', 'true');
      await page.getByRole('button', { name: 'Show fewer' }).click();
      await expect(page.locator('#dash-overdue tbody tr:visible')).toHaveCount(5);
    });

    test('long tenant names stay inside the screen and the Moved Out badge stays visible', async ({ app, page }) => {
      const d = fourteenRooms(); const long = 'Maria Concepcion Dela Cruz-Villanueva y Santos';
      d.rooms[0].tenant = long; d.rooms[1].tenant = long + ' II'; d.rooms[1].status = 'moved-out';
      d.rooms[2].tenant = long + ' III'; d.bills = d.bills.filter(b => b.roomId !== 'room-3' || b.period !== '2026-11'); // "No bill generated" row
      await page.clock.setFixedTime(new Date('2026-12-22T10:00:00+08:00'));
      await app.seed(d); await app.authenticate(); await app.goto();
      await expect(page.locator('#app-root')).toBeVisible();
      await page.evaluate(() => { document.getElementById('dash-m').value = 10; document.getElementById('dash-y').value = 2026; renderDashboard(); });
      await expect(page.locator('#dash-rooms')).toContainText('No bill generated');
      const r = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth - innerWidth,
        rowRight: Math.max(...[...document.querySelectorAll('#dash-rooms tr, #dash-overdue tbody tr')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect().right)),
        badge: (() => { const b = document.querySelector('#dash-rooms .dr-tenant .b-moved'); if (!b) return null; const q = b.getBoundingClientRect(); return { w: q.width, right: q.right }; })(),
      }));
      expect(r.scroll).toBeLessThanOrEqual(0);
      expect(r.rowRight).toBeLessThanOrEqual(page.viewportSize().width);
      expect(r.badge).not.toBeNull();
      expect(r.badge.w).toBeGreaterThan(30);
      expect(r.badge.right).toBeLessThanOrEqual(page.viewportSize().width);
      await shot(page, `dash-long-${w}`);
    });

    test('Pay on a compact row opens the payment for that bill', async ({ app, page }) => {
      await boot(app, page);
      await page.locator('#dash-rooms tr').nth(2).getByRole('button', { name: /Pay/ }).click();
      await expect(page.locator('#pay-bill')).toHaveValue('b-3-2026-11');
    });
  });
}

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('unchanged: full table columns and every overdue row, no Show all button', async ({ app, page }) => {
    await boot(app, page);
    await expect(page.locator('#tbl-dash-rooms thead th')).toHaveCount(7);
    await expect(page.locator('#dash-rooms .dr-due').first()).toBeVisible();
    await expect(page.locator('#dash-overdue tbody tr:visible')).toHaveCount(14);
    await expect(page.locator('#dash-overdue .od-more')).toBeHidden();
    await shot(page, 'dash-1280');
  });
});

test('names in the overdue list are escaped', async ({ app, page }) => {
  const d = fourteenRooms(); d.rooms[0].tenant = '<img src=x onerror="window.__xss=1">';
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00+08:00'));
  await app.seed(d); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  await expect(page.locator('#dash-overdue')).toContainText('<img src=x');
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
});
