# Phase 1 non-production execution evidence (TASK-014)

Synthetic data only. Run 2026-12-07 on a disposable local Docker stack. No hosted project,
production credentials or real records were touched.

## Environment
- `public.ecr.aws/supabase/postgres:17.12.0.006` (PostgreSQL 17.12; production reported 17.11),
  isolated container/network/port, plus `public.ecr.aws/supabase/postgrest:v16.6`.
- Canonical `supabase-schema.sql`, then `rooms.data jsonb default '{}'` to match the reported
  production shape. The image's initial `auth.uid()` reads only `request.jwt.claim.sub`; it was
  replaced with the current hosted-Supabase definition that also reads `request.jwt.claims`.
- [phase1-synthetic-seed.sql](phase1-synthetic-seed.sql): owner A 21 rooms (8 nonempty data,
  one SQL NULL), 18 bills, 7 payments totalling 28,250; owner B row + orphan receipts; 8 orphans.
- [phase1-api-compat.js](phase1-api-compat.js): the app's pinned `@supabase/supabase-js@2.108.2`,
  same query shapes as `loadDB()`/`persistUpsert()`/`persistDelete()`, through a `/rest/v1` proxy,
  HS256 JWTs for two owners signed with a disposable per-run secret.

## Sequence and actual results
1. API `pre`: 5/5. Owner read 21 rows; RLS hides other owner; write containing `management`
   rejected loudly `PGRST204` and changes nothing.
2. Preverification (owner parameter set) exit 0. `pg_dump -Fc` logical backup taken.
3. `phase1-migration.sql` as `postgres` (BYPASSRLS, not superuser): COMMIT.
4. Postverification exit 0. Diff vs preverification: only the timestamp, the two new nullable
   no-default JSONB columns and populated_management/arrangement = 0. All row hashes, counts,
   payment sums, orphan audits, policies, grants, defaults and constraints identical.
5. Rerun: aborted `New column already exists` (idempotent fail-closed).
6. API `post` (after `NOTIFY pgrst`): 15/15 (14 originally; rework added a rent-held bill). New columns read as null; opaque data kept;
   unresolved management (rentalDay null, empty terms) and free-rent bill (rentalDue null)
   round-trip exactly; old-client upsert omitting `management` preserves it; cross-owner insert,
   id takeover and delete rejected (42501 / 0 rows); Dec 2026 baseline settings upsert accepted.
   **Confirmed limitation:** a client that loaded `management:null` and resubmits it overwrites
   newer management (last write wins). Old clients must be updated/closed before configuration.
7. Recovery rehearsal: backup restored into a separate database with 0 errors; preverification
   output identical to the original. Drift tests on the restored copy: altered payments policy and
   altered rooms.data default each aborted the migration with zero new columns; once reverted, it
   committed.

Raw outputs (synthetic): [run-2026-12-07/](run-2026-12-07/). The API script exercises the client
library's query shapes, not `index.html` itself; the app paths are covered by the Playwright suite.

## Reproduce (local Docker, disposable)
```bash
export MSYS_NO_PATHCONV=1   # Git Bash only
docker network create am-phase1-net
docker run -d --name am-phase1-pg --network am-phase1-net -p 127.0.0.1:55432:5432 \
  -e POSTGRES_PASSWORD=<random> public.ecr.aws/supabase/postgres:17.12.0.006
docker cp supabase-schema.sql am-phase1-pg:/tmp/schema.sql   # likewise seed, migration, verification
docker exec am-phase1-pg psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f /tmp/schema.sql
docker exec am-phase1-pg psql -U supabase_admin -d postgres -c "CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$f\$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid \$f\$;"
docker exec am-phase1-pg psql -U postgres -d postgres -f /tmp/seed.sql
docker exec am-phase1-pg psql -U supabase_admin -d postgres -c "alter role authenticator with password '<random2>'"
docker run -d --name am-phase1-rest --network am-phase1-net -p 127.0.0.1:55433:3000 \
  -e PGRST_DB_URI=postgres://authenticator:<random2>@am-phase1-pg:5432/postgres -e PGRST_DB_SCHEMAS=public \
  -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET=<random-32-bytes-hex> -e PGRST_DB_CHANNEL_ENABLED=true \
  public.ecr.aws/supabase/postgrest:v16.6
# verification SQL: copy with the owner CTE set to '11111111-1111-4111-8111-111111111111'::uuid
npm i @supabase/supabase-js@2.108.2   # in a scratch folder, not this repo
PHASE1_TEST_JWT_SECRET=<random-32-bytes-hex> node phase1-api-compat.js pre
# preverification -> pg_dump -Fc -> migration -> postverification -> rerun -> NOTIFY pgrst,'reload schema'
# -> api post -> createdb restore_test + pg_restore -> preverification diff -> drift guards
docker rm -f am-phase1-rest am-phase1-pg && docker network rm am-phase1-net
```

## Not established here
Hosted Supabase backup/PITR availability, retention and restore for the real project; real
GoTrue sign-in and browser/service-worker clients; production timing/locks; stale offline queues.

## Stale-client guard (TASK-015), same disposable stack, rebuilt 2026-12-07
Fresh container; schema, seed, migration as above. `phase1-stale-client-guard.sql`: refused before
the migration ("Phase 1 columns are missing"), committed after it, rerun refused ("already exists").
[phase1-stale-client-guard-test.js](phase1-stale-client-guard-test.js): 20/20
([output](run-2026-12-07-guard/guard-api.out)). The legacy client sends exactly the 8dec264 header
`supabase-js-web/2.108.2`; the current client sends the marker (proxy confirmed both reach PostgREST).
Rejected for legacy: upsert omitting or clearing management, managed-room delete, a replayed old
queued op, new bill for a managed room, re-save adding legacy rent to a held bill, held-bill delete,
payment on a held bill, settings write dropping the baseline. Still allowed for legacy: unmanaged
room/bill/payment writes, settings writes preserving the baseline. First run found one defect (an
upsert preserving the baseline fired the INSERT branch); fixed and rerun from a reset state.
Not established: hosted Supabase gateway passing the extended X-Client-Info value through to
PostgREST (must be checked on staging before relying on it), and real phones.

## TASK-019 cash handovers (2026-12-10)
[task-019-handover-test.js](task-019-handover-test.js) on the same disposable stack after
`phase1-migration.sql` and `docs/sql/task-019-cash-handovers.sql`, synthetic owners only: 19/19 passed.
Covers concurrent and forced-overlap duplicate allocation (second save waits for the lock, then is
refused), corrections (reuse own items, one correction only, racing corrections, released items),
UPDATE/DELETE/upsert denied with rows unchanged, cross-account read/insert/correction refused, and a
valid anon-role token denied for read and insert. Output: [task-019-handover-test.out](task-019-handover-test.out).
