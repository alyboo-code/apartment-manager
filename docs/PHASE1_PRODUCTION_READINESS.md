# Phase 1 production readiness packet — TASK-013

Prepared 2026-12-07 from local implementation `9866484`, on `task-013`. This is a
review artifact. No migration, account configuration, production write, deployment or release
is authorized by this packet. No connected database tool, credential access or live query was
available. SQL below has **not executed against PostgreSQL**. Phase2/3 remain plans only.

## Evidence and current decision

The implementation's independent local approval is recorded in `REVIEW.md`; the immutable
`9866484` TASK-012 contract still says `review`. Preserve that original commit/branch. A fresh
readiness reviewer must reconcile TASK-012 to `approved` on this readiness branch based on its
recorded final review; never `done`, never infer production readiness from the bookkeeping fix.
TASK-013 needs its own independent review. Main/release remain human-held.

Latest owner-supplied deployment facts, **not independently verified here**:

| Surface | Reported state | Required evidence |
|---|---|---|
| One account | 21 units,18 bills,7 payments totaling28,250, unchanged | Exact owner parameter; private before/after counts and totals for all seven tables |
| Security | Owner RLS intact on all seven tables | Policy roles, USING/WITH CHECK, RLS flags, ownership, table/column grants, constraints unchanged |
| Additive columns | `rooms.management` and `bills.arrangement` absent | Fresh column/default/type inspection immediately before execution |
| Existing opaque field | `rooms.data` nullable JSONB default `{}`;8 nonempty rows | Preserve every exact JSONB value, SQL NULL distinction, default and nullability |
| Orphan receipts |8 across the database previously reported | Preserve exact receipts; compare global missing IDs and cross-owner matches separately |

Do not treat older `docs/PHASE1_COMPATIBILITY.md` statements that `rooms.data` is unknown as newer
deployment evidence. These updated facts are supplied evidence, still subject to inspection.
Counts alone do not prove preservation. Full typed JSONB comparison inside the proposed transaction
protects every existing row across all seven tables and all owners, including notes, snapshots,
references and opaque data. Private SHA-256 fingerprints provide separate before/after evidence.

## Reviewable execution order (future separate authorization)

1. Obtain exact project identity, deployed PostgreSQL version and a separately authorized operator.
   Review actual catalog output and drift. No canonical `supabase-schema.sql` rerun: it changes
   policies and defaults beyond this scope. Do not install tools, read credentials or configure MCP
   merely to complete this packet.
2. Verify protected backup availability and recovery in isolation as described below. Record the
   recovery point, scope, restore test and retention privately. Stop if recovery is unverified.
3. Review all active browser/PWA versions and service-worker caches with the owner. Arrange a short
   maintenance window with devices closed and no pending writes. Review each old `apt_outbox`
   privately; never discard/replay it blindly. Clear pending operations through a separately approved
   reconciliation. Devices that were offline may still contain stale queued payloads.
4. Run [preverification](sql/phase1-preverification.sql) with authorized read-only access. Supply the
   exact UUID in the parameter CTE privately. NULL returns zero counts with
   `owner_parameter_supplied=false`; that is **missing evidence**, not an empty account. The private
   output includes row identifiers/owner UUIDs; do not commit or paste it into public review artifacts.
   Database-wide checks require full authorized visibility; RLS-limited results prove only visibility.
5. Obtain separate approval for the exact [transaction](sql/phase1-migration.sql). This file is a
   proposed SQL artifact under `docs/sql`, not registered CLI migration history. Registering or
   executing a production migration belongs to later authorized work. Execute the entire file in
   one privileged session without autocommit splitting or continuing after any error.
6. The transaction locks rooms/bills for the additive DDL, blocks writes to the remaining five tables
   for a consistent full-row comparison, bounds lock wait5s and each statement60s, validates missing
   columns and the narrow reported owner-RLS contract, then snapshots original rows/catalog metadata
   in temporary tables only. It adds exactly two nullable JSONB columns with no defaults, backfill,
   persistent functions, policy, grant or constraint changes. It compares both EXCEPT ALL directions,
   original columns/defaults/ACLs, table owner/RLS/ACLs, policies, constraints and indexes, and asserts
   all new metadata remains SQL NULL before commit. Temporary private values drop on commit.
   Any differently shaped policy/default/type is a stop for inspection, not permission to repair it.
7. Immediately run [postverification](sql/phase1-postverification.sql) before reopening clients.
   Compare private before/after outputs by table/owner/ID: exact same original-row hashes, data
   hashes/null markers, counts, payment sums, reference audits, ownership, policies, existing grants,
   defaults and constraints. Only the two new nullable/no-default columns may differ. Investigate any
   new nonnull metadata. External snapshots are taken in separate transactions: concurrent legitimate
   writes would invalidate a simple equality claim, hence the maintenance window.
8. Separately verify real PostgREST schema visibility and owner isolation in a disposable/staging
   project with the exact catalog/version, using two test owners and no real records. Prove old/new
   API reads and ordinary upserts retain omitted/unknown fields and RLS rejects cross-owner writes.
   Review stale queued old-client operations and concurrent-device settings/row overwrites explicitly.
   No fixture stub can establish these database/API behaviors. Existing missing-column rejection
   must remain visible if schema visibility has not caught up; never strip fields to claim success.
9. Before any metadata use, complete the private account preview below, update all known clients,
   obtain owner configuration approval, independent readiness approval, and separate held release
   approval. Physical mobile/printer checks from TASK-012 remain open. Migration alone creates no
   arrangements, dates, financial records or baseline configuration.

## Protected backup and recovery

The operator first checks actual [provider backup/PITR](https://supabase.com/docs/guides/platform/backups)
availability, retention, latest usable recovery
point and restore scope. Availability is account/plan specific and unverified here. A provider backup
is usable evidence only after an isolated recovery test confirms schema, all seven tables, owners,
policies/grants, original data and row totals. Do not assume application JSON export contains
`rooms.data`, auth ownership or SQL security definitions. Keep an authorized complete logical/schema
backup as required by the verified recovery method; credentials and invocation are outside this gate.

Store backups, query outputs and room-note exports in an owner-approved protected location outside
the repository, GitHub, shared vault and Graphify indexes. Verify the artifact can be opened/restored,
record checksum/access/retention privately, and restrict temporary SQL/session logs. Do not create
public persistent snapshot/backup tables. No backups or private exports are created by this packet.

If the SQL errors or times out, stop and issue `ROLLBACK` in the same session; do not run later
statements or retry with weakened guards. PostgreSQL transactional DDL should leave neither column
after an aborted whole transaction; inspect catalog and private fingerprints to verify that outcome.
If connection loss makes commit outcome uncertain, inspect first; do not rerun blindly.

After successful commit, the schema-only rollback is to disable Phase1 metadata use and leave the
nullable columns unused. No DROP, metadata deletion, financial reversal, canonical-schema rerun or
blind application Restore. Older HTML preserves loaded opaque fields in the bounded tests below,
but old queued rows/concurrency remain a release hold. Prefer a reviewed forward fix after isolating
the cause. If data recovery is necessary, restore to an isolated target, reconcile every later live
row/payment with owner approval, and design an explicit recovery transaction. Never restore an old
database over live receipts/new rows merely to undo two additive columns.

## Older-client compatibility evidence and limits

`tests/older-client-compatibility.spec.js` loads `git show 8dec264:index.html` through test-only
HTML routing, using the established CDN stub and SRI removal. The production file is untouched.
Two cases use new columns as SQL-NULL-shaped JSON null and as populated JSON objects; both contain
exactly eight synthetic opaque `rooms.data` rows including a different owner's row.

The tests check same-owner `select('*')` reads, no startup writes, loaded bill arrangements and room
management preserved, then an ordinary `saveRoom` phone edit: one same-owner room payload retains
all unknown/opaque fields and all seven fixture tables otherwise remain unchanged. Reload preserves
the payload; no financial writes or outbox operations occur. The original old client spreads the
loaded row in `saveRoom`, and `rowPayload` stamps its owner; this explains the bounded roundtrip.

The stub replaces a matching row with the submitted payload. This proves the actual old browser
submits the loaded metadata, and exposes omission in that particular path; it does **not** prove
PostgreSQL/PostgREST omitted-column semantics, constraints, schema cache, RLS, atomicity, or actual
network persistence. No real database test, offline stale-client queued-write test, concurrent stale
row test or restored-client test was executed. An old client that loaded before new metadata existed
may submit stale rows, and an old client can overwrite newer loaded metadata/settings. Review and
update those clients/queues before enabling metadata. Other historical client versions are untested.

## Private account preview prerequisite

The parent task received an owner-supplied private room-note export and generated its private
JSON/Markdown preview outside Git/vault, preserving every room ID and opaque data value. This public packet contains no export values or tenant identities.
The exact owner UUID and prospective effective period still require confirmation. Existing synthetic
examples use defaults and cannot establish actual dates. The private review table must use existing
room IDs: physical display number; current/history;
occupied/vacant/reserved; regular/transient/caretaker; away; prospective rent terms; rental due day;
reading day; electricity deadline (unconfirmed allowed); deposit reminder; source and ambiguity.
Do not copy that table, tenant names, notes, UUIDs or financial exports into GitHub or shared notes.

**TASK-014 update (2026-12-07):** the blocker below is fixed locally on `task-014`, pending fresh
independent review and held human merge. Unknown rental days are stored as null and display
"Not configured"; rent-bearing terms without a day bill utilities with rent held out, empty-terms
managed rooms create no bill, neither falls back to legacy; free rent/caretaker need no date (D-049).
**Rollout hold:** the current production client (8dec264) ignores arrangements and prices from the
room's stored rent. If an old phone re-saves a held-rent bill it silently adds the legacy rent and
shows the legacy 5th. Update and reload every device before any rental day is left blank.

**Stale-client protection (TASK-015, D-050):** device updates are no longer the only safeguard.
[phase1-stale-client-guard.sql](sql/phase1-stale-client-guard.sql) adds database triggers that reject
API writes touching managed rooms, arrangement bills, payments on those bills, or the Phase 1 baseline
unless the request's X-Client-Info carries `apt-manager-phase1/1`, which only TASK-015+ clients send.
Old phones get the loud "NOT saved: Outdated Apartment Manager version" warning; unmanaged legacy
records keep working. Writes queued by an older app replay with the legacy header after upgrading, so
they are still judged. Non-production evidence: 20/20 ([nonprod/README.md](sql/nonprod/README.md)).
Required order: migration -> guard -> deploy TASK-015+ client -> verify hosted header passthrough ->
configuration. A stale client can still overwrite unmanaged rows and its own last-write-wins settings
fields other than the baseline; that is unchanged legacy behavior.

**Prospective configuration month (owner confirmed 2026-12-07): December 2026.** Baseline
`confirmedFrom: 2026-12`, `unreconciledPeriods: [2026-11]`. No retrospective recalculation and no
automatic November carry-forward: December arrangement bills start with previous balance 0
(carryBlocked) and November bills stay exactly as recorded. Not yet applied to the live account.

**Open before configuration (TASK-015 review should-fix):**
1. Addressed on branch task-016 (held, not deployed): a guard-refused op is marked `outdated`, is
   never retried, and is shown in red in the tap-to-review panel naming the room, bill or payment.
   The owner can review or copy its details and discard that one op after confirmation; the record
   is then reloaded from the server and other still-valid queued edits are re-applied. Note: until
   it is discarded, a red op still blocks arrangement saves on that device by design.
2. Addressed on branch task-016: the `apt_local_db` legacy backup upload is sent under the legacy
   client identity, so the guard refuses old data for protected records; refused rows are held for
   review instead of becoming trusted.
   TASK-017 (held, not deployed): queued ops never sync under another account (held until that
   account signs in; ownerless older deletes are kept unless they remove a row of this account), the
   badge counts only this account's changes, and the ownerless backup uploads only after the
   signed-in owner explicitly confirms it belongs to their account.

Known, accepted for release (TASK-017 review should-fix, not built under the freeze):
- An unmatched ownerless older delete stays red and blocks refresh and arrangement saves on that
  device until discarded (only deletes queued by versions before TASK-016).
- Bill Sheet note/preference saves still pause while another account's op is held on the device.
- The backup prompt lists rooms, bills, payments and expenses; upload also writes maintenance,
  mortgage records and this account's settings from the backup (pre-existing behaviour).
- The backup prompt repeats on each page load until uploaded; same-user re-sign-in without reload
  does not re-prompt.

**Release procedure (2026-12-09, Free plan, no staging):** see [PHASE1_RELEASE_RUNBOOK.md](PHASE1_RELEASE_RUNBOOK.md); it supersedes the execution order and staging steps here.

**Phase 1 development is frozen after TASK-017 (owner decision, 2026-12-09).** Next are the release
gates, in order, each separately approved: hosted compatibility verification on staging, production
backup and point-in-time restore verification, then the migration and deployment approval gates.
Phase 2 and Phase 3 remain deferred.
3. API calls with the service_role key and no marker are also rejected; maintenance must use SQL
   sessions or send the marker.
4. Verify on staging that hosted Supabase passes the extended X-Client-Info value to PostgREST. Non-production PostgreSQL/PostgREST execution
evidence: [nonprod/README.md](sql/nonprod/README.md). Original blocker text retained for history:

**Configuration blocker (historical):** `validTerms` requires `rentalDay`1..31 even for free rent. A null day
invalidates management; `terms:[]` is accepted but `termsFor` returns null and `computeBill` falls
back to legacy rent and the legacy5th-day deadline. That is not a neutral financial hold. The
additional synthetic regression proves this limitation without making writes. An unresolved/no-rent
row must remain unconfigured until the owner supplies valid terms or a separately authorized,
reviewed application change supports an explicit safe hold. Do not invent a date, borrow one from
another room/history row, or use empty terms to imply that billing has stopped. This gap blocks
account configuration/deployment; it does not authorize application changes in TASK-013.

Minimal private read-only export after exact owner UUID is supplied:

```sql
BEGIN READ ONLY;
WITH params AS (SELECT NULL::uuid AS owner_id)
SELECT r.id,r.number,r.status,r.active,r.tenant,r.type,r.persons,r.rent,
       r."moveIn",r."moveOut",r.notes,r."depositNotes"
FROM public.rooms r JOIN params p ON r.user_id=p.owner_id
ORDER BY r.number,r.id;
COMMIT;
```

If notes reference dates with no month/year, separate rent/electricity terms, conflicting identities
or ambiguous current/history status, mark each unresolved and ask for that exact decision. Reading
day25 is never automatically a payment deadline. Preserve confirmed occupancy rules from TASK-012;
never infer identity by room number. No automated notes-to-transactions, November carry, historical
reconciliation, bill generation, allocations or Phase2/3 work is authorized. Configuration requires
a separately reviewed preview and owner approval. Ambiguous dates remain unconfigured, not guessed;
account activation is additionally blocked until safe unconfirmed-date behavior is implemented and reviewed.

Sources checked 2026-12-07: [PostgreSQL ALTER TABLE](https://www.postgresql.org/docs/current/sql-altertable.html),
[Supabase upsert](https://supabase.com/docs/reference/javascript/upsert), and
[Supabase changelog](https://supabase.com/changelog.md). No client-library or CLI upgrade adopted.
