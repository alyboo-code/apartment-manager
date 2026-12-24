// Shared boot and synthetic data for the TASK-036 specs. "Now" is 2026-12-25 06:00 in Manila, still 24 Dec in UTC.
const { expect, seedRows, USER_ID, OTHER_USER_ID } = require('./fixtures');
const NEW_TABLES = ['maintenance_reminders', 'inventory_items', 'inventory_counts', 'room_checks'];
const TODAY = '2026-12-25';
const mine = r => ({ user_id: USER_ID, ...r });

function newRows() {
  const rows = seedRows();
  // Room 103 is vacant: its only record is a past tenancy.
  rows.rooms.push(mine({ id: 'room-3', number: '103', tenant: 'Past Tenant', persons: 1, rent: 4000, wifi: false, status: 'moved-out', active: false, moveOut: '2026-10-01' }));
  rows.maintenance_reminders = [
    mine({ id: 'rem-roof', job: 'Roof check', roomNumber: '', everyMonths: 12, createdAt: 1 }),
    mine({ id: 'rem-air', job: 'Aircon cleaning', roomNumber: '101', everyMonths: 3, createdAt: 2 }),
    mine({ id: 'rem-tank', job: 'Septic tank', roomNumber: '', everyMonths: 36, createdAt: 3 }),
    { id: 'rem-other', user_id: OTHER_USER_ID, job: 'Other Landlord Job', roomNumber: '', everyMonths: 1, createdAt: 4 },
  ];
  const done = (id, reminderId, date, cost, who) => mine({ id, date, roomId: '', category: 'Other', description: 'x', reportedBy: '', assignedTo: who, status: 'done', resolvedDate: date, cost, notes: '', reminderId, createdAt: 5 });
  rows.maintenance.push(done('h-roof-1', 'rem-roof', '2025-01-10', 1500, 'Mang Test'), done('h-roof-2', 'rem-roof', '2025-12-20', 2500, 'Test Roofing'), done('h-air', 'rem-air', '2026-10-02', 0, ''));
  rows.inventory_items = [mine({ id: 'it-bed', name: 'Beds', createdAt: 1 }), mine({ id: 'it-pil', name: 'Pillows', createdAt: 2 }),
    { id: 'it-other', user_id: OTHER_USER_ID, name: 'Other Landlord Item', createdAt: 3 }];
  const count = (itemId, place, n) => mine({ id: `${itemId}|${place}`, itemId, place, count: n });
  rows.inventory_counts = [count('it-bed', 'storage', 3), count('it-bed', 'damaged', 1), count('it-bed', 'room:101', 2), count('it-bed', 'room:103', 1)];
  rows.room_checks = [mine({ id: `${USER_ID}|101`, roomNumber: '101', checkedOn: '2026-12-01' })];
  return rows;
}
// What PostgREST answers for a table that does not exist yet.
const missing = tables => Object.fromEntries(tables.map(t => [t, { kind: 'reject', code: 'PGRST205', message: `Could not find the table 'public.${t}' in the schema cache` }]));

async function boot(app, page, { rows = newRows(), failures = {}, userId = USER_ID, tab, outbox } = {}) {
  await page.clock.setFixedTime(new Date('2026-12-24T22:00:00Z'));
  await page.addInitScript(({ failures, outbox }) => {
    window.__TEST__ = window.__TEST__ || {};
    window.__TEST__.failures = failures;
    if (outbox && !sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('apt_outbox', JSON.stringify(outbox)); }
  }, { failures, outbox });
  await app.seed(rows);
  await app.authenticate(userId);
  await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
  if (tab) await openTab(page, tab);
}
const openTab = (page, tab) => page.evaluate(t => showTab(t, navBtn(t)), tab);
const server = (page, table) => page.evaluate(t => window.__TEST__.rows[t], table);
const drained = app => expect.poll(async () => (await app.outbox()).length).toBe(0);
// Drop the device's connection for the given tables: writes fail as offline.
async function offline(app, page, tables) { await page.context().setOffline(true); await app.failTables(tables, 'network'); }
async function online(app, page) { await page.context().setOffline(false); await app.clearFailures(); await page.evaluate(() => flushOutbox()); }

module.exports = { NEW_TABLES, TODAY, mine, newRows, missing, boot, openTab, server, drained, offline, online };
