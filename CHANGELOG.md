# CHANGELOG

> **Codex owns this file. Append-only.** Claude never edits it.
> One entry per completed task: what changed, in which files, and why.

## TASK-002 — done (branch: task-002)
changed:
  - index.html → `goGenerateBill(roomId, period)` — now accepts and honors a target period.
    Sets `bill-m`/`bill-y` from the period (via `perParts`) BEFORE navigating, activates the
    Billing tab by `showTab('billing', navBtn('billing'))` (target lookup, not the old hardcoded
    `nav button[2]` which was Tenants), and scrolls to `#bill-room-<roomId>` when a room row
    invoked it. (~18 loc)
  - index.html → `renderNotices()` — the "🧾 No … bill yet" CTA now calls
    `goGenerateBill(null, '${p}')`, passing the notice's already-computed period `p` instead of
    no arguments. The "View Maintenance" button now uses `showTab('maintenance', navBtn('maintenance'))`
    instead of `nav button:nth-child(7)` (which was Mortgage, not Maintenance). (2 lines)
  - index.html → `renderDashboard()` — unchanged: the room-table `goGenerateBill('${r.id}')` call
    already satisfies AC-2 because the new signature defaults an absent period to `dash-m`/`dash-y`.
  - .gitignore — added `tmp-verify.config.js` (see deviations).
mapping to acceptance criteria:
  - AC-1 notice period honored → goGenerateBill period arg + renderNotices passes `p`.
  - AC-2 room-table carries dash month + scrolls → default `getPer('dash-m','dash-y')` + scrollIntoView.
  - AC-3 Billing activated by target, no other tab active → `navBtn('billing')` + `showTab`.
  - AC-4 View Maintenance targets Maintenance → `navBtn('maintenance')`.
tests: npm test → 32 passed, 0 failed (full regression; the fix is UI navigation, no existing
  spec regressed). Intended a new tests/dashboard-nav.spec.js asserting the three ACs, but the
  tests/ directory is write-protected in this run (Write blocked), so it could not be committed —
  see TEST_REPORT.md.
blockers: none
deviations:
  - Could not add the intended Playwright nav spec: tests/ is write-denied this run.
  - Created tmp-verify.config.js at repo root to run an ad-hoc verification; the sandbox then
    blocked rm, mv, and git clean, so the file could not be removed. Neutralized (emptied) and
    gitignored so it stays out of the commit. A write-permitted run should `rm tmp-verify.config.js`
    and revert the one-line .gitignore addition.
  - Cleared the task's stale `blocker:` note ("claude exec exited 1 after 97s") from TASKS.md as
    part of the blocked→review transition — it described the prior infra-level exec failure, not a
    content blocker, and this run completed the task. Only `status` and that dead blocker line
    changed in TASKS.md.
→ status set to `review` in TASKS.md

## TASK-007 — implementation prepared (branch: task-007; held release)
changed:
  - CLAUDE.md, AGENTS.md, WORKFLOW.md: task-role ownership, lightweight interactive authorization,
    formal protected work, fresh-context review, agent-initiated handoffs and legacy automation boundaries.
  - AI-DEV-OS.md, SYSTEM-OVERVIEW.md, OPERATOR.md, QA.md: current-policy pointers, obsolete pipeline
    wording and QA contract references reconciled without new infrastructure.
  - tools/CODEX_REVIEW_INSTRUCTIONS.md: equivalent security/acceptance checks and risk verdicts for
    the existing Codex review adapter; obsolete provider-specific Guardian requirement removed.
  - run-claude.ps1, tools/Run-Codex-Build.ps1, tools/Run-Claude-Review.ps1: prompts/comments and same-provider
    disclosure only; executable structure, file/test guards, engine defaults and release logic unchanged.
  - docs/DECISIONS.md D-006 and TASKS.md TASK-007: bounded authorization, acceptance and compatibility contract.
  - planning/GLOBAL-INSTRUCTION-AMENDMENT.md: separate owner-approval proposal; canonical global source and
    generated instruction copies untouched.
tests: npm test -- --workers=1: 32 passed, 0 failed; independent reviewer also ran npm test: 32 passed.
blockers: none for review; production integration held for human approval.
deviations: no automated runner invocation for this task: its protected file scope exceeds the existing
  builder guard. Authorized interactive implementation plus a fresh independent context preserves that guard.
self-review: SELF_REVIEW.md applicable code-health checks pass; no app logic, new infrastructure or unrelated
  changes; would ship after independent approval and the required human-held merge. QA applicability:
  UI/data/device checks unchanged or inapplicable; test, docs, security/account and Git checks recorded.
remaining: test-edit prohibition, inherited CLI account selection and remote scheduling remain unchanged;
  providers must obey the household exclusion. No live deployment or account-selection probe performed.
→ builder sets status review; independent reviewer owns the verdict. Never auto-merge TASK-007.
follow-up: after approved integration, classify the original vacant-room/selectable-reading bill sheet
  request by presentation, calculations and financial record selection before choosing its development path.

## TASK-008 — implementation prepared (branch: task-008; held release)
changed:
  - index.html: bs-include-vacant and bs-column-options controls; BILL_SHEET_COLUMNS and renderBillSheet
    render saved reading fields and a selectable report layout. Defaults retain existing fields; new readings
    start off. Page-session controls survive rerenders/month/tab changes without cloud or billing writes.
  - renderBillSheet uses getOccupancy(period) to add one vacancy per physical number, not former tenancy.
    Saved bills on moved-out/inactive room records remain included, with saved tenant/room snapshots.
    Unbilled vacancy rows contain no assumed charges. Optional readings retain saved fractional precision.
  - Bill sheet print CSS hides controls and retains the selected table on mobile print. Unbilled rows use
    rectangular cells so existing sortable headers work with the new reading columns without helper changes.
  - tests/bill-sheet.spec.js: 5 integration cases covering financial inclusion, unchanged records/totals,
    account isolation, historical vacancy deduplication, column combinations, saved/zero/missing readings,
    period/tab changes, all-vacant inventory, sorting and mobile print markup.
  - docs/FEATURES.md: report control behavior and session-only persistence documented.
  - planning/ROADMAP.md: requested existing automation limitations recorded only; no automation task created.
tests: npm test -- --workers=1: 37 passed, 0 failed; final row-layout/sorting adjustment retested with
  focused bill-sheet suite: 5 passed, 0 failed. Fresh independent review requested before release.
blockers: none for review; TASK-008 remains high risk by financial report inclusion and is held for human merge.
deviations: formal rather than lightweight because report rows/totals decide what is collected. Existing
  TASK-004 contract/status left intact despite overlapping inactive-bill inclusion; no unrelated tasks executed.
self-review: applicable SELF_REVIEW.md code-health checks pass; reused occupancy/formatters, no new
  dependency/state store, no billing calculation/persistence/auth/schema changes. Would ship after fresh
  independent approval and the required held merge. QA: regression, data integrity, responsive/print and
  documentation checks verified using stubbed data; physical-device/printer behavior remains unverified.
→ builder sets TASK-008 status review; independent reviewer owns the verdict. No TASK-008 push or merge.

### TASK-008 rework — mobile target sizing
Independent review requested larger tap targets. Scoped label/summary min-height and fieldset spacing
now meet 44px target and 8px separation floor; no layout redesign. Focused tests pass 5/5 after the fix,
including target/overflow measurements and screenshots at four viewports. Builder inspected screenshots;
independent recheck requested. All billing/persistence code remains unchanged.

TASK-008 final handoff: fresh independent review approved the final diff, including bounded UI rework.
No must-fix findings remain. Status approved, held for human merge; no feature push or deployment.

## TASK-009 — draft (branch: task-009)
changed: Bill Sheet-only desktop width/spacing and optional Show room details reference columns for
configured rent and dated last saved current reading (same physical room, no future bills).
tests:39/39 regression tests; desktop geometry and no-write/unchanged-total assertions pass.
blockers: Notes column behavior awaits user choice (saved monthly notes vs blank handwriting space).
deviations: none. Independent width/reference review underway; no release or approval claimed.

### TASK-009 — Notes clarification resolved and implementation prepared
changed: index.html adds optional default-visible Notes with per-room/month explicit editor, clear,
multiline escaped print text, scoped keyboard/focus and honest sync feedback. Existing account settings
storage/writer reused; no new bill, schema or persistence-layer change. Reference columns stay separate
from billed values; full-width layout remains Bill Sheet-only.
tests: tests/bill-sheet.spec.js covers saved/reloaded/cleared notes, month/account separation, XSS,
offline/rejected writes, no financial change, print, keyboard and widths. tests/support/supabase-stub.js
single-row reads now honor eq filters. Full43/43 passed; final UI-focused11/11 passed before toast fix.
docs: DATA_MODEL.md/FEATURES.md updated; D-007 records scope and inherited settings-row conflict tradeoff.
self-review: applicable code-health checks pass; no framework, new schema or infrastructure; existing
occupancy/formatting/modal/persistence helpers reused. Would ship after independent review and held merge.
QA: stubbed functional/regression/data/account checks pass; rendered mobile/desktop/print inspected.
Human device/printer checks and simultaneous multi-device settings conflict resolution remain unverified.
No release claimed; independent final review requested once affected checks pass.

Final builder handoff:44/44 tests pass; notes editor bound to opening account and checked before/after
save; no stale-account note writes. Print-only toast hiding verified. TASK-009 status review pending
fresh independent verification; no push, merge or deployment authorized/performed for this task.

### TASK-009 rework — preserve newest note on recovered retry
Independent reviewer found stale outbox replay after a newer direct write. Notes now drain earlier
account settings before writing; if sync is unresolved, keep this edit visibly unsaved for retry.
No shared writer/outbox change. Added actual OLD-to-NEW recovery regression; final suite45/45 passes.
Returned TASK-009 to review for an independent recheck; no release claimed.

Final truthful-save check: additive persistUpsert boolean acknowledgement lets Notes distinguish server
acceptance from failed offline storage; old callers unchanged. Unretained drafts stay editable with a
not-saved status/toast. New quota regression passes; full46/46 and final affected4/4 checks pass.
Independent final recheck pending; no further feature changes planned and no release authorized.

TASK-009 final handoff: independent reviewer approved the final retry/acknowledgement fixes and full
feature diff; affected20/20 independently passed. TASK-009 approved, held for explicit human merge.
No feature push, merge or deployment. Global amendment remains separate and unchanged.


## TASK-010 — compact adjustable report columns (branch: task-010)
changed:
  - index.html: BILL_SHEET_COLUMNS includes mandatory identity fields; billSheetLayout, moveBillSheetColumn,
    sizeBillSheetColumn and applyBillSheetWidths keep ordered headers/body/footer together by stable key.
    Content-fit screen widths, native drag, keyboard/button moves, width inputs, Auto-fit and Reset;
    print uses paper-fit widths in the selected order. Existing financial and note logic unchanged.
  - tests/bill-sheet.spec.js: stable room selector and three layout regressions; docs/FEATURES.md behavior.
tests: npm test -- --workers=1,49 passed,0 failed; docs consistency,8/8 decision pointers,diffcheck pass.
blockers: none. Independent review pending; human integration held.
deviations: none. Session-only preferences; no data/persistence/release changes.
→ status set to `review` in TASKS.md


### TASK-010 independent rework — responsive width measurement and enlarged controls
applyBillSheetWidths now skips mobile card geometry; a scoped card-breakpoint listener re-renders the
active report for desktop measurement. Columns disclosure has a bounded open width/minimum reset and
mobile two-column control rows with wrapping labels/width fields. STATUS.md records pending physical QA.
Added mobile-width-to-desktop and360px/200%-text panel regressions. Full51 passed,0 failed; review requested.

### TASK-011 — Optional due/security-deposit fields and separate reference visibility (2026-12-07)
Branch: task-011, based on released main fc2dccc. Explicit user follow-up; formal High/Solo contract.
Changed index.html BILL_SHEET_COLUMNS/renderBillSheet/#bs-column-options: optional Due date and Security
deposit (reference), default off; dueDateInfo reused without changing calendar rules; exact tenancy
rooms.deposit excludes advance, keeps0/missing, vacancies absent. Neither new field is totaled.
Room rent/Last reading checkboxes are independent, selected by default, gated by existing Show room
details with choices preserved. Panel hint explains linkage. New keys inherit order/width/mobile/print.
Tests: three fixture scenarios cover due rollover, historical/active tenancies sharing a number,
unbilled/vacant rows, missing/zero/invalid deposit, independent selections/master/navigation, no writes,
new-field drag/keyboard/width/print, column alignment and responsive screenshots. docs/FEATURES updated;
STATUS records physical checks; no persisted model or subsystem changes, no architecture/decision edit.
Self-review: small scoped vanilla JS diff, reuse existing helpers/control state, no new persistence,
handlers/dependencies/CSS or adjacent refactor. Applicable QA and worked financial evidence recorded in
TEST_REPORT. Review state: builder complete, independent fresh review required; held human integration.
Blockers: none. Deviations: none. No commit/merge/push/deployment, credentials or production-data access.

### TASK-011 extension — saved display settings (2026-12-07)
Explicit user follow-up: remember setup between visits. Contract amended before this extension; assume
this browser per account after parent offered device-only/cloud choice and time to respond. No cloud
synchronization added. New restoreBillSheetPreferences/saveBillSheetPreferences/changeBillSheetPreferences
and BILL_SHEET_PREFERENCES_KEY store only optional selections, stable order, widths and vacancy/details
flags under the authenticated account. Fresh report initialization resets prior account DOM/layout;
version/type/key/order/width checks safely restore defaults or sanitize legacy/malformed data.
Checkbox/move/resize/Auto-fit/Reset save changes. Status distinguishes confirmed local save, unavailable
stored settings and not-saved failure; page remains usable. Month/year, note text, bills/payments and
cloud settings excluded. No auth/cloud writer changes. FEATURES reconciled; DATA_MODEL documents payload.
Eight additional fixture tests cover reload, actual logout/login isolation, invalid data/upgrade defaults,
storage denial, Auto-fit/Reset and unchanged financial/notes/settings/write log. Existing responsive,
keyboard and print checks repeated; evidence and fixture service-worker limitation in TEST_REPORT.
Builder self-review/applicable QA passed, independent review requested, held human release. No commit,
merge/push/deploy or credentials/production access. Initial page-session-only implementation is now
superseded by this authorized device-only saved-setting extension.

### TASK-011 — user-selected cross-device sync supersedes device-only approval (2026-12-07)
Branch task-011, extension from4b765ba; prior approval no longer covers current scope. User explicitly
chose Sync across my devices. Formal High/Solo contract updated before code. Existing settings config
billSheetPreferences is now authoritative; old browser-only values ignored, never uploaded. Preferences
use existing acknowledged persistUpsert/outbox, no schema/API-read/auth/generic-writer changes. Source
anchors: restoreBillSheetPreferences,saveBillSheetPreferences,syncBillSheetPreferences,
queueBillSheetSettingsWrite and saveBillSheetNote/saveBillSheetNoteNow. Scoped Notes serialization is
necessary because automatic preference writes share the same settings snapshot; merge latest db.settings
after waits, drain old account snapshots, coalesce rapid drafts, check account before/after awaits.
Cloud reload/normal refresh applies saved choices when clean; dirty newest choices retained until retry.
Saving/synced/pending/rejected/unretained failure live status plus Retry settings sync preserve truth.
Quota failure replaces inherited writer Saved offline toast with scoped Not saved, matching Notes behavior.
Existing due/deposit/reference behavior preserved. FEATURES/DATA_MODEL/STATUS reconciled to cloud behavior.
Tests/evidence:61 full passed, then2 affected failure cases passed after quota-toast correction; details
in TEST_REPORT. Self-review/applicable QA passed; fresh independent review requested, held human merge.
Limitations: shared settings whole-row LWW across devices/rate editors, no real-time collaboration,
newer unsaved draft can remain memory-only (explicit keep-page-open warning), physical devices/printers
and deployed PWA/production cloud not verified. No live data/credentials/global changes or commit/release.


### TASK-011 cloud review rework
Capture Notes submission/editor before settings queue wait; immediately disable Save, skip canceled queued
forms, keep replacement editor untouched after in-flight completion. Two regression cases; full63/63 passes.
Returned review for independent recheck; no release or financial changes.


## TASK-012 — Local Phase 1 arrangements (2026-12-07)

Branch task-012 from main8dec264; High / Solo. Local implementation only; uncommitted for independent
review. Revised architecture and deployed-schema compatibility map preceded application edits.
Changed index.html anchors managementOf / arrangementOf / termsFor / phase1Snapshot / billingCaretaker,
openManagementModal / submitManagement / saveManagementDraft / openBaselineModal / saveBaseline,
computeBill / renderBilling / qeCalc / saveBill / dueDateInfo / buildReminderMsg / buildBillHTML,
renderRooms / renderTenants / getOccupancy / renderBillSheet and guarded legacy transfer/settlement.
Versioned nullable metadata columns are proposed in docs/PHASE1_COMPATIBILITY.md, never applied.
Unknown rooms.data and all existing fields are retained; no property fixtures are loaded into accounts.
Current/history, reserved/vacant/occupied, stay and away are explicit. Prospective terms and saved
snapshots freeze rental/reading/electricity schedules, zero rates and financial stay. Explicit account
starting-balance confirmation gates carry; legacy profiles/bills retain their behavior and snapshots.
New combined-payment reminders require review instead of claiming component payment/overdue status.
Legacy transfer/financial settlement refuse opted-in arrangements pending the later reviewed workflow.

Added tests/phase1.spec.js and tests/support/phase1-fixtures.js; updated PLAN, TASKS and architecture,
data model, features, decisions. No auth/outbox redesign, automation, canonical schema, dependencies,
production data, credentials, migration application, push, deploy or commit. Final full83/83 passed52.0s;
focused20/20 passed11.1s. Last change strengthened new form borders using existing g500 token; targeted
rendered test1/1 passed3.7s. Docs consistency,10/10 decision pointers and diff whitespace pass.
Builder self-review/QA evidence and worked amounts in TEST_REPORT.md. State: review; independent
review and held human release required. Release holds: unverified deployed schema/rooms.data contract,
separate migration approval, real device/printer checks. Shared settings-row last-write-wins remains.


### TASK-012 review rework
Correct included-water property fixtures/examples; retain charged-water override coverage. Effective-current
stay helper aligns tenant rent/occupancy/caretaker badges with current terms instead of future configuration.
Pinned Dec/Jan rendered regression; full84/84 passes. Returned review; production release still held.

### TASK-013 — Production readiness packet only (2026-12-07)
Branch task-013 from9866484. Added docs/PHASE1_PRODUCTION_READINESS.md, docs/sql/phase1-migration.sql,
docs/sql/phase1-preverification.sql, docs/sql/phase1-postverification.sql and
 tests/older-client-compatibility.spec.js; TASKS.md adds TASK-013 only, preserving TASK-012.
Stable anchors: SQL $guard$/$capture$/$verify$, phase1_before_rows/phase1_before_schema, private params
CTE; immutable old8dec264 saveRoom/rowPayload/loadDB exercised by fixtures. Exact future additive
transaction preserves original all-seven-table rows and catalog security/constraints; no existing data
or default changes. Protected backup/recovery and real API/queued-device gates remain unexecuted.
Public packet contains no private notes/export values/owner UUID. Parent owns supplied private preview.
Readiness gap: validTerms requires rental day; null/empty terms fall back to legacy billing. Configuration
and deployment held until exact owner/effective terms/date decisions and separately reviewed safe behavior.
Self-review: scoped diff, no app/schema/automation edits, no dependencies/abstractions, no secrets;
manual SQL trace checked transaction/lock/timeouts/guards/exact bidirectional comparison, with no claim
of PostgreSQL execution. Applicable QA: fixture/full regression, docs pointers and whitespace passed;
visual/device checks inapplicable to documentation-only change; earlier production device holds retained.
Focused3/3 passed2.1s; final full87/87 passed58.3s; docs consistency no drift,10/10 decision pointers,
git diff --check pass. No SQL execution, backup/restore, production read/write, credential access,
commit, push, merge, deployment or configuration. TASK-013 review; independent approval and separate
human-held production authorizations required. Deviations: none; unavailable live evidence disclosed.

### TASK-014 — Unconfigured rental-date hold (2026-12-07)
Branch task-014 from task-013 5e77765. index.html: validTerms allows rentalDay null; new noRentDue(),
rentalUnresolved(), billingHeld(); computeBill returns null for held rooms without a saved bill;
phase1Snapshot/arrangementOf carry rentalDue null only for no-rent terms; dueDateInfo/arrangementNotice/
buildBillHTML render "Not configured"; billing grid held card; generateAllBills/openQuickEntry skip held
rooms (Quick Entry lists them in #qe-held); renderTenants shows rental due; renderBillSheet due cell;
dashboard missing-bill check excludes held; submitManagement saves blank rental day as null.
Tests: new tests/rental-hold.spec.js (7); older-client readiness-limit test inverted to assert the hold.
Non-production evidence under docs/sql/nonprod (synthetic seed, real supabase-js API script, README).
Readiness packet notes blocker fixed locally. No schema, auth, persistence-path or arithmetic formula
changes; no production access, push, merge or deploy. Builder ends at review.

### TASK-014 review rework (2026-12-07)
Owner decided (D-049): rent-bearing terms without a day bill utilities with rent held; empty terms
stay fully held; months before the first term keep legacy. index.html: rentHeldTerms(), rentHeldBill(),
rentText(); billingHeld() now empty-terms only; phase1Snapshot adds rentHeld; arrangementOf validates
rentHeld only with null rentalDue on rent-bearing terms; computeBill zeroes held rent; arrangementNotice
explains the held rent; rent displays in billing grid, buildBillHTML, ledger, Bill Sheet rent/reference
cells use "Not configured (held)". renderDashboard stat/table exclude held rooms (Manage instead of
Generate); tenant card no longer shows legacy rent for empty terms. Tests: rendered dashboard with pinned
clock, rent-held save/reload/print/reminder, empty-terms hold, pre-first-term boundary. docs/DECISIONS.md
D-049; nonprod README reproduction steps + raw synthetic outputs; API script adds rent-held bill case.

### TASK-014 re-review rework (2026-12-07)
buildBillHTML: rent-held bills print "Not configured", never "no rent due". renderBillSheet: unbilled
unresolved rows show room rent reference "Not configured"; held-rent note under the table when any
held bill is listed. Dashboard test rewritten to assert the December missing-bill notice's room list
(previous patterns contained stray backspace bytes and could not fail); mutation check confirmed it
fails without the billingHeld() exclusion. Bill Sheet test covers rent/reference/due/note on a saved
held bill; print test asserts no "no rent due". D-049 documents adding held rent via ➕ Charge, paid
status semantics and totals. Raw .out files whitespace-stripped (noted in console.log).

### TASK-015 — Stale-client guard, Room 8 and December 2026 verification (2026-12-07)
Branch task-015 from task-014 bea51f6. index.html: createClient global X-Client-Info marker
(APT_CLIENT_GENERATION 1); enqueue stamps gen; flushOutbox replays gen-less ops with the legacy header.
New docs/sql/phase1-stale-client-guard.sql (function + four BEFORE triggers, unexecuted in production).
Test stub records createClient options and per-request setHeader. New tests/stale-client-and-room8.spec.js
(3). Non-production guard matrix script and output. D-050, DATA_MODEL outbox gen, readiness packet
stale-client section and confirmed December 2026 prospective month. Git author set locally for this repo.

### TASK-016 — Failed-save recovery (2026-12-09)
Branch task-016 from task-015 2021290. index.html: outbox ops get a local opId (assigned on first load
for older ops) and queuedAt; enqueue takes the generation (none = legacy identity); clientInfoFor/
tagForGen replay every op under its own generation (also future-proofs a generation bump);
isStaleClientRejection + classifyWriteError mark guard refusals outdated; persistUpsert accepts
{gen, quiet}; flushOutbox skips outdated ops and merges by opId into the current queue (fixes ops
queued or discarded mid-flush being overwritten); updateSyncStatus has red/amber/green states and the
badge is a button opening openOutboxReview (describeOutboxOp, outboxDetailText, copyOutboxOp,
discardOutboxOp, reloadRecordFromServer). syncLocalBackup uploads apt_local_db via
bulkReplaceCloud({gen: 0, quiet: true}) with a summary toast and restores db in finally.
refreshFromCloud no longer freezes on never-retried outdated ops. Management pending-sync message
points to the badge. Stub: opt-in staleGuard model of the SQL trigger, writesOnly failures, single
select applies filters. New tests/failed-save-recovery.spec.js (8). Docs: ARCHITECTURE, DATA_MODEL,
FEATURES, D-051, readiness items 1-2 addressed. No schema, SQL, RLS, auth or billing-arithmetic change;
no production access, merge or deploy.

### TASK-016 review rework (2026-12-09)
Must-fix: isOwnOutboxOp()/outboxOpOwner() — renderOutboxReview shows only the signed-in account's ops
and counts the rest ("N queued changes belong to another account"); copyOutboxOp and discardOutboxOp
refuse foreign ops; reloadRecordFromServer never re-applies another account's ops (settings included).
persistDelete enqueues `owner`. Should-fix: panel buttons read the op id from data-op instead of an
interpolated onclick string; open details survive re-render; the legacy upload toast counts only that
upload's refusals; refreshFromCloud is skipped while the legacy backup stands in for db
(_legacyUploading). Tests: cross-account and delete-owner/details tests; legacy test asserts the count.
Pre-existing foreign-delete replay recorded in the readiness packet, not changed here.

### TASK-017 — Account isolation of queued writes and the legacy backup (2026-12-09)
Branch task-017 from task-016 baa9215. index.html: flushOutbox skips ops owned by another account and
replays ownerless older deletes with .select('id'), keeping them (red, "Not applied: no matching record
in this account") when no row of this account was removed; updateSyncStatus counts only this account's
ops ("✓ Your changes are saved · N held for another account"), panel line matches; ownOutbox() used by
refreshFromCloud and saveManagementDraft so another account's held ops do not block this account;
syncLocalBackup no longer uploads: openLegacyBackupPrompt (summary, signed-in email, confirmation
checkbox), keepLegacyBackup, uploadLegacyBackup (session must match the prompt's owner). Stub:
delete().select() returns deleted rows. New tests/account-isolation.spec.js (6); two earlier tests
updated where this task supersedes their expectation. D-052, ARCHITECTURE, DATA_MODEL, readiness packet
(freeze and next gates). No schema, SQL, auth or billing change; no production access, merge or deploy.

## TASK-018 — review (branch: task-018-bill-due-correction)
changed:
  - index.html → `rentalDueCorrection()`, `legacyDueDate()` — read an owner correction for a legacy
    bill from phase1Baseline.rentalDueCorrections (date, or null = Not confirmed); invalid values and
    arrangement bills ignored; no correction keeps the legacy 5th.
  - index.html → `dueDateInfo()`, `getOverdueBills()`, `buildReminderMsg()`, `buildBillHTML()` — use
    the corrected date; Not confirmed is never late, never in overdue alerts, no "was due" wording.
  - index.html → `renderBilling()` — "Correct due date" button beside a legacy bill's due line, shown
    only when starting balances are confirmed.
  - index.html → `openDueCorrection()`, `saveDueCorrection()` — modal; saves through the existing
    `saveManagementDraft('settings', …)` path. No bill, payment or room write.
  - index.html → `saveBaseline()` — keeps existing corrections.
  - tests/due-date-correction.spec.js (4 tests); docs/DECISIONS.md D-053; docs/DATA_MODEL.md;
    docs/FEATURES.md; TASKS.md.
why: November 2026 bills show the wrong legacy deadline (owner request 2026-12-10).
deviations: none. Arrangement metadata deliberately not reused (D-053).

## TASK-019 — review (branch: task-019-cash-handover)
changed:
  - index.html → Payments tab `#handover-card`; `renderPayments()` calls `renderHandovers()`.
  - index.html → `validHandover()`, `handoverList()`, `currentHandovers()`, `handoverAllocated()`,
    `handoverTotals()`, `handoverChanged()`, `renderHandovers()` (history, earlier versions, monthly
    totals, imported report line), `openHandoverModal()`, `handoverCandidates()`,
    `renderHandoverLines()`, `hoSet()`, `buildHandoverEntry()`, `renderHandoverSummary()`, `saveHandover()`.
  - index.html → `.ho-*` styles for phone-width lists and summary.
  - tests/cash-handover.spec.js (4 tests); docs/DECISIONS.md D-054; docs/DATA_MODEL.md; docs/FEATURES.md; TASKS.md.
why: weekly caretaker cash reconciliation (owner request 2026-12-10).
deviations: none. No payment, bill or expense writes; settings only, through queueBillSheetSettingsWrite
and persistUpsert.

## TASK-019 — rework round 1 (branch: task-019-cash-handover)
changed:
  - index.html → `saveHandover()` — a failed server re-read saves nothing ("could not check the latest
    handovers"); unrecognised stored entries are carried through unchanged; only valid ones count.
  - index.html → `handoverCandidates()` — out-of-period items stay listed only if they belong to the
    handover being corrected (narrowing the period drops them).
  - index.html → `renderHandoverLines()` — a correction pre-ticks only the original items.
  - index.html → `validHandover()` — createdAt limited to the valid date range; imported report total
    shown only when finite.
  - docs/DECISIONS.md D-054 tradeoff restated (no offline handover saves; whole-row settings risk).
  - tests/cash-handover.spec.js — 3 rework tests.

## TASK-019 — deployment conditions (branch: task-019-cash-handover)
changed:
  - docs/sql/task-019-cash-handovers.sql (new) → insert-only `cash_handovers` table, owner-only RLS,
    `cash_handover_check()` BEFORE INSERT trigger (advisory lock, duplicate allocation, one correction).
  - index.html → `_hoState`, `handoverFromRow()`, `handoversReady()`, `loadHandovers()`; `handoverList()`
    reads the table copy; `saveHandover()` is one insert, refreshes on refusal; `renderHandovers()` shows
    load errors with Retry and calls `decorateTables()`; `openHandoverModal()` blocked until loaded.
  - tests/support/supabase-stub.js → cash_handovers insert model mirroring the trigger; other ops denied.
  - tests/cash-handover.spec.js rewritten (13 tests); docs D-054, D-055, DATA_MODEL, FEATURES, TASKS.
why: owner's deployment conditions — stale devices must never overwrite or lose handover records.
deviations: D-055 documents the handover insert as an exception to the persistUpsert-only write path.

## TASK-019 — rework after review of a9a3579 (branch: task-019-cash-handover)
changed:
  - index.html → `openHandoverModal()` gives each form one id; `buildHandoverEntry()` uses it.
  - index.html → `saveHandover()`: saved items must equal the ticked ones; after an allocation refusal the
    list is re-rendered and Save waits for a form change; "already corrected" keeps Save off; a refused or
    lost reply re-reads and confirms a save with this form's id instead of duplicating; Save re-checks the
    server when the history is not loaded; a correction may cancel a handover (no items, reason in Notes).
  - index.html → `loadHandovers()` ignores replies older than the newest read; `doLogout()` clears `_hoState`.
  - tests/support/supabase-stub.js → `dropReply`, `failNextSelect` test hooks.
  - tests/cash-handover.spec.js → 3 new tests, two-device test extended (16 total).
  - docs/sql/nonprod/task-019-handover-test.js (real-PostgreSQL test, committed) + README; D-055.

## TASK-019 — rework after re-review of 44aeb2b (branch: task-019-cash-handover)
changed:
  - index.html → `saveHandover()` rewritten around one rule: save only what is on screen. When the history
    is not loaded, the tap re-checks the server and stops if the list changed; a refusal whose re-read
    fails asks to tap Save to check again; a stored row with this form's id is reported saved only if it
    equals the form (`sameHandover()`), otherwise the owner is pointed to Correct.
  - index.html → `handoverCancelled()`: cancelled handovers show "Cancelled" and are left out of monthly totals;
    refusal messages matched exactly.
  - tests/cash-handover.spec.js → 3 new tests (19); docs/sql/nonprod/task-019-handover-test.out committed; D-055.

## TASK-019 — rework after second re-review of ebba84a (branch: task-019-cash-handover)
changed:
  - index.html → `sameHandover()` sorts object keys before comparing (jsonb returns keys in its own order,
    so a lost-reply confirmation never matched on the real database).
  - index.html → `renderHandoverLines()` shows no list while the history cannot be read; neutral wording for
    "list refreshed" and "already saved but differs".
  - tests/support/supabase-stub.js stores cash_handovers.entry in jsonb key order; 1 new test (20).

## TASK-019 — rework after third re-review of 61fa082 (branch: task-019-cash-handover)
changed:
  - index.html → `saveHandover()`: when the list was not on screen at the tap, the re-check always stops
    and shows the refreshed list; messages say Save turns back on after any change.
  - index.html → `renderHandoverSummary()` shows no totals while the history cannot be read.
  - tests/cash-handover.spec.js → 1 new test (21).

## TASK-020 — review (branch: task-020-handover-reconciliation)
changed:
  - index.html → `validHandover()`, `handoverFromRow()` — entry version 2 with `collections`
    (kind, room, reading cycle or not yet allocated, amount) and `deductions` (label, amount), optional
    `source`; version 1 entries read with empty lines; version 2 required when lines exist.
  - index.html → `handoverTotals()` — expected = caretaker payments + collections − expenses −
    deductions − handed over earlier; rent and electricity include collections; `unallocated` total.
  - index.html → `renderHandovers()` — "Expenses & deductions" column, handed over earlier shown, Details
    button, imported reports with a handover row no longer listed as a separate legacy line; values
    wrapped so phone cards stay within 320px.
  - index.html → `openHandoverModal()`, `renderHandoverExtras()`, `hoExtra*()` — extra lines section
    (collapsed for ordinary weekly handovers, open when the handover has lines) with a bill-exists warning;
    `buildHandoverEntry()`, `renderHandoverSummary()`, `sameHandover()`, `handoverCancelled()`,
    `saveHandover()` include the lines; "Caretaker handover" payments default to the caretaker.
  - index.html → `handoverBreakdown()`, `openHandoverDetails()` — read-only drill-down from snapshots.
  - index.html → `renderDashReceipts()`, `#dash-receipts`, `renderDashboard()` — "Cash received by you"
    card; stat labels "Tenant Collections" and "Net Income (collections − expenses)".
  - tests/handover-reconciliation.spec.js — 12 tests; tests/cash-handover.spec.js — column label.
  - docs/DECISIONS.md D-056, docs/DATA_MODEL.md, docs/FEATURES.md, TASKS.md.
mapping to acceptance criteria: see TASKS.md TASK-020; each criterion has a test in
  tests/handover-reconciliation.spec.js (receipts card, separation, import once, no re-allocation,
  allocation by correction without record writes, drill-down, version rule, read failure, phone widths).
data step (production, private): one cash_handovers row for the imported report, built from the
  account's existing payments with sums asserted; no payment, bill, reading or expense written.
blockers: none
deviations: none

## Bill sheet compact density — lightweight, UI only (branch: billsheet-compact-density)
changed:
  - index.html → bill sheet CSS (screen, min-width 641px): pinned `thead th` and `tfoot td`, zebra body
    rows, `.bs-compact` row/padding/note rules, coarse-pointer 44px note button, `.bs-note-cell`
    layout-neutral (display: contents) outside compact desktop so cards and print are unchanged.
  - index.html → `#bs-compact` "Compact rows" toggle in `.bs-layout-tools` (hidden on phones);
    `BS_DENSITY_KEY`, `setBillSheetDensity()`, `toggleBillSheetNote()`, `billSheetExpandedNotes`,
    `fitBillSheetScroll()` + debounced resize listener; `renderBillSheet()` note cell markup (icon +
    visually hidden label, expandable note text with title tooltip).
  - tests/bill-sheet-density.spec.js — 3 tests with 21 billed rooms.
  - docs/FEATURES.md, docs/DATA_MODEL.md (new localStorage key).
not changed: columns, totals, bill/payment arithmetic, persistence, settings sync, print, phone cards.
blockers: none
deviations: none

## 2026-12-15 — TASK-021 preimplementation and projection foundation
Branch: t3/unified-monthly-cash-ledger. Contract commit4d925e6 precedes code. Changed index.html at
`deriveCashLedger` only (not called), tests/cash-ledger.spec.js, GLOSSARY.md and related plan/model/
architecture/features/decisions/status/self-check evidence. No existing report, billing, persistence,
auth, source records or production behavior changed. Synthetic projection tests8/8 passed.
Incomplete: SQL proposal/server semantics, Cash UI/manual actions/annotations/copy, account lifecycle
and rendered QA. This is a continuation checkpoint, not review or completion. No independent approval.
Docker command present but engine pipe missing; no SQL verification performed. No credentials read.
Full npm test -- --workers=1 finished164 passed/0 failed; git diff --check clean. TASK-021 stays
codex (unfinished), not review. Builder did not approve. Projection has test callers only and is
explicitly flagged unconnected; do not treat this local checkpoint as production-ready code.

## 2026-12-15 — TASK-021 local Cash Ledger implementation (review pending)
Branch t3/unified-monthly-cash-ledger; foundation continued rather than restarted. Connected
`deriveCashLedger`, `renderCashReport`, `loadCashFacts`, `saveCashFact` and `cashMonthText` in index.html.
Preserved monthly/yearly Billing and canonical financial sources. Added scoped append-only fact
persistence, correction/cancellation, stable-ID retry, account/session/modal guards, source annotations,
explicit deduplication, payer/reimbursement tracking, Messenger copy and responsive controls.
SQL proposal: docs/sql/task-021-cash-ledger-events.sql; synthetic security script under tests/sql.
Updated relevant feature/model/architecture/decision docs and contract. No production data access,
push, merge or deployment. Independent review and human release/migration approval remain required.

## 2026-12-15 — TASK-021 independent-review rework
Retained both fresh reviewer REWORK entries in REVIEW.md. Addressed Standards P1 with exact-count,
ordered event pages and Cash-only legacy-source/handover completeness guards; failed/missing/changing
counts, page overlap or any page error cannot certify/copy a balance. No legacy loader rewrite.
Addressed Spec S1 with complete source fingerprints, S2 with suspected canonical/reported overlap
warnings and explicit candidate-specific separate-transaction confirmation, S3 with scoped44px history/
Retry controls. Registered D-057 and verification pointers. Also escaped source selection labels/IDs
and added stored-markup regression; session-owner checks guard all extra awaits. No source financial
record changes, production operations or infrastructure changes. Fresh recheck pending.

## 2026-12-15 — TASK-021 effective-date rework
Standards recheck passed5301bfe (SQL25, completeness/ownership8, docs29); Spec recheck found a residual
S2 overlap when confirmed actual dates differed from recorded dates. Preserved both rechecks verbatim.
Shared cashRecordDate now drives ledger dates and duplicate matching; cashSeparateKey binds candidate
confirmation to type, raw fingerprint and effective date. Saved confirmations gather candidates with
the same date logic. Mortgage/expense candidate warnings follow it too. Deposit Applied retains its
no-new-cash label even when a deposit classification is supplied. No source writes or SQL change.

## 2026-12-15 — TASK-021 independent approval recorded, release held
Final Spec and Standards rechecks approved reviewed code bfb6496. Integrated independent reviewer
metadata only (REVIEW.md and TASK021 approved status) as50cbe55. App/SQL/tests unchanged by verdict
integration. Added final status/test evidence; no source changes. main unchanged7370fa9; no push,
merge, production migration, data write or deployment. Known limitations and release prerequisites
remain recorded in STATUS.md; no additional task started.

## TASK-021 production qualification started, held NO-GO
Created isolated task-021-qualification branch; scoped contract/evidence plus two synthetic November/
December qualification tests. Reviewed application and migration unchanged. Secure access requests
timed out; limited read-only anonymous API probes recorded. No production financial records read
or modified; no production backup, migration, deployment or approval request. Remaining gates in
docs/TASK021_PRODUCTION_QUALIFICATION.md.

## TASK-021 qualification resumed from existing checkpoint
Recorded owner-supplied live baseline as protected external evidence outside Git/vault; retained
completed local checks. Checked configured access availability without reading credential files:
no Supabase connector/CLI, default dashboard profile unauthenticated. Added one consolidated secure
setup and precise gate/access matrix. No app, SQL, existing financial records, production roles,
instructions or infrastructure changed. Qualification remains NO-GO pending live access and export.

## 2026-12-17 — TASK-021 Messenger report fix (owner Option 1)
cashMonthText rewritten as presentation only: grouped collections (this month's / earlier months' /
advance bills) with payment date and bill month shown separately, itemized expenses with short
names and plain funding words, caretaker handovers, given to Mom, balance, and a plain-language
"Still to confirm" summary. No internal ids in the shared text; details remain in Needs review.
Cash table buttons no longer wrap (white-space:nowrap). deriveCashLedger, SQL and accounting
unchanged. Tests updated for the new wording; one new report test. Qualification doc records the
required recovery permission-restoration steps.

## 2026-12-18 — TASK-022 Cash Ledger: opening-based reconciliation, readable review list
deriveCashLedger: each warning keeps its internal key and gains a readable text (labels, rooms, dates,
amounts; no record IDs) and a date. With a confirmed opening, items dated before it are history
(scope before), undated/structural items and items from the opening through the month are current,
later ones are later; only current items block verification. Snapshot mismatches use the record date;
duplicate IDs are always current. New outputs: issues, tracked (opening + the same interval movements),
untracked count, caretakerHeld (Cash/Caretaker handover collections since the opening not linked to a
current handover, already inside tracked), reportedUnverified (current reported collections, not
included). Expense label fallback no longer shows an ID. Cash view: tracked/verified balance card,
caretaker-held and reported cards, review list split into current / after this month / before opening
(collapsed), Reimburse only while owed, otherwise "Reimbursed". Messenger uses the same scoping and
balance lines. No schema, table, event or source-record change.
Review rework: duplicate-ID warnings undated (always current); historical collection dates scoped by
the later of recorded and handover date; caretaker-held counts only handovers up to the viewed month.

## 2026-12-21 — TASK-023 Messenger family money update
cashMonthText rewritten (presentation only): opening balance and date first; receipts since the
opening grouped by stored bill month (this month, earlier, advance), transient accommodation (bill
arrangement), refundable deposits (classification) and other; room, tenant name, amounts combined per
room, electronic method shown, provisional allocations starred with a footnote; handover receipt date
separate from unknown tenant payment dates; deductions since opening (expenses, repaid personal
expenses, sent to Mom), personal expenses still to repay listed but not deducted; total funds held =
ledger tracked amount with reconciling formula, "calculated from records"; cash/electronic split only
when proven; reserved deposits; brief amount-relevant note. Without an opening it lists the month and
gives no total. deriveCashLedger additionally returns interval rows and row classification; the
imported-date warning now says the recorded date is the handover date and the tenant's own payment
date is not recorded. No amount, verification rule, schema or record change.
Review rework: undated payments out and invalid repayments noted; handover line counts only caretaker
links in handovers up to the month end, unknown tenant dates decided by provenance, recorded dates shown;
deposits received reported gross with refunds stated separately; electronic method per amount; unlinked
and reported receipts listed separately; footnote per room and month.
## 2026-12-21 — TASK-024 Messenger wording simplified
cashMonthText only (presentation): handover line now "Received from the caretaker on <date>: <amount>"
without tenant payment-date explanations; ending is "Total apartment funds held", a formula sentence
"Previous balance + newly received − deductions" (zero terms omitted, printed only when it reconciles,
otherwise a short note), "The <amount> newly received consists of:" with physical cash, each recorded
method (Check/Other kept) and "Method not recorded" for unproven amounts, then "Includes <amount>
reserved for refundable deposits." Removed from the message: "calculated from records, not a new cash
count" and the opening-split sentence (the app's Cash Ledger still shows verification status and the
review list). No calculation, allocation, date-confirmation, schema or record change.
Review should-fixes: breakdown method check is case-insensitive, so a legacy lowercase "cash" mode is
"Method not recorded", never physical cash; STATUS.md records the held branch.
## 2026-12-21 — TASK-005 Background refresh keeps unsaved Billing readings
refreshFromCloud() gains one early return, after the open-overlay guard: billingGridDirty() is true
when the Billing tab is active and any #billing-content input differs from the value/checked state it
was rendered with (number values compared after browser sanitisation, so a normalised attribute is not
an edit). Saving re-renders the grid, which resets the rendered state and lets refresh resume.
loadDB(), renderAll(), the write path and the failed-refresh toast are unchanged.
Observed, not changed (outside the contract): saveSingleBill() re-renders the whole grid, so other
rooms' unsaved readings are cleared when one room is saved (or skipped by Save All Bills).
Recorded as a ROADMAP known issue on the planning-doc cleanup branch (docs-planning-cleanup).
Review should-fix: the guard now sits after the outbox flush, so queued saves still flush on focus
while the grid holds unsaved input; the flush never re-renders.
## 2026-12-21 — TASK-004 Bill Sheet keeps moved-out tenants with a saved bill (verified, no code change)
Checked today's code before building: TASK-008 (804a307) already changed renderBillSheet() to keep every
room with a saved bill for the period (getBill(r.id, p) || current eligible room), shows the Moved Out
badge via statusBadge(), and derives Total Billed / Collected / Balance and per-column sums from those
same rows; printBillSheet() prints that DOM. Its filter is the BQ-004 predicate in the Phase 1 form
(billEligible replaces roomStatus === 'active'). No index.html change was needed; this task adds
tests/billsheet-moved-out.spec.js pinning the BQ-004 worked case on screen and under print media.
Review rework: renderBillSheet() now marks a row as a past tenancy with isCurrentRoom(r), the check
Dashboard uses. A Phase 1 history record (management.history true, legacy status still active) gets the
Moved Out badge (b-moved); legacy rooms keep statusBadge() (Moved Out / Inactive) exactly as before; a
current Phase 1 room no longer gets a grey occupancy label because of a stale legacy status. Display only;
filter, totals and print path unchanged.
## 2026-12-21 — TASK-003 Quick Entry preview equals the saved bill (rebuilt on today's code)
Checked existing work first: the July branch task-003 (7e8a192/13f5d8a, approved then) patched an older
qeCalc() that recomputed totals itself. Since then (Phase 1, TASK-012) qeCalc() calls computeBill() with
the same arguments as saveQuickEntry(), so per-room preview == saved totalDue (carry-in, extras, away,
Phase 1 terms) by construction; the July diff is obsolete and would conflict. task-003 left untouched.
Remaining defect fixed (criterion 3): qeGrand() summed the formatted text, dropping a credit's minus
sign (₱-4,840.00 counted as +4,840) and mis-reading text mid-edit. qeCalc() now stores the exact total
in data-total, clears it for '—' rows, and shows '—' (no stale total) when computeBill() returns null;
qeGrand() sums data-total values. computeBill() and saveQuickEntry() unchanged. A grand total that sums
to exactly 0 now shows ₱0.00 instead of '—'.
Review should-fix: the Quick Entry breakdown line names carry-in (+carry) and extra charges (+extras).
## 2026-12-21 — TASK-006 Billing-cycle selectors open on the month being billed
initPeriodSels(): Dashboard (dash), Billing (bill) and Bill Sheet (bs) default to the previous month
before the 25th of the device's month and to the current month from the 25th — the same device-date
boundary renderNotices() uses. Payments, Expenses, Mortgage and Reports keep the current month. The
year list starts no later than the defaulted year (January 2025 → December 2024 is selectable); month
lists and manual selection are unchanged. Checked today's code first: no existing work on this task.
## 2026-12-22 — TASK-025 Billing grid re-render keeps other rooms' unsaved input
renderBilling(discardRooms) now snapshots the grid's changed inputs (prev/curr/persons/wifi/away, compared
with their rendered defaults) before rebuilding and restores them afterwards, then calls updateBillRow() for
each affected room so its summary matches. It only does this when the same signed-in user re-renders the
same month (key = user id + period); a month change or another user starts clean, as before. Rooms an action
just saved or cleared are discarded so they show stored state: saveSingleBill → [roomId], generateAllBills →
every room it attempted to save, resetBill → [roomId]. All other renderBilling() callers (payments, charges,
balance re-sync, due-date correction, Quick Entry, period selectors) keep all edits. Behaviour note: leaving
the Billing tab and returning in the same month also keeps typed input now. Save paths, computeBill(),
persistence, the outbox, loadDB() and refreshFromCloud() are unchanged.
## 2026-12-22 — TASK-025 review rework
Must-fix 1 (Quick Entry) and 2 (bill arriving while Billing is hidden): billingGridEdits() records the value
each input was rendered with, and restoreBillingEdits() puts an edit back only if the rebuilt input was
rendered with that same value; if the stored bill changed underneath (Quick Entry save, another device's
refresh, any other path), the stored value wins. saveQuickEntry() also passes the rooms it saved as
discardRooms. Should-fixes: billingGridEdits() and billingGridDirty() share billingInputChanged() (the
sanitized comparison), so a non-numeric rendered value is never an edit; generateAllBills() and
saveQuickEntry() discard a room only when computeBill() returned a bill for it. Minor, accepted: after
sign-out and sign-in as the same user, typed input on unchanged data can come back (own data, guarded by the
rendered-value check). ROADMAP known issue closed and STATUS updated.
## 2026-12-22 — TASK-025 recheck rework (per-room restore)
restoreBillingEdits() now decides per room, not per input. billingGridEdits() groups a room's edits with a
signature of every prev/curr/persons/wifi/away input that room was rendered with (id + rendered value, DOM
order, via billingRoomRendered()). After the rebuild, the room's edits are restored only if the signature is
identical (same inputs, same rendered values); otherwise every typed value for that room is dropped and the
stored bill is shown as stored. Other rooms are unaffected.
## 2026-12-22 — TASK-027 Loading reads every row past the per-request cap
selectAllOwned(table, owner) pages through a table with select('*', {count:'exact'}).eq('user_id', owner)
.order('id').range(...), 1,000 rows per page, until the exact count is reached — the same proven pattern as
loadCashFacts(). Any inconsistency returns { data: null, error } with code PARTIAL_READ, so loadDB()'s existing
Hard Rule 4 check refuses the load. loadDB() uses it for the six list tables, loadHandovers() for cash_handovers.
Because paging orders by id (random UUIDs), loadedOrder() puts lists back into a meaningful order: rooms by
number (natural), the rest by createdAt. Before this, the order was whatever Postgres returned (roughly
insertion order, changing after updates); the Dashboard room list is now in room-number order.
Not changed: Restore (replaceCloudWithDb) still lists ids with one select, so past the cap it would skip
deleting some absent rows rather than delete more; making Restore complete is a separate decision. Backups
taken before this release may be partial if a table was over the cap.
## 2026-12-22 — TASK-027 review rework: page by id, not by position
Review found position paging (range by offset) can skip an untouched row when another device deletes a row
before the page boundary and inserts one after it between two requests (count unchanged, no overlap). Now
selectAllOwned() pages by id: select('*',{count:'exact'}).eq('user_id',owner).gt('id',lastId).order('id')
.limit(1000). Each page's count is the number of rows still to come; the load ends when a page holds all of
them. Refused (PARTIAL_READ): missing count, count > 0 with an empty page, more rows than counted, a repeated
id. A row changed mid-load is read in whichever state the request saw it; every row that exists for the whole
load is read exactly once. Test stub gains gt() and a working limit(). loadCashFacts() is unchanged (insert-only
ledger; an insert before the boundary shows up as an overlap and is refused, which is safe).
## 2026-12-22 — TASK-026 "Today" dates use the Manila calendar
New manilaDate(d) formats a date in Asia/Manila; manilaToday() uses it. Replaced all 11 "today" defaults
built from toISOString() (UTC): quickAddWifi, mortgage modal, settlement modal and confirmSettlement fallback,
payment modal, expense modal, maintenance modal, maintenance resolvedDate (save and quick resolve), the backup
file name, and the CSV import fallback date. The handover "Saved <date>" label now shows the Manila day of
createdAt. addDaysIso() is pure date arithmetic and stays in UTC. Existing records are untouched.
## 2026-12-22 — TASK-028 New payments start at the bill's remaining balance
payPrefill(bill) returns the remaining balance (rounded to 2 decimals) as text, or '' for none/zero/credit.
openPaymentModal() uses it as the new-payment default (editing still shows the stored amount) and records it in
data-auto; typing clears data-auto. updatePaymentInfo() refills the amount when the chosen bill changes, only
while the field is empty or still equals data-auto, so a typed amount is never overwritten. Save path unchanged.
## 2026-12-22 — TASK-030 Compact Dashboard on phones
Room Status and overdue cells get classes (dr-room, dr-tenant, dr-due, dr-paid, dr-bal, dr-status, dr-act, dr-note;
od-month, od-due). Inside the existing phone media query (≤ 640 px) those tables render each row as a wrapping
flex row instead of a labelled stacked card. Overdue rows beyond the first OVERDUE_PHONE_ROWS (5) carry od-extra
and are hidden on phones until toggleOverdueRows() expands the card. Desktop CSS untouched; the toggle is hidden
above 640 px. Also: the overdue list escaped nothing (room.number, room.tenant went into innerHTML raw); now esc().
The SMS link escapes the phone number and has an aria-label.
## 2026-12-22 — TASK-030 rework: long names no longer push rows off the screen
Review must-fix: the Dashboard tables kept auto table layout on phones, so a long unwrapped tenant name set the
table's minimum width and rows ran past the card (49 px sideways scroll at 360). Inside the phone block
#tbl-dash-rooms and #dash-overdue table are now display:block; width:100%. Should-fix: the tenant cell is now a
flex row with the name in span.dr-name (ellipsis) and the Moved Out badge beside it (flex:none), so the badge is
never cut off. Room Status, On hold, No bill and overdue rows all use span.dr-name; cell text is unchanged.
## 2026-12-22 — TASK-029 A visible banner when a script error escapes
New window 'error' and 'unhandledrejection' listeners (registered at the top of the main script so boot errors
are caught) call showAppError(), which fills #app-error (role="alert", fixed bottom bar) with appErrorSummary():
the signed-in account's queued change count (ownOutbox) or "everything you saved is safe", plus a warning when
the Billing grid holds unsaved input (billingGridDirty). Reload app / Dismiss buttons; the first lines of the
stack under "Technical details". Errors are also logged with console.error. Read-only: no writes, no auto-reload.
## 2026-12-22 — TASK-029 review rework
appErrorSummary() separates pending ops (will be sent) from refused/outdated ops (hardError or outdated: NOT
saved, review them via the red sync warning before reloading), so the banner never promises a refused change
will sync (Hard Rule 6). The banner has max-height (100dvh minus margins) and scrolls inside itself; when the page
is wider than the screen (large text on a phone), fitAppError() pins it to the visual viewport width. A
detail-less cross-origin "Script error." is logged only. The error count moved into the title; appErrorText()
puts the message before the stack, shows "No details" for empty rejections and never throws. The Billing
warning says to tap Dismiss first. Dismiss uses a white fill with a red border (visible against the banner).
## 2026-12-22 — TASK-031 Bills settle to the centavo; a carried balance cannot be paid twice
New money(x) (round to the centavo) and billStatus(balance, paid). computeBill() (both branches), recalcBill(),
retotalBill() and recomputeBillsFrom() round totalDue and balance and take status from the rounded balance.
New nextPer(), carryBalanceChange(), carriedInto(), carryChainEnd(). recalcBill() now passes the change in a
bill's balance on to the following months' legacy bills of that room (prevBalance, totalDue, balance, status +=
the change; one persistUpsert per bill; stops at a missing month, an arrangement bill or a managed room).
carriedInto(bill) = the next month's bill when its prevBalance covers this bill's balance (and a Phase 1
arrangement did not block the carry). openPaymentModal(): carried bills are not listed for new payments; Pay on a
carried bill selects the chain's latest bill (or nothing if that is settled) and says why (#pay-carried).
getOverdueBills(): one entry per chain (latest bill's balance; days late and month from the oldest unpaid bill
in the chain, returned as "from"); renderOverdueAlerts() shows the month range. Editing payments unchanged.
## 2026-12-22 — TASK-031 rework (review must-fixes)
New carries(next, balance): the next bill carried a balance when its prevBalance equals it, or covers a positive
balance (raised by hand), and no Phase 1 arrangement blocked the carry. carriedInto() uses it.
carryBalanceChange() now moves the change into the next month only when that bill carried this bill's balance
before the change (old balance = new balance − change), and continues with the next bill's old balance; an
out-of-order month, a charge added later or an older mismatch stops the carry. getOverdueBills(): entries are
bills with a balance that are not carried (legacy or Phase 1 chain end); the walk back to "from" passes only
legacy bills that have a due date; a Phase 1 bill is listed only when it carries an overdue legacy balance.
## 2026-12-22 — TASK-031 rework 2 (recheck must-fix)
getOverdueBills() walks back through every carried legacy month with a balance, undated ones included, and sets
"from" to the oldest one that has a due date (it used to stop at the first undated month).
## 2026-12-22 — TASK-034 A carry lowered by hand is not charged twice
New partlyCarries(next, balance) (0 < next.prevBalance < balance, no carryBlocked), ownBalance(bill) (balance less
the part the next bill carried; 0 when fully carried) and partCarriedNote(bill). carryBalanceChange(): when the
next bill does not fully carry the old balance but partly carries it and the balance went down, the next bill's
prevBalance becomes min(prevBalance, max(new balance, 0)) and that change continues down the chain as before; a
rise stops there. getOverdueBills() lists a bill when its own balance > 0 and returns amount = ownBalance;
renderOverdueAlerts() shows and totals that amount; buildReminderMsg() (legacy) and payPrefill() use ownBalance;
the payment info box shows partCarriedNote. tests/billing-carry.spec.js: 5 new tests; the TASK-031 "charge added
later" test now expects May prev 0 instead of the double charge.
## 2026-12-22 — TASK-034 rework (review must-fix)
partlyCarries() now has the same scope as carryBalanceChange(): false for a Phase 1 arrangement bill or a managed
room's bill, so ownBalance() keeps the older bill owed in full there (as on main) and no note is shown. A partial
carry now passes an overpayment on as a credit (prevBalance = min(prevBalance, new balance)), as a full carry does.
The payment form's bill list labels a split bill "Owed here: ₱200.00 of ₱1,000.00".
## 2026-12-22 — TASK-032 / TASK-033 Dashboard sort with a no-bill row; credits read as credit
applySort(): new cellAt(row, col) counts colspan; rows with no single cell under the sorted column (note rows)
sort last in either direction; toNum() reads "₱500.00 credit" as −500. New fmtBal(n) (negative → "₱X credit");
used for the Dashboard balance cell, the billing summary Previous Balance and Balance, Reports per-room Balance,
the bill sheet TOTAL DUE and Remaining Balance, and the statement running balance and closing line ("✅ FULLY
PAID · CREDIT"). buildBillHTML() prints a negative prevBalance as "Previous Credit (overpaid last month) −₱X".
New tests/dashboard-sort-credit.spec.js (10 tests).
## 2026-12-22 — TASK-033 rework (review must-fix)
renderBillSheet(): value() and totalValue() show a negative prevBalance as "−₱X" (row and TOTAL) and the balance
through fmtBal() (row and TOTAL), so the Bill Sheet tab no longer shows "₱-" and a carried credit is visible (the
row adds up). buildBillHTML() prints the Previous Credit line only when the rounded prevBalance is negative.
## 2026-12-23 — TASK-035 Credits read as credit on the payment form and the Bill Sheet summary
openPaymentModal(): the bill option "Bal:" and the info box Balance use fmtBal(); updatePaymentInfo(): the info box
Balance uses fmtBal() and is red only when the balance is above zero (green otherwise). renderBillSheet(): the summary
line Balance uses fmtBal() and is red only when the month's balance is above zero; the TOTAL row Balance cell gets
var(--ok) inline when the month's balance is zero or a credit (the existing CSS keeps it red otherwise).
tests/dashboard-sort-credit.spec.js: 4 new tests; the July test bill total corrected to 4,660 (4,500 + 660 − 500).

## 2026-12-25 — TASK-036 To-do list, maintenance reminders and a simple inventory (status: review, not released)
index.html: Maintenance opens with To-do (addTodo(), finishTodo(), undo, optional cost) and Reminders
(reminderState(), addReminderDone(), openReminderHistory(), common jobs). New Inventory tab (renderInventory(),
openItemSheet(), openRoomSheet(), moveCount(), checkRoom()). Dashboard "Needs attention" card (attentionHTML())
replaces the open-repairs notice. Buys are left out of the repair stats, Total Repair Costs, tenant repair badges and
Repairs This Month; the log footer shows "Repair cost" and "Bought" separately.
Data paths: loadDB() reads four new tables (missing = not set up yet); maintenance and the new tables use
persistOrdered(); Backup/Restore, the unsaved-changes review and logout cover them.
Existing code touched: the maintenance edit form keeps a vacant or deleted room selected; ids, dates and room
numbers are escaped in the maintenance table and the "No bill yet" notice.
SQL (not run): docs/sql/task-036-reminders-inventory.sql, mirrored in supabase-schema.sql.
Tests: reminders, todo, inventory and new-tables-safety specs; the Supabase stub accepts an error code.
Why: owner request; D-058 records the design.

## 2026-12-25 — TASK-036 rework (review of c3bb463)
index.html, saves: persistOrdered() no longer waits for other saves. sendOrdered()/settleOrdered() give each record its
own turn, an 8 s reply limit, the pending badge after 2 s, automatic retry, and protection from late replies.
flushOutbox() split into flushOrdered() and flushDirect(); postOp() holds the unchanged request code. Restore tries each
row once. writeOutbox() keeps the newest ordered change in memory when storage is full. Very old device data no longer
replaces a newer waiting repair edit.
Check again: checkSetup() tells missing, unreadable, blocked by unsaved changes and ready apart.
Reopening a done entry clears its resolved date (submitMaintenance()); resolvedOn() ignores the stale date of a linked
entry reopened by an older app version. The Edit form says which date a linked reminder counts from.
To-do Done focuses the strip, not the cost box. An old backup restored while a done entry waits keeps its date. Changing
a room number says what stays under the old number (tellLeftBehind()).
SQL: the verify query tests each privilege separately; anon_can_read is now anon_has_access (all four privileges).
Tests: new tests/ordered-saves.spec.js; the half-failed move test now refuses that place until released.

## 2026-12-24 — TASK-036 second rework (recheck of dbe41da)
index.html: the save engine for maintenance, reminders and inventory is simpler. sendRecord() keeps one unanswered request
per record; the newest change stays queued and pending until that request settles, then is sent. This replaces
sendOrdered(), the late-reply tracking and the re-sent copies. A request with no answer for 60 s is cancelled (new
optional signal in postOp(), used by these tables only). A lost connection reported by supabase-js counts as no answer,
not as a refusal. Every settled request schedules the retry of whatever still waits.
Blocked storage: loadOutbox() keeps the changes held in memory and writeOutbox() reads the queue back, so changes are
sent and called saved only when the server accepted them. The green "All changes saved" never shows while a save is on
its way.
Tests: ordered-saves.spec.js covers every pair of save/delete with every outcome, never answered, reload, sign-out, slow
replies, the retry gap, blocked storage and reopening an unlinked entry. The Supabase stub accepts abortSignal().
Docs: state table in ARCHITECTURE.md; limits in D-058.
