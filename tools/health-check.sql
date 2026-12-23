-- ============================================================
--  Apartment Manager — DATA HEALTH CHECK (read-only)
-- ============================================================
--  Run with tools/Check-DataHealth.ps1, which opens a READ ONLY
--  transaction. This file never writes: it only SELECTs.
--
--  Output: one row per finding (severity, check, account, where, detail).
--  Privacy: no tenant names, no row ids, no user ids. Accounts are labelled
--  "account 1", "account 2"… by number of rooms (most first). A finding is
--  located by room number and bill month only.
--
--  Severity:
--    ERROR  the stored numbers disagree with each other, or a row is lost to
--           the app (no owner / unknown owner / payment with no bill, unless the
--           Cash Ledger marks it as a security deposit: INFO when it matches a room).
--    WARN   probably a mistake; needs a human look (possible double entry,
--           carried balance that no longer matches, payment on a carried bill).
--    INFO   counts and harmless facts.
--
--  Bill rules mirror index.html computeBill()/recalcBill():
--    totalDue = rent + electricity + water + wifi + prevBalance + carryIn + Σ extras.amount
--    paidAmount = Σ payments.amount for the bill;  balance = totalDue − paidAmount
--    status = paid when balance ≤ 0 (to the centavo), partial when paidAmount > 0, else unpaid
--    a bill's prevBalance = the previous month's bill balance when the bill was made,
--      unless arrangement.carryBlocked (Phase 1) left it out.
--  Money compares to the centavo (tolerance 0.005).
--  Optional columns (arrangement, cash_handovers) are read through to_jsonb so the
--  check runs on databases with or without them.
-- ============================================================
\set ON_ERROR_STOP on
\pset footer off
-- The whole check runs in a read-only transaction that is rolled back: it cannot change data.
begin transaction read only;
set local statement_timeout = '60s';
\pset null ''

with
acct as (
  select u.id as user_id, 'account ' || row_number() over (order by count(r.id) desc, min(u.created_at)) as label
  from auth.users u left join public.rooms r on r.user_id = u.id
  group by u.id
),
lbl as (select user_id, label from acct),
bx as (
  select b.*, to_jsonb(b) as j,
    coalesce((select sum(case when (e->>'amount') ~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$' then (e->>'amount')::numeric else 0 end)
              from jsonb_array_elements(case when jsonb_typeof(b.extras) = 'array' then b.extras else '[]'::jsonb end) e), 0) as extras_total,
    case when b.period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
         then to_char(to_date(b.period || '-01', 'YYYY-MM-DD') - interval '1 month', 'YYYY-MM') end as prev_period
  from public.bills b
),
paysum as (
  select p.user_id, p."billId", sum(coalesce(p.amount, 0)) as paid, count(*) as n
  from public.payments p group by p.user_id, p."billId"
),
-- payments the Cash Ledger marks as a refundable security deposit (current annotation, not corrected
-- since). A deposit has no bill on purpose. Read through query_to_xml so the check runs without the table.
dep as (
  select split_part(v, '|', 1) as id, split_part(v, '|', 2)::uuid as user_id
  from (select unnest(xpath('/table/row/v/text()', query_to_xml(
          'select e.entry->>''sourceId'' || ''|'' || e.user_id as v from public.cash_ledger_events e
           where e.entry->>''kind'' = ''annotation'' and e.entry->>''sourceType'' = ''payment''
             and e.entry->>''classification'' = ''deposit''
             and not exists (select 1 from public.cash_ledger_events x where x.supersedes = e.id)',
          false, false, '')))::text as v
        where to_regclass('public.cash_ledger_events') is not null) d
),
-- where a bill is, for humans: room number (from the room, else the bill's snapshot) and month
bw as (
  select bx.id, bx.user_id,
    'Room ' || coalesce(r.number, bx."roomNumber", '?') || ' · ' || coalesce(bx.period, '?') as at
  from bx left join public.rooms r on r.id = bx."roomId" and r.user_id = bx.user_id
),
findings as (
  -- ---------- ownership: rows the app can never see ----------
  select 'ERROR' sev, 'row without owner' chk, null::uuid user_id, t as at,
         n || ' row(s) have no user_id, so the app never shows them' detail
  from (select 'rooms' t, count(*) n from public.rooms where user_id is null
        union all select 'bills', count(*) from public.bills where user_id is null
        union all select 'payments', count(*) from public.payments where user_id is null
        union all select 'expenses', count(*) from public.expenses where user_id is null
        union all select 'maintenance', count(*) from public.maintenance where user_id is null
        union all select 'mortgages', count(*) from public.mortgages where user_id is null) x
  where n > 0
  union all
  select 'ERROR', 'row with unknown owner', null, t,
         n || ' row(s) belong to a user that does not exist, so no one sees them'
  from (select 'rooms' t, count(*) n from public.rooms x where user_id is not null and not exists (select 1 from auth.users u where u.id = x.user_id)
        union all select 'bills', count(*) from public.bills x where user_id is not null and not exists (select 1 from auth.users u where u.id = x.user_id)
        union all select 'payments', count(*) from public.payments x where user_id is not null and not exists (select 1 from auth.users u where u.id = x.user_id)
        union all select 'expenses', count(*) from public.expenses x where user_id is not null and not exists (select 1 from auth.users u where u.id = x.user_id)
        union all select 'maintenance', count(*) from public.maintenance x where user_id is not null and not exists (select 1 from auth.users u where u.id = x.user_id)
        union all select 'mortgages', count(*) from public.mortgages x where user_id is not null and not exists (select 1 from auth.users u where u.id = x.user_id)) x
  where n > 0

  -- ---------- bills ----------
  union all
  select 'ERROR', 'duplicate bill', b.user_id, 'Room ' || coalesce(r.number, max(b."roomNumber"), '?') || ' · ' || b.period,
         count(*) || ' bills for the same room and month'
  from public.bills b left join public.rooms r on r.id = b."roomId" and r.user_id = b.user_id
  group by b.user_id, b."roomId", b.period, r.number having count(*) > 1
  union all
  select 'ERROR', 'total does not add up', bx.user_id, bw.at,
         'totalDue ' || to_char(coalesce(bx."totalDue", 0), 'FM999G999G990D00') || ' but its parts add up to ' ||
         to_char(coalesce(bx.rent,0)+coalesce(bx.electricity,0)+coalesce(bx.water,0)+coalesce(bx.wifi,0)+coalesce(bx."prevBalance",0)+coalesce(bx."carryIn",0)+bx.extras_total, 'FM999G999G990D00')
  from bx join bw using (id)
  where abs(coalesce(bx."totalDue",0) - (coalesce(bx.rent,0)+coalesce(bx.electricity,0)+coalesce(bx.water,0)+coalesce(bx.wifi,0)+coalesce(bx."prevBalance",0)+coalesce(bx."carryIn",0)+bx.extras_total)) > 0.005
  union all
  select 'ERROR', 'paid amount ≠ payments', bx.user_id, bw.at,
         'bill says paid ' || to_char(coalesce(bx."paidAmount",0), 'FM999G999G990D00') || ', its payments add up to ' ||
         to_char(coalesce(ps.paid,0), 'FM999G999G990D00') || ' (' || coalesce(ps.n,0) || ' payment(s))'
  from bx join bw using (id) left join paysum ps on ps."billId" = bx.id and ps.user_id = bx.user_id
  where abs(coalesce(bx."paidAmount",0) - coalesce(ps.paid,0)) > 0.005
  union all
  select 'ERROR', 'balance ≠ total − paid', bx.user_id, bw.at,
         'balance ' || to_char(coalesce(bx.balance,0), 'FM999G999G990D00') || ', total − paid = ' ||
         to_char(coalesce(bx."totalDue",0) - coalesce(bx."paidAmount",0), 'FM999G999G990D00')
  from bx join bw using (id)
  where abs(coalesce(bx.balance,0) - (coalesce(bx."totalDue",0) - coalesce(bx."paidAmount",0))) > 0.005
  union all
  select 'ERROR', 'unknown status', bx.user_id, bw.at,
         'status "' || coalesce(bx.status,'') || '" is not paid, partial or unpaid (written outside the app?)'
  from bx join bw using (id)
  where coalesce(bx.status,'') not in ('paid','partial','unpaid')
  union all
  select case when coalesce(bx.balance,0) > 0 and coalesce(bx.balance,0) <= 0.005 then 'WARN' else 'ERROR' end,
         'wrong status', bx.user_id, bw.at,
         'status ' || coalesce(bx.status,'(none)') || ' but balance ' || coalesce(bx.balance,0)::text || ' means ' ||
         case when coalesce(bx.balance,0) <= 0.005 then 'paid' when coalesce(bx."paidAmount",0) > 0 then 'partial' else 'unpaid' end
  from bx join bw using (id)
  where coalesce(bx.status,'') in ('paid','partial','unpaid')
    and coalesce(bx.status,'') <> case when coalesce(bx.balance,0) <= 0.005 then 'paid' when coalesce(bx."paidAmount",0) > 0 then 'partial' else 'unpaid' end
  union all
  select 'WARN', 'meter units ≠ readings', bx.user_id, bw.at,
         'kWh ' || coalesce(bx."kWh",0) || ', readings ' || coalesce(bx."prevReading",0) || ' → ' || coalesce(bx."currReading",0)
  from bx join bw using (id)
  where abs(coalesce(bx."kWh",0) - greatest(0, coalesce(bx."currReading",0) - coalesce(bx."prevReading",0))) > 0.005
  union all
  select 'ERROR', 'bad bill month', bx.user_id, bw.at, 'period is not YYYY-MM, so the bill never shows in any month'
  from bx join bw using (id) where bx.prev_period is null
  union all
  select 'ERROR', 'bill and room owned by different accounts', bx.user_id, bw.at, 'the room belongs to another account'
  from bx join bw using (id) join public.rooms r on r.id = bx."roomId" and r.user_id <> bx.user_id
  union all
  select 'INFO', 'bill for a deleted room', bx.user_id, bw.at, 'kept on purpose as history (shown by its saved room number)'
  from bx join bw using (id) where not exists (select 1 from public.rooms r where r.id = bx."roomId")

  -- ---------- carried balances ----------
  union all
  select 'WARN', 'carried balance does not match', b.user_id, bw.at,
         'previous balance ' || to_char(coalesce(b."prevBalance",0), 'FM999G999G990D00') || ' but last month''s bill balance is now ' ||
         to_char(coalesce(a.balance,0), 'FM999G999G990D00') ||
         case when coalesce(b."prevBalance",0) > coalesce(a.balance,0)
                   and exists (select 1 from public.payments p where p."billId" = a.id and p.user_id = a.user_id and coalesce(p."createdAt",0) > coalesce(b."createdAt",0))
              then ': last month''s bill was paid after this bill was made, so up to ' ||
                   to_char(coalesce(b."prevBalance",0) - coalesce(a.balance,0), 'FM999G999G990D00') || ' may be charged twice'
              else '' end
  from bx b join bw on bw.id = b.id
  join public.bills a on a.user_id = b.user_id and a."roomId" = b."roomId" and a.period = b.prev_period
  where coalesce(b.j->'arrangement'->>'carryBlocked', 'false') <> 'true'
    and abs(coalesce(b."prevBalance",0) - coalesce(a.balance,0)) > 0.005
  union all
  -- the same room number billed twice in one month under two room records (e.g. a tenant change)
  select 'WARN', 'room number billed twice in a month', bw2.user_id, min(bw2.at),
         count(*) || ' bills from ' || count(distinct bx2."roomId") || ' room records: fine for a mid-month tenant change, otherwise a duplicate'
  from bx bx2 join bw bw2 on bw2.id = bx2.id
  group by bw2.user_id, bw2.at having count(distinct bx2."roomId") > 1

  -- ---------- payments ----------
  union all
  select 'ERROR', 'payment without a bill', p.user_id, coalesce(p.date, '?'),
         'payment of ' || to_char(coalesce(p.amount,0), 'FM999G999G990D00') || ' points at a bill that does not exist'
  from public.payments p
  where not exists (select 1 from public.bills b where b.id = p."billId" and b.user_id = p.user_id)
    and not exists (select 1 from dep where dep.id = p.id and dep.user_id = p.user_id)
  union all
  -- a security deposit: fine with no bill when exactly one room records that deposit amount on that date
  -- (the same match the Cash Ledger uses to name the room); otherwise a human should look
  select case when m.n = 1 then 'INFO' else 'WARN' end,
         case when m.n = 1 then 'security deposit (no bill needed)' else 'security deposit not matched to a room' end,
         p.user_id, coalesce(m.room, coalesce(p.date, '?')),
         'deposit of ' || to_char(coalesce(p.amount,0), 'FM999G999G990D00') || ' on ' || coalesce(p.date,'?') ||
         case when m.n = 1 then ', matches the room''s deposit record'
              else ': ' || m.n || ' rooms record that deposit amount and date (expected exactly 1)' end
  from public.payments p join dep on dep.id = p.id and dep.user_id = p.user_id
  cross join lateral (select count(*) n, 'Room ' || min(r.number) as room from public.rooms r
                      where r.user_id = p.user_id and round(coalesce(r.deposit,0) * 100) = round(coalesce(p.amount,0) * 100)
                        and r."depositDate" = p.date) m
  where not exists (select 1 from public.bills b where b.id = p."billId" and b.user_id = p.user_id)
  union all
  select 'ERROR', 'payment amount not positive', p.user_id, coalesce(bw.at, coalesce(p.date,'?')),
         'amount ' || coalesce(p.amount::text, '(empty)')
  from public.payments p left join bw on bw.id = p."billId"
  where coalesce(p.amount, 0) <= 0
  union all
  select 'WARN', 'bad payment date', p.user_id, coalesce(bw.at, '?'), 'date "' || coalesce(p.date,'') || '" is not YYYY-MM-DD'
  from public.payments p left join bw on bw.id = p."billId"
  where coalesce(p.date,'') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  union all
  select 'WARN', 'possible double payment', p.user_id, coalesce(bw.at, '?'),
         count(*) || ' payments of ' || to_char(p.amount, 'FM999G999G990D00') || ' on ' || coalesce(p.date,'?') || ' for the same bill'
  from public.payments p left join bw on bw.id = p."billId"
  group by p.user_id, p."billId", p.amount, p.date, bw.at having count(*) > 1

  -- ---------- counts ----------
  union all
  select 'INFO', 'row count', c.user_id, c.t,
         c.n || ' rows' || case when c.n > 700 then ' (over 700: the app now loads past 1,000 in pages)' else '' end
  from (select user_id, 'rooms' t, count(*) n from public.rooms group by user_id
        union all select user_id, 'bills', count(*) from public.bills group by user_id
        union all select user_id, 'payments', count(*) from public.payments group by user_id
        union all select user_id, 'expenses', count(*) from public.expenses group by user_id
        union all select user_id, 'maintenance', count(*) from public.maintenance group by user_id
        union all select user_id, 'mortgages', count(*) from public.mortgages group by user_id) c
  union all
  select 'INFO', 'row count', null, 'cash_handovers',
         (xpath('/row/n/text()', query_to_xml('select count(*) n from public.cash_handovers', false, true, '')))[1]::text || ' rows (all accounts)'
  where to_regclass('public.cash_handovers') is not null
),
shown as (
  select f.sev, f.chk, coalesce(l.label, case when f.user_id is null then '' else 'unknown account' end) as account, f.at, f.detail
  from findings f left join lbl l on l.user_id = f.user_id
)
select sev as severity, chk as "check", account, at as "where", detail from (
  select 1 as grp, case sev when 'ERROR' then 1 when 'WARN' then 2 else 3 end as rank, * from shown
  union all
  -- one-line verdict, always the last row
  select 2, 0, 'VERDICT',
    case when count(*) filter (where sev = 'ERROR') > 0 then 'ERRORS FOUND'
         when count(*) filter (where sev = 'WARN') > 0 then 'WARNINGS ONLY' else 'HEALTHY' end,
    '', '', count(*) filter (where sev = 'ERROR') || ' error(s), ' || count(*) filter (where sev = 'WARN') || ' warning(s)'
  from shown
) o
order by grp, rank, "check", account, "where";

rollback;
