# DECISIONS

## D-008 — Opt-in management and frozen prospective terms (TASK-012)

Use narrow additive nullable rooms.management and bills.arrangement jsonb columns with explicit
version/type validation. Deployed rooms.data is unknown and opaque; preserve it, never claim it
as our metadata container. No read-time tenant setup or migration. Missing columns remain rejected
writes with visible not-saved state; proposed migration is separately approved after drift inspection.

Existing room IDs and financial references remain exact. Physical numbers are display/conflict
groups, never person identities. Explicit occupancy, stay, away and history stay independent.
Future bills snapshot terms and dates in the property calendar; saved legacy bills are not converted.
An explicit per-account baseline excludes unverified carry on opt-in bills. A combined payment has
no trustworthy component allocation, so new reminders state Needs review instead of inventing
component paid/overdue status. Phase2 transactional allocations and Phase3 normalized unit/tenancy
and transfer identity remain separately reviewed future work. This high-risk local task requires
independent review and held human release; no migration/deploy authorization is implied.

Verify: index.html contains "function phase1Snapshot"
Verify: index.html contains "function managementOf"

> ADR-lite. One entry per **non-obvious** choice made or reversed. Reference the task ID.
>
> Not every choice belongs here. A decision earns an entry when a future reader would
> otherwise ask "why on earth is it done this way?" — or worse, "fix" it.
>
> Optional `Verify:` line(s) on any entry are a machine-checkable pointer:
> `Verify: <file> contains "<literal text>"` or `Verify: <file> does not contain "<literal text>"`.
> Run `tools/Verify-Decisions.ps1` to check every one against the current code. Add one when a
> decision's correctness depends on something specific enough to name (a guard clause, a call site) —
> not every entry needs one.

## D-001 — No framework, no build step

**Decision:** The entire application is one file — `index.html` — containing markup, CSS, and
~169 vanilla JS functions. No framework, no bundler, no module system, no build step. The only
external runtime dependency is the Supabase JS client from CDN.

**Why:** The app is maintained by one person, and the deploy story is "the file is the artifact" —
what runs in production is exactly what is in the repo, with nothing in between to misconfigure or
to go stale. There is no build to break, no dependency tree to rot, no version skew between source
and bundle. Debugging in the browser lands on the real code. For a single-file CRUD app over seven
tables, a framework would add a toolchain to maintain without removing work that is actually hard.

**Consequences:** `index.html` is ~220KB and growing — grep for anchors rather than reading it
whole. No JSX, no imports, no npm packages: new capability arrives as either vanilla JS or a
CDN `<script>` with an SRI hash and a `connect-src` entry in `_headers`. Reversing this is a
deliberate architecture change requiring a new decision entry, not a convenience taken mid-task
(Hard Rule 9).

## D-002 — Per-row writes, never whole-db

**Decision:** All writes go through `persistUpsert()` / `persistDelete()`, one row at a time.
`bulkReplaceCloud()` and `replaceCloudWithDb()` are the only exceptions, reachable solely from an
explicit user-initiated Restore.

**Why:** This replaced an earlier scheme that mirrored the whole `db` into localStorage
(`apt_local_db`) and pushed it wholesale. That scheme let a stale device overwrite newer data and
resurrect rows another device had just deleted — silently, with no error surfaced. Per-row writes
make granularity the safety mechanism: two devices editing different rooms cannot conflict, and a
stale device can only clobber the exact row it touched.

**Consequences:** There is no "save everything" button and there should not be. `saveWithFallback()`
survives only as a legacy alias degrading to a cheap outbox flush. `syncLocalBackup()` performs the
one-time migration off `apt_local_db` and then deletes the key. Codified as Hard Rule 3.

Verify: index.html contains "async function persistUpsert"

## D-003 — Offline and rejected writes are never conflated

**Decision:** `classifyWriteError()` splits write failures into transient-offline (queue quietly,
retry) and server-rejected (queue *with* a `hardError` and raise the red `⚠ NOT saved` badge).

**Why:** A missing database column once stayed invisible for an extended period because every
failed write reported "Saved offline" — the app looked healthy while data was going nowhere. An
error that retrying will never fix must be loud, because the user's only alternative signal is
noticing months later that a bill is missing. This directly serves north-star goal #1.

**Consequences:** Every new write path must route through `persistUpsert()` / `persistDelete()` to
inherit the classification. Any code that catches a write error and shows a generic message
re-introduces the bug. Codified as Hard Rule 6.

Verify: index.html contains "function classifyWriteError"

## D-005 — Tests stub Supabase rather than using a real test project

**Decision:** The Playwright suite replaces the Supabase CDN script with a test double
(`tests/support/supabase-stub.js`) via route interception, and strips the SRI `integrity`
attribute from that one `<script>` tag in the *served* HTML. `index.html` on disk is never
modified and ships with SRI intact. A `package.json` exists solely to run Playwright — the app
still has no build step (D-001).

**Why:** Every bug worth catching in this codebase is a *failure* mode — a dropped connection
mid-read, one table out of seven rejecting, a server refusing a write. A real Supabase project
cannot be made to fail on command, on the fourth of seven parallel queries, deterministically,
every run. The stub also keeps credentials out of the repo, removes shared remote state that two
runs could race over, and lets the suite finish in about eight seconds offline.

The SRI strip is not optional: substituting the CDN response necessarily fails the integrity
check and the browser blocks the script, which is correct behavior. Stripping it in the served
copy is the narrowest possible workaround, and the fixture throws a loud error if the tag ever
changes shape rather than silently serving an app with no Supabase client.

**Consequences:** The stub must honour the real client's contract exactly, and one clause matters
more than the rest: **queries resolve, they do not throw** — a failed select gives
`{ data: null, error }`. A stub that threw would make the Hard Rule 4 bug look like correct code
and the entire read-failure suite would be worthless. Real client upgrades can drift from the
stub; `tests/smoke.spec.js` is the canary. `node_modules/`, `test-results/`, and
`playwright-report/` are gitignored; the suite itself is committed.

Verify: tests/support/supabase-stub.js contains "Queries RESOLVE, they do not throw"

## D-004 — Bills snapshot tenant name and room number

**Decision:** Each bill row carries denormalized `"tenantName"` and `"roomNumber"` copies, written
by `migrateBillSnapshots()`, rather than joining to `rooms` at render time.

**Why:** Rooms get deleted and tenants move out. A bill that renders as "(deleted room)" makes
payment history unreadable exactly when it matters — during a dispute about who paid what. The
snapshot is the historical fact; the room record is the current state, and they are allowed to
diverge.

**Consequences:** These fields look like normalization errors and must not be "cleaned up".
Renaming a tenant does not retroactively rewrite old bills — that is intended.

## D-006 — Responsibilities follow task role and risk, not provider identity

**Decision:** Human-authorized TASK-007 reconciles the fixed-role instructions. Either authorized
provider may plan, build, test or independently review. WORKFLOW.md defines lightweight interactive
requests and formal high-risk work. A builder cannot independently approve its own context's work.
Same-provider review in a fresh context is valid; correlated model blind spots are disclosed.

**Why:** Fixed provider lanes forced the human to coordinate routine work even though the existing
build/review adapters already support both engines and launch separate contexts.

**Compatibility:** Keep status: codex, task headings, branch conventions, commands, filenames and
phase-result messages. Existing file/test guards and release gates stay binding. High-risk work
(including this reconciliation) requires formal review and a held human merge. No canonical global
instructions or generated copies are changed. Earlier fixed-role and legacy workflow references
are superseded by this decision; application hard rules and existing queue approval policy remain.

Verify: WORKFLOW.md contains "status: codex is the legacy machine token"
Verify: AGENTS.md contains "The builder never assigns done or approved"
Verify: tools/CODEX_REVIEW_INSTRUCTIONS.md contains "Claude account 2 is excluded"

## D-007 — Monthly summary notes are distinct from bills and tenancy notes

**Decision:** TASK-009 stores monthly summary notes as an optional billSheetNotes array in the existing
account-scoped settings config. Each entry identifies a physical room number and YYYY-MM period, not a
bill id or tenant. No new schema/table or persistence path; use the existing per-row writer/outbox.

**Why:** A vacant room can have a note without any bill. Creating a zero bill merely to store a note
would change financial record selection. Existing room notes describe a tenancy and have no month key.
An array also avoids interpreting user-entered room numbers as object/prototype property names. The Notes
caller drains earlier queued account settings before newer writes, so recovered retry cannot replay an
older note over a newer one; unresolved sync keeps the current edit explicitly unsaved for retry.

**Tradeoff:** Notes inherit settings-row last-write-wins semantics, including concurrent/offline-device
conflicts. They do not introduce conflict resolution. Values and existing settings fields are preserved
by the note edit. Failed/queued writes remain distinct from confirmed cloud success. No live data change
is authorized by implementation; independent review and held release remain required.

The existing per-row writer returns true only after server acceptance and false after its existing
error/queue handling. This additive acknowledgement leaves old callers and write/outbox behavior intact;
Notes uses it instead of inferring cloud success from an empty queue (offline storage itself can fail).
An unretained offline draft stays editable with an explicit not-saved status and toast.

Verify: index.html contains "function getBillSheetNote"
Verify: index.html contains "async function saveBillSheetNote"

## D-049 — Unconfigured rental due dates hold rent, never fall back to legacy

**Decision (owner, 2026-12-07, TASK-014):** A rental day may be null, shown as "Not configured".
For rent-bearing terms without a day, the month still bills electricity, water and WiFi from the
configured terms and records the meter reading; rent is held out of the total (arrangement
rentHeld true, rentalDue null) and displayed "Not configured (held)". Rent for such a month is
added later only as a reviewed one-off charge, never automatically. Free rent and caretaker stays
need no rental day. A managed room with no terms has no configured rates, so no new bill is created.
Months before a room's first term keep legacy billing, as in the TASK-012 prospective design.

**Why:** Borrowing the legacy rent or the legacy 5th-day deadline for an explicitly managed room would
charge a tenant an unconfirmed amount on an invented date. Holding the whole bill would lose the
month's meter reading and electricity, which are configured independently of the rent date.

**Adding held rent later:** once the rental day is confirmed, open the held month in Billing and use
➕ Charge on that bill to add the confirmed rent as a labelled one-off charge; then set the rental day
for future months in Manage arrangement. A next-month bill that was already saved keeps the previous
balance it carried when saved; re-check it after adding the charge.

**Tradeoff:** A held-rent bill's total excludes rent, so the owner must add confirmed rent manually.
Bill status reflects recorded charges only: a held-rent bill whose utilities are fully paid shows
"paid" while its notice still says rent is held. Bill Sheet shows a note that rent totals exclude held
rent; the Reports rent total simply sums stored rent (0 for held months).
Terms written without a frozen stay fall back to the room's stay, as phase1Snapshot already does.

Verify: index.html contains "function rentHeldTerms"
Verify: index.html contains "function billingHeld"

## D-050 — Stale clients are stopped by the database, not by device updates alone

**Decision (TASK-015):** Clients identify their generation by extending the X-Client-Info header that
supabase-js already sends. Database triggers reject API writes touching Phase 1 records (managed rooms,
arrangement bills, payments on them, the Phase 1 baseline) without generation 1 or later. Outbox ops
record the generation that queued them; older ops replay with the legacy header.

**Why:** The service worker is network-first, but an app left open, an offline phone or an old queued
write still runs old code, and the current production client re-prices held-rent bills with legacy
rent and the 5th. A header the app already sends avoids a new CORS preflight risk.

**Tradeoff:** The marker is a version signal, not authentication; RLS remains the ownership control.
Old phones get a loud rejection and keep the write queued until reloaded. Hosted gateway passthrough
of the header value must be verified on staging before configuration.

Verify: index.html contains "apt-manager-phase1/"
Verify: docs/sql/phase1-stale-client-guard.sql contains "CREATE FUNCTION public.apt_phase1_stale_client_guard"

## D-051 — Rejected local writes are reviewed and discarded one at a time; old data stays old

**Decision (TASK-016):** A write the server refused stays queued and visible, naming the affected room,
bill or payment, until the owner discards that one op after confirmation. Discard only removes the
local queued copy, re-reads the record from the server and re-applies the device's other still-valid
queued edits. A refusal by the stale-client guard is marked outdated and is never retried. Queued ops
and the one-time legacy backup upload write under the client generation that produced the data.

**Why:** Clearing the whole offline queue by hand loses unrelated edits, and retrying a version refusal
forever only repeats the same failure. Uploading an old backup through the new app must not turn old
data into trusted data.

**Tradeoff:** The version marker is compatibility protection, not authentication or authorization;
RLS and the signed-in session still decide who may write. Discarded data is gone from the device, so
the panel offers review and Copy first. Restore from a backup file stays an explicit owner action
judged as the current app.

Verify: index.html contains "function discardOutboxOp"
Verify: index.html contains "bulkReplaceCloud({ gen: 0, quiet: true })"

## D-052 — Queued writes and the legacy backup belong to one account

**Decision (TASK-017):** A queued op replays only while its own account is signed in; another
account's ops are held and only counted. Deletes queued before owners were recorded count as done only
when they removed a row of the signed-in account. The ownerless legacy backup uploads only after the
signed-in person ticks "This data belongs to <email>"; declining keeps it on the device.

**Why:** The offline queue and the old backup survive sign-out, so on a shared phone they could be
written into whichever account signs in next, or silently dropped.

**Tradeoff:** A held op waits until its account signs in on that device, and an unmatched ownerless
delete stays red until discarded. Confirmation relies on the person recognising their own data; the
legacy identity and server guard still apply after they confirm.

Verify: index.html contains "function uploadLegacyBackup"
Verify: index.html contains "if (op.outdated || !isOwnOutboxOp(op)) continue;"

## D-053 — Existing bills get a corrected due date without being rewritten

**Decision (TASK-018):** An existing legacy bill's rental due date is corrected by storing bill id →
date (or null for Not confirmed) in the account's phase1Baseline.rentalDueCorrections. The bill row is
never written; display, reminders, printing and overdue days read the correction. Bills with an
arrangement keep their own schedule and ignore corrections.

**Why:** The legacy 5th-of-next-month deadline is wrong for November 2026, but those bills hold
reconciled amounts. Reusing the bill arrangement field would need Phase 1 terms the bills never had,
and a re-save of a managed room's arrangement bill recalculates it. Keeping the correction under the
starting-balance record means the stale-client guard already refuses old app versions changing it,
with no schema change.

**Tradeoff:** The correction lives in settings rather than on the bill, so it is keyed by bill id and
only the current app shows it. Saving starting balances must carry it over (it does).

Verify: index.html contains "function rentalDueCorrection"
Verify: index.html contains "function saveDueCorrection"

## D-054 — Cash handovers reference payments; they never are payments

**Decision (TASK-019):** A weekly caretaker handover is an append-only record (storage: D-055; it was
first kept in settings.cashHandovers, never released). Each entry lists existing payment and expense ids with amount snapshots, who
received each payment (caretaker or owner directly), an optional rent / electricity split, amounts
handed over earlier, and the cash and transfer received. Expected = caretaker-received payments −
included expenses − handed over earlier; difference = received − expected. A payment or expense can be
in one current handover only. A correction appends a new entry that supersedes the old one.

**Why:** The owner reconciles the caretaker's cash weekly. Creating payments from a handover would
double revenue and change tenant balances; referencing existing records cannot. Amount snapshots are stored with each handover, so later payment or expense edits never change history.

**Tradeoff:** Payments carry no rent/electricity split, so the split is optional per handover line.
The imported 2026-12-07 report stays as recorded in settings and outside the totals.

Verify: index.html contains "function saveHandover"
Verify: index.html contains "function handoverAllocated"

## D-055 — Cash handovers live in their own insert-only table, checked by the database

**Decision (TASK-019 deployment conditions):** Handovers are rows of public.cash_handovers (id,
user_id, supersedes, entry jsonb, created_at), created by docs/sql/task-019-cash-handovers.sql. API
roles get SELECT and INSERT only, owner-only RLS on both. A BEFORE INSERT trigger serializes one
account's saves with a transaction advisory lock, refuses an insert whose payments or expenses are in
another current handover, and refuses correcting a missing or already-corrected handover; a unique
partial index allows one correction per handover. The client reads with a user_id filter
(loadHandovers) and saves with one direct insert, reported as saved only after the server accepts it.
Each open form has one id, so a retry after a lost reply is recognised as already saved, never stored
twice, and reported saved only if the stored handover equals the form (otherwise: use Correct). When
the history cannot be re-read, the next tap re-checks the server and saves nothing if the list changed. When the server refuses items another device saved first, the form shows only the open items
and Save waits until the owner touches the form; the saved items always equal the ticked ones. A
mistaken handover is cancelled by a correction with no items and the reason in Notes; it is labelled
Cancelled and left out of the monthly totals.

**Why:** The settings row is written whole, last-write-wins, so a stale phone or tab could drop a
handover saved elsewhere. Financial handover records must never be overwritten or lost. With no UPDATE
or DELETE grant and the table outside db, no settings save, outbox replay, Restore or stale device can
touch them, and two devices cannot allocate the same payment: the server decides, not the client.

**Tradeoff:** A documented exception to the single persistUpsert write path (Hard Rule 3): append-only
inserts with no outbox, so a handover cannot be saved offline; the form stays open with "Not saved" and
nothing changes. A failed read shows an error with Retry and blocks new handovers (Hard Rule 4).
The trigger relies on PostgreSQL's default READ COMMITTED isolation (each statement sees rows
committed while it waited for the lock), which Supabase and PostgREST use. Release order: apply the SQL
before the app; an app without the table shows "Could not load handovers" and blocks new ones.
Handovers are per account like every table; two accounts do not share a property's history. Rows are
not part of the JSON backup or Restore. Rollback is DROP TABLE plus DROP FUNCTION, only before any real
handover exists; afterwards it needs a data export first.

Verify: index.html contains "function loadHandovers"
Verify: index.html contains "from('cash_handovers')"
Verify: docs/sql/task-019-cash-handovers.sql contains "pg_advisory_xact_lock"

## D-056 — Owner cash receipts are handovers; historical collections stay out of bills and payments

**Decision (TASK-020):** The Dashboard card "Cash received by you" totals the current handovers dated in
the selected month: cash plus transfer handed over, plus payments marked paid to the owner directly.
It is shown apart from tenant collections (payments on that month's bills) and net income, and never
added to either: a handover passes on money already counted as tenant payments. Previous transfers
reported inside a handover are shown, not added, because their dates are not recorded. An imported
report becomes one handover row (entry source reportedCashHandovers:<date>) that links the account's
existing payments, so the D-055 trigger keeps them out of later handovers and the read-only legacy line
is hidden. Money the caretaker reported with no payment record is an entry collections line (kind, room,
reading cycle or not yet allocated, amount); reported deductions with no expense record are deductions
lines. Allocating them is an ordinary correction. Entries with these lines are version 2.

**Why:** The owner needs to see what actually reached them, and to reconcile a handwritten report whose
electricity spans reading cycles that have no bill. Creating bills, payments or readings for those cycles
would rewrite tenant balances and meter history from unverified figures; keeping them inside the
handover reconciles the cash without touching tenant records.

**Tradeoff:** Collections lines are not tenant payments, so they never reduce a tenant balance. When a
room already has a bill for the chosen cycle the form warns that the money should be recorded as a
payment instead. App versions before TASK-020 skip version 2 entries instead of misreading them; the
server still refuses allocating their payments again.
Verify: index.html contains "function renderDashReceipts"
Verify: index.html contains "reportedCashHandovers:"

## D-057 — derived cash, separate missing facts (not released)
Prefer canonical payments/expenses/mortgages plus current handover evidence to a duplicate transaction
store. Missing facts require a narrowly typed insert-only owner-scoped table, following D-055 rather
than whole-settings-row writes. Handovers transfer custody; opening/remaining cover combined funds.
Unallocated historical extras remain reported-only, not additive canonical cash. The local implementation uses explicit reconciliation annotations, session-guarded persistence and
a Cash Reports view. The additive SQL proposal is `docs/sql/task-021-cash-ledger-events.sql`; it is
not applied to production. PostgreSQL tests exercise RLS, corrections and serialized reimbursements. Current Supabase sources consulted2026-12-15:
https://supabase.com/changelog.md and
https://supabase.com/docs/guides/database/postgres/row-level-security .
Move-out creates mode Deposit Applied through addPayment; this is settlement of already held deposit,
not new cash collection. Never infer receipt of deposit from rooms.deposit or room notes.

Verify: index.html contains "function deriveCashLedger"
Verify: index.html contains "function loadCashFacts"

## D-058 — To-dos and reminders reuse maintenance; places are room numbers; quick writes are ordered (TASK-036)

**Decision:**
- A to-do is an ordinary maintenance row that is not done. "Buy" is a category value, not a new column. Every
  repair count, badge and repair cost leaves Buys out; the log shows their cost separately as "Bought".
- A reminder stores only job, place and interval. Last done is read from the newest done maintenance row whose
  `reminderId` points at it, so Done is one write and the date cannot disagree with the history.
- Reminder and inventory places use the physical room number, not the rooms id, because a rooms row is one tenancy.
- Each thing is in exactly one place (a room, storage or damaged). Total = in rooms + in storage + damaged.
- Maintenance and the four new tables write through `persistOrdered()`: queue first, replacing this record's older
  queued copy, then send. A record has one unanswered request at a time (`sendRecord()`); the newest change stays queued
  and pending until that request settles, then is sent. After 60 seconds without an answer the request is cancelled and
  the newest change is sent. Other records, bills and payments never wait. The state table is in ARCHITECTURE.md.
  Payloads and the persistUpsert()/persistDelete() entry points are unchanged.
- Reopening a done entry clears its resolved date, so Done records the new date.
- A missing new table (PGRST205 or 42P01) loads as null, "not set up yet". Every other read error refuses the load.

**Why:** The owner wants few fields and nothing entered twice. Quick taps write the same row several times in
seconds; sent side by side, or replayed from an old queued copy, an older count or a done mark without its cost
could win.

**Tradeoff:** A move is two writes, not one transaction: if one fails it stays queued and visible in the badge.
Two devices changing the same count: the last write wins. Two tabs on one device never send
an old waiting copy, but if both are sending the same count at the same instant the last to arrive wins. With full or
blocked storage an unsent change lives only in memory, says so, and is lost if the app is closed. While one save of a
record has no answer, a newer change to that same record can wait up to 60 seconds. A request that was cancelled after
60 seconds, or cut off by a reload, could still reach the server afterwards; if it lands after the newer change was
accepted, the older value stays until the next change to that record. Renaming a room number leaves its items under the old
number until they are moved; the app says so and leads there. An app version older than TASK-036 shows a Buy as a repair, and its edit form can
change the category. Repairs logged before a reminder existed are not linked to it.
Verify: index.html contains "async function persistOrdered"
Verify: index.html contains "const MAINT_BUY = 'Buy'"
Verify: index.html contains "['PGRST205', '42P01'].includes(r.error.code)"
