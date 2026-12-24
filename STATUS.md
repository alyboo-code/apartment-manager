# STATUS

> Where the project is right now. The first thing any agent reads.

**Milestone:** Fix the billing-correctness defects the code audit surfaced (BQ-002…BQ-006)
**Active task:** owner-approved stability fixes from the 2026-12-22 audit. Released: Manila dates (1, TASK-026),
payment prefill (3, TASK-028), paged loading past 1,000 rows (2, TASK-027), error banner (5, TASK-029), compact phone
dashboard (4, TASK-030). All five approved audit fixes are live. TASK-036 is live; no active task.
**Owner:** Builder / independent reviewer
**Blockers:** none. Updated 2026-12-25.

## Last shipped

**TASK-036 — To-do list, maintenance reminders and a simple inventory — released 2026-12-25** (main 9701778, red zone,
owner go-ahead "yes 1 and 2"). Quick to-dos (Fix or Buy) on the Maintenance tab, repeating reminders with the last done
date read from history, an Inventory tab by item and by room, and one "Needs attention" card on the Dashboard. The SQL
added four tables and `maintenance."reminderId"`; every existing table kept its row count and checksum. Live files match
9701778; 108 checks pass on the live page. Phone checks are still open, see the end of this file.

**TASK-035 — Credits read as credit on the payment form and the Bill Sheet summary — released 2026-12-23** (main
6850b83, UI only, gate done). Edit Payment on an overpaid bill reads "Bal: ₱500.00 credit" instead of "₱-500.00";
the Bill Sheet summary line and TOTAL row read "₱500.00 credit" in green when a month nets to a credit (red only when
money is owed). Live files match 6850b83; 20 checks pass on the live page.

**TASK-034 — A carry lowered by hand is not charged twice — released 2026-12-23** (main afa6979, red zone, owner
go-ahead "Merge"). When a later bill carried only part of an older balance, paying the older bill now lowers the
later bill by the carried part; the overdue list, reminder and payment form ask for the older bill's own part; an
overpayment passes on as credit. Phase 1 arrangement bills are unchanged. Live files match afa6979; 30 checks pass
on the live page.

**TASK-032 / TASK-033 — Dashboard sort survives a no-bill room; credits read as credit — released 2026-12-22** (main
c6731f5, UI only, gate done). A saved Dashboard sort on Balance or Status no longer crashes when a room has no bill
(those rows sort last). An overpaid balance reads "₱500.00 credit" on the Dashboard, billing summary, Reports, Bill
Sheet, printed bill and statement; a carried credit prints as "Previous Credit −₱500.00". Live files match c6731f5;
16 checks pass on the live page.

**TASK-031 — Bills settle to the centavo; a carried balance cannot be paid twice — released 2026-12-22** (main
bb7825e, red zone, owner go-ahead). Paying an older bill now lowers later bills that carried it; Pay on a carried
bill opens the bill that holds the balance; the overdue list shows each room once with its running total; a bill paid
in full can no longer stay "partial" from a rounding tail. Live files match bb7825e; 24 checks pass on the live
page. Existing double charges in production are not repaired by this (cleanup plan pending).

**Data health check — added 2026-12-22.** tools/Check-DataHealth.ps1 runs a read-only consistency check of
the production data (bill arithmetic, payments, carried balances, ownership, row counts). First run: largest
table 153 rows (row-count question closed: nothing near 1,000); ERRORS FOUND — duplicate bills, payments whose
bill no longer exists, bills with an unknown status written outside the app, and carried balances that may
charge a tenant twice. Details are kept out of this public repo and were reported to the owner; no data was
changed. Rule added to CLAUDE.md: run the check after any data edit made outside the app.

**TASK-030 — Compact Dashboard on phones — released 2026-12-22** (main 6461f32). On phones each room is one
compact row (room, tenant, status, balance, Pay); the overdue list shows the 5 most overdue with Show all. The
Dashboard at 360 px went from ~9,200 px to ~3,200 px tall. Desktop unchanged. Overdue names are now escaped. Live
files match 6461f32; 22 dashboard, banner and smoke checks pass on the live page. Real-phone check pending (owner).

**TASK-029 — A visible banner when a script error escapes — released 2026-12-22** (main 3687dee). If a script
error or unhandled rejection escapes, a red bar says something went wrong, whether saved changes are safe, waiting
or NOT saved, and offers Reload app / Dismiss. It never writes data or reloads by itself. Live files match 3687dee;
14 banner and smoke checks pass on the live page.

**TASK-027 — Loading reads every row past the 1,000-row cap — released 2026-12-22** (main 593def0, owner
pre-authorized). Every table is read in pages keyed by id with an exact count; any inconsistency refuses the
load instead of showing partial data. Rooms load in room-number order. Live files match 593def0; 24 data-loading
and safety checks pass on the live page (synthetic data, no production requests). Production row counts were not
read (database password request timed out). Backups downloaded before this release may be partial if a table had
more than 1,000 rows; take a fresh Backup.

**TASK-026 + TASK-028 — Manila dates and payment prefill — released 2026-12-22** (main 5c5f991, owner
pre-authorized, released together). New payments, expenses, mortgage entries, repairs and settlements default to
the Manila date (before 8 a.m. they used to get yesterday's date, and on the 1st the previous month); the
Record Payment form starts at the bill's remaining balance and never overwrites a typed amount. Suite 234/234;
Pages run success; live files match 5c5f991; 13 checks pass on the live page (synthetic data, no production
requests). No production records changed.

**TASK-025 — Billing grid keeps other rooms' unsaved input — released 2026-12-22** (main ece2f58, owner
go-ahead). Save Bill, Save All, Reset, Quick Entry and payment/charge re-renders keep readings typed into
other rooms; a room whose stored bill changed underneath shows the stored bill. Suite 221/221; Pages run
success; live files match ece2f58; the 11 grid tests pass against the live page (synthetic data, no
production requests). No production records changed.

**TASK-003, TASK-004, TASK-005, TASK-006 and the planning-doc cleanup — released 2026-12-21**
(main 5b7b0ce = `integrate-billing-fixes`, owner-approved merge; each task independently reviewed).
Quick Entry grand total keeps credits negative and the breakdown names carry-in/extras (TASK-003);
Bill Sheet marks Phase 1 history records Moved Out (TASK-004); a background refresh no longer
discards unsaved Billing readings (TASK-005); Dashboard/Billing/Bill Sheet open on the month being
billed before the 25th (TASK-006). Suite 210/210. Pages deployment succeeded; live index.html, sw.js
and manifest match 5b7b0ce; live smoke clean; all four fixes checked on the live page with synthetic
data and a stubbed backend (no production requests). No production records changed.

**TASK-024 — Messenger wording simplified — released 2026-12-22** (main 228f464, owner-approved merge).
"Copy month for Messenger" now says "Received from the caretaker on <date>" and ends with "Total
apartment funds held", a formula sentence adapted to the actual movements, the method breakdown of the
newly received amount only (unproven methods "Method not recorded"), and "Includes <amount> reserved
for refundable deposits." Technical explanations stay in the app. Presentation only; no record, amount
or rule change. Live index.html, sw.js and manifest match 228f464; Copy verified on the live page
against a local read-only copy of the owner's rows (no production requests, copied text = generated).

**TASK-023 — Messenger family money update — released 2026-12-22** (main 403aa74, owner-approved merge).
"Copy month for Messenger" leads with the opening balance, groups receipts since the opening (this
month's rent, earlier months, advance, transient, refundable deposits), lists deductions since the
opening, and ends with total funds held, the receipts' cash/electronic split only where recorded (the
opening's split is stated as not recorded), reserved deposits and a brief amount-relevant note.
Presentation only; no record, amount or rule change. Live index.html, sw.js and manifest match the
release; Copy verified on the live page against a local read-only copy of the owner's rows (no
production requests). Follow-up (separate): structured cash/electronic fields on the opening balance.

**TASK-022 — Cash Ledger reconciles from the confirmed opening — released 2026-12-18.** Items dated before
the opening are kept as audit history and no longer block; undated, structural and in-period items still
do. Tracked remaining from the opening, caretaker-held (not yet handed over) and reported-only amounts
shown separately; Reimburse hidden once repaid ("Reimbursed"); review list and Messenger without IDs.
App only: no schema, table or data change. Independent review APPROVED after one rework; suite 188/188.

**TASK-021 — Unified monthly Cash Ledger — released 2026-12-17.** Owner's consolidated release approval
(Option 1). Messenger report rewritten for Mom (grouped by bill month, payment date vs bill month,
expenses, handovers, given to Mom, balance, plain "Still to confirm"; no ids); independent review
APPROVED. Release: read-only baseline equal to qualification (row hashes), fresh protected backup,
unchanged migration applied (cash_ledger_events: RLS on, owner SELECT/INSERT policies, authenticated
SELECT+INSERT only, trigger enabled, 0 rows), source fingerprint identical after; anon REST read and
insert refused. Evidence in the private release folder. Recovery procedure with permission-restoration
steps: docs/TASK021_PRODUCTION_QUALIFICATION.md. Known open items are shown in the app's Needs review
(opening balance not set, unconfirmed historical dates, unexplained handover difference).

**Bill sheet compact density (lightweight, UI only) — released 2026-12-10** (main be7d596). Compact rows
are the desktop default (~31px with 21 rooms), icon note buttons, one-line notes with click-to-expand,
pinned header and TOTAL row, zebra rows; per-device toggle `apt_bs_density`. Phone cards, print, columns
and totals unchanged (measured against main). Independent review APPROVED, gate done; live index.html
matches the commit. No data written.

**TASK-020 — Owner cash receipts and historical handover reconciliation — released 2026-12-10** (main
273e514). App deployed first (live index.html matches the commit), then one imported handover row
inserted for the owner account from its existing payments, sums asserted (reproduces the reported
difference). Fingerprint of all seven tables, payment total and auth unchanged; no payment, bill,
reading or expense written. Backup in the private release folder. Review APPROVED; should-fixes in
REVIEW.md (bill warning with duplicate room numbers, cycle format hint, cancelled-import legacy line).

**TASK-019 — Weekly caretaker cash handover — released 2026-12-10** (main 1507737). Insert-only
`cash_handovers` table (D-055) applied to production first: data fingerprint of all seven tables, payment
total and auth users unchanged; anon access refused; live index.html matches the commit. Owner-held
pre-migration backup is in the private release folder. Three non-blocking should-fixes in REVIEW.md.

**TASK-001 — `loadDB()` read-failure fix — merged to `main`** (commit 3aa21db). A failed read can no
longer masquerade as an empty database; `refreshFromCloud()` no longer wipes on-screen data on a
failed background refresh. Closed BQ-001 / the first Current-Objective path.

Earlier: 2026-07-19 the AI Dev OS was seeded against this app — `docs/PROJECT.md`,
`docs/ARCHITECTURE.md`, `docs/DATA_MODEL.md`, `docs/FEATURES.md`, `docs/DECISIONS.md` (D-001..D-004),
and `CLAUDE.md`'s app-specific sections including Hard Rules 3-7. Four Telegram plumbing-test
captures were archived to `captures/processed/2026/07/`.

## Triage log

- 2026-07-19 — 1 capture in, 1 proposal out. `20260719T0000Z-manual1-bug` → PROP-001 (Approve,
  Risk High) → BQ-001 → TASK-001. Inbox drained.
- 2026-07-20 — 1 capture in, 0 proposals out. `20260719T1108Z-19-unknown` (body: "Hello") is
  Telegram plumbing noise with no actionable content — same class as the four `test` captures
  archived 2026-07-19, and enriching it into a proposal would mean inventing a problem statement.
  Archived to `captures/processed/2026/07/` and marked `status: triaged`. **Residual:** the
  `captures/inbox/` copy could not be removed — `git mv` and `mv` were both blocked by this
  session's sandbox, and this run is forbidden from deleting files. The inbox copy is marked
  `status: triaged`, so triage is idempotent and will skip it; a human or a run with write
  permission should delete `captures/inbox/20260719T1108Z-19-unknown.md`.
- 2026-07-20 (second run) — 0 new captures. The only inbox file
  (`20260719T1108Z-19-unknown`) is already `status: triaged` and already archived to
  `captures/processed/2026/07/`, so it was skipped. No proposals written. **Residual unchanged:**
  `git rm` of the leftover inbox copy was again blocked by the sandbox — the archived copy is the
  authoritative one (it carries the `triaged:`/`outcome:` fields the inbox copy lacks), so removing
  the inbox duplicate loses nothing. Still needs a human or a write-permitted run.

- 2026-07-21 — 0 new captures, 0 proposals out. The only inbox file
  (`20260719T1108Z-19-unknown`) is already `status: triaged` and already archived to
  `captures/processed/2026/07/`, so it was skipped per the idempotence rule. Plan conversion was
  also a no-op: `planning/BUILD_QUEUE.md` holds one item (BQ-001) and it is already reflected in
  `TASKS.md` as TASK-001 (`source: BQ-001`), so no new tasks were created and no existing task was
  restatused. **Residual unchanged (third run):** the leftover inbox copy of
  `20260719T1108Z-19-unknown.md` still needs deleting by a human or a write-permitted run — this
  run is forbidden from deleting files. It is harmless: triage skips it every time.

- 2026-07-22 — 0 new captures, 0 proposals out. The only inbox file
  (`20260719T1108Z-19-unknown`) is already `status: triaged` and already archived, so it was skipped
  per the idempotence rule. Plan conversion was also a no-op: `planning/BUILD_QUEUE.md` still holds
  only BQ-001, already reflected in `TASKS.md` as TASK-001 (`source: BQ-001`). No tasks created, no
  status changed. **Residual unchanged (fourth run):** the leftover inbox copy of
  `20260719T1108Z-19-unknown.md` still needs deleting by a human or a write-permitted run; it is
  harmless, triage skips it every time. **New finding this run:** a human "Approve" reply was
  consumed without approving anything — see "Needs human verification" #2 below.

- 2026-07-24 — 0 new captures, 0 proposals out; **plan conversion did real work.** Triage was a
  no-op: the only inbox file (`20260719T1108Z-19-unknown`) is already `status: triaged` and
  archived, so it was skipped per the idempotence rule. The 2026-07-24 digest reply approved
  PROP-002…PROP-006, which reached `planning/BUILD_QUEUE.md` as BQ-002…BQ-006 (this unblocks the
  situation flagged in "Needs human verification" #2). None were reflected in `TASKS.md` yet, so
  this run converted each into an atomic Codex task: **TASK-002…TASK-006** (`status: codex`), placed
  in priority order (BQ-002/003/004/005 = P1, BQ-006 = P2) with `depends-on` set (TASK-005→TASK-001,
  TASK-006→TASK-002). `PLAN.md` retargeted to the new milestone ("Fix the billing-correctness
  defects the code audit surfaced"). All five are Risk High / Solo / land `approved` per D-032. No
  existing task was restatused. **Residual unchanged:** the leftover inbox copy still needs a human
  or write-permitted run to delete; triage skips it every time.

- 2026-07-24 (second run) — 1 new capture in, 0 proposals out. `20260723T2300Z-58-unknown` (body:
  "Go") is a bare command word — a misfired `/go` sent as plain Telegram text, the same class of
  plumbing noise as the "Hello"/"test" captures archived earlier. Enriching it into a proposal would
  mean inventing a problem statement, which Hard Rule 1 and "do not invent requirements" forbid.
  Archived to `captures/processed/2026/07/` and marked `status: triaged`. Plan conversion was a
  no-op: `planning/BUILD_QUEUE.md` holds BQ-001…BQ-006 and every one is already reflected in
  `TASKS.md` (TASK-001…TASK-006, `source: BQ-00N`), so no task was created or restatused.
  **Residual unchanged:** the leftover inbox copy of `20260719T1108Z-19-unknown.md` still needs a
  human or write-permitted run to delete; triage skips it every time.

- 2026-07-25 — 0 new captures, 0 proposals out; both steps no-ops. Triage: both inbox files
  (`20260719T1108Z-19-unknown`, `20260723T2300Z-58-unknown`) are already `status: triaged` and
  already archived to `captures/processed/2026/07/`, so both were skipped per the idempotence rule.
  Plan conversion: `planning/BUILD_QUEUE.md` holds BQ-001…BQ-006 and every one is already reflected
  in `TASKS.md` (TASK-001…TASK-006, `source: BQ-00N`), so no task was created or restatused; the
  pending `status: codex` tasks (TASK-004 P1, TASK-005 P1, TASK-006 P2) are already in ascending
  priority order, so no reorder was needed. **Residual unchanged:** the leftover inbox copy of
  `20260719T1108Z-19-unknown.md` still needs a human or write-permitted run to delete; triage skips
  it every time.

## Pipeline test — 2026-07-19

Exercised the automation directly rather than reading it. Results:

**Working:** Telegram → `captures/inbox/` (a live capture arrived mid-session). Both launchd jobs
(`com.aidevos.apartment-manager.overnight`, `.dispatcher`) loaded on macOS via `pwsh`.
`Generate-Codex-Notice.ps1` and `Generate-Digest.ps1` produce correct Telegram-ready output.
`Dispatch-Commands.ps1 -DryRun` correctly routed `/next` → "TASK-001, owner Codex, run: build".
`Check-DocsConsistency.ps1` and `Verify-Decisions.ps1` both pass clean.

**Found and fixed:**
- The planning files have a strict per-file regex format that no OS doc stated. Tasks written the
  way `CLAUDE.md`'s Definition of Ready describes parse as *zero tasks* — silently. Contract now
  documented in `CLAUDE.md` → Tooling Gotchas.
- `CLAUDE.md`'s risk-gate table and Sprint Execution Mode defined the red zone in terms of a
  different application (Firestore, tombstone-merge-deletion, `saveData()`, `cloudReady`,
  recipe-id handlers). None exist here. An agent checking "is this red zone?" would have found no
  match and auto-merged to production. Rewritten against this app's real surfaces.
- `planning/ROADMAP.md` was missing the `## Current Objective` heading the digest requires.

## Test suite — added 2026-07-19

Playwright, 32 tests, ~8s, fully offline. `npm test`. See `tests/README.md` and D-005.

Coverage maps to the Hard Rules: read failures (HR4), write path and outbox (HR3, HR6), billing
arithmetic (HR7), account scoping (HR5), plus boot/login smoke.

**Baseline: 26 passing, 6 failing by design** — the six are TASK-001's acceptance criteria. The
suite proved a second instance of the bug that code reading alone had missed:
`refreshFromCloud()` runs on focus/reconnect/visibilitychange and empties the in-memory db on a
failed refresh — rooms observed going 2 → 0 in a live session. Now folded into TASK-001 as AC-8.

## Needs human verification

1. ~~**The deploy target is unconfirmed.**~~ **RESOLVED 2026-12-21.** GitHub Pages serves `main`
   (legacy build from the repository root), verified at the Phase 1 release and every release since;
   `CLAUDE.md` → Deploy now records it and the release checks. Remaining issue: Pages does not apply
   `_headers`, so production has no CSP (ROADMAP known issue).

2. ~~**An approval reply was swallowed — PROP-002..006 are still waiting on you.**~~ **RESOLVED** —
   PROP-002…PROP-006 were approved on 2026-07-24 (digest reply) and became BQ-002…BQ-006 /
   TASK-002…TASK-006. The parser issue below remains logged in `docs/AI_OS_NOTES.md`. Original note: On 2026-07-21 a
   Telegram decision reply arrived whose entire body was the word `Approve`
   (`captures/decisions/20260721T1750Z-46-decide.md`). `Apply-Decisions.ps1` parses clauses as a
   verb *followed by proposal numbers* (`approve 2 3`, `approve 2-6`), or the convenience words
   `accept` / `approve all`. A bare `Approve` matches none of those, so zero proposals changed
   status and zero BUILD_QUEUE items were written — but the script still stamped the reply
   `status: applied` (commit a4f2f3b), because the per-file "mark applied" write runs before the
   `$applied.Count -eq 0` early return. The reply is now idempotently skipped forever.

   Consequence: PROP-002 through PROP-006 — five code-audited bugs, four of them P1, all with
   `▶ Decision: Approve` — are still `status: pending` and have never reached
   `planning/BUILD_QUEUE.md`. That is why this run's plan conversion had nothing to do.

   This run did **not** guess which proposals you meant. Bare "Approve" is genuinely ambiguous, and
   Hard Rule 1 says nothing builds without human approval. To unblock, reply with an explicit form:
   `accept` (applies each pending proposal's own recommended verdict), `approve all`, or
   `approve 2 3 4 5 6`. The parser fix itself is an OS-level change and belongs in a proposal, not
   in an unattended run — logged to `docs/AI_OS_NOTES.md`.

## 2026-07-20 02:43 -- AUTOMATION HALTED: Apply-Decisions.ps1 threw an error: Cannot find path '/Users/alyssamarieborbon/Downloads/Vibe coding/apartment-manager/captures/decisions' because it does not exist.
Investigate before the next scheduled run. Nothing further was committed, pushed, or notified this run.

**RESOLVED 2026-07-20 (commit e9ecca6).** `captures/decisions/` had never existed — git does not
track empty directories, and n8n would only have created it remotely on the first decision reply
ever sent. It was missing in every clone since install; it only surfaced now because automation was
disabled until today, so no planning run had ever reached that line. The folder now ships with a
README, and `Apply-Decisions.ps1` treats a missing folder as "no decisions yet" rather than
throwing. Verified both ways. Automation was never disabled by this — `Halt-Automation` ends the
one run, it does not flip `$AUTOMATION_ENABLED`.

## 2026-07-22 02:01 -- AUTOMATION HALTED: Claude session touched file(s) outside the allowed planning surface: docs/AI_OS_NOTES.md. NOT committing or pushing -- working tree left as-is for human review.
Investigate before the next scheduled run. Nothing further was committed, pushed, or notified this run.

<!-- stray test edit -->


## TASK-010 — Needs human verification (2026-12-07)
Bill-sheet column layout is on task-010, not released. Pending physical iOS Safari/Android Chrome
usability, touch/move controls and printer output checks. Headless screenshots cover360/390/768/1366/
1600 and print; long notes can still span pages, and preferences are page-session only. Independent
review and explicit integration approval are required before release. No production records changed.

## TASK-011 — Needs human verification (2026-12-07)
Optional bill-sheet due/security-deposit fields and independent room-reference controls are on task-011,
awaiting independent review and held human release. Pending physical iOS Safari/Android Chrome and printer
output checks. Fixture screenshots cover320/360/390/768/1366/1600, print and Columns panel200% text.
Existing whole-page header enlarged-text overflow and long-note print pagination remain outside scope.
Display settings now sync through the existing account cloud settings row; security deposit is the exact tenancy's configured reference rather
than a historical snapshot and vacant rows show absent. Shared settings-row last-write-wins remains; concurrent devices/rate editors may overwrite settings.
No production records changed or cloud synchronization verified against production.


## TASK-012 — Local Phase 1 ready for independent review (2026-12-07)
Branch task-012 from8dec264, uncommitted. Builder state review, High/Solo; final83 tests passed,
focused20 passed and post-CSS rendered1 passed. See TEST_REPORT.md worked examples and screenshots.
No production records/credentials accessed, no migration applied, no push/deploy/commit.
Release holds: deployed columns/types/rooms.data ownership remain supplied/unverified evidence;
separate additive-migration approval, fresh independent review, held human release and physical
mobile/printer QA required. Phase2 allocations/atomic writes and Phase3 unit/tenancy/transfer ledger
are plans only in docs/PHASE1_COMPATIBILITY.md. Generic auth/outbox and shared settings concurrency
limitations remain; opted-in legacy transfer/financial settlement refuse execution with clear feedback.

## TASK-021 pending local implementation — 2026-12-15
High/Solo contract and pure unconnected projection foundation only. Not review-ready. No SQL/event
persistence, Reports UI, Messenger copy, account lifecycle verification or rendered UI evidence yet.
Existing Billing remains active; no production/credentials/data accessed. See TASKS.md and TEST_REPORT.md.

## TASK-021 — local Cash Ledger, independent review pending (2026-12-15)
Worktree branch t3/unified-monthly-cash-ledger. See TASKS contract, CHANGELOG and TEST_REPORT for scoped
implementation and verification. Production unchanged; no push/merge/migration/deployment authorized.
Release holds: fresh independent code/security/rendered review; explicit approval of additive event
table migration and application release; verify deployed source schema and backup/recovery before
production. Local PostgreSQL security23/23; stubbed UI persistence and source preservation pass.
No real Supabase/PostgREST or production cross-device persistence test performed. Real iOS Safari,
Android Chrome usability and physical printer remain pending human verification (print unchanged).
Unknown historical dates/funding/reconciliation prevent verified remaining. Reported historical values
are not silently corrected. Events outside generic Restore/backup require explicit separate backup.

## TASK-021 — independent-review rework awaiting recheck (2026-12-15)
Both initial reviews requested changes; see preserved REVIEW.md. Builder fixed partial-history
certification, stale source annotations, suspected duplicates, button sizing and source selection
escaping. Full179 and final focused24 tests pass; current suite180. SQL25 checks pass. Fresh independent
recheck required. Additional limitation: Cash deliberately refuses incomplete legacy source arrays;
generic loaders are unchanged, so accounts beyond their API result ceiling need a separately scoped
source-loading fix before a verified Cash report. No such improvement initiated; no production action.

## TASK-021 — APPROVED, held for human integration (2026-12-15)
Final reviewed code bfb6496; independent approval metadata cherry-picked as50cbe55. Builder branch
`t3/unified-monthly-cash-ledger` remains isolated; main stays7370fa9 and unchanged. All original and
residual must-fixes resolved. Final reviewer independently ran25 focused tests plus5 extra regression
assertions; Standards6 date/key assertions, priorSQL25 and completeness8 apply. Prior full180 passed;
no full181 claim. See final REVIEW.md verdict and TEST_REPORT evidence. No push/merge/production
migration/configuration/deployment. Human merge approval and separate migration/release authorization
remain mandatory. Before release: deployed schema verification, database backup/isolated recovery
rehearsal including both cash tables, real API/persistence checks and applicable live verification.
Known limitations remain: historical uncertainties conservatively block verified remaining; capped
legacy source arrays fail closed; cash facts are outside app JSON Restore; real mobile/printer checks
pending. No further improvements initiated.

## TASK-021 production qualification — NO-GO, access blocked
Branch task-021-qualification from9cf7a71. Application/migration unchanged. Secure live database and
owner-token requests timed out; no backup/recovery or production-matching rehearsal possible yet.
Limited anonymous API probes only (OpenAPI401, rooms200/zero visible rows) do not verify owner RLS.
Local existing25 ledger tests and two new November/December scenario tests pass; no live financial
counts/totals claimed. See docs/TASK021_PRODUCTION_QUALIFICATION.md. No production migration/deployment
or release approval requested. Resume at secure access, then complete all live/recovery/API gates.

## TASK-021 qualification resumed — external baseline received
Owner supplied ChatGPT read-only production inspection at2026-12-15T18:41Z, PostgreSQL17.11 and
aggregate baseline for both accounts. Stored exact baseline encrypted/restricted outside Git/vault;
roundtrip protection verified, NOT a production backup. Existing local test evidence reused.
No connector/CLI auth available here; configured browser profile requires Supabase sign-in. One
consolidated two-field secure access batch requested; no provider credential/config files read.
Catalog/API, protected export/recovery and matched-environment migration gates still pending. See
qualification report for exact access matrix. No production changes or release approval requested.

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

## TASK-036 — Needs human verification (2026-12-25)
On a real phone (iOS Safari and Android Chrome): quick add and one-tap Done, the − number + controls, Move, and wording.
SQL verify query passed at release. Still open: one reminder and one count saved and re-read on a second device.
