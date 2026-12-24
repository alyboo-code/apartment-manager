# TASKS

## Historical handover reconciliation
Execution: Solo
Risk: High

### TASK-020 — Historical handover reconciliation and owner cash receipts

status: done
owner: builder
source: explicit human request (2026-12-10)
risk: High
checkpoint: Imported handover reconciled without new payments, bills or readings

#### Objective
Show the cash the owner actually received on the Dashboard, bring the imported 2026-12-07 handover
into handover history and totals (never as revenue), keep its payments out of later handovers, and let
the owner split reported historical electricity collections by room and reading cycle.

#### Files
index.html (handover helpers, renderHandovers, openHandoverModal and extra lines, handoverBreakdown,
openHandoverDetails, renderDashReceipts, renderDashboard labels, CSS), tests/handover-reconciliation.spec.js,
tests/cash-handover.spec.js (column label), docs/DECISIONS.md (D-056), docs/DATA_MODEL.md,
docs/FEATURES.md, TASKS.md, CHANGELOG.md, TEST_REPORT.md. One-time data step (private, not in Git):
one cash_handovers row for the imported report, built from the account's existing payments.

#### Acceptance criteria
- Dashboard shows "Cash received by you" for the selected month (handed over cash + transfer, plus
  payments marked paid to the owner directly), with the difference against expected, previous
  transfers reported in those handovers (not added), each handover with Details, and an all-time total.
  It shows an error with Retry, never ₱0, when handovers cannot be read.
- Tenant collections and net income are unchanged and labelled separately; a handover never adds revenue.
- The imported report is a handover row (source reportedCashHandovers:2026-12-07) linking the account's
  existing payments; it appears once in history and monthly totals; the read-only legacy line is hidden.
- Payments in a current handover (including the imported one) are never offered again; the server
  refuses them (D-055). The next handover starts the day after the imported one.
- A handover may carry collections without a payment record (kind, room, reading cycle YYYY-MM or not
  yet allocated, amount) and other deductions (description, amount). Expected = caretaker payments +
  those collections − expenses − other deductions − handed over earlier. Allocating them is a
  correction (insert-only, earlier version kept); no bill, payment, meter reading or expense is written.
  A line whose room already has a bill for that cycle shows a warning against counting it twice.
- Details shows rent, electricity (per room and bill or reading cycle, plus not-yet-allocated),
  expenses, other deductions, previous transfers, expected, received and the difference.
- Entries with extra lines are version 2 (older app versions skip them instead of misreading them);
  ordinary weekly handovers stay version 1.
- Phone widths 320–430px: no sideways scrolling on the Dashboard card, Details or the extra lines.

#### Constraints and verification
No schema change, no new payments, bills, readings or expenses, no unrelated features. Regression
suite, docs checks, rendered checks at phone and desktop width, fresh-context independent review.
Production: backup first, one insert for the imported handover with sums asserted against the existing
payments, then fast-forward main and verify read-only.

## Weekly cash handover
Execution: Solo
Risk: High

### TASK-019 — Weekly caretaker cash handover (reference-only, correctable)

status: done
owner: builder
source: explicit human request (2026-12-10)
risk: High
checkpoint: Handovers reference existing payments/expenses without changing them

#### Objective
Weekend routine: record a caretaker cash handover for a collection period, reusing existing payment
and expense records, and show the expected amount, what was received and the difference.

#### Files
index.html (Payments tab card, handover helpers, loadHandovers, openHandoverModal, saveHandover,
renderHandovers, renderPayments hook), docs/sql/task-019-cash-handovers.sql, tests/cash-handover.spec.js,
tests/support/supabase-stub.js, docs/DATA_MODEL.md, docs/FEATURES.md, docs/DECISIONS.md (D-054, D-055),
TASKS.md, CHANGELOG.md, TEST_REPORT.md.

#### Acceptance criteria
- A handover records date, collection period, the included payments (who received each: caretaker or
  owner directly; optional rent / electricity split), included expenses (caretaker salary shown
  separately), amounts handed over earlier in the period, cash and electronic transfer received, and an
  optional note. Payments and expenses in the period are pre-selected; Cash payments default to the
  caretaker, other modes to the owner.
- Expected = caretaker-received payments − included expenses − handed over earlier; difference =
  (cash + transfer) − expected, shown live and stored with amount snapshots.
- A payment or expense can be in only one current handover (checked again against the server copy at
  save). A correction saves a new version that replaces the old one; the old version is kept and shown.
- History lists current handovers with monthly totals; a payment changed or deleted after the
  handover is flagged. The imported 2026-12-07 report is shown read-only and excluded from totals.
- No payment, bill, expense, room or settings row is written; tenant balances, revenue and reports
  unchanged. A handover is one insert into cash_handovers for the signed-in account.
- Deployment conditions (owner, 2026-12-10): no stale device or tab can overwrite or lose a saved
  handover (insert-only table, server-checked allocation and corrections, D-055); two-device saves,
  corrections, duplicate allocation and unrelated settings saves verified; per-account isolation
  verified; history cards with no sideways scroll at 320–430px; stored amounts unchanged after payments
  or expenses are edited or deleted.

#### Constraints and verification
Stored in the insert-only cash_handovers table (additive migration, D-055). No new architecture, no payment creation, no
unrelated changes. Mobile layout at phone width. Regression tests, full suite, docs checks, fresh
independent review; lands approved (red-zone: money arithmetic and settings write path), held for
human merge.

## November 2026 reconciliation: correct rental due dates on existing bills
Execution: Solo
Risk: High

### TASK-018 — Correct an existing bill's rental due date without recalculation

status: done
release evidence: branch task-018-bill-due-correction and commit 3fbf87b are contained in origin/main (production); status corrected 2026-12-21 from merge evidence.
owner: builder
source: explicit human request (2026-12-10); November reconciliation priority
risk: High
checkpoint: Existing bills show a corrected or unconfirmed due date; no bill row is written

#### Objective
The legacy "5th of the following month" deadline is wrong for November 2026 bills. Let the owner
correct the rental due date shown for one existing legacy bill (no arrangement), or mark it Not
confirmed, without rewriting the bill or recalculating any amount.

#### Files
index.html (rentalDueCorrection, legacyDueDate, dueDateInfo, getOverdueBills, buildReminderMsg,
buildBillHTML, renderBilling due line, openDueCorrection, saveDueCorrection, saveBaseline),
tests/due-date-correction.spec.js, docs/DATA_MODEL.md, docs/FEATURES.md, docs/DECISIONS.md (D-053),
TASKS.md, CHANGELOG.md, TEST_REPORT.md.

#### Acceptance criteria
- Corrections live in `phase1Baseline.rentalDueCorrections` in the signed-in account's settings
  row as bill id → date or null (Not confirmed); saving one writes only that settings row through
  the existing settings path. No bill, payment or room row is written.
- A legacy bill with a correction shows that date (or "Not confirmed") on the billing card, payment
  picker, bill sheet, printed bill and reminder; overdue days use the corrected date; a Not confirmed
  bill is never reported late. Bills without a correction keep the legacy date unchanged.
- Arrangement bills ignore corrections and offer no control; with no confirmed starting balances the
  control is hidden. Invalid stored values are ignored. Saving starting balances keeps corrections.
- Rent, electricity, water, Wi-Fi, totals, payments, balances, tenant snapshots and bill ids are
  identical before and after; re-computing an existing bill is unchanged.
- The bill's existing arrangement metadata is not reused: it needs Phase 1 terms November bills
  never had, and a managed re-save would recalculate (recorded in D-053).

#### Constraints and verification
No schema change, no recalculation, no new architecture or unrelated changes. Old app versions cannot
overwrite corrections (the stale-client guard already refuses changes to `phase1Baseline`).
Regression tests, full suite, docs checks, fresh independent review; lands approved (red-zone: overdue
calculation and the settings write path), held for human merge. November values are applied only
after the owner approves the preview.

## Phase 1 release blockers: account isolation of queued writes
Execution: Solo
Risk: High

### TASK-017 — Queued writes and the legacy backup never cross accounts; consistent sync wording

status: done
release evidence: branch task-017 and commit b1dd942 are contained in origin/main (production); status corrected 2026-12-21 from merge evidence.
owner: builder
source: explicit human request (2026-12-09), TASK-016 re-review should-fix items; final Phase 1 task
risk: High
checkpoint: No queued op or legacy backup syncs under an account it does not belong to

#### Objective
Narrow release blockers only, no sync redesign: (1) the badge and review panel use the same,
account-scoped wording; (2) queued ops never sync under a different account; (3) the ownerless
legacy apt_local_db backup uploads only after the signed-in owner explicitly confirms it.

#### Files
index.html (flushOutbox skip and ownerless-delete match, updateSyncStatus, renderOutboxReview line,
ownOutbox, refreshFromCloud and saveManagementDraft pending checks, syncLocalBackup,
openLegacyBackupPrompt, keepLegacyBackup, uploadLegacyBackup), tests/account-isolation.spec.js,
tests/failed-save-recovery.spec.js and tests/phase1.spec.js (assertions superseded by this task),
tests/support/supabase-stub.js (delete().select() returns deleted rows; test-only), docs/ARCHITECTURE.md,
docs/DATA_MODEL.md, docs/DECISIONS.md (D-052), docs/PHASE1_PRODUCTION_READINESS.md, TASKS.md,
CHANGELOG.md, TEST_REPORT.md.

#### Acceptance criteria
- Badge counts only the signed-in account's ops; with only another account's ops it reads
  "✓ Your changes are saved · N held for another account", matching the panel's "Your changes are saved".
- flushOutbox never replays an op owned by another account (upsert user_id / delete owner); it waits
  for that account. Ownerless (pre-TASK-016) deletes count as done only when they removed a row of
  this account; a zero-row match is held and shown, never silently dropped.
- Another account's held ops do not block this account's refresh or arrangement saves.
- The legacy backup is never uploaded automatically: a prompt shows its contents summary and the
  signed-in email, Upload stays disabled until the owner ticks the confirmation, "Not my data" keeps it
  on the device, and a prompt opened for one account cannot upload under another session.
- Upload still uses the legacy identity (TASK-016). Existing tests, Hard Rules 3-7 and billing unchanged.

#### Constraints and verification
No redesign, unrelated refactor or new features. No production migration, configuration, merge or
deploy. Regression and mutation tests, full suite, docs checks, fresh independent review; lands
approved (red-zone, held human merge). After this task Phase 1 development is frozen.

## Phase 1 failed-save recovery
Execution: Solo
Risk: High

### TASK-016 — Failed-save recovery: review, copy and discard rejected local writes

status: done
release evidence: branch task-016 and commit baa9215 are contained in origin/main (production); status corrected 2026-12-21 from merge evidence.
owner: builder
source: explicit human request (2026-12-09), TASK-015 review should-fix items 1 and 2
risk: High
checkpoint: A rejected local write can be reviewed and discarded safely; legacy backups are judged as legacy

#### Objective
Let the owner recover from writes the server refused (in particular outdated-version refusals from
the stale-client guard) without clearing localStorage by hand, and close the legacy backup upload
bypass. The version header stays compatibility protection, not authentication or authorization.

#### Files
index.html (outbox: loadOutbox, enqueue, clientInfoFor, tagForGen, isStaleClientRejection,
classifyWriteError, reportWriteRejection, persistUpsert, persistDelete, flushOutbox, bulkReplaceCloud,
updateSyncStatus, new review/discard/reload functions, syncLocalBackup, refreshFromCloud, sync badge
markup and CSS, management pending-sync copy), tests/failed-save-recovery.spec.js,
tests/support/supabase-stub.js (opt-in stale-guard model, writesOnly failures, filtered single select;
test-only), docs/ARCHITECTURE.md, docs/DATA_MODEL.md, docs/FEATURES.md, docs/DECISIONS.md (D-051),
docs/PHASE1_PRODUCTION_READINESS.md, TASKS.md, CHANGELOG.md, TEST_REPORT.md.

#### Acceptance criteria
- Failed (red, NOT saved), pending (amber) and saved (green, brief) states are distinct; the badge
  opens a review listing each op with the affected room, bill or payment in plain language.
- Only rejected ops can be discarded, one at a time, after confirmation; review and Copy are
  available first. Discard never issues a server write or delete and leaves other queued ops intact.
- After discard the record is re-read from the server (user_id + id) and other still-valid queued
  edits to it are re-applied; a failed re-read never removes the local record.
- An outdated-version refusal is marked and never auto-retried; it does not freeze cloud refresh.
  Other server rejections keep retrying as before.
- Queued ops replay under their own generation; flush merges by opId so concurrent enqueue/discard
  is not lost.
- The legacy apt_local_db upload uses the legacy identity: protected Phase 1 records are refused and
  held for review; unmanaged accounts still upload in full.
- Another account's queued ops on the same device are never shown, copied, discarded or re-applied
  (review rework, Hard Rule 5); new queued deletes record their owner.
- Legacy workflow, Hard Rules 3-7 and existing tests unchanged; mobile-friendly stacked layout.

#### Constraints and verification
No production migration, configuration, merge or deploy; main unchanged. Regression tests for rejected
writes, offline recovery, multiple queued ops, financial records and legacy backup uploads, with
mutation checks. Full Playwright suite, docs checks, fresh independent review; lands approved
(red-zone: outbox, write status, persistence; held for human merge).

## Phase 1 stale-client protection and Room 8 verification
Execution: Solo
Risk: High

### TASK-015 — Server-side stale-client write guard; Room 8 and December 2026 verification

status: done
release evidence: branch task-015 and commit 2021290 are contained in origin/main (production); status corrected 2026-12-21 from merge evidence.
owner: builder
source: explicit human follow-up (2026-12-07)
risk: High
checkpoint: Old app versions cannot overwrite Phase 1 records; Room 8 rules verified

#### Objective
Do not rely only on updating phones. Add a client-generation marker and a database guard that
rejects stale-client writes to managed rooms, arrangement bills, their payments and the Phase 1
baseline. Verify Room 8 rules and record December 2026 as the confirmed prospective month.

#### Files
index.html (createClient options, enqueue, flushOutbox only), docs/sql/phase1-stale-client-guard.sql,
docs/sql/nonprod/phase1-stale-client-guard-test.js and output, tests/stale-client-and-room8.spec.js,
tests/support/supabase-stub.js (setHeader + options recording, test-only), docs/DATA_MODEL.md,
docs/DECISIONS.md (D-050), docs/PHASE1_PRODUCTION_READINESS.md, docs/sql/nonprod/README.md,
TASKS.md (TASK-015), CHANGELOG.md, TEST_REPORT.md.

#### Acceptance criteria
- Client X-Client-Info = `supabase-js-web/2.108.2 apt-manager-phase1/1` (existing CORS-allowed header).
- New outbox ops carry gen 1; ops without gen replay with the legacy header via setHeader; queued
  ops keep their gen; no change to queue order, error classification or status reporting.
- Guard SQL: fail-closed preconditions, four triggers, API-only gating, P0001 readable message,
  no policy/grant/data change, schema-only rollback documented. Legacy unmanaged writes unaffected.
- Non-production: legacy rejected/allowed matrix passes against real PostgREST + PostgreSQL 17.
- Room 8 (rent-bearing, null rental day, water 0, Wi-Fi 0, rate 22): electricity by meter only,
  rent held, prev balance 0, no legacy rent or invented date in grid, saved row or print.
- December 2026 prospective: November untouched by save/recompute; no carry; November start refused.

#### Constraints and verification
No production migration, configuration, merge or deploy. Full Playwright suite, docs checks,
fresh independent review; lands approved (red-zone, held human merge).

## Phase 1 unconfigured rental-date hold
Execution: Solo
Risk: High

### TASK-014 — Hold unresolved rental due dates; never fall back to legacy billing

status: done
release evidence: branch task-014 and commit bea51f6 are contained in origin/main (production); status corrected 2026-12-21 from merge evidence.
owner: builder
source: explicit human follow-up (2026-12-07), TASK-013 configuration blocker
risk: High
checkpoint: Unresolved managed rental terms cannot create bills or borrow legacy dates

#### Objective
Unknown rental due dates display "Not configured". Explicitly managed rooms whose rent-bearing
terms lack a rental day, or that have no terms, are held: no new bill, never legacy rent or the
legacy 5th. Free rent/caretaker need no rental day. Preserve historical bills, electricity
arithmetic, legacy unmanaged accounts, and reserved/vacant non-billing. Also execute migration and
real API compatibility tests in a non-production environment and rehearse backup/recovery.

#### Files
index.html (Phase 1 terms/hold/display paths only), tests/rental-hold.spec.js,
tests/older-client-compatibility.spec.js (blocker test inverted), docs/DATA_MODEL.md,
docs/PHASE1_PRODUCTION_READINESS.md, docs/sql/nonprod/*, TASKS.md (TASK-014), CHANGELOG.md, TEST_REPORT.md.

#### Acceptance criteria
- validTerms accepts rentalDay null; managementOf accepts it; form blank day saves null.
- (Owner decision D-049 after review rework.) Rent-bearing terms with null day: bill electricity/
  water/WiFi from terms, record reading, rent held out of total (arrangement.rentHeld, rentalDue null),
  shown "Not configured (held)" in billing grid, print, ledger, Bill Sheet and reminders; rent later
  only via reviewed charge. Empty terms (billingHeld): computeBill null, held card without inputs,
  Generate All/Quick Entry skip, dashboard neither demands, counts nor offers Generate.
  Months before the first term keep legacy billing (boundary test).
- Tenant card shows "Rental due: Not configured" (empty terms: "Rent terms not configured", no legacy
  rent); Bill Sheet due column shows it for unresolved unbilled rows; rendered dashboard test.
- noRentDue terms compute rent 0 with configured electricity; arrangement.rentalDue null renders
  "Not configured (no rent due)"; arrangementOf accepts null only for no-rent terms.
- Saved historical bills on unresolved rooms unchanged; legacy unmanaged billing/due dates unchanged;
  reserved/vacant never billed. All writes stay user_id scoped through persistUpsert.
- Non-production PostgreSQL 17 + PostgREST migration/pre/post verification, API compatibility,
  backup/restore and drift-guard rehearsal with synthetic data; limitations disclosed.

#### Constraints and verification
No production migration, configuration, deployment, push or merge. No Phase 2/3, no retroactive
billing or automatic November carry. Prospective configuration period December 2026 is a recorded
owner proposal, not applied. npm test -- --workers=1, docs checks, git diff --check; fresh
independent review; lands approved (red-zone, held human merge).

## Phase 1 production readiness packet
Execution: Solo
Risk: High

### TASK-013 — Prepare Phase 1 production readiness evidence only

status: done
release evidence: branch task-013 and commit 5e77765 are contained in origin/main (production); status corrected 2026-12-21 from merge evidence.
owner: builder
source: explicit human readiness-only request (2026-12-07)
risk: High
checkpoint: Public reviewable packet; production execution remains separately held

#### Objective
Prepare exact additive SQL, read-only verification queries, protected backup/recovery procedure and
bounded older-client fixture evidence from approved implementation9866484. Preserve TASK-012.

#### Files
docs/PHASE1_PRODUCTION_READINESS.md; docs/sql/phase1-migration.sql;
docs/sql/phase1-preverification.sql; docs/sql/phase1-postverification.sql;
tests/older-client-compatibility.spec.js; TASKS.md (TASK-013 only); CHANGELOG.md; TEST_REPORT.md.

#### Acceptance criteria
- Fail-closed transaction adds only nullable rooms.management/bills.arrangement JSONB; no defaults,
  backfill, RLS/grant/constraint changes or existing rooms.data mutation. Exact all-seven-table
  row/security comparisons abort on drift. Preserve existing rooms.data nullable JSONB default{}.
- Read-only before/after queries cover columns, all seven owner counts, payment totals, orphans,
  cross-owner references, exact existing-row fingerprints and security metadata. Owner UUID remains
  a private parameter, never guessed. Reported aggregates are labeled unverified.
- Backup verification, protected storage, failed-transaction recovery and non-destructive schema
  rollback are explicit. No migration/config/data writes, release, push, merge or credentials.
- Actual old HTML8dec264 runs offline with new null/nonempty metadata and eight opaque data rows;
  reads produce no writes, same-owner room edit preserves unknown data and financial rows, loaded
  metadata roundtrips. Distinguish stub evidence from real PostgREST/concurrency/queued-write proof.
- Private room-note export query supports a separately reviewed account preview. No actual room
  notes, owner UUID or record exports in Git/vault; unknown individual dates remain unresolved.

#### Constraints and verification
Readiness only; no application edits, Phase2/3, automatic notes-to-transactions, November carry or
bill generation. SQL is an unexecuted review artifact, not registered/applied migration history.
Run focused compatibility tests, npm test -- --workers=1, docs checks and git diff --check; self-review
and applicable QA in evidence. Independent fresh review and held human execution/release remain.

## Phase 1 local property management
Execution: Solo
Risk: High

### TASK-012 — Explicit arrangements, occupancy and prospective schedules

status: done
release evidence: branch task-012 and commit 9866484 are contained in origin/main (production); status corrected 2026-12-21 from merge evidence.
owner: builder
source: explicit human Phase1 authorization (2026-12-07)
risk: High
checkpoint: Local fixtures and independent held review

#### Objective
Implement local Phase1 only under docs/PHASE1_COMPATIBILITY.md; preserve account legacy behavior,
historical identities, all bills/payments/orphans and unknown rooms.data. New nullable metadata columns
are a proposal requiring separate migration authorization. No production access, push, deploy or commit.

#### Files
index.html; tests/phase1.spec.js; tests/support/phase1-fixtures.js; docs/PHASE1_COMPATIBILITY.md;
docs/ARCHITECTURE.md; docs/DATA_MODEL.md; docs/FEATURES.md; docs/DECISIONS.md; PLAN.md; TASKS.md;
CHANGELOG.md; TEST_REPORT.md; STATUS.md. Reviewer owns REVIEW.md. No automation/auth redesign.

#### Acceptance criteria
- Version/type validated additive rooms.management/bills.arrangement, preserve unknown data and
  all legacy fields. Absent/malformed metadata safely falls back; no automatic data setup at login.
- Occupied/vacant/reserved, stay regular/transient/caretaker, away and current/history independent.
  Reserved never available or bill eligible. Current and history separate; duplicate current physical
  number prevented on explicit setup; Reymart R15 appears once current while old R13 financial history stays.
- Prospective required effective month, fixed/per-person/free rent, zero water/WiFi, independent
  reading day and optional electricity deadline, one recurring rental due day; Manila/calendar clamp.
  Snapshots preserve historical charges/dates/away; no retroactive recalculation or generation.
- Explicit account baseline guard blocks unverified previous carry for new arrangements and reports
  Needs review. Legacy arrangements/bill totals unchanged; unallocated combined payments never prove
  rent/electricity paid or overdue. Deposit deadline is reminder only, no inferred historical payment.
- Explicit fixture examples match compatibility map, no synthesized financial transactions. Preserve
  all orphan receipts and account-scoped rows; setup keeps counts/totals unchanged. Legacy accounts
  never receive property-specific defaults. Missing-column rejection shows not-saved, preserves draft.
- Per-row writes only through sanctioned writer with ownership, read-error safety/outbox preserved.
  No silent unknown-column dropping; account switch and pending/rejected writes handled truthfully.
- Tier2 design brief in PLAN applied; responsive/rendered checks, meaningful fixture and full tests
  workers1, worked arithmetic examples, self-review/QA and docs checks recorded. Builder ends review
  only when acceptance passes; independent review and human-held release required.

#### Verification
npm test -- --workers=1; targeted phase1 fixtures; docs consistency and decisions; git diff --check;
screenshots320/360/390/768/1366/1600 + print +200%, inspected. No real device/live database claim.

> Claude's handoff contract to Codex. The ONLY thing Codex executes from.
> One task per entry. Codex updates only the `status` field of the task it is working on.

<!-- ═══════════════════════════════════════════════════════
     BQ-001 · Failed reads must not look like an empty database
     Risk: High · Execution: Solo (Hard Rule 10 — never chained)
     ═══════════════════════════════════════════════════════ -->

### TASK-001 — Make `loadDB()` surface read failures instead of rendering an empty database

status: done
owner: Codex
source: BQ-001
risk: High
checkpoint: Read-path error handling complete

> Risk High — red zone, Hard Rule 4. Solo execution, never chained (Hard Rule 10).

#### Objective

`loadDB()` in `index.html` fires seven Supabase selects via `Promise.all` and checks `.error` on
none of them. Supabase resolves a failed query as `{ data: null, error }` rather than throwing, so
`rooms.data || []` silently converts a connection failure into an empty array, and
`settings.data ? … : newDB().settings` silently resets the electric rate to its default of 17.

The result is an app that renders as a real, empty apartment manager after a failed load. The user
cannot tell this from actual data loss. If they respond by re-entering rooms and bills, each new
row receives a fresh `crypto.randomUUID()` that cannot collide with the real rows still in
Supabase — leaving a permanently duplicated database.

Make a failed read impossible to mistake for real data.

#### Files

- `index.html` → `loadDB()` — the fix.
- `index.html` → `doLogin()` — calls `loadDB()` then unconditionally proceeds to `renderAll()` and
  `init()`. Must not render a successful-looking app after a failed load.
- `index.html` → `init()` — same pattern on the boot path.
- `index.html` → `refreshFromCloud()` — **the second and worse instance.** It calls `loadDB()` then
  `renderAll()` on window focus, on reconnect, and on `visibilitychange`. Its `try/catch` cannot
  fire, because `loadDB()` does not throw. A brief blip while the landlord is mid-task therefore
  blanks the screen they are working in. Confirmed by test: rooms go 2 → 0.
- `index.html` — wherever the new error state's markup and styling belong; match surrounding
  conventions (see `#sync-status` and `#login-err` for how existing states are done).

Do not modify any other file. In particular, **do not edit anything under `tests/`** — the suite
is the acceptance criteria. If you believe a test is wrong, set `status: blocked` and say so;
do not weaken it.

#### Acceptance criteria

1. Every one of the seven results in `loadDB()` has its `.error` checked before its `.data` is
   used.
2. If **any** of the seven failed, the global `db` is **not** reassigned. Whatever was there
   before — including `undefined` on a first load — stays. No partial population, no mixing good
   tables with empty ones.
3. On failure the user sees an explicit, blocking error state saying the data could not be loaded,
   with a retry control. It must be impossible to reach the normal app views showing empty data
   after a failed load.
4. Retrying re-runs `loadDB()` and, on success, proceeds normally to `renderAll()` / `init()`.
5. The failure state distinguishes "could not reach the server" from "the server refused the
   request", consistent with how `classifyWriteError()` treats writes (D-003). The user-facing
   copy may be simple, but a rejection must not be presented as a transient blip.
6. A settings read failure does **not** fall back to `newDB().settings`. Silently resetting the
   electric rate to 17 is itself a Hard Rule 7 problem — wrong rate, wrong bill.
7. On success, behavior is byte-for-byte unchanged from today, including the
   `migrateBillSnapshots()` call at the end.
8. `refreshFromCloud()` never replaces good on-screen data with empty data. If its `loadDB()` call
   fails, the existing `db` and the rendered UI stay as they were; surface the failure without
   destroying what the landlord is looking at.
9. **`npm test` passes — all 32 tests.** The six currently-failing tests in
   `tests/read-failures.spec.js` are this task's acceptance criteria in executable form, and the
   26 that pass today must still pass afterwards.

#### Constraints

- **Hard Rule 3:** do not introduce any whole-db write. This is a read-path task; the write path,
  the outbox, and `classifyWriteError()` are not to be touched.
- **Hard Rule 5:** every select keeps its `.eq('user_id', uid_user)` filter. Do not drop or
  restructure the scoping while refactoring.
- **Hard Rule 9 / D-001:** vanilla JS in `index.html`. No framework, no build step, no npm
  package, no new CDN dependency.
- **Hard Rule 8:** if you update docs, reference function names and DOM ids, never line numbers.
- Keep `Promise.all` — do not serialize the seven queries. Load time matters and parallelism is
  not the bug.
- Match the surrounding code style: the existing comment density in the persistence layer is high
  and explains *why*, not *what*. Follow that.
- Out of scope: offline read caching, retry/backoff policy, and the
  `typeof mortgages !== 'undefined'` dead check (fold that in **only** if it does not widen the
  diff — otherwise leave it).

#### Verification steps

Run `npm test`. The suite is the specification — see `tests/README.md`.

**Baseline before you start: 26 passing, 6 failing.** The six failures are in
`tests/read-failures.spec.js` and are this task's acceptance criteria written as executable tests:

| Test | Acceptance criterion |
|---|---|
| total network failure at boot does not render an empty app | AC-2, AC-3 |
| server rejection is distinguished from being offline | AC-5 |
| ONE failing table out of seven must not produce a partial db | AC-2 |
| a settings-only failure must not silently reset the electric rate | AC-6 |
| retry after a failure loads the data correctly | AC-4 |
| a failed background refresh must not wipe data already on screen | AC-8 |

Done means **32 passing, 0 failing**, with no test modified. The suite drives the real
`index.html` through a stubbed Supabase client, so these are genuine end-to-end runs, not unit
mocks of your own code.

Also confirm by hand once, because a green suite is not the same as a working app:

- Log in normally with a live connection. Everything renders as before.
- With DevTools set to Offline, reload. You get the error state, not an empty apartment manager.
- Restore the connection and use the retry control. The app recovers.

Record the `npm test` summary line and the manual pass in `TEST_REPORT.md`. "Tests pass" alone is
not an acceptable entry — give the counts.

#### Notes for the reviewer

Per D-032 this task lands **`approved`** (held for human merge), not `done`. It touches the read
path and the `db` assignment — squarely in the Hard Rule 4 red zone. It must not auto-merge to
`main`, which is production.

<!-- ═══════════════════════════════════════════════════════
     BQ-002 · "Go to Billing" lands on the wrong month and highlights the wrong tab
     Risk: High · Execution: Solo (Hard Rule 10 — never chained)
     ═══════════════════════════════════════════════════════ -->

### TASK-002 — Fix "Go to Billing": correct target month, target room, and nav highlight

owner: codex
status: done
source: BQ-002
priority: P1
depends-on: none
risk: High
checkpoint: Dashboard→Billing navigation correct

> Risk High — the outcome of getting this wrong is a bill saved against the wrong `period` (Hard
> Rule 7 by consequence). Solo, never chained (Hard Rule 10).

#### Objective

In `renderNotices()`, the "🧾 No … bill yet" notice's only call to action is `goGenerateBill()`
invoked with **no arguments**. `goGenerateBill(roomId)` then:
- ignores its `roomId` entirely,
- never sets the Billing period selectors `bill-m` / `bill-y`, and
- highlights the wrong nav button: it activates `document.querySelectorAll('nav button')[2]`.
  Nav order is Dashboard 0, Rooms 1, **Tenants 2**, Billing 3 — so index 2 is Tenants. The Billing
  panel shows while the **Tenants** tab reads active.

Because the period is left at whatever `initPeriodSels()` set (the current month), the landlord
arrives to enter *last* month's readings into *this* month's bill. `computeBill()` pulls
`prevBalance` from `prevPer(period)`, so a wrong period corrupts the carried-balance chain from
that point on. Separately, `renderNotices()`'s "View Maintenance" button targets
`nav button:nth-child(7)` — 1-indexed that is **Mortgage**, not Maintenance (Maintenance is the
8th nav button). Two independent hardcoded nav indices, both wrong.

#### Files

- `index.html` → `renderNotices()` — pass the notice's already-computed period into the CTA; fix
  the "View Maintenance" target.
- `index.html` → `goGenerateBill()` — accept and honor a period; set `bill-m`/`bill-y`; scroll to
  the room; activate the Billing nav button by target, not index.
- `index.html` → `renderDashboard()` — the dashboard room-table "Generate" call site, if it needs
  the period-carry contract in AC-2.

Do not modify any other file. Adding or extending a test under `tests/` **is allowed** for this
task (unlike TASK-001, whose tests were the pre-written spec).

#### Acceptance criteria

1. `goGenerateBill()` accepts and honors a target period. When invoked from a dashboard **notice**,
   the Billing period selectors `bill-m`/`bill-y` are set to the notice's period *before*
   navigating, and `renderBilling()` reflects that month. The notice's already-computed period `p`
   in `renderNotices()` is passed into the call rather than recomputed.
2. When invoked from the dashboard **room table** ("Generate", which passes a `roomId`), it carries
   the dashboard's currently-shown month (`dash-m`/`dash-y`) into `bill-m`/`bill-y` — **not** the
   notice period — and scrolls the Billing view to that room's card `#bill-room-<roomId>`.
3. Navigation activates the **Billing** nav button looked up by its `showTab('billing', …)` target,
   never by a hardcoded index. No other tab reads as active afterward.
4. `renderNotices()`'s "View Maintenance" button activates the **Maintenance** nav button, looked up
   by its `showTab('maintenance', …)` target rather than `nth-child(7)`.
5. `npm test` passes — all 32 tests, 0 failing.

#### Constraints

- No framework, no build step, vanilla JS in `index.html` (Hard Rule 9 / D-001).
- Reference DOM ids and function names, never line numbers (Hard Rule 8).
- Do **not** touch persistence, bill/payment arithmetic, or the read path — this is UI navigation.
- Look nav buttons up by their `showTab('<tab>', …)` onclick target so the mapping survives any
  future nav reordering. Do not hardcode a new index.

#### Verification steps

Run `npm test` (32 passing, 0 failing). Manual, recorded in `TEST_REPORT.md` with counts:
- From Dashboard showing a "No <last month> bill yet" notice, click **Go to Billing** → Billing tab
  is active and the period is last month.
- From a dashboard room row, click **Generate** → Billing active, period = the month the dashboard
  was showing, scrolled to that room's card.
- Click **View Maintenance** on the open-repairs notice → Maintenance tab is active.

#### Notes for the reviewer

Consequence is a bill written against the wrong `period` (Hard Rule 7 by consequence). Per D-032
this lands **`approved`** (held for human merge), not `done`.

<!-- ═══════════════════════════════════════════════════════
     BQ-003 · Quick Entry's Total Due disagrees with the bill it saves
     Risk: High · Execution: Solo (Hard Rule 7 — bill arithmetic; never chained)
     ═══════════════════════════════════════════════════════ -->

### TASK-003 — Make Quick Entry's preview equal the bill it actually saves

owner: builder (claude2)
status: done
source: BQ-003
priority: P1
depends-on: none
risk: High
checkpoint: Quick Entry preview reconciled with saved bill

> Risk High — bill arithmetic, red zone under Hard Rule 7. **Worked numeric examples required in
> `TEST_REPORT.md`, not just "tests pass".** Solo, never chained (Hard Rule 10).

#### Objective

Three formulas that must agree do not. `computeBill()` totals
`rent + electricity + water + wifi + prevBalance + carryIn + extrasTotal`. `updateBillRow()` (the
main Billing grid's live preview) matches it, including `carryIn` and `extrasTotal`. `qeCalc()`
(Quick Entry's live preview) totals `rent + elec + water + wifiAmt + prevBal` and stops — **no
`carryIn`, no `extras`**. So a room carrying a transferred balance (set by `executeTransfer()`) or a
one-off charge (set by `saveCharges()`) previews low, and `qeGrand()` sums the understated per-room
totals.

Second, separate defect in the same path: `saveQuickEntry()` calls
`computeBill(r.id, p, prev, curr, persons, wifi)` **without** the 7th `away` argument, so
`computeBill()` falls back to the saved away-flag (regular room with `water === 0`) and writes
`water = 0`; meanwhile `qeCalc()` unconditionally previews `persons × water`. A room marked away
previews water charged but saves water zero.

Make Quick Entry's preview equal, room for room, the `totalDue` that `saveQuickEntry()` writes.

#### Files

- `index.html` → `qeCalc()` — add `carryIn` + `extrasTotal` from the existing bill; honor the away
  state consistently with what gets saved.
- `index.html` → `qeGrand()` — only if the grand-total roll-up needs adjustment.
- `index.html` → `saveQuickEntry()` — reconcile the `away` argument so preview == saved (either
  pass `away` explicitly, or leave `computeBill()`'s fallback and make `qeCalc()` match that
  fallback — pick whichever makes preview == saved and state which in `TEST_REPORT.md`).

Adding or extending a test under `tests/` **is allowed** for this task.

#### Acceptance criteria

1. `qeCalc()`'s per-room total includes `carryIn` (= `existing.carryIn`) and `extrasTotal`
   (= sum of `existing.extras[].amount`) read off the room's existing bill for the period, exactly
   as `computeBill()` / `updateBillRow()` compute them.
2. `qeCalc()` honors the away state consistently with what `saveQuickEntry()` → `computeBill()`
   persists: an away-state room (regular room whose saved bill has `water === 0`) previews water = 0
   and wifi = 0, matching the saved figure. Quick Entry does **not** gain an away control — it must
   only stop misreporting (PROP-003 recommendation).
3. For every room, the number `qeCalc()` displays equals the `totalDue` that `saveQuickEntry()`
   writes via `computeBill()` for the same inputs. `qeGrand()` equals the sum of those saved
   `totalDue` values.
4. Behavior is byte-for-byte unchanged for rooms with no `carryIn`, no `extras`, and not away.
5. `npm test` passes — all 32 tests, 0 failing.

#### Constraints

- **Hard Rule 7:** do not change the arithmetic in `computeBill()` — align the preview *to* it.
- No framework/build; vanilla JS (D-001). Names not line numbers (Hard Rule 8).
- Do not touch the persistence or read path.

#### Verification steps

**Hard Rule 7 — `TEST_REPORT.md` must carry worked numeric examples**, with the `npm test` counts:
- (a) A room with a `carryIn` and one extra charge: show `qeCalc()` preview == saved `totalDue`
  with the full arithmetic written out.
- (b) An away-marked room: show preview water == saved water (0).

Add a Playwright assertion in `tests/billing-math.spec.js` (it already drives the real `index.html`
through a stubbed Supabase client — follow its patterns) proving `qeCalc()`'s displayed total equals
the saved bill's `totalDue` for a room with `carryIn` + `extras`. Run `npm test` — must be **32
passing, 0 failing** (33+ if you add a test). Manual: open Quick Entry for a room with a transferred
balance → the previewed Total Due matches the bill after Save.

#### Notes for the reviewer

Red zone, Hard Rule 7. Verify the worked examples in `TEST_REPORT.md`, not just a green suite. Per
D-032 this lands **`approved`** (held for human merge), not `done`.

<!-- ═══════════════════════════════════════════════════════
     BQ-004 · Bill Sheet omits moved-out tenants who still owe for that month
     Risk: High · Execution: Solo (Hard Rule 7 by consequence; never chained)
     ═══════════════════════════════════════════════════════ -->

### TASK-004 — Bill Sheet must include moved-out tenants who have a saved bill for the month

owner: builder (claude2)
status: done
source: BQ-004
priority: P1
depends-on: none
risk: High
checkpoint: Bill Sheet room filter matches Dashboard/Billing

> Risk High — decides which bills land on a printed collection artifact (Hard Rule 7 by
> consequence). Solo, never chained (Hard Rule 10).

#### Objective

`renderBillSheet()` filters rooms with `roomStatus(r) === 'active'` only. `renderDashboard()` and
`renderBilling()` both use `roomStatus(r) === 'active' || getBill(r.id, p)`, each with a comment
that moved-out/inactive rooms must still show for months where they have a saved bill, so past
records are never hidden. Because the Bill Sheet omits those rooms, a tenant who moved out mid-cycle
still owing for the month they lived there is absent from the printed sheet handed to the caretaker,
and the money is never asked for. The sheet's Total Billed / Balance are computed from the same
truncated `rows`, so they understate the month to match. `printBillSheet()` prints exactly what
`renderBillSheet()` builds, so the omission reaches paper. The balance stays visible on Dashboard
and Billing — the app knows about it and hides it only from the artifact that drives collection.

#### Files

- `index.html` → `renderBillSheet()` — the room filter, the totals derived from `rows`, and the
  moved-out badge.
- `index.html` → `printBillSheet()` — only if the printed markup needs the badge shown/hidden.

Adding or extending a test under `tests/` **is allowed** for this task.

#### Acceptance criteria

1. `renderBillSheet()` uses the same filter as `renderDashboard()` / `renderBilling()`:
   `roomStatus(r) === 'active' || getBill(r.id, p)`.
2. The Bill Sheet totals (Total Billed, Collected, Balance, and every per-column sum) are computed
   from the corrected `rows`, so a moved-out tenant's saved bill is included.
3. A moved-out tenant's row is visually marked on the sheet using the existing `badge b-moved`
   ("Moved Out") that Dashboard/Billing already append in this exact case.
4. Rooms with no saved bill for the period render as they do today; the "N of M rooms billed" count
   still means rooms that have a bill.
5. `npm test` passes — all 32 tests, 0 failing.

#### Constraints

- One-predicate change to match the two screens that already got it right; keep the totals math
  derived from the visible `rows` so they never diverge.
- No framework/build (D-001). Names not line numbers (Hard Rule 8). Do not touch persistence or the
  read path.

#### Verification steps

Hard Rule 7 by consequence — `TEST_REPORT.md` must show a worked case with the `npm test` counts: a
room set moved-out with a saved bill carrying a balance for period P appears on the Bill Sheet for P
with the Moved Out badge, and the sheet's Total Balance includes that balance. Add a Playwright
assertion (extend `tests/billing-math.spec.js` or add a spec) reproducing it. Run `npm test` — 32
passing, 0 failing (33+ with the added test). Manual: generate a bill, move that tenant out, open
the Bill Sheet for that month → row present with badge, totals include it.

#### Notes for the reviewer

Red zone by consequence — Hard Rule 7 governs what a real person is asked to pay. Per D-032 this
lands **`approved`** (held for human merge), not `done`.

<!-- ═══════════════════════════════════════════════════════
     BQ-005 · Background refresh silently discards meter readings typed into the Billing grid
     Risk: High · Execution: Solo (read path, Hard Rules 3-4; never chained)
     ═══════════════════════════════════════════════════════ -->

### TASK-005 — Background refresh must not discard unsaved readings in the Billing grid

owner: builder (claude2)
status: done
source: BQ-005
priority: P1
depends-on: TASK-001
risk: High
checkpoint: refreshFromCloud guards unsaved Billing input

> Risk High — `refreshFromCloud()` is the read path; the fix changes when `loadDB()` / `renderAll()`
> are allowed to run. Red zone under Hard Rules 3-4. Solo, never chained (Hard Rule 10).

#### Objective

`refreshFromCloud()` runs on `visibilitychange`, `focus`, and `online`. It guards on `_refreshing`,
a missing `_session`, an open `#overlay`, a non-empty outbox, and an 8s throttle — then runs
`loadDB()` + `renderAll()`, which rebuilds the Billing grid from `db`. The grid's inputs
(`prev-<id>`, `curr-<id>`, `persons-<id>`, `wifi-<id>`, `away-<id>`) are inline in
`#billing-content`, **not** in a modal, so the open-`#overlay` guard — the codebase's own
"don't yank an in-progress edit" acknowledgement — never protects them. On a phone, typing eight
rooms' readings then briefly switching apps fires `visibilitychange`, and a **successful** refresh
silently wipes every unsaved reading. Quick Entry (a modal) is protected; the main grid it
duplicates is not.

This is distinct from the *failed*-refresh case TASK-001 fixed (leave `db` intact, quiet toast).
This is a **successful** refresh discarding un-saved local input. Per PROP-005, **suppress** the
refresh while readings are pending — matching the open-modal precedent — rather than
refresh-and-restore.

#### Files

- `index.html` → `refreshFromCloud()` — add the early-return guard.
- `index.html` — a small helper to detect unsaved Billing-grid input, placed near the billing
  render code, if needed.

Adding or extending a test under `tests/` **is allowed** for this task.

#### Acceptance criteria

1. `refreshFromCloud()` returns early (no `loadDB()`, no `renderAll()`) when the **Billing** tab is
   the active view *and* its grid holds unsaved meter-reading input — i.e. a `curr-<id>` (or other
   editable grid input) value differing from the saved bill state it was rendered from. Model the
   guard on the existing open-`#overlay` early return.
2. The suppression is specific to unsaved Billing input: a refresh still runs normally when the grid
   is untouched or the user is on another tab, subject to the existing guards.
3. The *failed*-refresh behavior TASK-001 added (toast + leave `db`/UI intact) is unchanged.
4. Once the landlord saves (Save Bill / Save All Bills) or the grid no longer holds unsaved input,
   refreshes resume normally.
5. `npm test` passes — all 32 tests, 0 failing.

#### Constraints

- **Hard Rules 3-4:** do not alter `loadDB()` and introduce no whole-db write. Add only an
  early-return guard in `refreshFromCloud()`.
- Keep the guard cheap — it runs on every window focus. Reuse existing state/helpers.
- No framework/build (D-001). Names not line numbers (Hard Rule 8).

#### Verification steps

Add a Playwright test (new spec, or follow `tests/read-failures.spec.js` / `tests/write-path.spec.js`
patterns): type a `curr-<id>` value, dispatch `visibilitychange` / `focus` with a *successful*
stubbed `loadDB()`, and assert the typed value survives. Run `npm test` — 32 passing, 0 failing
(33+ with the added test). Manual, recorded in `TEST_REPORT.md` with counts: on Billing, type
readings for several rooms, switch tabs/apps and back → readings still present; Save, switch back →
normal refresh resumes.

#### Notes for the reviewer

Touches the read path (`refreshFromCloud`), Hard Rules 3-4 red zone. Per D-032 this lands
**`approved`** (held for human merge), not `done`.

<!-- ═══════════════════════════════════════════════════════
     BQ-006 · Period selectors default to the current month, but the work is last month
     Risk: High · Execution: Solo (steers the billed period; never chained)
     ═══════════════════════════════════════════════════════ -->

### TASK-006 — Default billing-cycle selectors to last month; leave transactional tabs on current

owner: builder (claude2)
status: done
source: BQ-006
priority: P2
depends-on: TASK-002
risk: High
checkpoint: Period-selector defaults split by tab

> Risk High — the default decides which `period` a saved bill is written against. The change itself
> is a reversible UI default, but its blast radius is billing data, so it takes the safer gate
> (D-042 tie-break). Solo, never chained (Hard Rule 10).

#### Objective

`initPeriodSels()` sets `mSel.value = cm` (current month) for all seven prefixes — `dash`, `bill`,
`pay`, `exp`, `mort`, `bs`, `rep`. But the monthly rhythm is to bill the month that just *ended*
(you cannot bill October until October is over), and the app already encodes this: `renderNotices()`
treats the previous month as the urgent case unconditionally, and only flags the current month once
`today.getDate() >= 25`. So the landlord hand-changes the month on Billing, then again on Bill Sheet
to print, then again on Dashboard to check — each a chance to read or write the wrong month, and
each compounding TASK-002. Default the billing-cycle selectors to the previous month; leave the
transactional selectors (Payments, Expenses, Mortgage), recorded as they happen, on the current
month. Implements PROP-006's recommended split.

#### Files

- `index.html` → `initPeriodSels()`.

Adding or extending a test under `tests/` **is allowed** for this task.

#### Acceptance criteria

1. When `today.getDate() < 25`, `initPeriodSels()` defaults `bill`, `bs`, and `dash` to the
   **previous** month/year; when `today.getDate() >= 25`, it defaults them to the current month.
   Mirror the 25th boundary `renderNotices()` already uses.
2. `pay`, `exp`, `mort`, and `rep` continue to default to the current month/year.
3. The previous-month default rolls the year back in January (prev month of January = December of
   the prior year). Confirm the year `<option>` list still includes the defaulted year — the range
   `startY … cy+1` should already cover it; verify the prev-year case.
4. Only the selected default changes; the option lists are unchanged, and manually changing any
   selector still works and persists exactly as today.
5. `npm test` passes — all 32 tests, 0 failing.

#### Constraints

- This encodes PROP-006's recommended split: `bill`/`bs`/`dash` → previous (before the 25th),
  `pay`/`exp`/`mort`/`rep` → current. If a specific selector's default is genuinely ambiguous to
  you, set `status: blocked` and record the question rather than guessing.
- No framework/build (D-001). Names not line numbers (Hard Rule 8).

#### Verification steps

Add a test asserting that with a mocked before-the-25th date the `bill-m` / `bs-m` / `dash-m`
selects default to last month while `pay-m` / `exp-m` / `mort-m` default to this month, plus a
January case that rolls the year back. Run `npm test` — 32 passing, 0 failing (33+ with the added
test). Manual, recorded in `TEST_REPORT.md` with counts: load before the 25th → Billing / Bill Sheet
/ Dashboard show last month; Payments / Expenses / Mortgage show this month.

#### Notes for the reviewer

A reversible UI default, but its blast radius is which `period` a saved bill targets (it compounds
TASK-002). Per the D-042 tie-break and D-032, this lands **`approved`** (held for human merge), not
`done`.

<!-- TASK-007: explicit human authorization; Risk: High; Execution: Solo -->

### TASK-007 — Reconcile provider roles and risk-based development

status: done
owner: builder
source: explicit human request (2026-12-06)
risk: High
checkpoint: Provider-agnostic reconciliation independently reviewed

#### Objective

Reduce routine development friction through the approved bounded reconciliation. Preserve automation
contracts, application hard rules, account/data protections and held production merge gates.

#### Files

CLAUDE.md, AGENTS.md, WORKFLOW.md, AI-DEV-OS.md, SYSTEM-OVERVIEW.md, OPERATOR.md, QA.md,
tools/CODEX_REVIEW_INSTRUCTIONS.md, tools/Run-Codex-Build.ps1, tools/Run-Claude-Review.ps1,
run-claude.ps1, docs/DECISIONS.md, planning/GLOBAL-INSTRUCTION-AMENDMENT.md,
TASKS.md, CHANGELOG.md, TEST_REPORT.md, REVIEW.md (independent reviewer only).

#### Acceptance criteria

- Either authorized provider can plan, implement, test or review; independent review uses a fresh context.
- Explicit eligible lightweight requests need no prior task entry; complex/protected work retains formal gates.
- Interactive and legacy automation paths are distinguished; agents initiate permitted handoffs.
- Existing commands, filenames, machine tokens, executable safeguards and release gates remain compatible.
- Application hard rules, excluded household account, production-data and Git protections remain binding.
- Global amendment is a separate proposal; canonical global instructions and generated copies are untouched.
- Independent fresh-context review and verification evidence recorded; merge held for human approval.

#### Constraints

No application code, live data, credential access, new infrastructure or unrelated fixes. Do not weaken
runner file/test guards. High risk, solo; independent reviewer may assign approved only, never done.
Original bill-sheet request waits for approved integration, then is classified by actual financial impact.

#### Verification steps

Run npm test, parse PowerShell scripts, run docs consistency and decision verification. Verify unchanged
executable safeguards and task/status/parser contracts without invoking live runners or deploying.
Request independent review in a fresh authorized context; fix findings and recheck before held approval.

<!-- TASK-008: explicit human request; Risk: High; Execution: Solo -->

### TASK-008 — Monthly bill sheet vacancy toggle and selectable columns

status: done
owner: builder
source: explicit human bill-sheet request, resumed after TASK-007 integration
risk: High
checkpoint: Bill sheet presentation and financial inclusion independently verified

#### Objective and approach

Add Include vacant rooms and selectable report columns, including saved previous/current electricity
readings. Read-only reporting: never generate charges, recalculate bills, edit records or write preferences
to cloud storage. Selection affects a collection artifact, so use formal planning and fresh independent
review with a held merge. This contract is the bounded plan; no separate product/planning approval needed.
Reuse getOccupancy(period) for physical-room vacancy, rather than treating former tenancy records as
additional vacant rooms. Always include existing monthly bills on retained room records, including moved-out
and inactive tenancies. This overlaps TASK-004's filter safeguard; leave its existing contract/status intact.

#### Files

index.html (Bill Sheet controls/styles, renderBillSheet and report-only column definitions),
tests/bill-sheet.spec.js, docs/FEATURES.md, TASKS.md (TASK-008 only), CHANGELOG.md, TEST_REPORT.md,
REVIEW.md (independent reviewer), planning/ROADMAP.md (user-requested limitation notes only).

#### Acceptance criteria

1. Include vacant rooms defaults off and can add/remove one clearly marked unbilled row per vacant
   physical room number for the selected period. Reuse existing occupancy rules. Former tenancies do not
   create duplicate vacancy rows; rooms billed that month are not vacant. No invented bill amounts.
2. Existing bills, including moved-out/inactive room bills, remain visible regardless of vacancy toggle.
   Use saved bill tenant/room snapshots when available. Unbilled rows show No bill generated; vacant rows
   identify vacancy instead of displaying a former tenant as current. Existing occupied unbilled rows remain.
3. Room/Tenant stay visible. Columns offers existing optional report fields plus previous/current readings.
   Current default fields remain selected; readings default off. Changes survive report rerenders and
   month/tab navigation in this page session, without editing billing data or persistent/cloud settings.
4. Readings come only from the selected month's saved bill; valid zero remains zero, missing stays absent.
   Do not derive readings from current meter input, another month's bill or re-run billing arithmetic.
5. Headers, rows, no-bill cells and totals align for any selection (including all optional fields off).
   Meter readings have no additive total. Column visibility and unbilled vacancy rows never change financial
   summary or totals; use existing saved bill/payment values. Print reflects the same rows and columns.
6. No changes to persistence, schema, auth, bill/payment calculations or live data. Account isolation and
   mobile/print behavior preserved. Regression tests and focused report assertions pass.

#### Constraints

Vanilla JS, existing style, no new dependencies or infrastructure. Interactive implementation: existing
runner test-edit guard remains intact. No deployment or main merge for TASK-008 without release approval.
No unrelated tasks or automation improvements. Keep TASK-004 through TASK-006 statuses untouched.

#### Verification steps

Use only fixture-stubbed data. Test vacant, active-unbilled, moved-out/inactive billed, repeated room-number
history, different periods, saved/missing/zero readings, all column selections, printed markup and no writes.
Check unchanged bill/payment objects and financial totals across toggles. Record a worked moved-out bill
case and merge/integration evidence. Run npm test, applicable QA/docs checks and independent fresh review.

<!-- TASK-009: explicit human request; Risk: High; Execution: Solo -->

### TASK-009 — Full-width monthly summary, room reference details and saved notes

status: done
owner: builder
source: explicit human follow-up; configured rent and dated last reading confirmed
risk: High
checkpoint: Room references remain distinct from financial obligations

#### Objective and approach

Use available desktop width on Bill Sheet only and offer Show room details, which also enables vacant
rooms. Append reference columns for configured room rent and latest saved current reading at or before
the selected month, including its month. Existing bill values and totals must stay authoritative.
For physical vacancies use the most recent room tenancy (moveOut/moveIn ordering, matching occupancy
last-known rent convention); prefer active tenancy where present. Latest reading can span prior tenancy
records for the same physical number. Never use future readings, invent missing data, or update records.

Notes clarification resolved: type and save a note per physical room number and month, including vacant
rooms. Use the existing account-scoped settings config via persistUpsert, with optional billSheetNotes
array entries {roomNumber,period,text}; no new table/schema, no bill/payment changes. Explicit Add/Edit
note modal with Save and Cancel, not keystroke cloud writes. Keep notes separate from room/tenant notes.
Settings retains its existing last-write-wins row semantics; do not redesign synchronization here.

#### Files

index.html (Bill Sheet plus additive persistUpsert acknowledgement boolean), tests/bill-sheet.spec.js, tests/support/supabase-stub.js (single-row filter fidelity), docs/FEATURES.md, TASKS.md (TASK-009 only),
CHANGELOG.md, TEST_REPORT.md, docs/DATA_MODEL.md, docs/DECISIONS.md; REVIEW.md independent reviewer only.

#### Acceptance criteria

- Bill Sheet uses available desktop width; at1366/1600px fixture table with readings fits without clipping.
  Other tabs retain their1200px layout; mobile cards and contained table scrolling remain available.
- Optional Show room details enables vacancy rows and adds separately labeled Room rent (reference) and
  Last reading (month) columns for billed/unbilled/vacant rooms. Existing columns and saved bills unchanged.
- Rent comes from configured room record; latest saved current reading <= selected month comes from
  same physical number across tenancy records. Zero retained, missing absent, date shown. Deterministic
  most-recent record selection; active tenancy preferred. No future data or last reading called current.
- Reference columns have no totals; financial totals and db/write log unchanged by toggles, including
  billed rent0 with configured rent>0. Historical identities remain intact. Print includes references.
- Notes is an optional column selected by default; Add/Edit opens a labeled modal (>=44px buttons,
  visible focus, textarea >=16px). Save persists per account, room number and month; blank text clears only
  that note. Existing settings, rooms, bills and payments remain unchanged except billSheetNotes.
  Notes survive cloud reload, month/tab switches, and vacancy/column toggles. Escape user text safely;
  preserve multiline notes in print and hide Add/Edit actions. No phantom bill created for vacant notes.
- Note save status distinguishes confirmed success, pending offline sync and rejected server writes via
  existing outbox/warning behavior. Failed saves remain editable, never falsely claim cloud success.
- Tests, responsive screenshots, target/keyboard checks, applicable QA and independent review pass.

#### UI brief (tier2)

Preserve existing controls/tokens and Print primary action. Room details is a labeled secondary native
checkbox; reference values have explicit headings and month provenance. Desktop gets space rather than
smaller unreadable text; mobile uses existing cards. Targets >=44px, focus visible, keyboard support.
Empty/missing values use dashes; no new loading/error states or requests; existing errors unchanged.
Native Notes editor reuses existing modal styling, with explicit save feedback and no financial side effects. No animation, destructive financial action or new system. Render360/390/768/1366/1600 and print; real printers pending.

#### Constraints and verification

No arithmetic/auth/schema/global-instruction changes; persistence exception limited to additive true/false server-acknowledgement return from persistUpsert (all existing write/query/outbox behavior preserved), live data, dependencies or automatic
release. High risk by financial report context: independent review and held human merge. Run npm test
with stub fixtures; test multiple tenancies, missing/zero/future readings, configured-vs-billed rent,
unchanged totals/writes from display controls; settings-only scoped note writes, reload/clear/XSS/failed-save/account-isolation cases, print and widths. No unrelated tasks or preference persistence work.

<!-- TASK-010: explicit human request; Risk: High; Execution: Solo -->

### TASK-010 — Compact, reorderable and adjustable bill-sheet columns

status: done
owner: builder
source: explicit human request (2026-12-07)
risk: High
checkpoint: Report layout preserves every financial field association

#### Objective and approach

Remove stretched empty column space, enable dragging column headers/layout rows to reorder, and adjustable
widths in Columns with accessible move buttons and Auto-fit/Reset layout. Room/Tenant stay mandatory but
may move. Model order and widths by stable column keys in page memory, not column indices or cloud data.
Complex interaction uses formal verification; financial header/value/footer alignment warrants held review.

#### Files

index.html (Bill Sheet rendering/layout controls and scoped sort-event guard only), tests/bill-sheet.spec.js,
TASKS.md (TASK-010 only), CHANGELOG.md, TEST_REPORT.md, STATUS.md (pending physical QA only), docs/FEATURES.md; REVIEW.md independent reviewer only.

#### Acceptance criteria

- Default compact table uses content width, not stretched100% space. Keep full-width report container,
  readable amounts, mobile cards and contained table scrolling for many/wide columns.
- Drag headers or Columns rows into order; all columns including Room/Tenant/reference fields can move.
  Buttons and Alt+Left/Right header shortcuts provide keyboard/touch alternatives; sort click still works.
- Columns width inputs resize by stable key; min widths prevent monetary text clipping; Auto-fit clears
  widths, Reset layout restores default order and widths without changing selected fields.
- Header, body, unbilled/vacant rows, notes/actions and footer cells always use the same ordered keys.
  Existing identity/status text, sums and metadata stay associated with their field. No missing cells.
- Order/width survive month/tab/rerenders and column hiding/reference toggling in this page session.
  No storage/cloud persistence added. Print preserves order and fits widths automatically to the page.
- Financial db/notes/settings and write log unchanged by layout controls. No calculation, auth, schema,
  persistence, global instructions or infrastructure changes. Regression/focused tests and independent QA pass.

#### UI brief (tier2)

Existing tokens/native controls; Print remains primary. Columns disclosure contains drag grip, visible
field label, left/right buttons and labeled width input. Min44px controls,8px gaps, visible focus,
keyboard drag alternatives and live reordered feedback. Short hint explains dragging and sizing.
Compact content-fit default avoids wasted space; overflow stays inside table on smaller screens. Empty
report keeps layout controls. No loading/error request states added; fields with no data stay absent.
No motion/destructive action. Test360/390/768/1366/1600 and print, keyboard, drag and long/missing fields.
Physical devices/printers and earlier long-note pagination limitations stay disclosed.

#### Constraints and verification

Vanilla JS/no dependencies; one scoped task, no unrelated improvements, record writes or deployment.
Run npm test and docs checks; test actual drag, resize/hide/reorder cycles, sort interaction, all-visible
and no-optional fields, exact numeric/total association and no writes. Render and inspect screenshots.
Independent final review required; hold integration for human because financial artifact alignment matters.

<!-- TASK-011: explicit human request; Risk: High; Execution: Solo -->

### TASK-011 — Optional bill references and saved report display settings

status: done
owner: builder
source: explicit human follow-up (2026-12-07)
risk: High
checkpoint: Optional references preserve financial and historical identities

#### Objective and approach

Add optional Due date and Security deposit (reference) columns to Bill Sheet, default off. Reuse
existing dueDateInfo calendar semantics for saved bills only. Deposit is the exact row tenancy's
configured security deposit (rooms.deposit), excludes advance, and never contributes to monthly totals.
Vacant physical rows have no current tenancy deposit and display a dash. Historical bills never borrow
another tenancy's deposit. Add independent checked-by-default controls for Room rent (reference) and
Last reading (month); Show room details remains their visibility master and enables vacancy as before.
Independent selections remain editable when the master is off and survive master toggles. Save display
choices across devices through the existing per-account settings config and acknowledged writer/outbox.
The user explicitly selected cross-device sync, superseding the earlier device-only assumption/approval.

#### Files

index.html (Bill Sheet preferences and scoped Notes/settings-write coordination only), tests/bill-sheet.spec.js, docs/FEATURES.md, TASKS.md (TASK-011 only),
CHANGELOG.md, TEST_REPORT.md, STATUS.md (pending physical QA only), docs/DATA_MODEL.md; REVIEW.md independent reviewer only.

#### Acceptance criteria

- Due date/security deposit default off; selecting includes matching header/body/footer/mobile/print
  cells. Due uses dueDateInfo for selected saved bill, including December-to-January rollover; no-bill
  rows show a dash. No new due calculation or billing changes.
- Security deposit uses exact tenancy rooms.deposit, never advance or same-number replacement tenancy.
  Preserve zero versus missing/null/empty/invalid values. Vacancies show a dash. Label as reference,
  footer dash, exclude from all financial totals and payment/bill calculations.
- Room rent and Last reading can each hide/show independently when Show room details is on; master
  off hides both without clearing choices. Existing room-reference sourcing remains unchanged.
- New fields work with existing drag, move keys/buttons, width, Auto-fit/Reset, sorting and print;
  selection/order/width survive rerenders, reloads and another device for the same authenticated account.
  Store display preferences only (selected fields, order, widths, vacancy/details flags) under the
  existing settings config billSheetPreferences via persistUpsert/outbox. No schema or new API reads.
  Month/year, note content and financial records excluded from the preferences object. Ignore old local
  cache; never silently upload stale browser preferences over cloud state. Headers/row/footer keys align with arbitrary selection/order.
- Report controls change only settings.billSheetPreferences, preserving notes/rates and financial records. Existing
  account filtering preserved; no financial persistence/auth/schema/production/global-instruction changes.
- Storage uses versioned validated data, ignores unknown/duplicate keys and invalid widths, defaults
  safely for malformed/unsupported/unavailable storage, appends newly introduced columns. Mandatory
  Room/Tenant stay shown. Fresh account initialization resets stale DOM/layout; switching users cannot
  leak prior settings. Acknowledged sync/pending/rejected/outbox-storage failure statuses are truthful while UI works.
  Serialize/coalesce rapid preference edits and Notes writes, drain older settings outbox first and
  re-read settings after waits; newest edit wins locally. Check owner before/after every await. Apply
  cloud updates on report render after reload/normal refresh only when no unsaved local draft. Retain
  unsaved latest choices with a Retry settings sync action; do not claim durable storage for memory drafts.
  Existing shared settings-row last-write-wins remains; not real-time collaborative conflict resolution.
- Focused/full fixture tests, applicable self-review/QA and rendered responsive checks pass, evidence
  recorded; independent fresh review required, held human integration, no automatic release.

#### UI brief (tier2)

Reuse existing tokens, checkbox labels and Columns controls; Print stays primary. Room/Tenant mandatory.
Add a short panel hint that the two room reference fields require Show room details. Keep normal
selection feedback through immediate rerender. New read-only cells use existing currency/date/dash
formatting; no new destructive actions. Saving/synced/waiting/rejected/not-saved statuses reuse the
existing live-status treatment. A labeled Retry settings sync button reuses min44px buttons/focus and
appears only when needed. Cross-device copy distinguishes cloud sync and unsaved edits. Render these
states at390/1366 and preserve320+,200% panel and print behavior. Existing
financial empty/loading/error behavior retained. Labels and native keyboard/focus affordances maintained, touch targets >=44px.
Render360/390/768/1366/1600 and print, check320 reflow and200% text. No animation added; existing reduced
motion behavior retained. Contrast inherits existing controls/tokens and is checked for new text.
Real mobile devices and physical printers remain pending human checks.

#### Constraints and verification

High/Solo for financial report selection; builder ends review, cannot approve or merge. Vanilla JS,
no dependencies or architecture changes. Stub fixtures only: due rollover, billed/historical/unbilled/
vacant rows, exact tenancy and missing/zero/invalid deposit, independent reference selections/master,
layout/print, unchanged financial totals/records/rates/notes and settings-only scoped writes. Run npm test -- --workers=1, docs consistency/decisions and
Git diff checks; record actual results and limitations. No commit until parent review handoff.
Add two independent fixture browser contexts to prove cloud reload, account switch during delayed write,
rapid edits, offline old snapshot/new draft/recovery and Notes coordination, rejection/quota and truthful
statuses. Current UI/Supabase skills apply; no credentials/live accounts. Prior approval for4b765ba does
not cover this extension; fresh independent review and held human merge required.

<!-- TASK-021: explicit request; Risk: High; Execution: Solo -->
### TASK-021 — Unified monthly Cash Ledger
owner: builder (codex)
status: done
Risk: High
Execution: Solo
Source: explicit Unified Monthly Cash Ledger request, 2026-12-15.

Objective: Add Cash inside Reports, retaining existing monthly/yearly Billing. Cash is combined
apartment funds held by caretaker and manager, not manager custody or accrual profit.

Files: index.html; tests/cash-ledger.spec.js; tests/sql/cash-ledger-security.py; tests/support/supabase-stub.js (new table only);
docs/sql/task-021-cash-ledger-events.sql (proposal only); docs/ARCHITECTURE.md,
docs/DATA_MODEL.md, docs/FEATURES.md, docs/DECISIONS.md, GLOSSARY.md, PLAN.md,
TASKS.md (this task), SELF_REVIEW.md, CHANGELOG.md, TEST_REPORT.md, STATUS.md (pending).

Acceptance:
- Billing monthly/yearly calculations remain unchanged. Cash uses actual payment/expense/mortgage
  dates and keeps bill references. No fallback to bill period, creation or handover receipt dates.
- Derive each canonical source once. Current noncancelled handovers supply provenance, reconciliation
  and separately uncertain reported extras. Never add internal cash/transfer/prior amounts to income.
  Snapshot delta/missing links flagged without replacing canonical amounts. Superseded/cancelled
  extras excluded, independent canonical records retained. Suspected duplicates warn, never auto-match.
- Missing/range dates and unallocated historical reports remain explicit. Opening is explicit at start
  of date; zero is valid, missing is unknown. Midmonth opening excludes earlier flows from remaining;
  rollover uses only verifiable history. Future dates never leak into current month. Uncertain funding,
  dates, opening or reconciliation prevents certified remaining. No silent zero or partial read.
- Distinguish apartment/personal/unknown expense payer. Track owed/partial/reimbursed. Reimbursements
  reduce cash once, never create expense; database serializes limits and corrections under concurrency.
  Mom remittances external; mortgages separate; deposit movements liability, never inferred from notes.
- One owner-scoped insert-only event table for manual opening/remittance/reimbursement and versioned
  explicit source funding/date/classification/link annotations only. No duplicate transaction table,
  settings writes, Restore/outbox/auth changes. Same-owner source validation, correction history,
  one correction per version, idempotent IDs. SQL proposal only, no production connection.
- Separate lazy event reads, visible missing-schema/read error and Retry. Account and request epochs
  guard all reads/writes/modal replacement before/after awaits. Acknowledged saves only; no offline
  success. Existing Reports/core loadDB work without proposed table. Source edits preserve annotations
  and flag source change; correction never erases history.
- Cash has month/year selectors, summary, chronological ledger, collapsible discrepancies, minimal
  opening/Mom controls and payer/reimbursement corrections. Messenger copy itemizes expenses and all
  unresolved warnings and agrees with visible totals. No fabricated live verification.

Design brief (UI tier2, existing tokens/components): Copy month is primary, facts secondary; remaining
and its uncertainty prominent, provenance quieter but visible. Existing cards/forms/buttons, 44px targets
and 8px gaps; 360px single column, no horizontal scroll. Native labeled inputs, keyboard focus, textual
status and AA contrast. Define empty/first-run unknown opening, loading, error+Retry, saved, rejected,
disabled in-flight and long labels. Corrections append with reason; no deletion. No new motion.
Render and inspect360/390/768/1366/1600 plus320 and200% text; print only if changed. Real devices pending.

Verification: synthetic fixture actual-date vs bill-period crossmonth, cents, opening unknown/zero/
midmonth/rollover; linked duplicates, supersession/cancellation, snapshot delta/missing links; reported
range/undated/unallocated, deduction salary once; payer unknown/personal/apartment and partial/duplicate/
race reimbursements; remittance/internal transfer/mortgage/deposit distinction; failed reads/rejections/
retry/account switch/in-flight/modal replacement; Messenger/UI equality. Full npm test -- --workers=1
once final fixes complete, scoped checks thereafter. SQL security/concurrency must be exercised in
isolated nonproduction PostgreSQL before review can pass. No push/merge/deploy or credentials.

Preimplementation audit: verified renderReports uses bills.period; currentHandovers removes superseded
versions; handoverCancelled and handoverTotals model internal custody/reconciliation. handoverChanged
flags source divergence. Handovers are outside db/Restore. expenses has no payer field. Existing rows
have date but no date-certainty metadata. Historical reported lines have cycle/range, not actual dates.
Parent-reported private discrepancies are leads only, not independently verified source evidence.

Reuse/preflight: extend existing report and cash_handovers append-only pattern; no framework/library
or hosting change. New event store is substantial financial scope so PROJECT-START was read. Vault
index has no Apartment Manager match; targeted Zettelkasten search returned no relevant note. Existing
single-file/no-build architecture outweighs adoption of unrelated accounting systems. No external
account or infrastructure needed for local fixtures. Supabase changelog and RLS docs read2026-12-15;
owner predicates and explicit SELECT/INSERT grants required. Schema test availability must be checked.

#### TASK-021 production qualification — authorized 2026-12-15
Scope: evidence/tests only; reviewed application and migration remain unchanged. Files: existing
TASKS/TEST_REPORT/STATUS/CHANGELOG evidence; docs/TASK021_PRODUCTION_QUALIFICATION.md;
tests/cash-ledger-qualification.spec.js. Live access read-only only, backup protected outside Git/vault;
no credentials in evidence. Compare deployed schema/API/RLS/grants; protected pre-migration backup and
isolated restore; match nonproduction to verified deployed schema, compare source counts/sums/hashes
before/after migration; qualify November/December dates, transfers/corrections/remittances/reimbursements,
uncertainties/month boundaries and mobile/Messenger. Record GO only if all gates pass, otherwise NO-GO
with precise blockers. No production migration/deployment. No release approval request until all pass.

<!-- TASK-022: explicit request 2026-12-18; Risk: High; Execution: Solo -->
### TASK-022 — Cash Ledger: opening-based reconciliation and readable review list
owner: builder (claude2)
status: done
Risk: High
Execution: Solo
Source: explicit owner request, 2026-12-18 ("Fix the existing Cash Ledger without adding new features or tables").

Objective: Make the confirmed opening balance the reconciliation start. Discrepancies dated before the
opening are history (kept, shown, non-blocking); unresolved items on or after it (or undated) still
block verification. Show the tracked remaining from the opening date, with caretaker-held collections
not yet handed over and reported-only caretaker amounts shown separately as unverified.

Files: index.html (deriveCashLedger, renderCashReport, cashMonthText); tests/cash-ledger.spec.js;
CHANGELOG.md, TEST_REPORT.md, REVIEW.md (reviewer), STATUS.md.

Acceptance:
- No schema, table or migration change; no source or event record written by the change.
- Every warning keeps its internal key (audit) and gains a human-readable text and a date. Scope:
  before opening date → history; undated, structural or on/after opening through the month → current;
  after the month → later. Only current items block the verified remaining.
- Tracked remaining = opening + dated movements from the opening date through the month (same
  interval and amounts as before). Rows with unknown cash are excluded and counted. Handover transfers,
  reported-only lines and pre-opening flows never add to it (no double counting).
- Caretaker-held (unverified) = cash collections in that interval recorded as Cash or Caretaker
  handover and not linked to any current handover; it is part of the tracked amount, never added twice.
- Reimburse button only while an amount is still owed; otherwise "Reimbursed".
- Review list and Messenger show no internal database IDs; history items stay accessible in the app.
- Billing calculations unchanged. Full suite passes; worked examples in TEST_REPORT.md.

<!-- TASK-023: explicit request 2026-12-21; Risk: High; Execution: Solo -->
### TASK-023 — Cash Ledger "Copy for Messenger": family money update
owner: builder (claude2)
status: done
Risk: High
Execution: Solo
Source: explicit owner request, 2026-12-21 (presentation and date-provenance wording only).

Objective: The copied message leads with the opening balance and date, itemizes receipts since the
opening by group (this month's rent, earlier months, advance, transient accommodation, refundable
deposits, other), lists deductions since the opening, and ends with total funds held, the cash/
electronic split only where records prove it, reserved deposits and a brief amount-relevant note.

Files: index.html (cashMonthText; deriveCashLedger returns interval rows and row classification only;
historical-date warning and provenance wording); tests/cash-ledger.spec.js;
tests/cash-ledger-qualification.spec.js; CHANGELOG.md, TEST_REPORT.md, REVIEW.md (reviewer), STATUS.md.

Acceptance:
- No change to amounts, allocations, verification rules, schema, records, auth or sync. Total equals
  the ledger's tracked amount; the formula line is printed only when it reconciles exactly.
- Receipts once each; caretaker handover cash/transfer never added; superseded handovers ignored;
  movements before the opening never repeated. Billing month from the stored bill link; transient
  from the bill's stored arrangement; deposits from the deposit classification; provisional marked
  when the previous month was billed for other rooms but not this room (no move-in that month).
- Handover receipt date shown separately from tenant payment dates; unknown tenant dates stay unknown
  (no confirmation implied). Account split only from payment modes and a handover whose own cash/
  transfer totals match; the opening split is reported as not recorded (no guess).
- Dynamic for the selected month and opening; no names, dates or amounts hardcoded; no IDs.

### TASK-024 — Cash Ledger "Copy for Messenger": simpler family wording
owner: builder (claude2)
status: done
Risk: High
Execution: Solo
Source: explicit owner request, 2026-12-21 (presentation only; follows TASK-023).

Objective: Simplify the copied message. Keep the opening balance, itemized receipts, deductions,
deposit reservation and provisional footnotes. Handover line reads "Received from the caretaker on
<date>: <amount>". Ending: "Total apartment funds held", a formula sentence adapted to the actual
movements, the method breakdown labelled as the newly received amount only, and "Includes <amount>
reserved for refundable deposits." Technical explanations move out of the message (kept in the app).

Files: index.html (cashMonthText only); tests/cash-ledger.spec.js;
tests/cash-ledger-qualification.spec.js; CHANGELOG.md, TEST_REPORT.md, REVIEW.md (reviewer), STATUS.md.

Acceptance:
- No change to deriveCashLedger, amounts, allocations, date confirmations, verification rules,
  schema, records, auth or sync. Total equals the ledger's tracked amount.
- Formula "Previous balance X + newly received Y − deductions Z." printed only when it reconciles
  exactly; zero terms omitted; no movement → "Same as the previous balance…". A mismatch drops the
  formula and adds a short note.
- Breakdown "The <received> newly received consists of:" sums to the newly received amount; physical
  cash only where proven (Cash mode, or a handover whose own cash/transfer totals match); recorded
  methods (GCash, Maya, banks, Check, Other) kept; unproven amounts shown as "Method not recorded".
- Message no longer contains "calculated from records, not a new cash count", the opening split
  sentence, or unknown tenant payment-date explanations; the app's Cash Ledger still shows them.
  Amount-affecting notes (unknown funding, undated items, reported amounts, other current issues) kept.
- Dynamic; no names, dates or amounts hardcoded; no IDs.

### TASK-025 — Billing grid re-render keeps other rooms' unsaved input
owner: builder (claude2)
status: done
Risk: High
Execution: Solo
Source: explicit owner request, 2026-12-22 ("choose the one that makes the app stable"); ROADMAP
Known Issue "Saving one room re-renders the whole Billing grid" (found in TASK-005 review).

Objective: Save Bill, Save All, Reset, payment/charge/balance actions all call renderBilling(), which
rebuilt every room card from db and silently discarded readings, persons and WiFi/away toggles typed
into rooms the action did not save. Keep those unsaved edits across a same-month re-render.

Files: index.html (renderBilling + new billingGridEdits/restoreBillingEdits; renderBilling call sites in
saveSingleBill, generateAllBills, resetBill); tests/billing-grid-preserve.spec.js; CHANGELOG.md,
TEST_REPORT.md, REVIEW.md (reviewer), planning/ROADMAP.md, STATUS.md.

Acceptance:
- Save Bill for room A keeps room B's typed current/previous reading, persons, WiFi and away state;
  room B's summary is recomputed from them (updateBillRow); room A shows its saved bill.
- Save All keeps the typed input of rooms it skipped (reading lower than previous) and of rooms it did
  not save; saved rooms show their stored state.
- Reset clears the reset room's inputs and keeps other rooms' typed input.
- Payment / charge / balance re-renders keep every room's typed input, including edits to saved bills.
- A different month, or a different signed-in user, starts clean (no typed value carried over).
- Kept input still counts as unsaved: billingGridDirty() stays true, so TASK-005's refresh hold applies.
- No change to computeBill(), saveBill(), persistUpsert()/persistDelete(), the outbox, loadDB(),
  refreshFromCloud(), schema or auth. Which values are saved is unchanged: saves still read the inputs.

Gate: red zone (the Billing grid feeds bill saves; Hard Rule 7 surface) → `approved`, held for human merge.
Release evidence: owner go-ahead 2026-12-22; main fast-forwarded a12547d → ece2f58 (no force); Pages run
success; live index.html, sw.js, manifest SHA-256 = ece2f58; the 11 grid-preserve tests pass against the live URL
(synthetic data, stubbed backend).

### TASK-027 — Loading reads every row past Supabase's per-request cap
owner: builder (claude2)
status: done
Risk: High
Execution: Solo
Source: owner-approved audit item 2, 2026-12-22. Done straight after TASK-026 because the production row
counts could not be read (the database password request timed out twice), so the owner's ">700 rows"
condition was treated as possibly true.

Objective: loadDB() read each table with one select. Supabase returns at most the project's max rows (1,000 by
default) per request with no error, so past that the oldest rows silently disappeared: wrong carried balances,
partial Backups, and a Restore from such a backup would delete the missing rows. Same for cash_handovers.

Files: index.html (new selectAllOwned(), loadedOrder(); loadDB() and loadHandovers() use them);
tests/paged-load.spec.js; CHANGELOG.md, TEST_REPORT.md, REVIEW.md (reviewer).

Acceptance:
- Each of rooms, bills, payments, expenses, maintenance, mortgages and cash_handovers is read in pages keyed
  by id (order by id, id > last id read, limit 1,000), with each page's exact count = rows still to come, so
  any server cap (1,000 or lower) still reads every row, and a delete plus an insert by another device
  between pages never skips an untouched row (review rework).
- Every page keeps .eq('user_id', owner) (Hard Rule 5).
- A missing count, rows promised by the count but none returned, more rows than counted, or a repeated id resolve as { data: null, error } and loadDB() refuses the whole load (Hard Rule 4); the
  on-screen db is not swapped and the existing read-error screen shows the reason.
- Loaded lists keep a meaningful order: rooms by room number; other tables by createdAt (ties keep id order).
- settings (single row) unchanged. replaceCloudWithDb() / bulkReplaceCloud() unchanged (Restore's own id
  listing still uses one select; out of scope, see CHANGELOG). No write path, schema or auth change.

Gate: red zone (loadDB read path, Hard Rule 4) → `approved`; owner pre-authorized release.
Release evidence: integrated with main 9db8d2d (merge 593def0; code diff identical to the reviewed 677c69f..14611d3);
suite 240/241 (the known quick-entry flake, passed on rerun); main fast-forwarded to 593def0 (no force); Pages run
success; live files = 593def0; paged-load, read-failures, user-scoping and smoke specs (24) pass against the live URL.
### TASK-026 — "Today" dates use the Manila calendar, not UTC
owner: builder (claude2)
status: done
Risk: High
Execution: Solo
Source: owner-approved audit item 1, 2026-12-22.

Objective: 11 places took "today" from new Date().toISOString().slice(0, 10), the UTC date. Before 08:00
in Manila that is yesterday, so payments, expenses, mortgage entries, maintenance (and its resolved date),
move-out settlements, imported rows without a date and the backup file name got the previous day; on the
1st they landed in the previous month (expenses, net income, payments list, cash ledger).

Files: index.html (manilaDate() helper; manilaToday() now uses it; the 11 call sites; the handover
"Saved <date>" label); tests/manila-dates.spec.js; CHANGELOG.md, TEST_REPORT.md, REVIEW.md (reviewer).

Acceptance:
- At 06:30 Manila on 1 Dec 2026 (UTC 30 Nov 22:30), with the device in Asia/Manila or in UTC, the payment,
  expense, mortgage, maintenance and settlement forms default to 2026-12-01; a payment recorded then is
  dated 2026-12-01; resolving a repair stamps 2026-12-01.
- At 23:30 Manila the date does not move forward.
- addDaysIso() (pure date arithmetic) is unchanged; no amounts, rules, schema or write paths change.
- Existing records are not modified.

Gate: red zone (payment record dates) → `approved`; owner pre-authorized release together with audit item 3.
Release evidence: released together with TASK-028 2026-12-22 (owner pre-authorized); main fast-forwarded 677c69f →
5c5f991 (no force); Pages run success; live index.html, sw.js, manifest SHA-256 = 5c5f991; manila-dates and
payment-prefill specs (13 tests) pass against the live URL (synthetic data, stubbed backend).

### TASK-028 — New payments start at the bill's remaining balance
owner: builder (claude2)
status: done
Risk: High
Execution: Solo
Source: owner-approved audit item 3, 2026-12-22. Built on TASK-026 (released together, owner instruction).
depends-on: TASK-026

Objective: the Record Payment form always opened with an empty amount, even from a bill's Pay button, so every
full payment had to be typed by hand (time, and a typo risk in money records).

Files: index.html (payPrefill(); openPaymentModal() amount default; updatePaymentInfo() follows the chosen
bill); tests/payment-prefill.spec.js; CHANGELOG.md, TEST_REPORT.md, REVIEW.md (reviewer).

Acceptance:
- A new payment opened for a bill fills the bill's remaining balance (rounded to centavos); recording it as-is
  pays the bill in full.
- Opened without a bill: empty; choosing a bill fills its balance; choosing another bill or none follows,
  but only while the amount is still the auto-filled one (or empty). An amount the landlord typed is never
  replaced.
- Editing a payment shows the stored amount. A bill with zero or negative balance fills nothing.
- submitPayment(), addPayment(), recalcBill() and validation unchanged; nothing is saved without pressing
  Record Payment.

Gate: red zone surface (payment entry) → `approved`; owner pre-authorized release together with TASK-026.
Release evidence: released together with TASK-026 2026-12-22 (owner pre-authorized); main fast-forwarded 677c69f →
5c5f991 (no force); Pages run success; live index.html, sw.js, manifest SHA-256 = 5c5f991; manila-dates and
payment-prefill specs (13 tests) pass against the live URL (synthetic data, stubbed backend).

### TASK-029 — A visible banner when a script error escapes
owner: builder (claude2)
status: done
Risk: Low
Execution: Solo
Source: owner-approved audit item 5, 2026-12-22.

Objective: the app had no window error / unhandledrejection handler. A render that threw left a stale or
half-drawn screen with no message, so the landlord could not tell whether an entry had saved.

Files: index.html (APP ERROR BANNER script block: showAppError, dismissAppError, appErrorSummary and the two
window listeners; #app-error markup; .app-error CSS); tests/error-banner.spec.js; CHANGELOG.md, TEST_REPORT.md,
REVIEW.md (reviewer).

Design brief (ui-design tier 2): goal = tell the user something failed and whether their data is safe; primary
action Reload app (btn-err), secondary Dismiss (btn-sec), tertiary Technical details (collapsed). Fixed bottom bar
(thumb reach, no layout shift, safe-area aware), max 40rem wide. Existing tokens only (--r, the .sync-badge.err
red pair #fee2e2/#991b1b, existing .btn classes). role="alert", visible labels, buttons and summary ≥ 44 px,
visible focus. States: hidden (default), one error, repeated errors ("(N errors)"), with queued changes, with
unsaved Billing input. Plain language, no jargon in the main text. Verification: 360 px render + screenshot.

Acceptance:
- No banner during normal use (whole suite run once with a check that logs any banner: none appeared).
- An uncaught error or unhandled rejection shows the banner; Dismiss hides it; a later error shows it again
  with the error count. ResizeObserver loop notices are ignored.
- Message (review rework): pending queued changes → "N changes are still waiting to save… kept on this device
  and will be sent when the connection allows, also after a reload"; changes the server refused or outdated →
  "N changes were NOT saved (the server refused them). Tap Dismiss, then the red NOT saved warning…"; none → "Everything you saved before this is safe…"; with unsaved Billing-grid input, a warning
  that it would be lost on reload.
- Never writes data, never reloads by itself. At 360 px: inside the viewport, buttons ≥ 44 px, no horizontal scroll.
  At 200% text on a phone the banner stays inside the visible screen and scrolls inside itself (review rework).
- A detail-less cross-origin "Script error." is logged only.

Gate: UI only, reversible, no Hard Rule surface → `done`.
Release evidence: independent review REWORK (951608f) then recheck APPROVED (3687dee); suite 250/250 builder,
249/250 reviewer (known phase1 parallel flake, passed on rerun); main fast-forwarded b818831 → 3687dee (no force);
Pages run success; live index.html, sw.js, manifest = 3687dee; error-banner and smoke specs (14) pass against the live
URL. Follow-up (reviewer should-fix): at 200% text on a phone the banner can first show only its heading until one
swipe (fitAppError fixes width, not vertical position).

### TASK-030 — Compact Dashboard on phones
owner: builder (claude2)
status: done
Risk: Low
Execution: Solo
Source: owner-approved audit item 4, 2026-12-22.

Objective: on a phone the Dashboard was about 11 screens tall with 14 rooms: the overdue list and the Room Status
list each rendered every room as a ~290 px stacked card, so finding a balance or a Pay button meant long scrolling.

Files: index.html (renderDashboard() and renderOverdueAlerts() cell classes; OVERDUE_PHONE_ROWS,
toggleOverdueRows(); phone-only CSS in the existing max-width 640px block); tests/phone-dashboard.spec.js;
CHANGELOG.md, TEST_REPORT.md, REVIEW.md (reviewer).

Design brief (ui-design tier 2): goal = see who owes what and pay in one tap. Phone row, line 1: room (bold),
tenant (ellipsis), status badge / days late (right). Line 2: balance (bold) or the note (No bill generated / On
hold), actions right. Overdue rows add the bill month and put Pay / Remind / Text on their own line. Hidden on
phones: Total Due, Paid, Due Date (still on desktop and in the bill). Overdue list on phones: first 5 rows plus a
full-width "Show all N overdue" toggle (aria-expanded), "Show fewer" to collapse. Existing tokens and .btn/.badge
classes only. Buttons ≥ 44×44 px. No horizontal scroll at 360. Desktop (> 640 px) unchanged. Verification: 360,
390, 1280 renders with screenshots.

Acceptance:
- 360 and 390 px: each room row ≤ 110 px tall (was ~290); no horizontal scroll; action buttons ≥ 44×44 px;
  rows show room, tenant, status, balance and Pay; Pay opens the payment for that row's bill.
- Overdue on phones: 5 rows visible; Show all shows every row; Show fewer returns to 5.
- 1280 px: unchanged (7 columns, every overdue row, no toggle).
- Overdue room number and tenant are now escaped (they were inserted raw); the SMS link has an accessible name.
- No change to data, amounts, sorting or the desktop layout.

Gate: UI only, reversible, no Hard Rule surface → `done`.
Review 2026-12-22: REWORK — long tenant names cause horizontal scroll at 360/390 (must-fix); Moved Out badge clipped (should-fix). See REVIEW.md.
Recheck 2026-12-22 (3f7a315): APPROVED, gate `done`. See REVIEW.md.
Release evidence: integrated with main c9a991c (merge 6461f32; code diff identical to the reviewed b818831..3bc0454);
suite 258/258; main fast-forwarded to 6461f32 (no force); Pages run success; live index.html, sw.js, manifest =
6461f32; phone-dashboard, error-banner and smoke specs (22) pass against the live URL. Follow-ups (pre-existing,
from review): saved Dashboard sort on Balance/Status throws when a No bill / On hold row is present; overdue
actions past the card edge at 768 px; credit shown as "₱-500.00".

### TASK-031 — Bills settle to the centavo; a carried balance cannot be paid twice
owner: builder (claude2)
status: done
Risk: High
Execution: Solo
Source: owner approval 2026-12-22 ("Approve health check + billing follow-ups"); reviewer follow-ups in REVIEW.md
(TASK-028 should-fix: float status; carried balances). Production health check 2026-12-22 found carried balances
that no longer match last month's balance after an older bill was paid.

Objective: (1) a bill paid in full can stay "partial" because of float tails (0.1 + 0.2 = 0.30000000000000004).
(2) A legacy bill's prevBalance is the previous month's balance when the bill was made. If the older bill is then
paid, the newer bill still includes the old amount, so the tenant is charged twice; the overdue list and the
payment form also offer both bills, and its total counts the carried amount twice.

Files: index.html (money(), billStatus(), carriedInto(), carryChainEnd(), carryBalanceChange(); computeBill(),
recalcBill(), retotalBill(), recomputeBillsFrom(), getOverdueBills(), renderOverdueAlerts(), openPaymentModal());
tests/billing-carry.spec.js; CHANGELOG.md, TEST_REPORT.md (worked examples), REVIEW.md (reviewer).

Acceptance:
- Money is rounded to the centavo wherever a bill total, paid amount or balance is computed (computeBill both
  branches, recalcBill, retotalBill, recomputeBillsFrom). Status: paid when the rounded balance <= 0, partial when
  paid > 0, else unpaid. 0.1 + 0.2 due, 0.3 paid → balance 0, paid.
- When a payment is added, edited, deleted or undone on a bill, the change in its balance is carried by the same
  amount into the following months' bills of that room (prevBalance, totalDue, balance, status), one month at a
  time while the next month's bill exists and is a legacy bill (no arrangement, room not managed) — the same
  scope as recomputeBillsFrom(). Each changed bill is saved through persistUpsert, one row at a time. An existing
  offset (hand-adjusted carry) is kept: only the change is applied.
- A bill whose balance was carried into the next month's bill (next bill exists and, if it has an arrangement,
  carryBlocked is false) is "carried". New payments are not offered on carried bills: the payment form lists only
  bills that are not carried; Pay on a carried bill opens the room's latest bill in the chain with a one-line note
  saying the balance is included there. Editing an existing payment is unchanged.
- Overdue list: one entry per room — the chain's latest bill (its balance is the room's running total), shown
  only if that balance > 0; days late and the bill month come from the oldest bill in the carried chain that still
  has a balance > 0. The card total therefore counts each peso once. Reminders use the same entries.
- No change to schema, loadDB, persistUpsert/persistDelete, outbox, user scoping, Phase 1 arrangement amounts or
  Restore.
- Worked examples in TEST_REPORT.md for every rule above.

Gate: red zone (Hard Rule 7, bill and payment arithmetic) → `approved`, held for the owner's merge.
Release evidence (owner: "go ahead, do what you need to do", 2026-12-22): review REWORK 9b33589, REWORK 5f271e2,
APPROVED bb7825e; suite 272/272; main fast-forwarded 5653a92 → bb7825e (no force); Pages run success; live
index.html, sw.js, manifest = bb7825e; billing-carry, payment-prefill and smoke specs (24) pass against the live
URL. Existing mismatched carries in production are not repaired by this change (cleanup plan pending).

### TASK-034 — A carry lowered by hand is not charged twice
owner: builder (claude2)
status: done
Risk: High
Execution: Solo
Source: owner approval 2026-12-22 ("Go ahead with the dashboard crash, carry fix and credit display"); TASK-031
review known limitation (hand-lowered carry), TEST_REPORT TASK-031 rework 2.

Objective: when the next month's bill carried only part of an older bill's balance (May prev 800 while April
owed 1,000: lowered by hand, or a charge added to April after May was made), paying April left May at prev 800, so
the 800 was charged twice. Before the payment, the overdue card listed April 1,000 and May 2,300 (800 counted twice),
and the payment form and reminder asked for April's full 1,000.

Files: index.html (partlyCarries(), ownBalance(), partCarriedNote(); carryBalanceChange(), getOverdueBills(),
renderOverdueAlerts(), buildReminderMsg(), payPrefill(), openPaymentModal() and updatePaymentInfo() info box);
tests/billing-carry.spec.js; CHANGELOG.md, TEST_REPORT.md (worked examples), REVIEW.md (reviewer).

Rule: a next bill "partly carries" an older balance b when 0 < its prevBalance < b and it is a legacy bill of a room
without managed terms (the bills carryBalanceChange() can lower; a Phase 1 arrangement bill never partly carries).
It holds that part. A payment (balance down) settles the part not carried first, then lowers the carried part:
next.prevBalance becomes min(prevBalance, new balance); an overpayment passes on as a credit, as for a full carry;
the change moves on through later bills exactly as in TASK-031. A rise is not moved into a partial carry.

Acceptance:
- Apr 1,000; May prev 800 (+1,500 = 2,300); Jun prev 2,300 (+2,000 = 4,300). Pay Apr 1,000 → May prev 0, total
  1,500; Jun prev 1,500, total 3,500. One persistUpsert per bill, each with user_id.
- Pay Apr 200 → May unchanged (800); April's 800 is then fully carried (Pay goes to June). Then 300 → May prev
  500, Jun prev 2,000.
- Overpay Apr 1,200 → Apr −200; May prev −200 (the credit passes on), total 1,300; Jun 3,300. Deleting that
  payment: April is fully carried again (May prev 1,000, Jun 4,500); room total 4,500, counted once.
- Phase 1: Oct 1,000 legacy; Nov arrangement bill prev 800 → nothing split: Oct owed 1,000 in the overdue list and
  the payment form (as on main), no note. Payment form label for a split bill: "Owed here: ₱200.00 of ₱1,000.00".
- A rise in April (payment deleted) leaves a partial carry unchanged.
- Overdue: April listed for 200 (its own part), June chain 4,300; card total 4,500. Reminder for April says
  ₱200.00. Payment form on April: prefill 200 and a note "₱800.00 of this balance is already in the May 2026
  bill. Still owed on this bill: ₱200.00." Typing 1,000 still lowers May by 800.
- TASK-031 behaviour for full and raised carries, out-of-order months, Phase 1 bills and editing payments is
  unchanged. The TASK-031 test "a charge added to April after May was made" now expects May prev 0 (was 1,000: the
  double charge this task removes; April 1,200 + May's own 500 = 1,700 owed, so after paying 1,200 May owes 500).
- No change to schema, loadDB, persistUpsert/persistDelete, outbox, user scoping, Phase 1 amounts or Restore.

Gate: red zone (Hard Rule 7, bill and payment arithmetic) → `approved`, held for the owner's merge.

Release evidence (owner: "Merge", 2026-12-23): main fast-forwarded 1da0822 → afa6979 (no force); Pages run
success; live index.html, sw.js and manifest.webmanifest SHA-256 = commit; billing-carry, payment-prefill and smoke
specs run against the live URL: 30/30 pass. No data changed. Rollback: revert the TASK-034 commits on main.
### TASK-032 — A saved Dashboard sort no longer crashes on a room with no bill
owner: builder (claude2)
status: done
Risk: Low
Execution: Solo
Source: owner approval 2026-12-22 ("Go ahead with the dashboard crash, carry fix and credit display"); TASK-030
review pre-existing finding.

Objective: applySort() read `(row.children[col] || {}).textContent.trim()`. A "No bill generated" / "On hold" row
has one note cell spanning four columns, so sorting the Dashboard by Balance or Status (saved in apt_sort_prefs and
re-applied on every render) threw a TypeError inside renderDashboard(), stopping the render.

Files: index.html (applySort()); tests/dashboard-sort-credit.spec.js; CHANGELOG.md, TEST_REPORT.md, REVIEW.md.

Acceptance:
- applySort() finds the cell under the visual column (colspan counted). A row with no cell there, or whose cell
  spans several columns, sorts after the others in either direction; other rows sort as before.
- Saved sort on columns 2–5, both directions, with a no-bill row: the Dashboard renders, no page error, no-bill row last.
- Clicking Balance / Status headers with a no-bill row present: no error.
- No change to data, amounts or the layout.

Gate: UI only, reversible, no Hard Rule surface → `done`.
Review 2026-12-22: APPROVED (929359e), gate `done`.
Release evidence: released with TASK-033; main fast-forwarded 8ad6e4f → c6731f5 (no force); Pages run success; live
index.html, sw.js, manifest = c6731f5; dashboard-sort-credit and smoke specs (16) pass against the live URL.

### TASK-033 — An overpaid balance reads "₱500.00 credit"
owner: builder (claude2)
status: done
Risk: Low
Execution: Solo
Source: owner approval 2026-12-22 (same message); TASK-030 review pre-existing finding.

Objective: a negative balance (the tenant overpaid) was shown as "₱-500.00", which reads like a debt or a typo. A
credit carried into the next bill (negative prevBalance) was not shown on the printed bill at all, so its lines did
not add up to TOTAL DUE.

Files: index.html (fmtBal(); renderDashboard() balance cell, billing summary Previous Balance / Balance, Reports per
room Balance, buildBillHTML() Previous Credit line / TOTAL DUE / Remaining Balance, tenant statement running balance
and closing line; applySort() reads "credit" as negative); tests/dashboard-sort-credit.spec.js; CHANGELOG.md,
TEST_REPORT.md, REVIEW.md.

Design (ui-design tier 1): same tokens and classes; the word "credit" follows the amount; the bill's credit line is
green with a minus sign ("Previous Credit (overpaid last month) −₱500.00"). 360 px: fits the compact row.

Acceptance:
- fmtBal(n): n rounded to the centavo; negative → "₱500.00 credit"; otherwise fmt(n). -0.001 → "₱0.00".
- Dashboard row, billing summary, Reports per room, bill sheet and statement show credits this way; no "₱-" left
  there. The stored balance stays negative (display only).
- A bill with prevBalance −500 prints a "Previous Credit" line −₱500.00, so the bill adds up.
- Sorting the Dashboard by Balance orders a credit below 0.
- 360 px: no sideways scroll. No change to any calculation, persistence or data.

Gate: UI only, reversible, no Hard Rule surface → `done`.
Review 2026-12-22: REWORK (929359e: Bill Sheet tab still showed "₱-"), recheck APPROVED (c6731f5), gate `done`.
Release evidence: main fast-forwarded 8ad6e4f → c6731f5 (no force) with TASK-032; Pages run success; live files =
c6731f5; 16 live checks pass. Follow-ups (review should-fix): Bill Sheet summary line and TOTAL colour for a net
credit; Edit Payment "Bal: ₱-500.00" (after TASK-034 lands); Billing TOTAL DUE rare "₱-"; test July bill total.
### TASK-035 — Credits read as credit on the payment form and the Bill Sheet summary
owner: builder (claude2)
status: done
Risk: Low
Execution: Solo
Source: owner approval 2026-12-23 ("Go ahead with the Edit Payment and Bill Sheet fixes"); TASK-033 review
should-fix follow-ups.

Objective: two places still showed an overpaid balance as "₱-500.00" and in red, as if it were a debt: the payment
form (Edit Payment / Record Payment bill list and the Balance in the info box) and the Bill Sheet tab's summary line
"Balance:" and its TOTAL row Balance (red even when the month nets to a credit).

Files: index.html (openPaymentModal() bill option label "Bal:" and info box Balance; updatePaymentInfo() info box
Balance and its colour; renderBillSheet() summary line Balance and TOTAL row Balance colour);
tests/dashboard-sort-credit.spec.js; CHANGELOG.md, TEST_REPORT.md, REVIEW.md.

Design (ui-design tier 1): existing fmtBal() and the existing --err / --ok tokens, as the Bill Sheet rows already
do (balance > 0 red, otherwise green). No new components; 360 px and 200% text checked.

Acceptance:
- Edit Payment on a bill with balance −500: the bill option reads "Bal: ₱500.00 credit"; the info box Balance reads
  "₱500.00 credit" (initial render and after updatePaymentInfo()), not red; no "₱-" in the form. Amount unchanged.
- A bill that still owes: "Bal: ₱160.00", info box Balance ₱160.00 in red (as before). The TASK-034 "Owed here:
  ₱X of ₱Y" label is unchanged.
- Bill Sheet, month netting to a credit: summary "Balance: ₱500.00 credit" and TOTAL row "₱500.00 credit", both
  green, not red. Month that owes: both red, as before.
- 360 px: no sideways scroll from these changes. No change to any calculation, persistence or data.

Gate: UI only, reversible, no Hard Rule surface → `done`.
Review 2026-12-23: APPROVED (fa94a0a), gate done.
Release evidence: main fast-forwarded ade4c4d → 6850b83 (no force); Pages run success; live index.html, sw.js and
manifest.webmanifest SHA-256 = commit; dashboard-sort-credit and smoke specs against the live URL: 20/20 pass.
Follow-ups (review should-fix): the payment form's first render leaves Balance uncoloured (colour comes after
updatePaymentInfo(), pre-existing); Billing TOTAL DUE rare "₱-"; Dashboard Outstanding Balance total uses fmt().

### TASK-036 — To-do list, maintenance reminders and a simple inventory
owner: builder (claude1)
status: done
Risk: High
Execution: Solo
Source: owner requests 2026-12-25 (maintenance reminders and inventory; addition: to-do list, moving items between rooms).

Objective: answer three questions in one or two taps on a phone: what needs doing, when was a job last done, and
which rooms have which items. Few fields, plain words.

Files: index.html; supabase-schema.sql; docs/sql/task-036-reminders-inventory.sql; tests/reminders.spec.js,
tests/todo.spec.js, tests/inventory.spec.js, tests/new-tables-safety.spec.js; tests/support/supabase-stub.js;
docs/DECISIONS.md (D-058), docs/DATA_MODEL.md, docs/FEATURES.md, docs/ARCHITECTURE.md; TASKS.md, STATUS.md,
SELF_REVIEW.md, CHANGELOG.md, TEST_REPORT.md.

Design brief (ui-design tier 2; the app is light-only, existing tokens and components):
- Maintenance tab order: To-do (primary: quick add, ✓ Done), Reminders, then the existing stats, filters and log.
- Inventory tab: By item (totals) and By room (what is here, Checked today). Counts change in a sheet with − number +.
- Move is a secondary button at the bottom of an item's or room's sheet, because it is rare.
- States: empty, not set up yet, saved, offline/rejected (existing sync badge), long text, removed room.
- 360 px first, targets at least 44 px, visible labels, no colour-only meaning, 200% text without sideways scroll.
- Verification: rendered at 360, 390 and 1280 px and at 200% text.

Acceptance, to-do:
- Quick add takes what, Fix or Buy, and place (a physical room, vacant ones included, or Building / Common Area).
- A Fix is an ordinary open repair; existing open and in-progress repairs appear in the list. Nothing is entered twice.
- A Buy is a maintenance row with category "Buy" (no new column). It is not counted or labelled as a repair in the
  maintenance stats and total, tenant repair badges, the Dashboard or Repairs This Month.
- One tap marks it done; cost is optional afterwards; Undo is offered. Done ones stay in the log. A Buy never changes
  inventory; at most a hint is shown.
- The Dashboard has one "Needs attention" card: open repairs, things to buy, and due reminders; nothing when none.

Acceptance, reminders:
- Job, place, repeat every N months; last done is read from the history (done rows linked by maintenance."reminderId"),
  never stored twice. Next due = last done + N months with month-end clamping, Manila dates. No date: "No date yet".
- Done asks date (default today in Manila), cost and who; it is one write. Editing or deleting the history entry moves
  the next due date. Tapping a job shows past dates, costs and who.
- Dashboard lists overdue jobs and those due within 14 days. Add common jobs offers an untickable starter list.

Acceptance, inventory:
- Each thing is in exactly one place: a room, storage or damaged. Total = in rooms + in storage + damaged, stated on screen.
- Counts never go below zero; moves work between any two places, never more than is there; a failed half stays queued
  and visible. By room records the date it was checked. Items of a removed room stay visible and can be moved out.
- Starter items by button, with no counts ("Not counted yet").

Acceptance, safety:
- Missing new tables: rooms and bills load, both features say "not set up yet", no writes. Any other read error keeps
  the refuse-to-load screen. No maintenance write carries the new column unless the tables exist.
- Every read filters user_id, every row carries it, writes go through persistUpsert()/persistDelete().
- Backup includes the new tables; restoring a file without them keeps the current reminders, their done history and the
  inventory. Queued ops stay with their account. All user text is escaped, also in handlers and attributes.
- SQL is additive, idempotent, owner-only RLS, with a read-only check and a rollback note. Not run by the builder.

Constraints: no billing or payment change; no photos, prices, suppliers, bookings, notifications, due dates or
priorities for to-dos; no push, merge, deploy or SQL run. Verification: npm test, docs checks, rendered checks,
fresh-context independent review. Gate: red zone, lands `approved` (held for human merge).

Release evidence 2026-12-25: owner go-ahead "yes 1 and 2". Backup with proven restore minutes before the SQL. The
committed SQL ran once in one transaction; its verify query returned the expected 4 rows; all 16 existing tables in the
shared database kept their row count and checksum. Main fast-forwarded 5641819 → 9701778 (no force); Pages run success;
live index.html, sw.js and manifest.webmanifest SHA-256 = commit. Smoke, to-do, reminders, inventory, new-tables-safety,
ordered-saves and payment-prefill specs (stubbed backend) against the live URL: 108/108 pass. Data health check: same
findings as on 2026-12-24, none new.
Tests on the release commit: the last full run is clean, 391/391. Three earlier full runs on a busy PC had 1, 4 and 1
failures: closed browsers or sessions, refused connections to the test server, and one real assertion, the first
follow-up below. That test also fails on main 5641819 (4 of 15 repeats; 3 of 15 here).
Rollback: revert the TASK-036 commits on main and push; keep the four tables and `reminderId`.
Follow-ups: (1) openQuickEntry() focuses the first empty reading 100 ms after opening, so a reading typed in another
room within that moment lands in the first room (pre-existing; seen in quick-entry-total.spec.js, unlikely by hand);
(2) the should-fix list in the TASK-036 second recheck in REVIEW.md; (3) phone checks listed in STATUS.md.
