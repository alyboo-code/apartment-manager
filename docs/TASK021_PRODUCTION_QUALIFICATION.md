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
