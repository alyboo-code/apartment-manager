// TASK-026 — "today" defaults use the Manila calendar date, never the UTC date.
// At 06:30 Manila on 1 December the UTC date is still 30 November, so a UTC default put every
// early-morning payment, expense or repair into the previous day (and, on the 1st, the previous month).
const { test, expect } = require('./support/fixtures');

const EARLY = '2026-12-01T06:30:00+08:00'; // 2026-11-30T22:30Z

async function boot(app, page, when = EARLY) {
  await page.clock.setFixedTime(new Date(when));
  await app.seed(); await app.authenticate(); await app.goto();
  await expect(page.locator('#app-root')).toBeVisible();
}
async function defaultIn(page, open, field) {
  await page.evaluate(open);
  const v = await page.locator(field).inputValue();
  await page.evaluate(() => closeModal());
  return v;
}

for (const tz of ['Asia/Manila', 'UTC']) {
  test.describe(`device time zone ${tz}`, () => {
    test.use({ timezoneId: tz });

    test('payment, expense, mortgage, maintenance and settlement forms default to the Manila date', async ({ app, page }) => {
      await boot(app, page);
      expect(await page.evaluate(() => manilaToday())).toBe('2026-12-01');
      expect(await defaultIn(page, () => openPaymentModal(), '#pay-date')).toBe('2026-12-01');
      expect(await defaultIn(page, () => openExpenseModal(), '#exp-date')).toBe('2026-12-01');
      expect(await defaultIn(page, () => openMortgageModal(), '#mort-date')).toBe('2026-12-01');
      expect(await defaultIn(page, () => openMaintenanceModal(), '#mt-date')).toBe('2026-12-01');
      expect(await defaultIn(page, () => openSettlementModal('room-1'), '#settle-date')).toBe('2026-12-01');
    });

    test('a payment recorded at 06:30 on the 1st is dated the 1st and counted in December', async ({ app, page }) => {
      await boot(app, page);
      await page.evaluate(() => openPaymentModal('bill-2'));
      await page.locator('#pay-amt').fill('1000');
      await page.evaluate(() => submitPayment(''));
      await expect.poll(async () => (await app.db()).payments.filter(p => p.billId === 'bill-2').map(p => p.date)).toEqual(['2026-12-01']);
    });

    test('resolving a repair stamps the Manila date', async ({ app, page }) => {
      await boot(app, page);
      await page.evaluate(() => { db.maintenance[0].resolvedDate = ''; quickResolveMaintenance('mnt-1'); });
      expect((await app.db()).maintenance[0].resolvedDate).toBe('2026-12-01');
    });
  });
}

test('late evening keeps the same Manila date (no shift forward)', async ({ app, page }) => {
  await boot(app, page, '2026-11-30T23:30:00+08:00');
  expect(await defaultIn(page, () => openPaymentModal(), '#pay-date')).toBe('2026-11-30');
});

test('manilaDate converts a stored timestamp to the Manila calendar day', async ({ app, page }) => {
  await boot(app, page);
  expect(await page.evaluate(() => manilaDate(new Date('2026-11-30T17:00:00Z')))).toBe('2026-12-01');
  expect(await page.evaluate(() => manilaDate(new Date('2026-11-30T15:59:00Z')))).toBe('2026-11-30');
});
