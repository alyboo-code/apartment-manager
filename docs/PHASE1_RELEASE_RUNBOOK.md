# Phase 1 release runbook (Free plan, no staging project)

Owner decisions, 2026-12-09: Phase 1 is frozen; release candidate is branch `release/phase1`
(TASK-017 `b1dd942` plus this runbook). The organization is on the Free plan: no automatic backups,
PITR or branching. No temporary hosted staging project. Production project
`hvaxkpkplvvsmdyeptci`; `main` stays at `8dec264` until gate G5. Every gate below is a separate
owner approval. Connected database steps are run by the database operator (ChatGPT); application
testing and deployment preparation by Claude. No step here is authorized by this document.

This supersedes the "Reviewable execution order" sequencing and the staging steps in
[PHASE1_PRODUCTION_READINESS.md](PHASE1_PRODUCTION_READINESS.md); its SQL safety rules, private-data
handling and rollback principles still apply. SQL is reused unchanged:
[preverification](sql/phase1-preverification.sql), [migration](sql/phase1-migration.sql),
[postverification](sql/phase1-postverification.sql), [guard](sql/phase1-stale-client-guard.sql).
Local evidence rerun 2026-12-09 on fresh disposable stacks: API before migration 5/5, after 15/15,
guard refused before migration / committed / rerun refused, guard matrix 20/20.

Private handling: dumps, passwords, owner UUIDs and query outputs live only in
`AI workspace\private-data\apartment-manager\release-<date>\` (or another owner-approved protected
location), never in Git, GitHub, the vault or chat. Passwords are typed at a prompt, never saved in
files or shell history.

## G1 — Database password reset (owner, dashboard)

Read-only dependency audit, 2026-12-09: **GO**.
- The app connects only through the Supabase API: `SUPABASE_URL` plus the public anon key in
  `index.html` (PostgREST and Auth). Those services use Supabase-managed internal roles and the API
  keys, not the `postgres` password; a reset does not change the URL or keys.
- Netlify serves static files only: no build, no `netlify.toml`, no environment variables used,
  no functions. `_headers` contains no credentials.
- Repository and full Git history: no connection string, `DATABASE_URL`, `PGPASSWORD` or pooler
  host. The only `postgres://` text is the disposable local Docker example with placeholders.
- This PC: no matching environment variables, no `pgpass`, no database GUI tool profiles, no
  scheduled tasks; agent/MCP configs contain no connection strings. The Supabase CLI folder holds
  only telemetry and locks (no linked project). The n8n workflow exports and the Mac automation
  runtime document do not reference Supabase.

Confirm before resetting (not visible from this PC):
1. Ask the project creator whether any tool on her devices connects with the database password
   (pgAdmin, DBeaver, TablePlus, a script, another app). Those would need the new password.
2. Dashboard → Integrations / Edge Functions / Database → Webhooks: expect none in use by this app.
3. Expect the reset to end any existing direct database sessions; API traffic is unaffected.

After reset: store the new password in the owner's password manager. Smoke check: open the live
app, sign in, confirm rooms and bills load. No other change.

## G2 — Complete backup and verified isolated restore (no production change)

Backup scope: everything the app and both accounts need. App data, policies and grants live in
`public`; the two accounts live in `auth`. The app uses no Storage, Edge Functions or custom roles.

From a machine with Docker (pg_dump 17 matches the production major version). Free-plan direct
database hosts are IPv6-only; use the Session pooler connection string from Dashboard → Connect.

```bash
IMG=public.ecr.aws/supabase/postgres:17.12.0.006
OUT='<private release folder>'
URL='<Session pooler URI from Dashboard → Connect, without the password>'
read -rs PGPASSWORD && export PGPASSWORD      # typed, not stored
docker run --rm -e PGPASSWORD -v "$OUT:/out" $IMG pg_dump "$URL" -Fc --schema=public -f /out/public.dump
docker run --rm -e PGPASSWORD -v "$OUT:/out" $IMG pg_dump "$URL" -Fc --schema=auth   -f /out/auth.dump
docker run --rm -e PGPASSWORD -v "$OUT:/out" $IMG pg_dump "$URL" --schema-only --schema=public -f /out/public-schema.sql
unset PGPASSWORD; sha256sum "$OUT"/*.dump "$OUT"/*.sql > "$OUT/SHA256SUMS"
```
If the `auth` dump reports permission denied on any object, stop and report the message; do not
continue with a partial account backup. The `public` dump alone does not preserve the two accounts.

Production fingerprints (read-only, same session window as the dump): run the preverification once
per account, with that account's UUID in the `params` CTE. Save both outputs privately. Also record
`select count(*), md5(string_agg(id::text, ',' order by id)) from auth.users;`.

Isolated restore (local Docker, bound to 127.0.0.1, random password, removed afterwards). One
database owned by `postgres` as in production; accounts first, because policies call `auth.uid()`;
restore as the image's admin role so default privileges restore too:
```bash
docker run -d --name am-restore -p 127.0.0.1:55442:5432 -e POSTGRES_PASSWORD=<random> $IMG
docker cp "$OUT/public.dump" am-restore:/tmp/ && docker cp "$OUT/auth.dump" am-restore:/tmp/
docker exec am-restore createdb -U supabase_admin -O postgres restore_check
docker exec am-restore psql -U supabase_admin -d restore_check -c "DROP SCHEMA public CASCADE"
docker exec am-restore pg_restore -U supabase_admin -d restore_check --no-owner --no-privileges --exit-on-error /tmp/auth.dump
docker exec am-restore pg_restore -U supabase_admin -d restore_check --exit-on-error /tmp/public.dump
```
Dry run of these exact commands on synthetic data, 2026-12-09: both restores exit 0; row counts,
payment total, full-row hash, policies, table grants, default privileges and auth user ids
identical; migration added exactly two columns, rerun refused; guard four triggers, rerun refused.
Expected harmless difference: the restored `public` schema ACL lacks the PUBLIC usage entry.
Two pitfalls found and fixed: restoring into the existing `public` schema stops at
`CREATE SCHEMA public`; a database owned by the admin role makes the guard fail with
"permission denied for schema public".

Pass criteria (stop on any miss):
- Both restores finish with zero errors; checksums recorded.
- Preverification on the restored copy, per account, identical to production except the
  database/user/version/timestamp line.
- Restored `auth.users` count and id hash equal production; both accounts present.

Migration rehearsal on `restore_check` as `postgres` (replaces staging): run the migration (expect
COMMIT), postverification per account and diff against preverification (only the two new nullable
columns and zero populated counts may differ), rerun the migration (expect refusal), run the guard
(expect four triggers), rerun the guard (expect refusal). Then `docker rm -f am-restore`. Keep the
dumps until 30 days after release is verified.

### G2 result, 2026-12-09: PASSED

Password reset by the owner (G1); live app confirmed working. Operator-side checks (ChatGPT): no Edge
Functions, custom public triggers, pg_cron, pg_net or foreign servers. Backups via the production
Session pooler (password entered by the owner at a secure prompt, temporary file deleted after use):
public, auth and schema-only dumps all exit 0, SHA-256 recorded and re-verified. Production
fingerprints taken read-only. Local isolated restore: both restores exit 0; full-row hashes of all
seven tables, payment total, policies, grants, RLS flags and both accounts identical to production;
preverification for each account identical except the database/version/timestamp header.
Rehearsal on the restored copy: migration COMMIT; postverification per account differs only by the
two new nullable columns and zero populated counts; rooms/bills hashes excluding the new columns
equal production; migration rerun refused; guard installed four triggers (bills, payments, rooms,
settings) with data unchanged; guard rerun refused. Container removed. All outputs are private in
`private-data/apartment-manager/release-2026-12-09/` (retain until 30 days after release).

## G3 — Production migration (separate approval)

Short window, all phones and tabs closed, no pending changes in the app's sync badge. Operator in
one privileged session: preverification per account → `phase1-migration.sql` as a whole (no
autocommit splitting; on any error `ROLLBACK` and stop) → postverification per account → diff as in
G2. The live app (8dec264) keeps working: it does not read the new nullable columns.

## G4 — Stale-client guard (separate approval)

Run `phase1-stale-client-guard.sql` once; confirm four triggers. Until arrangements are configured
nothing is protected, so the current live app keeps working unchanged.

## G5 — Merge and deploy (separate approval)

1. `git checkout main && git merge --ff-only release/phase1 && git push origin main` (fast-forward
   verified: `main` is an ancestor of the candidate).
2. GitHub Pages rebuilds `main`. Verify the live page source contains `apt-manager-phase1/1` and the
   unchanged Supabase script `integrity` hash; sign in; rooms, bills and payments load.
3. On every phone and browser: close the app fully and reopen (the service worker loads the page
   network-first). Check the sync badge shows no red or pending changes.

### G3–G5 result, 2026-12-09: PASSED

Fresh pre-migration public/auth dumps taken (exit 0, checksums recorded); production fingerprints and
per-account preverification identical to the G2-verified backup. G3: migration COMMIT, output
identical to the rehearsal; rooms/bills hashes excluding the two new columns equal the pre-migration
hashes; every other table, payment total, policies, grants, RLS flags and both accounts unchanged;
two columns added, none populated; postverification per account identical to the rehearsal. G4:
guard COMMIT; four triggers enabled (rooms, bills, payments, settings), function owned by
`postgres`, not security definer; data fingerprint identical before and after. G5: `main`
fast-forwarded `8dec264..0fd3813` and pushed. **Hosting is GitHub Pages** (legacy build from
`main` root), not Netlify, so `_headers` is not applied there; this predates the release. Pages
build `built` for `0fd3813`; live `index.html`, `sw.js` and `manifest.webmanifest` byte-identical to the
commit; Supabase script `integrity` unchanged and CDN 200; headless load renders the sign-in screen
with no script errors; anonymous API reads return zero rows on all seven tables. Private outputs in
`release-2026-12-09/g3/`. Signed-in smoke check and G6 need the owner (app sign-in).

## G6 — Configuration, December 2026 (owner, in the app)

1. Confirm starting balances: baseline December 2026, November unreconciled.
2. Configure each room's arrangement. **The first arrangement save is the hosted header check:**
   if it saves, the gateway passed the version marker to the database guard. If it is refused with
   "Outdated Apartment Manager version", stop: nothing was saved; apply the guard rollback below
   (separate approval) and report.
3. Spot-check Room 8 for December: electricity by meter, water ₱0, Wi-Fi ₱0, rent "Not configured
   (held)", previous balance ₱0.

### G6 result, 2026-12-10 (Asia/Manila): PASSED

Owner-approved configuration applied through the live app's own save path, signed in as the owner
account only. First arrangement save (a vacant room) returned "Saved to cloud" and re-read from the
server: the hosted gateway passes the version marker. Guard probe: an identical-row write with the
legacy header was refused (P0001 "Outdated Apartment Manager version"), row unchanged. All 21 rooms
saved with no queued or rejected writes; starting balances confirmed from 2026-12 with 2026-11
unreconciled. Fresh-load check: every room's arrangement equals the approved values; no bills or
payments created (no December bills). Database check: bills, payments, expenses, maintenance,
mortgages, policies on the apartment tables and both accounts unchanged; rooms and settings
differ only by the arrangement field and the starting-balance key, and only in the owner account;
the second account is unchanged and unmanaged; no bill carries an arrangement yet; no bill
references another account's room. Room-level values and evidence are private
(`release-2026-12-09/g6/`).

Business rules kept outside Phase 1 (no development task): metered commercial water is not
modelled (water set to 0 = no charge generated; add as a reviewed extra once rate and meters are
confirmed); per-person rent uses the person count entered on each bill; a transient room without
recurring rent uses a zero placeholder with rent held; a rent-bearing room without a due day keeps
its rent held; the electricity payment day falls in the month after the reading.

Observed during the window, not part of this release: a separate laundry project applied its own
`laundry_`-prefixed tables, policies, functions and triggers to this shared Supabase project.
They do not touch apartment tables; the apartment data hashes confirm it. The G2/G3 backups predate them.

### November 2026 due-date correction, 2026-12-10: PASSED

TASK-018 merged to `main` (`3fbf87b`) and live on GitHub Pages (page byte-identical to the commit).
Owner-approved November rental due days applied to the owner account's 18 November bills through the
app's Correct due date control: 12 dated, 6 Not confirmed. Database check before/after: every table
except settings identical (bills, payments, rooms and the rest); settings identical once the corrections
key is removed; the second account's settings unchanged. Values and outputs are private
(`november-due-correction-2026-12-10/`).

## Rollback

| After | Action (separate approval) |
|---|---|
| G1 | Update any tool found in the audit with the new password. |
| G3 | No data rollback. The new columns are nullable and unused by the old app; leave them. If restore is ever needed, restore to an isolated target and reconcile; never restore over live receipts. |
| G4 | `DROP TRIGGER apt_phase1_stale_client_guard ON public.rooms;` (and bills, payments, settings), then `DROP FUNCTION public.apt_phase1_stale_client_guard();` — schema only. |
| G5, before G6 | Push a revert commit on `main` restoring `8dec264`'s tree; phones reopen. |
| G6 | Prefer fix-forward. Rolling the app back after configuration leaves the old app blocked from managed records by the guard, by design. |

Phase 2 and Phase 3 remain deferred.
