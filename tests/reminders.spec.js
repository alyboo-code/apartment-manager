// TASK-036: maintenance reminders. Last done is read from the linked history, never stored twice.
const { test, expect } = require('./support/fixtures');
const { TODAY, mine, newRows, boot, openTab, server, drained, offline, online } = require('./support/new-tables');
test.use({ serviceWorkers: 'block' });

const card = page => page.locator('#reminders-card');
const row = (page, job) => card(page).locator('.row-item', { hasText: job });

test('next due adds months, clamps to the month end and uses the Manila date', async ({ app, page }) => {
  await boot(app, page);
  const due = (last, n) => page.evaluate(([last, n]) => {
    db.maintenance = [{ id: 'm', reminderId: 'r', status: 'done', date: last, resolvedDate: last }];
    const s = reminderState({ id: 'r', job: 'x', everyMonths: n });
    return [s.due, s.days];
  }, [last, n]);
  expect(await due('2026-01-31', 1)).toEqual(['2026-02-28', -300]);
  expect(await due('2023-08-31', 6)).toEqual(['2024-02-29', -1030]);      // leap year
  expect(await due('2024-02-29', 12)).toEqual(['2025-02-28', -665]);
  expect(await due('2026-11-30', 3)).toEqual(['2027-02-28', 65]);
  expect(await due('2026-12-15', 36)).toEqual(['2029-12-15', 1086]);
  expect(await due('2026-09-25', 3)).toEqual([TODAY, 0]);                // due today in Manila, although UTC still says the 24th
  expect(await due('2026-09-24', 3)).toEqual(['2026-12-24', -1]);
});

test('list: soonest first; no date is never overdue; a future-dated entry does not silence the job', async ({ app, page }) => {
  const rows = newRows();
  rows.maintenance.push(mine({ id: 'typo', date: '2062-01-01', resolvedDate: '2062-01-01', status: 'done', reminderId: 'rem-roof', category: 'Other', description: 'x' }));
  await boot(app, page, { rows, tab: 'maintenance' });
  await expect(card(page).locator('.row-title')).toHaveText(['Roof check', 'Aircon cleaning', 'Septic tank']);
  await expect(row(page, 'Roof check')).toContainText('Overdue by 5 days');
  await expect(row(page, 'Aircon cleaning')).toContainText('Room 101 · every 3 months');
  await expect(row(page, 'Aircon cleaning')).toContainText('Due in 8 days');
  await expect(row(page, 'Septic tank')).toContainText('No date yet');
  await expect(row(page, 'Septic tank')).not.toContainText('Overdue');
});

test('one tap shows when it was last done, with dates, costs and who', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await row(page, 'Roof check').locator('.row-main').click();
  const sheet = page.locator('#modal-box');
  await expect(sheet).toContainText('Last done: Dec 20, 2025');
  await expect(sheet.locator('.row-title')).toHaveText(['Dec 20, 2025 · ₱2,500.00', 'Jan 10, 2025 · ₱1,500.00']);
  await expect(sheet).toContainText('Done by Test Roofing');
});

test('Done is one maintenance write with today in Manila, and the due date moves on', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await page.evaluate(() => { window.__TEST__.writeLog = []; });
  await row(page, 'Roof check').getByRole('button', { name: 'Mark done' }).click();
  await expect(page.locator('#done-date')).toHaveValue(TODAY);
  await page.fill('#done-cost', '3200'); await page.fill('#done-who', 'Test Roofing');
  await page.locator('#modal-box').getByRole('button', { name: 'Save' }).click();
  await expect(row(page, 'Roof check')).toContainText('Next: Dec 25, 2027');
  await drained(app);
  const writes = await app.writeLog();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ op: 'upsert', table: 'maintenance', payload: { user_id: 'user-1', description: 'Roof check', status: 'done', date: TODAY, resolvedDate: TODAY, cost: 3200, assignedTo: 'Test Roofing', reminderId: 'rem-roof' } });
  await expect(page.locator('#tbl-maintenance')).toContainText('₱3,200.00');       // in the normal history too
});

test('Done validates the date and cost, and asks before repeating a date', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  const save = page.locator('#modal-box').getByRole('button', { name: 'Save' });
  await row(page, 'Roof check').getByRole('button', { name: 'Mark done' }).click();
  await page.evaluate(() => { document.getElementById('done-date').removeAttribute('max'); document.querySelector('#modal-box form').noValidate = true; });
  await page.fill('#done-date', '2027-01-01'); await save.click();
  await expect(page.locator('#sheet-err')).toContainText('today or earlier');
  await page.fill('#done-date', '2025-12-20'); await page.fill('#done-cost', '-5'); await save.click();
  await expect(page.locator('#sheet-err')).toContainText('0 or more');
  await page.fill('#done-cost', '');
  let asked = ''; page.once('dialog', d => { asked = d.message(); d.dismiss(); });
  await save.click();
  expect(asked).toContain('already marked done on Dec 20, 2025');
  expect((await app.db()).maintenance.filter(m => m.reminderId === 'rem-roof')).toHaveLength(2);
});

test('editing or deleting the history entry moves the due date back; undo restores it', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await page.evaluate(() => deleteMaintenance('h-roof-2'));
  await expect(row(page, 'Roof check')).toContainText('Overdue by 349 days');     // 2025-01-10 + 12 months
  await page.evaluate(() => doUndo());
  await expect(row(page, 'Roof check')).toContainText('Overdue by 5 days');
  await page.evaluate(() => openMaintenanceModal('h-roof-2'));
  await page.fill('#mt-resolved', '2026-01-05');
  await page.locator('#modal-box').getByRole('button', { name: 'Save' }).click();
  await expect(row(page, 'Roof check')).toContainText('Due in 11 days');
  expect((await app.db()).maintenance.find(m => m.id === 'h-roof-2').reminderId).toBe('rem-roof');
});

test('Done offline: shown as pending, survives a reload, is not asked again and syncs once', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await offline(app, page, ['maintenance']);
  await page.evaluate(() => addReminderDone(getReminder('rem-roof'), manilaToday(), 0, ''));
  await expect(page.locator('#sync-status')).toContainText('1 change pending sync');
  expect(await app.outbox()).toHaveLength(1);
  // A load that still sees the old server rows keeps the queued entry on top.
  await page.evaluate(() => { window.__TEST__.failures = { maintenance: { kind: 'network', writesOnly: true } }; });
  await page.context().setOffline(false);
  await page.evaluate(async () => { await loadDB(); renderAll(); });
  await expect(row(page, 'Roof check')).toContainText('Next: Dec 25, 2027');
  await online(app, page); await drained(app);
  expect((await server(page, 'maintenance')).filter(m => m.reminderId === 'rem-roof')).toHaveLength(3);
});

test('Done refused by the server is loud and stays queued', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await app.failTables(['maintenance'], 'reject', 'permission denied');
  await page.evaluate(() => addReminderDone(getReminder('rem-roof'), manilaToday(), 0, ''));
  await expect(page.locator('#sync-status')).toContainText('1 change NOT saved');
  await expect(page.locator('#toast')).toContainText('NOT saved');
  expect((await app.outbox())[0].hardError).toContain('permission denied');
});

test('a new reminder with a last date is two independent rows: either can fail and later sync', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await app.failTables(['maintenance'], 'reject', 'permission denied');
  await page.locator('#reminder-add').click();
  await page.fill('#rem-job', 'Clean gutters'); await page.selectOption('#rem-place', '103');
  await page.fill('#rem-months', '6'); await page.fill('#rem-last', '2026-08-31');
  await page.locator('#modal-box').getByRole('button', { name: 'Save' }).click();
  await expect.poll(async () => (await server(page, 'maintenance_reminders')).some(r => r.job === 'Clean gutters' && r.roomNumber === '103' && r.everyMonths === 6)).toBe(true);
  await expect(page.locator('#sync-status')).toContainText('1 change NOT saved');
  await online(app, page); await drained(app);
  await expect(row(page, 'Clean gutters')).toContainText('Next: Feb 28, 2027');
  expect((await server(page, 'maintenance')).find(m => m.description === 'Clean gutters')).toMatchObject({ roomId: 'room-3', status: 'done', resolvedDate: '2026-08-31' });
});

test('edit and remove: history is kept and undo brings the reminder back', async ({ app, page }) => {
  await boot(app, page, { tab: 'maintenance' });
  await row(page, 'Roof check').locator('.row-main').click();
  await page.locator('#modal-box').getByRole('button', { name: 'Edit', exact: true }).click();
  await page.fill('#rem-months', '24');
  await page.locator('#modal-box').getByRole('button', { name: 'Save' }).click();
  await expect(row(page, 'Roof check')).toContainText('Next: Dec 20, 2027');
  await page.evaluate(() => deleteReminder('rem-roof'));
  await expect(row(page, 'Roof check')).toHaveCount(0); await drained(app);
  expect((await server(page, 'maintenance')).filter(m => m.reminderId === 'rem-roof')).toHaveLength(2);
  await page.evaluate(() => doUndo());
  await expect(row(page, 'Roof check')).toContainText('Next: Dec 20, 2027');
});

test('starter jobs: nothing is written until Add; unticked ones are left out; last done stays empty', async ({ app, page }) => {
  const rows = newRows(); rows.maintenance_reminders = [];
  await boot(app, page, { rows, tab: 'maintenance' });
  await page.getByRole('button', { name: 'Add common jobs' }).click();
  await expect(page.locator('#modal-box input:checked')).toHaveCount(9);
  expect(await app.writeLog()).toEqual([]);
  await page.getByLabel('Septic tank').uncheck();
  await page.locator('#modal-box').getByRole('button', { name: 'Add', exact: true }).click();
  await drained(app);
  const saved = await server(page, 'maintenance_reminders');
  expect(saved.map(r => [r.job, r.everyMonths])).toEqual([['Roof check', 12], ['Gutters and drains', 6], ['Aircon cleaning', 3], ['Water tank cleaning', 6],
    ['Pest control', 3], ['Fire extinguishers', 12], ['Electrical check', 12], ['Repaint / paint check', 24]]);
  await card(page).getByRole('button', { name: 'Show all 8' }).click();
  await expect(card(page).getByText('No date yet')).toHaveCount(8);
  await openTab(page, 'dashboard');
  await expect(page.locator('#dash-attention .row-item')).toHaveCount(0);
});

test('Dashboard: one card with overdue and due-within-14-days jobs; Done works there; nothing when none', async ({ app, page }) => {
  const rows = newRows();
  rows.maintenance_reminders.push(mine({ id: 'r14', job: 'Exactly fourteen', roomNumber: '', everyMonths: 1 }), mine({ id: 'r15', job: 'Exactly fifteen', roomNumber: '', everyMonths: 1 }));
  for (const [id, date] of [['r14', '2026-12-08'], ['r15', '2026-12-09']]) rows.maintenance.push(mine({ id: 'h' + id, reminderId: id, status: 'done', date, resolvedDate: date, category: 'Other', description: id }));
  await boot(app, page, { rows });
  const attention = page.locator('#dash-attention');
  await expect(attention).toHaveCount(1);
  await expect(attention.locator('.row-title')).toHaveText(['Roof check', 'Aircon cleaning', 'Exactly fourteen']);
  await attention.locator('.row-item', { hasText: 'Roof check' }).getByRole('button', { name: 'Mark done' }).click();
  await page.locator('#modal-box').getByRole('button', { name: 'Save' }).click();
  await expect(attention.locator('.row-title')).toHaveText(['Aircon cleaning', 'Exactly fourteen']);
  await page.evaluate(() => { db.maintenance_reminders = []; db.maintenance = []; renderAll(); });
  await expect(attention).toHaveCount(0);
});
