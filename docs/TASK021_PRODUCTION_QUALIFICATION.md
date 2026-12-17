# TASK-021 production qualification

Reviewed code bfb6496, metadata head9cf7a71. Qualification branch task-021-qualification.
No application or migration changes authorized. No production migration or deployment.

| Gate | State | Evidence |
|---|---|---|
| Live schema, grants, API and RLS | BLOCKED | No Supabase connector; secure access requested |
| Protected production backup and isolated recovery | BLOCKED | Requires live database access |
| Migration on production-matching environment | BLOCKED | Must inspect actual schema first |
| Financial before/after counts, totals and fingerprints | BLOCKED | Must capture live baseline and restore |
| Explicit November/December workflow scenarios | PASS locally, synthetic only | Two qualification tests pass; existing25 ledger tests pass |
| Mobile/Messenger | Local automated recheck passed; physical devices pending | Existing responsive/200% and copy tests rerun; REVIEW.md |
| Rollback | Proposed; recovery rehearsal pending | Application rollback retains additive facts table; never erase source history |

Current recommendation: NO-GO pending qualification. Earlier local review is not production qualification.
Secure credentials and private backups must remain outside repository/vault/logs. Database operations
against production must be transaction read-only; backup export is read-only. Do not create production
roles, apply SQL, generate bills, change payments or reallocate handovers. The eventual consolidated
approval covers only an explicitly scoped migration/release after evidence passes all gates.

## Read-only production probes
Public embedded anon key was used only in memory, never printed or persisted. GET /rest/v1/ returned401;
GET /rest/v1/rooms?select=id&limit=1 returned200 with zero rows. These establish limited public API
reachability only; zero rows do not prove owner policies or mean the account has no rooms. No owner
session, catalog/schema access or backup access was obtained. Secure DB/session requests timed out.
No live row counts, monetary totals, permissions or deployed PostgreSQL version verified this run.
No production backup created; no recovery or production-matching migration claimed.

## Local scenario evidence
Two new synthetic tests pass, in addition to25 existing ledger tests. November bill paid December5
appears in December with November reference and existing settled bill unchanged. An expense recorded
in November but explicitly confirmed paid December3 appears as December apartment outflow; original
source is unchanged. Weekly and superseded/corrected handovers do not add collections twice. Mom
remittance is external cash out, personally funded expense does not reduce apartment cash until its
reimbursement, and reimbursement is not a second expense. Unknown dates remain undated and Messenger
text says Not verified. November closing and December closing reconcile from the original opening;
a separately entered December opening equal to November closing produces the same result. This does
not claim automatic creation of monthly opening facts or live reconciliation of November balances.
Initial fixture lacked caretaker attribution, causing a legitimate handover discrepancy; corrected
fixture attribution (not application code) before the two new tests passed. Existing25 tests passed
in the combined initial run; final two new tests passed after fixture correction.

## Recovery / rollback gate
Before GO: obtain a transaction-consistent read-only export including public schema, policies/grants,
financial tables, settings, current and superseded handovers and relevant owner identities. Encrypt
and restrict access outside Git/vault; record non-secret checksum and baseline manifest. Restore into
an isolated environment with production-matching PostgreSQL/extensions/roles and API configuration;
compare every financial table's per-owner counts, cent totals and stable fingerprints. Apply the
unchanged proposed migration there only, repeat comparisons, test actual owner/foreign/anonymous API
permissions and inserts/corrections/concurrency using synthetic accounts, then rehearse restoring the
export and compare again. Production SQL execution remains unauthorized. Never use credential-bearing
auth exports as ordinary evidence or copy production secrets to test clients.
If later released: revert application first and retain the additive table/events. Preserve facts
recorded after release with a new protected backup before any recovery. Disable event inserts only
under separate incident authorization. Never drop the table, discard remittances or restore an old
whole database over newer financial records as a routine rollback.

Consolidated recommendation: **NO-GO**. Secure live access, protected backup/recovery, production-matching
migration, before/after source baselines and real authenticated API qualification remain unverified.
No consolidated release approval is requested until all qualification gates pass.

## Resumed qualification — owner-supplied live inspection
The owner supplied a ChatGPT read-only baseline captured2026-12-15T18:41:00Z for both accounts and
reported PostgreSQL17.11, owner-scoped RLS on existing apartment tables, and owner SELECT/INSERT on
cash_handovers. This is externally verified evidence supplied by the owner, not a new Codex query.
Exact supplied counts/cent totals are stored in a restricted DPAPI-encrypted baseline outside Git/vault:
%LOCALAPPDATA%/ApartmentManager/qualification/task021/baseline-20261215T184100Z.dpapi.
Encrypted SHA256:4807C65E47E005FCFF0A0C385DA3F006ADA0E449410B2887DA5D650B62C421DE.
Protection/decryption roundtrip passed; this file is NOT a database backup and does not establish
recoverability of production. DPAPI CurrentUser recovery depends on this Windows account/key material;
it is not an independently portable disaster recovery copy. Initial ACL setup needed a corrected SID
literal; no baseline contents were written before ACL restriction succeeded.

Completed local tests are retained and not rerun merely for resumption. Application and migration
must remain identical to reviewed code. The baseline must be refreshed in a consistent read-only
snapshot immediately before any eventual approved production migration; compare source counts,
cent totals and row fingerprints before/after, not only the aggregate user-supplied totals.

### Existing authentication checked
No Supabase MCP tool is currently exposed to this agent. Supabase CLI/psql/pg_dump are not on PATH;
Docker is available for isolated tools. The configured default browser profile redirects the exact
project dashboard to sign-in; the check tab was closed. No credential/config files were read and no
credentials were copied from ChatGPT or another provider. ChatGPT's connected session is not available
through this agent's current tool set.

### Single consolidated secure setup
Two secure-entry cards are requested as one batch, without automatic retries:
1. Existing production database connection URI from the project's Connect panel, with minimum existing
   read access to relevant public tables and PostgreSQL catalogs. Do not create a new production role
   or reset a password as part of qualification. All production sessions must enforce read-only
   transactions and TLS; never put URI/credentials in process arguments, logs or evidence.
2. A short-lived access JWT for the owner's ordinary apartment account, supplied only through secure
   input. No refresh token or service-role key is needed. It authorizes only owner-scoped REST reads
   and negative cross-owner queries; it does not authorize signing in as the other household account.
Revoke temporary access/expire the session after the qualification window. If existing OAuth Supabase
MCP is made available here instead, project-scope it to hvaxkpkplvvsmdyeptci with read_only=true and
reuse OAuth rather than copying its credentials. That can satisfy catalog checks but is not by itself
proof of an ordinary user's REST permissions or a verified consistent recoverable backup.
Official setup reference: https://supabase.com/docs/guides/ai-tools/mcp .

### Exact remaining secure-access dependency map
| Check | Required access | Production operations |
|---|---|---|
| Migration compatibility | Catalog SELECT for columns/defaults/constraints/indexes/functions/extensions/roles/grants/policies | Read-only |
| Recoverable pre-migration backup | Consistent read-only export of public schema/data and applicable roles/grants/owner identities | Read-only export to encrypted restricted storage |
| Fresh before-migration baseline | All relevant table SELECT plus read-only consistent snapshot | Read-only; refreshed immediately before approved migration |
| Authenticated live API | Ordinary owner's short-lived access session; public project key is already in app | GET/HEAD only; no create/update/delete |
| Production-matching migration | Verified schema/config and protected export above, PostgreSQL17.11 isolated runtime | Restore/apply/write ONLY in separate nonproduction environment |
| Restore and postmigration source equality | Isolated runtime and export; no additional live credential | Local counts/cent totals/fingerprints and restore rehearsal |
| Full two-owner new-table security/concurrency | Synthetic authenticated identities and exact deployed policies cloned locally | Local API writes only; never production inserts |

Counts/RLS assertions alone do not supply exact DDL, function definitions, explicit grants, API
exposure or a consistent recoverable export. No new production verification, backup or matched
migration is claimed until those checks execute successfully. Release recommendation remains NO-GO.

## Secure-input receipt and validation update
Both reopened secure-entry files were saved despite the interrupted tool display and remain available.
Checked only scoped credential format/use; secret values were never printed or copied into evidence.
Database input contains a PostgreSQL URI but is not parseable as a usable connection string.
API input is a Supabase management personal access token, not an ordinary apartment-session JWT.
Attempted exact-project GET and read-only SQL endpoints with that token: all returned HTTP403 with
insufficient privileges. Used only GET and SELECT with API read_only=true / read-only query endpoint.
No credential files outside the explicit secure inputs accessed; no production mutations performed.
No backup or matching-environment rehearsal claimed. Qualification remains NO-GO pending a usable
existing connection and project-authorized access; no automatic new secret prompts or role changes.

## Qualification run 2026-12-17 (claude2) — all gates executed
Access: one secure input (existing database connection string; password used only in memory, file
deleted after use). Every production session was a read-only transaction through the session pooler.
No production write, role change, migration or deployment. Private evidence (backup, fingerprints,
outputs, screenshots): private-data/apartment-manager/task021-qual-2026-12-17/ (contents private).

| Gate | Result |
|---|---|
| Live schema compatibility | PASS. PostgreSQL 17.11; no cash_ledger_* relation or function; referenced columns present with expected types (id text, user_id uuid, amount numeric); auth.uid() reads request.jwt.claims; hashtextextended, advisory locks present; READ COMMITTED default. Default privileges grant new tables to anon/authenticated; the migration's REVOKE ALL removes them (confirmed after rehearsal). ensure_rls and pgrst event triggers present and compatible. |
| Live RLS / permissions | PASS. As the owner account (authenticated role, read-only): only own rows visible in payments, expenses, mortgages, handovers, bills, rooms; zero foreign rows. anon: 0 payments (RLS), cash_handovers permission denied. |
| Financial baseline | PASS. Counts and cent totals for bills, payments, expenses, mortgages, rooms, settings, handovers, maintenance equal the owner-supplied 2026-12-15 baseline exactly; per-account row hashes recorded privately. |
| Protected backup | PASS. pg_dump -Fc of public+auth, 40 table-data entries, SHA-256 recorded privately. |
| Recovery | PASS with procedure finding. Restored into isolated Supabase Postgres 17.12: counts, totals and row hashes identical to production. Finding: a plain restore leaves tables created by the restorer with Supabase default grants (anon/authenticated ALL) and a pre-created auth schema without its ACL. Recovery procedure therefore adds two steps: re-apply production table grants (generated read-only from the production catalog) and the auth schema ACL. After them, policies, grants, RLS flags and triggers diff identical to production. |
| Production-matching migration | PASS. Unchanged migration (reviewed commit 5301bfe) applied to the restored copy: COMMIT; source data identical before/after; new table RLS on, authenticated SELECT+INSERT only, no anon, no UPDATE/DELETE; rerun fails closed. |
| Database integrity on real data | PASS 25/25: owner isolation, forged owner, update/delete/anon denied, remittance/date validation, foreign source and link rejection, personal-funding then reimbursement order, concurrent reimbursements cannot exceed the expense, annotation of the current handover line accepted and of the superseded one rejected, correction reason and single correction, source records unchanged. |
| Authenticated API (PostgREST v16.6 on the copy, disposable JWT secret) | PASS 13/13: owner-only reads, anon refused, owner insert 201, same-id retry 409 (no duplicate), forged owner refused, PATCH/DELETE refused, invalid fact 400, existing payments/handovers API unchanged, per-account visibility. |
| Real-data ledger, Nov/Dec | PASS. December dated collections equal the account's payments exactly (handover cash not added); rows keep the November bill reference; only the current handover version is used; unallocated electricity and reported deductions are listed as reported only; the reported difference, two snapshot mismatches, unconfirmed historical dates, unknown expense funding, undated prior transfers and unknown opening are flagged; balance stays Not verified. November: no dated collections. Cross-month reconciliation with confirmed data remains covered by the synthetic tests. |
| Mobile | PASS (layout): no horizontal overflow at 320/390/1366 with real data. Physical device check still recommended. Cosmetic: the Review button wraps on desktop; the phone page is long (all rows and warnings). |
| Messenger report | FINDING. Correct figures and flags, but with real data it is 60 lines; its 27 Unresolved lines name internal record ids (which embed the account id) instead of room/date labels. Not suitable to send to a family member as is. |
| Rollback | Confirmed: revert the app first; keep the additive table and its facts; restore only into a separate database using the procedure above; never drop the table or restore over newer records routinely. |

Recommendation: CONDITIONAL GO. Database migration and security qualify. Before release, either fix the
Messenger Unresolved labels (small display-only change plus re-review) or accept the report as an
internal checklist for now. Refresh the baseline in a read-only snapshot immediately before migrating.

## Messenger report fix and recovery procedure (owner Option 1, 2026-12-17)
Owner approved Option 1: fix the Messenger report, re-review, then release under this procedure.
Fix is presentation only (cashMonthText and one CSS rule); deriveCashLedger, SQL, schema and
accounting rules unchanged. The report now has sections: collections by payment date grouped into
this month's bills, earlier months' bills and advance payments (each line shows the payment date
and the bill month separately, with room numbers); itemized expenses with funding in plain words;
caretaker handovers as transfers with expected/received/difference; money given to Mom; opening and
remaining (Not verified yet unless verified); and a plain-language "Still to confirm" summary with
counts and amounts marked unconfirmed. No record ids. Detailed findings stay in Cash Ledger →
Needs review. Real data (local copy of the owner's rows, private): December 33 lines, November 31,
no internal ids; the Review button no longer wraps (44px at 320/390/1366).

### Required recovery procedure (restore of the protected backup)
1. Restore only into an isolated Supabase Postgres container bound to 127.0.0.1; no PostgREST, API
   gateway or published port until step 5 passes. A restored database is never publicly accessible
   before security verification.
2. drop schema auth cascade; create schema auth authorization supabase_admin; then pg_restore -n auth,
   then pg_restore -n public, both as supabase_admin.
3. Permission restoration (required): run the generated grants script, which first REVOKEs ALL on
   every public table from anon and authenticated and then re-applies the production table GRANTs
   (generated read-only from the production catalog before the backup).
4. Permission restoration (required): restore the auth schema ACL:
   GRANT USAGE, CREATE ON SCHEMA auth TO supabase_auth_admin, dashboard_user;
   GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role, postgres;
5. Security verification: diff sorted policies, table grants, RLS flags and triggers against the
   production capture; compare per-owner counts, cent totals and row fingerprints. Any difference
   stops the procedure.
6. Only then expose the restored database to an API, and only for the authorized recovery purpose.
Production rollback remains: revert the app first, keep cash_ledger_events and its facts, never
drop the table or restore over newer records as a routine step.

## Release 2026-12-17 (claude2) — owner consolidated approval, Option 1
| Step | Result |
|---|---|
| Review of the Messenger fix | APPROVED (fresh context), recheck of should-fixes APPROVED |
| Baseline refresh (read-only) | Identical to the qualification fingerprint: per-owner counts, totals and row hashes |
| Fresh protected backup | pg_dump -Fc public+auth, 40 table-data entries, SHA-256 recorded privately |
| Migration | Byte-identical to reviewed file; COMMIT |
| Verification | Table present; RLS on; policies ledger_owner_read (SELECT) and ledger_owner_insert (INSERT) for authenticated; grants authenticated SELECT+INSERT only; anon none; no UPDATE/DELETE; trigger enabled; 0 rows; source fingerprint identical after migration |
| Anonymous REST | GET and POST refused (42501); trigger function not exposed as RPC; payments still returns [] for anon |
Note: like other functions in this project, the trigger function carries Supabase's default EXECUTE grant
for API roles; direct calls are impossible (trigger functions run only as triggers) and it is not
exposed through the API (verified). Informational, no action.

