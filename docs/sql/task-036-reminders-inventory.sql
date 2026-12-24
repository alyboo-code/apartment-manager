-- TASK-036 / D-058: maintenance reminders and inventory.
-- Additive and safe to re-run: creates four new tables and one new nullable column. No existing row is changed.
-- Run once as postgres in the Supabase SQL Editor, AFTER a backup. The app works before and after it: until it has
-- run, Reminders and Inventory say "not set up yet" and everything else keeps working.
--
-- ROLLBACK
--   Normal rollback: put the previous app version back and leave these tables in place. Nothing reads them then.
--   Removing them DELETES the reminders and inventory, so export first and get separate approval:
--     drop table if exists public.inventory_counts, public.inventory_items, public.room_checks,
--       public.maintenance_reminders;
--   Keep maintenance."reminderId": app versions that loaded it send it back on save, and would be refused without it.
begin;
set local lock_timeout = '5s';

-- A recurring job. "roomNumber" is '' for Building / Common Area. Last done is NOT stored here: it is the latest
-- done maintenance row whose "reminderId" is this id.
create table if not exists public.maintenance_reminders (id text primary key);
alter table public.maintenance_reminders add column if not exists user_id       uuid not null references auth.users(id) on delete cascade;
alter table public.maintenance_reminders add column if not exists job           text not null;
alter table public.maintenance_reminders add column if not exists "roomNumber"  text not null default '';
alter table public.maintenance_reminders add column if not exists "everyMonths" int  not null check ("everyMonths" between 1 and 240);
alter table public.maintenance_reminders add column if not exists "createdAt"   bigint;

alter table public.maintenance add column if not exists "reminderId" text;

create table if not exists public.inventory_items (id text primary key);
alter table public.inventory_items add column if not exists user_id     uuid not null references auth.users(id) on delete cascade;
alter table public.inventory_items add column if not exists name        text not null;
alter table public.inventory_items add column if not exists "createdAt" bigint;

-- One row per item and place. place is 'storage', 'damaged' or 'room:<room number>'.
create table if not exists public.inventory_counts (id text primary key);
alter table public.inventory_counts add column if not exists user_id  uuid not null references auth.users(id) on delete cascade;
alter table public.inventory_counts add column if not exists "itemId" text not null;
alter table public.inventory_counts add column if not exists place    text not null;
alter table public.inventory_counts add column if not exists count    int  not null default 0 check (count >= 0);

-- The last date a room's items were checked: one row per room.
create table if not exists public.room_checks (id text primary key);
alter table public.room_checks add column if not exists user_id      uuid not null references auth.users(id) on delete cascade;
alter table public.room_checks add column if not exists "roomNumber" text not null;
alter table public.room_checks add column if not exists "checkedOn"  text not null;

do $$
declare t text;
begin
  foreach t in array array['maintenance_reminders','inventory_items','inventory_counts','room_checks']
  loop
    execute format('create index if not exists %I on public.%I(user_id);', 'idx_'||t||'_user_id', t);
    execute format('alter table public.%I enable row level security;', t);
    execute format('drop policy if exists %I on public.%I;', 'owner_all_'||t, t);
    execute format($f$
      create policy %I on public.%I
        for all to authenticated
        using (user_id = auth.uid())
        with check (user_id = auth.uid());
    $f$, 'owner_all_'||t, t);
    execute format('revoke all on public.%I from public, anon, authenticated;', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated;', t);
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;

-- ---------- VERIFY (read-only) ----------
-- Expect 4 rows, each: rls_on = true, policies = 1, signed_in_can_write = true, anon_has_access = false,
-- reminder_link_column = true. Each privilege is tested by itself: a list in one call means "any of these".
select c.relname as table_name, c.relrowsecurity as rls_on,
  (select count(*) from pg_policy p where p.polrelid = c.oid) as policies,
  has_table_privilege('authenticated', c.oid, 'select') and has_table_privilege('authenticated', c.oid, 'insert')
    and has_table_privilege('authenticated', c.oid, 'update') and has_table_privilege('authenticated', c.oid, 'delete') as signed_in_can_write,
  has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert')
    or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete') as anon_has_access,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'maintenance'
    and column_name = 'reminderId') as reminder_link_column
from pg_class c
where c.relnamespace = 'public'::regnamespace
  and c.relname in ('maintenance_reminders','inventory_items','inventory_counts','room_checks')
order by c.relname;
