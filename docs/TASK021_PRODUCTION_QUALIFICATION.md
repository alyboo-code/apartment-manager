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
