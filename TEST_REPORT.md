# TEST REPORT

> **Codex owns this file. Append-only.** Claude never edits it.
> One entry per task: what was run, what passed, what failed. A task with no test evidence
> is not reviewable.

## TASK-002 · 2026-07-24
suite: npm test (Playwright, full suite)
result: 32 passed, 0 failed (~2.8s)
command output: `32 passed (2.8s)`

This task is UI navigation only (no persistence, no arithmetic, no read path), so the fix is
verified by (a) full-suite regression — all 32 pre-existing tests still pass — and (b) a code
walkthrough of each acceptance criterion:

- AC-1 — `renderNotices()` renders the CTA as `onclick="goGenerateBill(null, '<p>')"` where `<p>`
  is the notice's already-computed period. `goGenerateBill` sets `bill-m = perParts(p).m` and
  `bill-y = perParts(p).y` before `showTab('billing', …)`, and `showTab` re-renders Billing off
  those selectors via `getPer('bill-m','bill-y')`.
- AC-2 — the room-table CTA stays `goGenerateBill('<roomId>')` (no period); the new default
  `getPer('dash-m','dash-y')` carries the dashboard month, and `scrollIntoView` targets
  `#bill-room-<roomId>`.
- AC-3 — activation is `showTab('billing', navBtn('billing'))`. `navBtn` finds the button whose
  onclick contains `showTab('billing'`; `showTab` clears `.active` from all `nav button` then adds
  it to that one. The old `nav button[2]` (Tenants) hardcode is gone. Nav order confirmed:
  Dashboard0 Rooms1 Tenants2 Billing3 … so [2] was indeed Tenants.
- AC-4 — "View Maintenance" is `showTab('maintenance', navBtn('maintenance'))`. Old
  `nav button:nth-child(7)` was Mortgage (Maintenance is the 8th button); confirmed against the
  `<nav>` markup.

attempted end-to-end nav assertions: I wrote a 3-case spec (notice→Billing on prev month;
room-row Generate→Billing on dash month + card present; View Maintenance→Maintenance tab) but
could not run it committed — tests/ is write-protected this run, and an ad-hoc runner config at
repo root could not be executed because the permission layer only allows the bare `npm test`
invocation (extra `--config`/`npx` args require approval unavailable in autonomous mode). Recorded
so the reviewer knows the gap.

untested: no automated assertion of the DOM click-through was committed (see above). The three ACs
are covered by code review + full-suite regression, not by a new dedicated Playwright case.
manual (interactive browser): not performed — this run has no interactive browser; the served-app
verification I attempted was blocked as described.

## TASK-007 · 2026-12-06
suite: npm test; npm test -- --workers=1; documentation and automation compatibility checks
result:
  - Initial npm test could not start: dependencies missing. npm ci --ignore-scripts installed the existing
    locked dependencies (0 vulnerabilities; no package/lockfile edits).
  - Next npm test could not start: configured python3 resolves to the Windows Store alias. Started the
    available python local static server on loopback; reused it without modifying Playwright config.
  - Parallel npm test: 31 passed, 1 failed (route.fetch ECONNREFUSED on local test server).
  - Follow-up npm test -- --workers=1: 32 passed, 0 failed (15.1s).
  - Independent fresh-context reviewer npm test: 32 passed, 0 failed (6.0s), reported separately in REVIEW.md.
  - PowerShell parser: all 14 repository scripts parsed, 0 errors (PowerShell 7).
  - Check-DocsConsistency.ps1: no drift; Verify-Decisions.ps1: all 6 pointers pass.
  - Generate-Codex-Notice.ps1 and Generate-Digest.ps1 with temp OutFile: ready-task parser recognized
    TASK-004 through TASK-007 at status codex; proposal digest parsed successfully (0 pending).
    Output stayed in the temp folder, with no outbound messages or tracked artifact changes.
  - Changed-script token comparison against main: after normalizing CRLF/LF and ignoring comments/string
    content, executable token structure identical for run-claude.ps1, Run-Codex-Build.ps1 and
    Run-Claude-Review.ps1. First comparison omitted CRLF normalization and was corrected; no code change needed.
  - git diff --check passed. App, schema, tests, test config and package files unchanged.
untested:
  - No live provider CLI, scheduled task, Telegram, deployment or production merge invoked.
  - Existing account inheritance is not a newly enforced account guard; household restrictions remain binding.
  - Windows PowerShell 5.1 script execution was policy-blocked in reviewer checks; PowerShell 7 parsing
    and native checks passed. No execution policy was changed.
  - No coverage percentage measured. No UI or live financial data changed. The global amendment is only a proposal.

## TASK-007 integration · 2026-12-06
Approved integration of reviewed commit 2fcea1134b4af1452fab9d8ba820bba73c274d67.
Before merge: local and origin/main both 777636d; clean tree; reviewed task commit unchanged; no conflicts.
Run-Merge.ps1 summary then Confirm applied existing gates. Initial CI-mode attempt failed because existing
local server reuse is disabled in CI; no main change. Normal npm test passed 32/0 (5.7s), but runner retry
stalled while waiting with redirected test output. Stopped that runner before main changed; retried with a
temporary npm.cmd wrapper capturing actual npm test output to a temporary log and preserving its exit code.
No repository script, tests or gates modified. Merge-gate npm test: 32 passed, 0 failed (6.6s).
Result: main and remote refs/heads/main both 9d4d96415b06f350b659b89cad67dd6632609db9; origin fetched and
0/0 divergence verified. Only the TASK-007 approved-to-done status differs from reviewed commit 2fcea11.
No dispatcher, scheduled/live agent automation, production data, or credential files accessed.

## TASK-008 · 2026-12-06
suite: npm test -- --workers=1; npm test -- --workers=1 tests/bill-sheet.spec.js
result:
  - Initial focused suite: 4 passed, 1 failed from comparing DOM textContent to innerText whitespace.
    Corrected the assertion to compare innerText consistently; no production behavior weakened.
  - Full suite after implementation: 37 passed, 0 failed (19.4s), including 32 original regression tests.
  - Final rectangular no-bill cell/sorting adjustment: focused suite 5 passed, 0 failed (6.6s).
  - Check-DocsConsistency.ps1: no drift. Verify-Decisions.ps1: all 6 pointers pass. git diff --check passes.
  - Tests use existing Supabase stub/foreign-user fixture and local loopback server. No live data accessed.
worked financial example:
  - Active bill: rent 5000 + electricity 850 + water 150 + wifi 300 = 6300, paid 6300, balance 0.
  - Moved-out bill for the selected month: rent 4500 + electricity 510 + water 150 = 5160, paid 0,
    balance 5160. It remains included with the Moved Out badge when vacancy is off or on.
  - Inactive room's saved bill: rent 1200, other charges 0, total/balance 1200.
  - Total billed 6300 + 5160 + 1200 = 12660; collected 6300; balance 0 + 5160 + 1200 = 6360.
    Adding vacant room 103 (two former tenancy records, historical rent 8000/7000) adds ONE zero-charge
    row and changes none of these totals. No rent estimate is billed. All optional columns may be hidden
    without changing the financial summary. Tests assert full db and write log unchanged by the controls.
  - Readings: saved 100.125 and 150.375 remain that precise; saved zero displays 0; missing reading displays
    an em dash; another month's current reading 175 displays only when that month is selected. No recompute.
print and UI:
  - Stubbed window.print captures the same selected table, vacancy rows and readings with WiFi excluded.
  - At a 390px viewport with print media, controls are hidden and table header/rows retain print layout.
  - Each optional-column toggle, including none selected, keeps body/header/footer column counts aligned.
untested: physical printers, physical iOS/Android devices and live cloud sessions. Report options reset on
page reload by design. Historical bills whose room records were deleted remain outside this scoped inventory
report (existing behavior); no record reconstruction or billing calculation change was attempted.
release: high risk by financial report selection; require fresh independent review and held human merge.

### TASK-008 independent review rework and UI check
Independent review passed financial/security checks and a single-worker full suite (37/0, 19.1s), but
returned the task for a bounded UI fix: checkbox labels were 19px and Columns summary 37px, below 44px.
Its initial parallel run had 2 browser.newContext startup closures (35/37); single-worker rerun passed.
Fixed only scoped .bs-options label/summary minimum height (2.75rem) and fieldset separation (.5rem).
Focused suite after fix: 5 passed, 0 failed (6.7s). Measures all new label/summary targets >=44x44 and
no page overflow at 360, 390, 768 and 1280px. Grid gaps remain .75rem (12px), control gap1rem (16px).

UI brief (tier 2, recorded during final QA after ui-design became available): preserve the existing
report, Print action and color/type/spacing system; secondary Columns disclosure and explicit vacancy
label; default familiar columns and no inferred charges. Native details/labels/checkboxes keep keyboard
semantics. Existing loading/network-error states unchanged (n/a to these local report controls); empty
report has an explicit vacancy action. No destructive action, new animation or new design system.
320px/200%-text, contrast/focus and physical-device checks must be distinguished from measured viewports.
Builder rendered and visually inspected all four new screenshots:
  - test-results/bill-sheet-print-uses-the--39f97-des-controls-even-on-mobile-chromium/bill-sheet-360.png
  - test-results/bill-sheet-print-uses-the--39f97-des-controls-even-on-mobile-chromium/bill-sheet-390.png
  - test-results/bill-sheet-print-uses-the--39f97-des-controls-even-on-mobile-chromium/bill-sheet-768.png
  - test-results/bill-sheet-print-uses-the--39f97-des-controls-even-on-mobile-chromium/bill-sheet-1280.png
Mobile cards/controls fit; tablet/desktop retain the existing contained horizontal table scroll when many
columns are enabled. No whole-page overflow. Screenshots are test outputs, not committed visual baselines.
H7 severity2: undersized new mobile targets -> fixed with existing spacing units. Fresh reviewer recheck
requested; real-device/printer feel remains pending human. No instruction or automation change added.

Final scoped keyboard QA found the app's existing input:focus suppresses outlines. Added focus-visible
outlines only for the new bill-sheet inputs/summary. Keyboard Tab/Space/Enter toggles the vacancy,
Columns disclosure and column checkbox; focus reached bs-col-rent with a solid visible outline.
Computed new-control text contrast passes AA (independent values: labels9.86:1, summary5.17:1,
legend4.63:1). Builder reflow check passed320px at normal text; whole-page overflow at200%root text
is being compared against baseline by the reviewer before attributing it to this change. New controls
fit the viewport. Latest focused rerun after focus styling:5 passed,0 failed (9.0s).
No broad accessibility certification claimed; final independent verdict records any existing limitations.

Final independent verdict: TASK-008 approved, held for human merge; see REVIEW.md's final TASK-008 entry.
All six acceptance criteria pass. New-control UI quick checks pass. Existing header/page overflow at
200%text was independently reproduced on main; new controls reflow at320px/200% and remain operable.
This existing whole-page issue and physical device/printer checks remain disclosed, not claimed passed.
No further feature code change follows the final independent review.

## TASK-009 draft · 2026-12-06
scope: widened Bill Sheet and optional room reference columns; Notes behavior pending user clarification.
result: npm test -- --workers=1:39 passed,0 failed (18.8s). Focused report suite7/7 and desktop-only1/1 passed.
Check-DocsConsistency.ps1 no drift; Verify-Decisions.ps1 all6 pointers pass; git diff --check passes.
New fixture checks: vacant103 configuredrent8000 and prior-tenancy April reading765.125 shown; futureJuly999
excluded from June. Inactive106 billedrent0 stays0 while reference configuredrent4000 is separate.
Toggling roomdetails enables vacancies; no bill/payment values, totals or write-log entries change.
Desktop table with all original columns, both selected readings and both reference columns fits1366 and1600
without container overflow; other tabs retain1200px cap. Existing320/390/768 card behavior remains.
Builder inspected screenshots in test-results/bill-sheet-desktop-bill-sh-7a6a6-iginal-column-with-readings-chromium/
(wide-1366.png,wide-1600.png) and report390px screenshot. New details checkbox reuses44px label/focus styling.
Independent read-only review of width/reference draft underway. Notes column is not yet implemented pending
saved-per-room/month vs blank handwriting choice. No push, merge, live data or financial calculation changes.

### TASK-009 notes implementation · 2026-12-06
User confirmed typed/saved per-room/month notes. No new table or live query: existing settings config,
per-row writer and outbox reused. Supabase changelog/docs checked for relevant API changes; no relevant
JS upsert change identified. Reference: https://supabase.com/docs/reference/javascript/upsert .
Initial notes-focused suite10 passed/1 failed: single-row settings test stub ignored eq filters, so
cross-account reads incorrectly returned the prior user's settings. Strengthened single-row filter
fidelity (no production read-path change; no test weakened). Full suite then43 passed,0 failed (20.9s).
Final modal keyboard/focus and rendered notes/print checks: focused11 passed,0 failed (11.2s).
Print-only toast exclusion added after screenshot inspection; affected checks rerun before handoff.
Data assertions: notes change only settings.billSheetNotes; all other settings fields, rooms, bills,
payments and financial totals unchanged. New vacant notes create no bills. Saving June103, then July103,
then clearing June preserves only July. Reload uses server stub data rather than current local settings;
synthetic landlord user-2 filtered settings return no user-1 notes. Arbitrary markup remains literal text, never HTML.
Offline and rejected settings writes remain editable and queued; hard errors retain existing sync warning.
Worked example unchanged:6300 active +5160 moved-out +1200 inactive =12660 billed;6300 collected;6360 balance.
Configured rent4000 beside billed rent0 stays a separate untotaled reference; historical April765.125
shown in June excludes future July999. No stored monetary value or calculation changed.
Builder inspected notes/details screenshots360/390/768/1366/1600, print and390px editor in test-results/
(bill-sheet-monthly-notes-s-92e67-clear-and-account-isolation-chromium and
bill-sheet-canceling-a-not-93ccb-changes-existing-room-notes-chromium). Scoped modal Tab/ShiftTab loops,
Escape closes and returns focus to the row action; textarea focused on open. Buttons >=44px, input16px,
visible token-colored outlines. Existing contained tablet scroll retained; desktop uses full width.
Known limitations: settings-row last-write-wins across concurrent/offline devices remains unchanged;
physical printers/devices not verified; very long notes may require more than one printed page.
No production data, credentials, global instructions, automation or schema modified.

Final TASK-009 builder verification: npm test -- --workers=1:44 passed,0 failed (24.4s), including twelve
Bill Sheet cases. Owner-bound editor guard blocks saves after account/session change; new explicit test
passes. Final print stylesheet hides note actions and transient toast. Check-DocsConsistency no drift,
Verify-Decisions8/8 and git diff --check pass. No code/record changes to bill arithmetic, persistUpsert,
flushOutbox, auth, schema or automated guards. Independent final review requested; held release.

### TASK-009 independent rework — note retry ordering
Independent review reproduced a missing scenario: OLD note queued offline, NEW edit saved after recovery,
then shared writer replayed OLD over NEW. Prior44/44 green did not cover this. Fixed only Notes caller:
before a newer note write, drain this account's queued settings; if still pending/in-flight, preserve the
new editor text unsaved with an explicit retry message. Generic persistence/outbox implementation untouched.
New regression covers OLD offline, attempt NEW while still failing (draft retained,queue staysOLD), then
online retry WITHOUT manual flush, server reload returnsNEW,queue empty. Final full suite:45 passed,
0 failed (22.8s). Existing monetary values, settings fields except notes, and owner scoping remain unchanged.
Earlier modal/print/width tests also pass. Fresh independent recheck requested; release remains held.

Final acknowledgement edge: an empty outbox is not proof of server acceptance when localStorage is full.
Added only true/false acknowledgement returns to persistUpsert: true after existing successful upsert,
false after existing catch/queue handling; existing callers ignore return. Notes now claims saved only
on true, otherwise keeps editor open with queued/rejected/unretained-draft status. If offline storage
fails, final toast also says Note not saved (overrides the generic writer's offline notice).
New QuotaExceededError regression keeps draft editable and never claims cloud/device retention.
Full suite46 passed,0 failed (22.9s); final failure-toast assertion/feedback adjustment verified with
4 affected tests,4 passed (3.8s). Docs no drift,8/8 decision pointers,diffcheck pass. No query, auth,
financial arithmetic, schema, outbox algorithm or existing writer error-handling behavior changed.
Task scope amended only for additive writer acknowledgement metadata. Fresh independent final recheck
requested; all prior concurrency/physical-printer limitations remain disclosed.

Final independent recheck approved TASK-009, held for human merge. Reviewer independently verified retry
ordering for network/rejection, storage-quota not-saved UI and recovered retry, boolean compatibility,
new-control contrast/mobile editor reflow and affected20/20 tests(15.1s); docs8/8,diffcheck pass.
No must-fix remains; see final TASK-009 entry in REVIEW.md. No production or global-instruction changes.


## TASK-010 · 2026-12-07
suite: npm test -- --workers=1
result:49 passed,0 failed (Playwright last-run status passed, no failedTests); no coverage metric collected.
Three new regressions exercise real header/menu-grip drag, move buttons, Alt+Arrow focus, sort after drag,
exact header/body/footer key order including mandatory Room/Tenant, custom width safety, Auto-fit/Reset,
hidden/month/tab retention, compact subset, print order and unchanged financial db/write log.
Early verification caught max-content overflow and a compressed tablet identity badge; both corrected.
An initial menu drag test targeted offscreen coordinates; explicit visible source/target scrolling fixed
its real-event geometry, and the subsequent complete49-case run passed.

Builder SELF_REVIEW: scoped vanilla JS, session-only stable-key state, reused existing render/sort/note
paths, no dependencies/debug code or adjacent refactor. Every new handler is defined/referenced.
Would I ship this code: yes, subject to the held independent review and human release gate.
Applicable QA: financial computeBill,rowPayload,persistUpsert,flushOutbox,loadDB,getBillSheetNote,
openBillSheetNote,saveBillSheetNote and printBillSheet function bodies byte-identical to main; no auth,
schema, stored shape, outbox or import/export change. Fixture example remains12660 billed,6300 paid,
6360 balance; monetary column identities and totals checked after reordering. No layout writes.
Check-DocsConsistency no drift; Verify-Decisions8/8; git diff --check passes. Features docs updated;
data/architecture docs unchanged because no persisted model/subsystem changed. QA placeholder app items
are inapplicable; no new read/write/destructive operation to gate. Branch task-010; scoped diff only.

Builder individually viewed responsive360/390/768/1366/1600 and print screenshots under test-results/
bill-sheet-width-controls--b732a-y-and-print-keeps-key-order-chromium (layout-*.png). Re-viewed final768,
1600 and print after identity-cell minimum fix. Compact desktop amounts and reference data readable;
tablet keeps contained horizontal scroll, mobile existing cards. Print hides controls, preserves order,
automatically fits paper widths. UI quick checks: pass for added controls (44px buttons,16px inputs,
visible focus, labels, keyboard alternatives/live feedback and existing tokens). No new loading/error
requests or destructive actions. Final independent visual/interaction review requested.
untested: physical iOS/Android touch/drag and printer output; long-note pagination remains a known limit.
All-column tablet reports can require contained scrolling. Order/width preferences reset on reload;
no cross-device persistence added. No production data, credentials, deployment or global edits.


### TASK-010 independent rework — 2026-12-07
Reviewer found two real gaps despite49 passing cases: mobile measurements reused on desktop clipped
amounts; new Columns panel overflowed at enlarged text. Both fixed within report layout. Skip desktop
measurement on mobile and re-render active report when crossing640px; open disclosure bounded to viewport,
fieldset minimum reset, mobile control rows reflow and labels wrap. Existing whole-page enlarged-text
header overflow is inherited and outside this panel fix; no blanket200%-zoom certification claimed.
New regression sets Tenant220/TotalDue64 at390px, widens to1366 without tab rerender, checks readable
rent/paid/total/footer and repeat shrink/widen plus unchanged writes. Other regression opens panel at360px,
root200%, checks no panel horizontal overflow, contained44px move buttons and captures enlarged screenshot.
One draft zoom test accidentally measured closed details; corrected to open disclosure before asserting.
Focused3/3 passed(4.2s), final npm test -- --workers=1:51 passed,0 failed(27.6s).
Builder viewed layout-zoom200.png and final responsive renders. No unrelated header redesign. Docs no drift,
Verify-Decisions8/8 and diffcheck pass. Self-review/applicable QA still pass; fresh independent recheck
requested. No financial, stored-data, note, auth or release changes; physical-device/printer checks pending.


Final independent recheck: approved/held, no must-fix. Reviewer independently reran full51/51(28.9s),
docs no drift8/8,diffcheck and viewed final responsive/enlarged/print renders.390→1366 width transition
Tenant220/Total84 had no overflowing body/footer cells;360px/root200% panel288 outer/286client/286scroll.
Keyboard, drag, print order and no-write checks repeated. REVIEW.md holds detailed evidence/limitations.

### TASK-011 — Optional due/security-deposit columns and independent room references — 2026-12-07
Branch task-011; fixture-stubbed browser data only. npm test -- --workers=1: final54 passed,0 failed
(35.6s); earlier complete54/54 runs33.8s and33.5s before keyboard/contrast/label-readiness additions.
Three new tests cover due dates/deposits, independent reference visibility, layout/print/responsive UI.
No observed test failures. Initial320 screenshot caught the inherited50ms mobile label decoration timer;
final screenshot assertions explicitly await Due date/Security deposit data-label before capture.

Worked examples: June2026 bills show Jul5,2026; December2026 shows Jan5,2027 using unchanged dueDateInfo.
Unbilled/vacant rows show no due date. Room101 deposit7000 plus advance9000 displays7000 only. Historical
Ben Santos room102 deposit0 displays0 while same-number replacement tenancy displays9900 on its own
unbilled row; neither is borrowed. Missing/null/empty/invalid deposits display a dash. Vacancy103 does
not display former tenancy deposit8000. Saved billed total12660, collected6300, balance6360 stay unchanged
through toggles/layout. Security deposit/date footer cells are dashes. All new tests assert db and write
log unchanged, including settings/notes. Exact tenancy reference is configured data, not a deposit snapshot.

Builder SELF_REVIEW passed: narrow render/definition change, stable keys, reused helper and native inputs,
no duplicate calculation, new handlers, unused state, dependencies, debug leftovers or adjacent refactors.
Would I ship this code: yes subject to required independent review and held human release.
Applicable QA passed: source comparisons to main confirm billDueDate,dueDateInfo,computeBill,loadDB,
persistUpsert,persistDelete,flushOutbox,rowPayload,doLogin,getBillSheetNote,saveBillSheetNote unchanged.
No new network/write operation, credentials, stored shape, arithmetic, auth/schema, CSS or external origin.
Existing tests cover account isolation, failed reads and write safety. New checkbox ids are generated
from the same stable definitions as selectors; mandatory Room/Tenant short-circuit missing input access.
Check-DocsConsistency: no drift. Verify-Decisions8/8. git diff --check passed. Only scoped files changed;
feature docs updated, data model/architecture/decisions unchanged because this slice adds no storage or
subsystem/policy change. QA placeholder checks are inapplicable. No build step. No production access.

UI verification: Playwright Chromium, final screenshots individually viewed in
 test-results/bill-sheet-new-optional-fi-0ae3e-ues-and-responsive-controls-chromium/
optional-320/360/390/768/1366/1600.png, optional-print.png and optional-zoom200.png.
UI quick checks: pass for changed controls. Eight scoped groups passed: labels/system fit, computed new
hint contrast>=4.5, native keyboard checkbox/focus/feedback,44px label target, widths/numeric containment,
responsive mobile labels/no page overflow320+, independent visibility, print alignment/control hiding.
Existing Print primary hierarchy maintained. New fields render zero/missing/unbilled/historical states;
no new loading/error requests or destructive actions. Existing failure-state suite passes. Enlarged text
panel reflows without its own overflow. No animation added; reduced-motion/dark-mode behavior unchanged,
not separately verified. All-column tablet/1366 reports may use contained horizontal scrolling;1600 fits
this fixture. Existing whole-page enlarged-text header overflow is outside scope, so no blanket200%
conformance claim. Print screenshot checks layout/order; physical pagination/output not verified.
Heuristic pass H1/H2/H3/H4/H5/H6/H7/H8/H9/H10: no new severity1-4 finding in this bounded flow; explicit
reference labeling/master hint and nonfinancial dash totals prevent misleading obligations.
Pending human: physical iOS Safari/Android Chrome touch/feel and real printer output. Existing long-note
pagination limitations remain. Preferences in this verified slice are page-session only. User has since
requested saved settings; parent will extend this same task after resolving storage preference.
Build handoff: initial read-only scope ready for fresh review, no commit/merge/deploy performed; later
saved-settings scope is not yet implemented or claimed verified by this entry.

### TASK-011 extension — saved settings verification — 2026-12-07
User explicitly added remembering setup; parent assumed this browser per account after offering the
storage choice and time to reply. Supersedes page-session-only statements in the initial build evidence.
Final npm test -- --workers=1:62 passed,0 failed(39.8s); prior extension full62/62(39.7s), focused new8/8
(6.8s). First draft extension full run61 passed1 failed(45.7s): the reload fixture encountered PWA-cached
production HTML bypassing test stubbing. New saved-display-preferences describe alone blocks service
workers so real reload uses the intercepted fixture HTML/CDN double. No production PWA/auth change was
made; these reload tests validate preference behavior with service workers blocked, not offline PWA cache
or deployed service-worker refresh. New eight cases plus original54 now pass together.

Verified persisted object contains only version,selected,order,widths,includeVacant,showDetails. Reload
restores selected due/deposit/readings/reference fields, order and width while month returns to current
month; saved monthly note/settings/financial objects and write log unchanged. Auto-fit persists empty
widths; Reset persists default order and retains field choices. Actual same-page doLogout/doLogin with
fixture users proves distinct account choices, default controls/layout for a new account and restored
first-account choices on return. No credential files or real accounts accessed. Missing storage defaults
covered by normal fixtures; malformed/null/version2 default safely. Duplicate/unknown/prototype-like
order keys removed; missing columns appended; invalid widths/types ignored; mandatory identities remain.
getItem/setItem denial stays usable, displays unavailable/not saved as appropriate; a subsequent confirmed
setItem is the only path showing saved. All saves local only; no financial/db/cloud/outbox modification.

Builder SELF_REVIEW/QA: narrow report-only helpers reuse stable key definitions and existing inputs/live
status; no dependency/CSS/new colors/auth/schema/cloud-writer change. Rechecked source bodies unchanged
against main for billDueDate,dueDateInfo,computeBill,loadDB,persistUpsert,persistDelete,flushOutbox,
rowPayload,doLogin,doLogout,getBillSheetNote,saveBillSheetNote. New getElementById anchors generated from
BILL_SHEET_COLUMNS or present static markup; change/save/restore helpers are defined and referenced.
DATA_MODEL documents account-keyed display storage; FEATURES reconciles earlier page-session text.
Check-DocsConsistency no drift, Verify-Decisions8/8,git diff --check pass. Task-011 only contract edits;
other task statuses unchanged. No secrets/debug code or unrelated file changes introduced.

Rendered UI: re-viewed eight new-field screenshots at320/360/390/768/1366/1600,print and panel200% after
saved-setting copy was added; final storage-failure390 and desktop1600 also viewed. Paths remain
 test-results/bill-sheet-new-optional-fi-0ae3e-ues-and-responsive-controls-chromium/optional-*.png
and test-results/bill-sheet-saved-display-p-1e287--setItem-failure-truthfully-chromium/
preferences-not-saved-390.png. Save/failure text wraps without clipping; Print hides preference controls
and retains fields. Failure screenshot now waits for existing50ms mobile label decoration. UI quick
checks pass for changed components; existing global200% header overflow not claimed fixed. Device-only
scope visibly stated. Clearing browser data removes settings; no cross-device sync. Physical devices,
printers, offline PWA reload/cache behavior and long-note pagination remain unverified/known limitations.
Independent fresh review and held human release remain required. No commit/merge/push/deploy performed.

### TASK-011 final scope — cross-device preference sync — 2026-12-07
Supersedes prior device-only assumptions and4b765ba approval. No release action. Full npm test --
--workers=1:61 passed0 failed(39.7s), first cloud run. Seven replacement cloud-preference cases cover two
fresh isolated browser contexts, server fixture reload, stale browser key ignored, independent optional
fields/order/widths and Auto-fit/Reset; delayed coalesced writes; layout→note and note→layout; preserving
latest electricity19 and Second note after waits; offline old snapshot/latest draft/reconnect; cloud
refresh while dirty; account switch during in-flight write; rejection/quota Retry; validated config.
The first context's acknowledged server fixture row seeds the second independent context, simulating
one account on another browser without shared localStorage. These are fixture tests, not a live cloud
or concurrent production project test. New describe keeps serviceWorkers:block as before for deterministic
fixture reload. No production authentication, credentials or queries performed.

After full run, rendered quota screenshot exposed generic writer's existing Saved offline toast despite
outbox storage failure. Added scoped preference toast override (same pattern as Notes; generic writer
unchanged). Affected npm test -- --workers=1 -g 'cloud preference failure status':2 passed0 failed(2.7s).
No further full rerun for this localized tested change. Existing61 full run and targeted final2 constitute
recorded verification; do not call final code a newly rerun full61. No other observed failures.

Every original report test now permits only preference settings writes; financial/db comparisons exclude
only settings.billSheetPreferences, retaining rates/notes assertions. New cloud test asserts all writes
are settings foruser-1 and financial records/rates/notes unchanged. Account-switch test delayed original
payload retainsuser-1, next-account UI/settings remain Second/electricity25, then own preference save
usesuser-2. No generic auth/writer change. Source bodies compared byte-identical to4b765ba for billDueDate,
dueDateInfo,computeBill,loadDB,persistUpsert,persistDelete,flushOutbox,rowPayload,doLogin,doLogout,
getBillSheetNote. Notes now joins scoped report settings lane; its existing account guard, queue drain,
acknowledgement/error messages remain. Both ordering tests prove Notes and latest preferences survive.

Security/QA: no new account queries or API, no schema/authorization change or secret. Per-row settings
writer suppliesuser_id. Report calls block if foreign-account upserts exist before they can trigger
shared flush. Generic existing automatic outbox processing remains unmodified; its broader cross-account
behavior is inherited and not certified by this task. Cached local preference key is neither read nor
written. Latest draft is never claimed durable if only in memory. Existing whole-settings-row LWW across
devices and rate editors remains: a concurrent settings snapshot can overwrite another device; no
field-level conflict resolution or real-time subscription. Normal cloud refresh remains existing flow.

Builder SELF_REVIEW: bounded report helpers/native patterns, no framework/dependencies/CSS/colors/debug
code, no financial calculation or production data change. Small shared report-write lane necessary to
avoid automatic layout writes racing Notes. Would ship code subject to fresh independent review and held
release. DATA_MODEL/FEATURES/STATUS updated; contract High/Solo status review. Docs consistency no drift,
Verify-Decisions8/8 and git diff --check pass. Existing hard-rule suites all passed in full61 run.

Rendered UI: viewed synced controls at360/1366, print and200% panel from full run under
 test-results/bill-sheet-new-optional-fi-0ae3e-ues-and-responsive-controls-chromium/optional-*.png;
viewed final reject/quota390 screenshots in test-results/bill-sheet-cloud-display-p-f6016-e-status-is-
truthful-reject-chromium/cloud-reject-390.png and bill-sheet-cloud-display-p-4c9ae-s-is-truthful-network-
quota-chromium/cloud-network-quota-390.png. Full-run transient screenshots were replaced by the focused
runner and regenerate with full suite. Retry/failed-status text wraps; button follows existing44px
controls/focus/labels; print hides controls. UI quick checks pass for changed status flow. Existing AA
contrast uses unchanged g700/g50; new hint contrast test remains passing. No new severity3-4 finding.
Saving/pending states exercised by held/offline tests; no separate screenshot claim. Physical iOS/Android,
printer output, PWA cache behavior and actual production cross-device sync remain unverified. Existing
global200%-header overflow/long-note pagination unchanged. No commit/push/merge/deploy performed.


### TASK-011 cloud independent rework — submitted Notes editor identity
Reviewer reproduced queued preference save, submit room101 note, cancel/open102/type unsubmitted text,
then release: deferred Notes read replacement editor and saved wrong room. Fixed saveBillSheetNote to
capture form/text/button/status synchronously, disable Save/set Saving immediately, then queue immutable
submission. saveBillSheetNoteNow checks original editor identity/open state before starting and after
awaits; canceled/replaced queued editors skip, in-flight original saves cannot close/change newer editor.
Original owner guard restored before queue; no generic writer/auth/billing change. Added regressions for
queued cancellation/replacement and already-in-flight completion/new editor; both preserve intended records
and unsent drafts. First focused draft2 pass1 fail exposed missing immediate invalid-owner close guard;
restored that existing behavior, final full npm test -- --workers=1:63 passed,0 failed(41.0s).
Docs no drift, decisions8/8,diffcheck pass. Scoped self-review/QA complete; independent recheck requested.


## TASK-012 — Local Phase 1 verification (2026-12-07)

Branch task-012, base main8dec264; fixture-only Supabase double. No real project/account/notes read,
no production writes, no credentials, no migration, push, deploy or commit. Existing seven-table reads
and sanctioned per-row writer/outbox remain the persistence boundary.

Commands and actual results:
- npx playwright test tests/phase1.spec.js --workers=1:20 passed,0 failed (11.1s).
- npx playwright test --workers=1:83 passed,0 failed (52.0s). This invokes the exact Playwright
  command configured by the unchanged npm test script; no build/dependency changes.
- After a final CSS-only form-border contrast improvement, npx playwright test tests/phase1.spec.js
  --grep 'rendered management' --workers=1 --output=test-results/phase1-final-visual:
  1 passed,0 failed (3.7s). Financial/application JS unchanged after the83-test pass.
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1:10/10 pointers valid.
  git diff --check: pass.

Meaningful coverage: synthetic current-account21 room records,18 historical bills,7 receipts totaling
28,250 remain unchanged by arrangement setup; eight orphan receipts across fixture accounts stay intact.
R15 is the only current Reymart; old R13 bill/payment identity retained, new R13 reserved. R03/R14/C03
available, R06/R13 reserved and ineligible. R04 reported2500 and R06 reported1000 remain context notes,
never generated payments. R08 deposit reminder2026-12-15, no asserted deposit payment. No login setup
writes. Invalid versions/types fall back safely; room.data opaque nested zero/false values roundtrip.
Prospective month required, duplicate current physical number rejected; future caretaker stay preserves
older unbilled regular terms. Baseline starts account-specific and opt-in; no named-account/month logic.
Unreconciled previous carry excluded, confirmed carry allowed. Included water0 stays away:false across
cloud load/recompute; WiFi0 and global zero water/WiFi survive load. Snapshots/dates/old bill labels
survive new configuration and resave. Legacy bills do not acquire new terms. Quick-entry and full billing
preview use computeBill. Missing-column server rejection stays red/not-saved with draft retained.
Foreign pending outbox blocks configuration, settings lane merges latest settings, replaced queued
editor/account switch cannot save into the next context. Legacy transfer/settlement cannot bypass new
eligibility or create a bill for vacant/reserved/history destinations. Existing read-error, ownership,
outbox, Notes/preferences and bill-sheet regressions pass in full suite.

Worked financial examples (new arrangements, December2026, readings100 to150):
- R01/R09:2 people x1,875 rent=3,750;50kWh x22=1,100;2x150 water=300;WiFi0;
  unverified November carry excluded0. Total3,750+1,100+300+0=5,150.
- R17: fixed rent10,000, electricity1,100, included water0,WiFi0. Total11,100;
  away explicitly false. Rental due2026-12-19, reading2026-12-25, electricity payment unconfirmed.
- R16: caretaker/free rent0,water0,WiFi0,electricity1,100. Total1,100.
- After explicit November baseline confirmation, R01 previous bill balance5,750 carries forward;
  next total5,150+5,750=10,900. Setup itself never changes that previous bill or any total.
- Day31 clamps to2027-02-28 / leap2028-02-29; December following-month deadline rolls to2027-01-31.
  UTC and America/Los_Angeles browser fixtures at2026-12-31T17:00Z both read property day2027-01-01.
- A partial combined payment changes only the whole-bill recorded balance; new reminders/print require
  review before marking rent/electricity paid and never assert component overdue from the combined sum.

Self-review / applicable QA: passed by diff/read trace and fixture checks. Vanilla single file, no new
infrastructure, per-row write boundary and owner checks retained; no destructive migration/restore.
New helpers have callers; billing previews reuse computeBill; historical labels retain saved snapshots;
global recompute excludes opted-in historical records. No new raw colors; controls reuse system tokens,
explicit labels, native keyboard affordances and visible focus. Unknown metadata/data retained unless
explicitly configuring this task's own versioned fields. Logs append-only; scoped files only; no secrets.
QA.md/SELF_REVIEW.md placeholder [app] rows and unrelated animation/dark-mode checks are inapplicable.
No independent approval is claimed by this self-check.

Rendered UI verification: Playwright Chromium; widths320/360/390/768/1366/1600, print and390 at200%
root text. Inspected management, current-tenant cards, billing R17, report schedule cells, print bill,
rejected-save state and enlarged modal top/bottom images. Final form shots are under
 test-results/phase1-final-visual/phase1-rendered-management-7c4de--print-fit-supported-widths-chromium/
 (management-WIDTH.png, management-200.png, management-bottom-200.png).
Full-suite shots under
 test-results/phase1-rendered-management-7c4de--print-fit-supported-widths-chromium/
 include tenants-WIDTH.png, billing-WIDTH.png, schedules-mobile.png, schedules-desktop.png,
 bill-print.png; rejected-save.png is under
 test-results/phase1-missing-metadata-co-9d82a--never-writes-fake-fallback-chromium/.
All artifacts ignored by Git. Mobile schedule screenshot retains the inherited scroll position and
shows neighboring rows; DOM assertion plus desktop/print inspection verifies the actual R17 dates.
Fixed H4/severity2 narrow card-action overflow, H4/severity2 truncated mobile select choices and
H4/severity2 enlarged modal-title overflow. Current forms reflow and all new inputs use16px+ type;
new buttons and checkbox-label regions have44px minimum targets. Numeric contrast computation against
white: foreground17.74, labels10.31, g500/borders4.83, primary5.17. Form borders use g500 instead of
inherited low-contrast g300. Existing whole-page enlarged header overflow is outside this form check.
Human-only / not verified: physical iOS Safari/Android Chrome, printer pagination/feel, full screen-reader
and keyboard-modal accessibility audit, production cloud sync/schema. Existing legacy small controls
outside the new management form were not redesigned.

Intermediate failures and correction: first focused draft11 pass/1 fail because browser reload used
the fixture's service-worker/initial seed instead of current cloud state; use loadDB cloud reload and
block service workers for this suite. Visual drafts caught/fixed the overflows above. An intermediate
full run80 pass/1 failed after reminder copy changed to caution 'before marking electricity paid';
assertion was narrowed to reject actual paid/overdue claims. Final83 and subsequent rendered1 pass.
Release remains held for fresh independent review, actual deployed-schema compatibility confirmation,
separately authorized additive migration and human release. No live baseline counts are verified here.


### TASK-012 independent rework — property water and effective stay display
Prior property worked example5150/confirmed-carry10900 above was incorrect for the confirmed included-water
rule; this entry supersedes that example. Property fixtures now set residential water0. R01/R09 two-person
rent3750 +50kWh*22 electricity1100 +water0 +WiFi0 =4850; explicitly confirmed prior5750 gives10600.
Historical November bills/payments remain byte-identical. Separate charged-water override regression retains
configurable150/person coverage (total5150), without representing the actual property arrangement.
Reviewer reproduced future Jan caretaker showing Dec Free rent/Caretaker. Added currentStay based on effective
Manila current terms, used by occupancyLabel/isCaretaker and tenant rent label; no future stay leaks early.
Pinned-clock regression now asserts Dec regular/10000 and Jan caretaker/free in rendered tenant card and
helper, alongside unchanged Dec/Jan bill arithmetic. Focused3/3 passed2.6s; final exact npm test -- --workers=1:
84 passed0 failed58.0s. Docs no drift/10decision pointers/diffcheck pass. Parent viewed final tenants390 and
schedule desktop screenshots. No other implementation changes; fresh independent recheck requested.

### TASK-013 — Readiness-only evidence (2026-12-07)
Branch task-013, parent9866484. Commands and actual results:
- npm test -- --workers=1 tests/older-client-compatibility.spec.js:3 passed0 failed2.1s.
- npm test -- --workers=1:87 passed0 failed58.3s (earlier86/86 before added hold regression).
- tools/Check-DocsConsistency.ps1: no drift; tools/Verify-Decisions.ps1:10/10 hold.
- git diff --check: pass; git diff -- index.html supabase-schema.sql: empty.
Two cases execute immutable old8dec264 HTML through established offline CDN stub: null/populated
new metadata, exactly8 nonempty opaque data rows including another owner; owner-filtered/no-write
read, ordinary same-owner phone edit submits exact unknown/data fields, reload retains metadata,
all other seven-table fixture rows/financial values unchanged and outbox empty. Stub performs row
replacement; this is payload/browser proof, not actual PostgREST omitted-field/RLS/database proof.
Third case demonstrates readiness limitation: null rental day rejected; accepted terms[] returns
legacy billing, fixture rents5000/4500 and February2027 due day5; no writes. This passing regression
records a configuration/deployment blocker; it does not establish a safe financial hold or new dates.
Self-review and applicable QA traced in CHANGELOG.md. No app/UI changes or new physical QA claim.
SQL artifacts manually reviewed only: NOT executed/parsed by PostgreSQL; actual columns/policies,
production fingerprints/aggregate counts, backup/PITR/restore, real API/concurrency/old offline queues
remain unverified. No coverage percentage claimed. Supplied private note export and preview remain
outside this public packet under parent task; exact owner UUID/effective period/date ambiguity unresolved.
No migration/deployment/configuration/financial write performed or authorized by this evidence.


TASK-013 parent private preview: generated outside repository/vault from the explicitly supplied room-note
export. Exact source fingerprint, original room IDs and opaque metadata retained privately; no production
writes or fabricated financial transactions. Latest owner occupancy overrides older notes, reviewed due-day
candidates retained for review only; ambiguous/transfer/deposit dates are not converted into rental dates.
Exact owner UUID and effective period are absent, remain required before any future configuration. A safe
unconfirmed-rental-date hold is not represented by approved app terms: null invalid, empty terms legacy
fallback. New fixture exposes this limitation; no readiness-only app fix authorized. Fresh reviewer must
inspect private export/preview without copying private values into public evidence. TASK012 status-token
mismatch also awaits reviewer-only bookkeeping correction on readiness branch, original9866484 unchanged.

### TASK-014 — Unconfigured rental-date hold (2026-12-07)
- npx playwright test tests/rental-hold.spec.js --workers=1: 7 passed.
- npx playwright test --workers=1: 94 passed 0 failed (1.5m). Static server started manually
  (py -m http.server 4173) because the config's python3 is a Windows Store alias on this PC.
- tools/Check-DocsConsistency.ps1: no drift; tools/Verify-Decisions.ps1: 10/10 hold.
Worked examples (December 2026, prev 100, curr 150 = 50 kWh, rate 22, 2 persons, water 0, WiFi 0):
- Rent-bearing fixed 3750, rentalDay null: computeBill null; no bill; displays "Not configured". Before
  the fix: legacy rent 3750/4500 and due the 5th were silently used.
- Managed, terms []: null (held) for Dec 2026 and Mar 2027. Before: legacy rent 5000, due 5th.
- Caretaker free rent, rentalDay null: rent 0 + electricity 50x22=1100 + water 0 + WiFi 0 + prev 0 =
  totalDue 1100; rentalDue null; reading 2026-12-25; electricity deadline null.
- Regular stay, free rent, rentalDay null: same 1100.
- Reserved/vacant (R06/R03/R13/R14): null, not held, not shown in billing grid.
- Historical Nov 2026 bill on an empty-terms room: computeBill returns the saved bill (totalDue 5750);
  re-save leaves the stored row identical.
- Legacy unmanaged room-1 Jul 2026: rent 5000 + 850 + 300 + 300 = 6450; due Aug 5, 2026 (unchanged).
- Form: blank rental day saves terms rentalDay null from 2027-01; Dec 2026 still bills 3750 due
  2026-12-05 under prior terms; Jan 2027 held. Day 40 still rejected.
Non-production DB/API (docs/sql/nonprod/README.md): migration COMMIT; pre/post verification identical
except new empty columns; rerun aborts; API pre 5/5, post 14/14; restore identical; two drift guards
abort with zero columns. Not verified: hosted backup/PITR, real GoTrue/browser clients, stale queues.

### TASK-014 review rework (2026-12-07)
- npx playwright test --workers=1: 97 passed 0 failed (1.1m); rental-hold.spec.js 10/10.
- Check-DocsConsistency: no drift; Verify-Decisions: 12/12; git diff --check: pass.
- Non-production API post rerun on the same migrated stack: 15/15 (adds rent-held bill round-trip).
Worked examples superseding the first R08 example (December 2026, 100 -> 150 = 50 kWh, rate 22, 2 persons):
- R08 fixed 3750, rentalDay null, water 150/person, WiFi 300: electricity 1100 + water 300 + WiFi 300 +
  prev 0 = totalDue 1700; rent held (stored 0, excluded, shown "Not configured (held)"); rentalDue null;
  reading 2026-12-25. Saved, reloaded, recomputed: still 1700. Print shows held text, no 5th date.
- R05 / R10 empty terms: no December bill (held card, skipped by Generate All and Quick Entry).
- R07 only term from 2027-01 with null day: Dec 2026 legacy rent 3750 (pre-term, unchanged);
  Jan 2027 rent held, electricity 1100, total 1100.
- Dashboard pinned 2026-12-26: December notice lists R07 and R08, not R05/R10; Bills Generated 0/13.

### TASK-014 re-review rework (2026-12-07)
- npx playwright test --workers=1: 97 passed 0 failed (1.0m).
- Mutation check: removing billingHeld() from renderNotices makes "rendered dashboard" fail; restored.
- R08 December held bill (total 1700) in Bill Sheet: rent "Not configured", reference "Not configured
  (held)", due "Rental due: Not configured", note "Rent totals exclude held rent". Print: no "no rent due".

### TASK-015 — Stale-client guard, Room 8, December 2026 (2026-12-07)
- npx playwright test --workers=1: 100 passed 0 failed (58.9s); new spec 3/3.
- Non-production guard matrix (real PostgREST + PostgreSQL 17.12, supabase-js 2.108.2): 20/20 after one
  fix (settings upsert preserving the baseline was rejected by the INSERT branch); rerun from reset.
- Room 8 worked example (synthetic rent; rules from owner): readings 1200 -> 1290 = 90 kWh x 22 = 1980;
  water 0 (included); Wi-Fi 0 (unavailable); rent held (stored 0, shown "Not configured (held)");
  prev balance 0 (November unreconciled, carryBlocked); total 1980; reading date 2026-12-25; no rental
  date; legacy room rent never shown or used; print has no 5th date.
- Private run with Room 8's actual reference values from the owner's private preview (rent reference,
  rate 22, reading day 25): same assertions passed 1/1; temporary spec deleted, values not committed.
- December 2026: baseline confirmedFrom 2026-12 / unreconciled 2026-11; November bills identical after
  save + recomputeBillsFrom; December prev balance 0; a 2026-11 arrangement start is refused.

### TASK-016 — Failed-save recovery (2026-12-09)
- New tests/failed-save-recovery.spec.js: 8/8. Covers an outdated queued room edit refused once and
  never retried (legacy header kept; unmanaged legacy expense and current-version edit saved; refresh
  not frozen); review/copy/confirm-dismiss/discard of one room op (no server delete, user_id + id
  re-read, local copy equals server); three queued ops where discarding one keeps the others and
  re-applies a pending edit to the same room, which then saves while the outdated bill op is still not
  retried; financial records (refused bill re-price, payment on an arrangement bill, bill delete:
  labelled "Bill · Room R08 · November 2026 · total ₱9,999.00", "Payment · ₱4,000.00 on 2026-12-26 ·
  Room R08 · November 2026", "Delete: Bill · … ₱5,750.00"; after discards the saved bill is unchanged
  and the never-saved payment is absent); offline recovery (pending → ✓ All changes saved; discard
  while the re-read fails keeps the local record); a non-version rejection still retries and can be
  discarded; legacy apt_local_db upload sent entirely with the legacy header, managed room/bill/payment
  and baseline-dropping settings refused and held (gen absent, outdated), unmanaged expense saved;
  unmanaged pre-Phase 1 backup uploads in full.
- Mutation checks (each restored): not skipping outdated ops fails 3 tests; uploading the backup as the
  current generation fails the legacy-backup test; not re-applying pending edits fails the
  multi-op test; treating a failed re-read as empty fails the offline test; refresh blocked by any
  queued op fails the first test.
- Full suite: npx playwright test --workers=1: 108 passed 0 failed (1.3m).
- Parallel runs show intermittent ECONNREFUSED from the local Python static server (no assertion
  failures); the task-015 baseline shows the same under identical load (4 of 300 at repeat-each 3).
- Check-DocsConsistency: no drift; Verify-Decisions: 16/16.
- No arithmetic changed: Room 8 (₱1,980) and all billing-math tests unchanged and passing.

### TASK-016 review rework (2026-12-09)
- tests/failed-save-recovery.spec.js: 10/10. New: user-1's panel lists only its own settings op, says
  "2 queued changes belong to another account", never shows "Secret Tenant"/"OTHER ACCOUNT"; direct
  copy/discard calls on a user-2 op do nothing; discarding user-1's settings op leaves db.settings at
  user-1's server config (electricity 17), not user-2's (999). Delete ops carry owner; an open details
  section stays open across a flush. Legacy upload toast reports 4 (this upload), badge 5 (with an
  earlier refused op).
- Mutation checks (each restored): re-applying foreign ops, listing foreign ops and counting all refusals
  each fail exactly the intended test.
- Full suite: npx playwright test --workers=1: 110 passed 0 failed (1.4m).

### TASK-017 — Account isolation (2026-12-09)
- New tests/account-isolation.spec.js 6/6: another account's queued upsert is never sent under user-1,
  badge "✓ Your changes are saved · 1 change held for another account" and panel "Your changes are
  saved" agree, refresh not blocked; the same op syncs when user-2 signs in; ownerless deletes: user-1's
  exp-1 applied, user-2's room-x held with "no matching record in this account" and untouched; owned
  user-2 delete not replayed; legacy backup: prompt shows "1 room (101)" and "Signed in as
  landlord@test.dev", Upload disabled until confirmed, nothing written before confirmation, "Not my
  data" keeps it, asked again after reload, confirmed upload all user-1 with legacy header; a prompt
  opened for user-1 cannot upload after the session changes to user-2.
- Updated: failed-save-recovery legacy tests confirm the prompt; its cross-account test asserts the
  foreign op is never sent; phase1 "pending outbox" test uses this account's pending op and also
  asserts another account's held op no longer blocks the arrangement save.
- Mutation checks (each restored): syncing foreign ops (3 fail), dropping zero-row ownerless deletes
  (1), badge counting all ops (2), auto-upload of the backup (4), no session-owner check on upload (1).
- Full suite npx playwright test --workers=1: 116 passed 0 failed (1.3m). Docs checks: no drift.

## TASK-018 · 2026-12-10
suite: Playwright full suite, serial (`npx playwright test --workers=1`)
result: 120 passed, 0 failed (116 before + 4 new in tests/due-date-correction.spec.js)
new tests:
  - corrected date shown on card, print, reminder; survives reload; only `settings` written; bills
    (all financial fields, snapshots, ids), payments and rooms deep-equal before/after; re-computing the
    existing bill returns the identical object; uncorrected bills keep Dec 5.
  - Not confirmed: label "Not confirmed", 0 days late, absent from overdue list, reminder without
    "was due"; overdue days for a corrected bill computed from the corrected date.
  - no button and no modal without a baseline; invalid stored values and arrangement bills ignored.
  - empty input refused with no write; saving starting balances keeps corrections.
mutation: making Not confirmed fall back to the legacy date fails the Not confirmed test (1 failed,
3 passed); restored.
worked example (amounts unchanged): fixture bill historic-1 rent 3750 + electricity 1700 + water 300
= total 5750, balance 5750 before and after correcting its due date to 2026-11-05.

## TASK-019 · 2026-12-10
suite: Playwright full suite, serial (`npx playwright test --workers=1`)
result: 124 passed, 0 failed (120 before + 4 new in tests/cash-handover.spec.js)
worked example (test 1): caretaker cash 4000 (rent) + 1500 (electricity) = 5500; GCash 3000 paid to
owner directly (outside expected); expenses 2000 salary + 500 repairs = 2500; handed over earlier 1000.
Expected 5500 − 2500 − 1000 = 2000. Received cash 1500 + transfer 300 = 1800. Difference: Short 200.
new tests:
  - worked example via the UI; single settings write for this account; payments, bills, expenses and
    rooms deep-equal before/after; imported report kept and excluded from monthly totals; reload keeps it.
  - duplicate allocation: second handover only offers unallocated items; a handover saved by another
    device (independent server copy) makes the save refuse with no write; reopening reflects it.
  - correction: new version supersedes, original kept byte-for-byte, released expense becomes available.
  - invalid amount refused with no write; 390px modal has no horizontal overflow; later payment edit
    flagged while the stored snapshot stays 4000.
mutation: disabling the allocation check fails 2 of 4 tests; restored.
visual: 390px screenshots of the form, summary and history reviewed; page horizontal overflow 0.

## TASK-019 rework round 1 · 2026-12-10
suite: Playwright full suite, serial — 127 passed, 0 failed (124 + 3 new)
new tests (each fails on the pre-fix commit 97d7dbd: 3 failed):
  - settings read fails → status "could not check…", no settings write, empty outbox; retry online saves.
  - period widened to include 2026-11-01 then narrowed → that payment no longer listed; expected 3000
    (caretaker 5500 − expenses 2500), received 3000 → Balanced; correction leaves an excluded in-period
    payment unticked and keeps original items listed when the period narrows.
  - stored entry with createdAt 1e20, its valid correction, and an unknown version-2 entry: tab renders,
    one row shown, all three carried through byte-identical on the next save; non-numeric imported total
    shows "see original record", no NaN.

## TASK-019 deployment conditions · 2026-12-10
suite: Playwright full suite, serial — 133 passed, 0 failed (127 − 7 replaced + 13 in tests/cash-handover.spec.js)
database: docs/sql/task-019-cash-handovers.sql applied to a disposable PostgreSQL 17 + PostgREST stack
(real Supabase-style roles, RLS and JWTs) — 17/17 checks passed: owner insert; two concurrent inserts of
the same payment, exactly one accepted; allocated payment and expense refused; a correction may reuse its
own items; second and racing corrections refused (exactly one accepted); items released by a correction
become allocatable; UPDATE, DELETE and upsert denied with rows unchanged; another account sees none,
cannot insert as the owner, cannot correct the owner's handover, and its own same-id payment is
independent; anonymous access denied.
worked example (unchanged): caretaker 4000 + 1500 = 5500; expenses 2000 salary + 500 = 2500; earlier
1000; expected 2000; received 1500 + 300 = 1800 → Short 200; GCash 3000 to owner outside expected.
new tests:
  - worked example: exactly one write (insert into cash_handovers, user_id stamped); bills, payments,
    expenses, rooms and settings deep-equal before/after; every select filtered by user_id; another
    account's handover with the same payment id neither shown nor blocking.
  - stale device: an old tab's whole-settings save and another phone's settings change leave both
    handovers stored; handover saves write no settings.
  - two devices: other phone allocates p-gcash first → save refused "Already in another handover",
    history refreshed; racing correction refused "already corrected", original kept byte-for-byte.
  - correction appends, original kept, released expense allocatable again.
  - snapshots: payment 4000→3999, expense 2000→2500 and a payment deleted → history cells and stored
    amounts unchanged (4000, 1500, 3000 / 2000, 500), monthly received 1800, change flagged.
  - failed read → error with Retry (never "No handovers"), modal blocked; offline save → "Not saved",
    no row, empty outbox.
  - period narrowing, correction defaults, malformed rows ignored and never rewritten.
  - phone widths 320, 360, 375, 390, 412, 430: page and history overflow 0, rows are cards, labels set.
mutation (each caught, then restored): no decorateTables → 6 fail; stub without allocation check → 1
fails; totals from live payments instead of snapshots → 1 fails; settings write on handover save → 3 fail.

## TASK-019 rework after review · 2026-12-10
suite: Playwright full suite, serial — 136 passed, 0 failed (133 + 3 new)
database: docs/sql/nonprod/task-019-handover-test.js — 19/19 passed (adds real anon-token read/insert
denial and a forced overlap: second save waited 2,129 ms for the first device's lock, then refused).
new and extended tests (tests/cash-handover.spec.js, 16 total):
  - two devices: after "Already in another handover" the claimed payment disappears from the form, Save
    is disabled and a forced tap stores nothing; editing the form re-enables it; "already corrected"
    keeps Save off.
  - lost reply: stored row + network error → re-read confirms, one row; lost reply + failed re-read →
    "check your connection", retry re-checks and confirms the same id, still one row per handover.
  - cancel: a correction with no items and 0 received needs a reason, then saves; items released.
  - overlapping reads: an older empty reply arriving last does not replace the newer history.
mutation (each caught, then restored): new id per tap → 1 fails; Save re-enabled at once after a
refusal → 1 fails; cancel not allowed → 1 fails; no read-sequence guard → 1 fails.

## TASK-019 rework after re-review · 2026-12-10
suite: Playwright full suite, serial — 139 passed, 0 failed (136 + 3 new)
new tests (the reviewer's three reproductions, now asserted):
  - offline save (save and re-read fail), another device saves the same two payments with 5,500 cash →
    retry tap stops with "another device saved some of these items", list shows only open items, Save
    off; server holds only the other device's handover.
  - refusal whose re-read fails → "Could not load the latest handovers"; next tap re-checks and stops the
    same way; no second handover stored.
  - lost reply + failed re-read, cash edited 5,500 → 5,000 → "already saved before your last change",
    form stays open, Save off; server holds one handover with 5,500.
  - cancel: history shows "Cancelled"; monthly table has no row for it.
mutation (each caught, then restored): no list-change stop → 2 fail; always confirm a stored id → 1
fails; cancelled counted in months → 1 fails.

## TASK-019 rework after second re-review · 2026-12-10
suite: Playwright full suite, serial — 140 passed (1.4m), 0 failed
real database: a handover entry round-tripped through PostgreSQL 17 jsonb comes back with payment keys
by,id,kind,amount; `sameHandover()` (extracted from index.html) returns true for it and false after a
cash edit. The stub now reorders keys the same way, so the lost-reply tests exercise this.
new test: period changed while history cannot be read → no list drawn ("Could not load…"); next tap
re-checks, stops with "the list was refreshed", shows only open items; nothing stored.
mutation (each caught, then restored): no key sort → 1 fails; list drawn while not loaded → 1 fails.

## TASK-019 rework after third re-review · 2026-12-10
suite: Playwright full suite, serial — 141 passed (1.6m), 0 failed
new test (reviewer's reproduction): offline save fails, another device saves every open item with the
same cash, period changed while unreadable (no list, summary "Totals appear when…"), back online, tap
Save → stops with "the list was refreshed", empty list, Save off; server holds only the other device's
handover. mutation: dropping the hidden-list stop → the test fails ("Saving…"); restored.

## TASK-020 · 2026-12-10
suite: npx playwright test (full suite, local static server)
result: 152 passed, 1 failed on the full run; the failure (phase1.spec.js billing preview, a timing
  assertion under load) passes 3/3 alone on this branch and on the base commit. Earlier full runs hit
  connection refusals from Python's static server on Windows; switched to a Node static server.
new: tests/handover-reconciliation.spec.js — 12 passed; tests/cash-handover.spec.js — 21 passed.

Worked example (synthetic, in the spec header and asserted):
- recorded caretaker payments rent 4,000 + 3,000 and electricity 500 = 7,500
- collection without a payment record, electricity, not yet allocated: 800 → collected by caretaker 8,300
- other deductions 200 + 50 = 250; handed over earlier 1,000
- expected 8,300 − 250 − 1,000 = 7,050; received cash 7,072 → Over 22
- Dashboard December: Cash received by you 7,072; previous transfers 1,000 shown, not added; November
  Tenant Collections 7,670 (payments on November bills) unchanged by the handover.
- Allocation by correction: 550 (room 101, October cycle) + 250 (room 102, November cycle, warned:
  a bill exists) = 800; expected and difference unchanged; one insert; bills, readings, payments,
  expenses, rooms and settings byte-identical.

Production figures (owner account, asserted in the private import step, not repeated here): rent
payments, electricity payments, not yet allocated electricity, deductions, previous transfers and
cash received reproduce the owner's reported difference exactly.
docs: Check-DocsConsistency no drift; Verify-Decisions 27/27.
rendered: Dashboard card, Details and extra lines checked at 320/390 and 1280px (screenshots kept
  outside the repo); no sideways scrolling at 320–430px (asserted).

## Bill sheet compact density · 2026-12-10
suite: npx playwright test (full suite, local static server) — 156 passed, 0 failed.
new: tests/bill-sheet-density.spec.js — 3 passed; tests/bill-sheet.spec.js — 31 passed unchanged.
21 rooms (synthetic) at 1366×768: every single-line row 28–32px (measured 31px; one long tenant name
  wraps to two lines), body text 13px, alternating row shading, TOTAL pinned at the window bottom while
  rows run below it and header pinned at the top after scrolling; totals and headers identical in
  Comfortable view, which restores taller rows; choice survives as `apt_bs_density` on this device.
At 800×600 with room details the sheet becomes its own scroll box with the header pinned inside it,
  no page sideways scrolling.
Notes at 1600px: long note clipped to one line with full-text tooltip; click expands, survives a
  re-render, Enter collapses; icon buttons named Add note / Edit note, ≤26px tall, open the editor.
Phone 390px: cell positions and sizes of the first four cards identical to main (measured before/after);
  worded Edit note button 44px+, full note text, no Compact toggle, no sideways scrolling. Comfortable
  desktop cell geometry identical to main at 1366px.
UI quick checks: pass (existing tokens only, text ≥13px, focus outlines on note text and toggle, labels
  unchanged, 44px targets kept on phones and coarse pointers).
rendered: screenshots in test-results/bill-sheet-density-* (not committed).
review should-fixes applied: note text is a button only in compact desktop (none on cards or Comfortable,
  asserted); re-render on crossing 641px; leftover debug code removed from the notes test, which now
  asserts an expanded note survives a re-render; fitBillSheetScroll() comment; touch-desktop row height
  documented. Full suite 156 passed, 0 failed. One parallel-load flake in bill-sheet.spec.js "column
  combinations" on a two-file run passed 3/3 alone and in the full run.

## 2026-12-15 — TASK-021 projection foundation (partial)
Command: npx playwright test tests/cash-ledger.spec.js --workers=1 —8 passed,0 failed.
Initial attempt could not load @playwright/test; npm ci --ignore-scripts restored existing lockfile
packages (no dependency/lock changes). Python313 loopback server4173 used because Windows python3
config is not assumed. Docker info failed: dockerDesktopLinuxEngine pipe not found. No PostgreSQL
schema/security/concurrency tests run. No SQL created or executed. No rendered Cash UI exists, so all
requested viewport/zoom/new-status QA remains NOT VERIFIED; no screenshots claimed.
Synthetic worked examples: zero opening +100.01 January receipt on December bill =100.01; personal
repair75, reimbursement25, Mom50 against opening200 leaves125, owed50; opening50 at Jan15 plus later
receipt20 leaves70, earlier receipt10 excluded from closing interval, future999 excluded, deposit
application100 contributes zero new cash. Unknown opening/date/payer and mismatched/missing links
return null remaining. Reported extras are visible only in projection output, never canonical cash.
Parent-reported private discrepancies were not verified or copied. Fixture amounts are synthetic.
Feature acceptance remains incomplete; do not set review until contract checks pass.
Full foundation regression: npm test -- --workers=1 —164 passed,0 failed (1.8m), including8 new
projection tests. git diff --check passed. These checks validate the foundation/regression only,
not the outstanding feature acceptance, database security or UI. Local continuation commit only.

## 2026-12-15 — TASK-021 connected implementation, builder evidence
Full regression command: npm test -- --workers=1. Final run completed with passed last-run status,
no failed test IDs; suite contains174 tests (156 baseline +18 ledger). Previous full run explicitly
reported173 passed before adding the lost-response regression. Focused final command:
npx playwright test tests/cash-ledger.spec.js --workers=1 —18 passed,0 failed (9.9s), including final
cancel-title and320px adjustments. PostgreSQL command: python tests/sql/cash-ledger-security.py
—23 passed. Creates/drops an isolated synthetic database in existing local am-phase1-pg container;
no production connection. Validated owner RLS, forged owner/source refusal, anonymous denial,
insert-only grants, correction uniqueness, invalid dates/kinds/version, cancellation, serialized
concurrent reimbursements (two80 requests against100: exactly one succeeds), correction60+partial40
and source expense fingerprint unchanged. Not a real Supabase/PostgREST API test.
Worked fixtures: January payment100.01 on June bill appears January Cash with June reference;
zero opening minus remittance30 gives70.01; corrected remittance40 gives60.01 with both versions.
Personal repair75 and reimbursement25 leave50 owed and75.01 cash from100.01 collection; original
expense unchanged. Deposit Applied contributes zero new cash. Reported electricity7548 and salary2000
stay separate until verified; snapshot100 vs canonical104 flags4 mismatch; reported cash5870 against
snapshot totals produces222 discrepancy, remaining unknown. These are synthetic acceptance scenarios,
not verified live financial figures. Internal handovers never increase combined funds.
Failure checks: schema/read rejection shows error, unknown insert response retries same ID without
another remittance, stale account/editor saves cannot affect a replacement account form. Billing,
source rows, settings and existing outbox are unchanged by cash actions. Opening coverage starts at
start-of-date; earlier monthly movements remain visible but are excluded from closing interval.
UI tier2 self-check: rendered and inspected320/360/390/768/1366/1600, plus200% form top and reachable
Save/Cancel. Screenshots: test-results/cash-ledger-Cash-controls--598e2-ed-widths-and-enlarged-text-chromium/
cash-<width>.png and cash-form[-bottom]-200.png (untracked artifacts). Existing tokens,44px targets,
visible labels/focus, no new motion or horizontal overflow in Cash. Initial mobile description squeeze,
year-toggle visibility and enlarged date clipping corrected and rechecked. UI quick checks: pass.
Initial root edit inserted an invalid literal newline in JS string: focused tests failed8; corrected
escaping before proceeding. Docker initially stopped; started existing local Docker and Apartment
Manager test container before SQL checks. No credentials read. Physical iOS/Android usability and
printer checks remain pending; print behavior unchanged. Existing whole-page header at enlarged text
is not certified. Check-DocsConsistency: no drift. Verify-Decisions:27/27. git diff --check: pass.
Conservative limitation: unresolved historical warnings can keep remaining unverified even after a
later opening; no automatic reconciliation. No live API, cross-device production persistence or
production schema compatibility claimed; these remain release gates.

## 2026-12-15 — TASK-021 rework evidence
Independent pre-rework Spec run:174 passed,0 failed; independent Standards SQL23 passed. Both found
must-fixes despite green tests; findings retained in REVIEW.md. Root added regression coverage before
recheck. Full post-rework npm test -- --workers=1:179 passed,0 failed (2.0m). Subsequent source-label/ID
escaping and explicit session-owner guard verified by focused npx playwright test tests/cash-ledger.spec.js
--workers=1:24 passed,0 failed (14.3s), including one new stored-markup case; current suite totals180.
Event ceiling fixture:1002 records includes a final correction past the first1000; closing300.01 includes
corrected opening200 plus collection100.01. A source-count mismatch prevents the Cash screen and copy;
failed second page discards the first page; failed count and account switch during paging preserve
isolation. Date-only source change blocks verification. Two matching receipts warn until explicit
separate confirmation; a newly added candidate still warns. Confirmed date alone cannot certify a
reported/canonical match twice. Source IDs/labels containing markup are displayed as text.
SQL25/25 passed on isolated PostgreSQL17.12, including new annotation-confirmation type guards.
Docs consistency no drift, Verify-Decisions29/29, diff check passed after removing trailing evidence
blank line. Enlarged annotation top/bottom screenshots inspected; history and Retry heights asserted
>=44px. Standard responsive/remittance screenshots regenerated. Physical devices/live API/persistence
and production backup/recovery remain pending separate release work. No production changes.

## 2026-12-15 — TASK-021 effective-date fix verification
Independent full suite at5301bfe:180 passed,0 failed (2.0m). Standards recheck SQL25/25 and independent
Node completeness/ownership8/8 passed. Spec residual: payment recorded February2, actual-date-confirmed
January2 plus reported January2 receipt of same amount could certify twice. Shared effective-date
matching fixes canonical pairs, reported pairs, mortgage/expense pairs and candidate acknowledgements.
Focused final command npx playwright test tests/cash-ledger.spec.js --workers=1:25 passed,0 failed
(16.1s); suite now181. New test exercises distinct raw dates confirmed to the same actual date, warning,
explicit candidate acknowledgement and remaining200.02; reported/canonical override match stays
unverified. Existing24 regressions remain green. No SQL change after independently passing25 checks.
Fresh affected recheck required; source remains local and production unchanged.

## 2026-12-15 — TASK-021 final independent verification
Reviewed code bfb64966c63abb3e02838acc2818ea318b5266bb; review-only approval14b7426 cherry-picked50cbe55.
Final Spec:25 focused tests passed (15.2s), plus5 actual-code assertions for effective-date overlaps,
exact separate acknowledgement, changed-date invalidation and Deposit Applied zero cash/label.
Final Standards:6 actual helper date/key assertions passed; earlier25 PostgreSQL security and8
completeness/ownership checks applicable (SQL/readguards unchanged). Independent full180 passed before
last scoped effective-date fix; current suite181, not claimed as a full181 run. Code unchanged by
approval metadata integration. Final REVIEW.md contains combined held approval and all prior rework.
Production untouched; release and migration remain separately authorized gates.

## TASK-021 production qualification — preliminary, access blocked
Existing cash-ledger.spec.js25 tests passed in combined run; initial new scenario failed because its
handover snapshot lacked by:caretaker (legitimate discrepancy). Corrected synthetic fixture only;
cash-ledger-qualification.spec.js2/2 passed (1.3s). Source fingerprints unchanged by derivation.
Explicit November/December cases and cross-month closing/opening equivalence covered. No application
or SQL changes. Anonymous live OpenAPI401; rooms select id limit1 returned200/zero rows. No owner
authenticated API/catalog access, backup, restore or production-matching schema test performed.
NO-GO; production counts/totals and physical devices unverified. Do not substitute synthetic success
for the requested production qualification.

## TASK-021 resumed qualification: access inventory and baseline protection
Reused completed local evidence without rerunning it. Confirmed branch checkpoint1ea2256 and clean
state before qualification documentation. App and SQL compare byte-identical to reviewed9cf7a71.
Owner-supplied ChatGPT baseline captured2026-12-15T18:41Z retained as external evidence; it is not
claimed as independently queried here. Restricted baseline directory ACL and DPAPI CurrentUser
protection/decryption comparison passed. Baseline contents excluded from Git/vault. This validates
baseline protection only, not database backup/recovery. Initial ACL SID literal corrected before data
was written. No Supabase tools exposed or CLI/psql/pg_dump on PATH. Default browser project's URL
redirected to Supabase sign-in; own tab closed. No credentials/config files read. One consolidated
secure DB/session input batch opened; no automatic retries or release approval requests. Remaining
gates and exact access matrix recorded in production qualification report.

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

## 2026-12-17 — TASK-021 Messenger report fix
Full Playwright suite 184/184 pass (cash-ledger 26, qualification 2 updated for new wording).
New test: synthetic month with this-month, earlier and advance bills, two expenses, a handover with
a difference, reported electricity/deduction and a remittance; asserts groupings, payment date vs
bill month, handover, Given to Mom, Not verified balance, plain summary lines, no ids (uuid/bill-/
pay-/exp-/ho-/fact-/payment:/expense:), at most 40 lines of at most 160 characters.
Existing Messenger test now also asserts the copied text equals the shown text and the short expense
name with personal funding and amount still to repay.
Real data (local seed of the owner's rows, private, not committed): December report 33 lines, November
31, no internal ids; figures equal the projection (collections equal the sum of groups; balance Not verified).
Copy button copies exactly the generated text. No horizontal overflow at 320/390/1366; Review
button one line, 44px high at each width. Billing arithmetic unchanged (no change to deriveCashLedger).
Review should-fixes applied (caretaker-copied payment dates flagged on their line, "records" wording,
deposit labels kept): full suite 184/184. One run had a single unrelated timing failure in
phase1 billing preview under load; it passed alone (47/47 with cash-ledger) and in the next full run.

## 2026-12-18 — TASK-022 Cash Ledger opening-based reconciliation
Full Playwright suite 187/187 (3 new tests; 2 fixtures adjusted: a handover dated before the test's
opening is now correctly history, so the opening moved to before it; Messenger wording "not verified yet").
Worked examples (synthetic):
1. Opening 2026-12-10 ₱500; payment ₱100 on 12-07 in an imported handover (expected 100+30-5=125,
   received 140 → ₱15 over; ₱30 reported electricity; ₱5 prior); payment ₱200 on 12-12 (Bank);
   repair ₱50 on 12-13 apartment-funded; given to Mom ₱100 on 12-15.
   Remaining = 500 + 200 - 50 - 100 = ₱550.00, verified. Collections for December ₱300.00 (both dated
   payments; handover cash never added). All handover items are "before" scope; none current.
2. Opening 2026-12-01 ₱0; Cash payments ₱100 (12-03, not handed over) and ₱40 (12-04, in a 12-05
   handover); supplies ₱30 (12-06) funding unknown. Tracked ₱140.00 (expense excluded, 1 untracked),
   not verified; caretaker-held ₱100.00 inside it. After confirming apartment funding: ₱110.00
   verified, caretaker-held still ₱100.00 inside the same total (no double count).
3. Personal repair ₱75 fully reimbursed: no Reimburse button, "Reimbursed" shown; remaining
   100.01 - 75 = ₱25.01. Review list shows readable text, no UUID / payment: / expense: IDs.
Real data (read-only export of the owner's current rows, private, not committed): December verified;
remaining equals the confirmed opening (no movements on or after the opening date); 24 earlier items
classified before the opening, 0 current; 3 personal expenses show Reimbursed and no Reimburse button;
review list and Messenger contain no IDs; no overflow at 320/390/1366. Billing code untouched.
Rework: suite 188/188 (new test: duplicate ID and in-period snapshot mismatch stay current; a later
handover does not reduce caretaker-held for an earlier month). Real data unchanged: verified, 24 before, 0 current.

## 2026-12-21 — TASK-023 Messenger family money update
Full suite 190/190 (3 new family-update tests; old Messenger assertions rewritten for the new format).
Worked examples (synthetic names and amounts; no private data in repo):
1. Opening Dec 19 ₱10,000.50. One current handover Dec 21 (cash 15,575 + transfer 8,000) links eight
   receipts: Dec rent 4,500 + 3,000 + 8,000 (GCash, room with no November bill while others have one →
   provisional), Nov rent 1,875, transient 2,500 + 700 and 500 (bill arrangement transient), refundable
   deposit 2,500 (no bill; room from its own deposit record). A superseded Dec 20 version (cash 99), a
   Dec 7 receipt and a Dec 11 expense before the opening are excluded. Newly received 23,575.00; total
   10,000.50 + 23,575.00 = 33,575.50 = ledger tracked; split cash 15,575.00 / GCash 8,000.00 from
   modes and matching handover totals; opening split "not recorded"; ₱2,500 reserved. Exact text asserted.
2. Opening Dec 10 ₱1,000: Dec 9 receipt excluded, Dec 10 (boundary) and Dec 12 (mode Other) included;
   apartment expense 50, reimbursement 30 of a personal 80 (50 still to repay, not deducted), sent to
   Mom 100; funding-unknown 20 not deducted (note); undated receipt 40 not included (note).
   Total 1,000 + 300 − 180 = 1,120.00 = tracked. Split reported as not fully recorded.
3. No opening: month receipts listed, no total.
Real data (read-only export of the owner's current rows, private): the owner's target example
reconciles exactly — same receipts, groups, combined transient line, provisional footnote, newly
received, total funds held and cash/GCash receipt split; copy button text equals the generated text;
no IDs. Differences from the example, by design: tenant names shown where bills record them; R17 shown
with its stored room label; total physical cash not stated because the opening balance has no
recorded split (reported instead).
Review rework: full suite 191/191. New test covers the reviewer's cases: undated apartment expense
(₱300) noted as not deducted; app handover with an owner-received GCash link (only the caretaker ₱500
shown as handed over, recorded dates shown); deposit received ₱2,500 and older deposit refund ₱2,000
stated separately (total 5,000 + 2,500 − 2,000 = 5,500); handover dated after the month ignored; mixed
methods marked per amount. Real data unchanged after rework (same totals, split and groups; no IDs).
## 2026-12-21 — TASK-024 Messenger wording simplified
Full suite 192/192 (1 new test; Messenger expectations updated to the new wording).
Worked examples (synthetic):
1. Family fixture: opening ₱10,000.50 + newly received ₱23,575.00 = ₱33,575.50 = ledger tracked;
   breakdown physical cash ₱15,575.00 + GCash ₱8,000.00 = ₱23,575.00; ₱2,500 reserved; exact text
   asserted; no "not recorded", "cash count" or "split" wording.
2. Opening ₱1,000: + ₱300 − ₱180 = ₱1,120.00; breakdown cash ₱200.00 + Other method ₱100.00.
3. Deductions only: ₱1,000 − ₱300 = ₱700.00, no zero "newly received" term and no breakdown.
4. No movement: ₱800.00, "Same as the previous balance; nothing received or deducted since."
5. Handover-mode ₱500 whose handover totals (cash 300 / transfer 200) do not prove cash → "Method not
   recorded: ₱500.00"; Maya ₱200, Check ₱300 kept; Cash ₱50 physical; sum ₱1,050.00.
6. Total altered by ₱1 (synthetic) → formula omitted, note "The total does not match the items listed
   above; it is being checked."
Real data (read-only local copy of the owner's rows, private, not in repo): total ₱55,472.41 =
₱22,897.41 + ₱32,575.00 (unchanged from TASK-023); breakdown physical cash ₱24,575.00 + GCash
₱8,000.00; ₱2,500 reserved; R17 footnote kept; copy button text equals generated text; no removed
wording present.
Review should-fix recheck: full suite 192/192. Added assertion: a payment with legacy mode "cash"
(₱70) appears as "Method not recorded: ₱70.00" and no "Physical cash" line.
## 2026-12-21 — TASK-005 Background refresh keeps unsaved Billing readings
Full suite 197/197 (5 new in tests/billing-refresh.spec.js; 198/198 after the recheck test). The 5 new tests fail on origin/main
(1a5d45e…a22d08f index.html), proving they detect the defect.
Worked cases (default seed, Billing tab, rooms 101/102 rendered with empty readings):
1. Fresh render: billingGridDirty() false; refresh calls loadDB once.
2. prev 1000 / curr 1234 (room 1), curr 560 (room 2); visibilitychange + focus + direct
   refreshFromCloud(): loadDB called 0 times; all three values still present.
3. WiFi toggled → held; toggled back + persons 2→3 → held; persons back to 2 → refresh runs.
4. Unsaved input but Dashboard active → refresh runs (guard is Billing-only).
5. prev 1000 / curr 1100 held; Save Bill → grid re-rendered, outbox empty → refresh runs.
Failed-refresh behaviour: existing read-failures tests still pass (db and UI kept, quiet toast).
Review should-fix recheck: guard moved after the outbox flush. Added assertion: with unsaved grid input
and a queued write, refreshFromCloud() flushes the queue (outbox empties) without reloading, and the
typed reading stays.
## 2026-12-21 — TASK-004 Bill Sheet keeps moved-out tenants with a saved bill
Full suite 193/193 (1 new: tests/billsheet-moved-out.spec.js). No index.html change.
Worked case (default seed, June 2026): room 102 marked moved-out (move-out 2026-06-20) with its saved
June bill: rent 4,500 + electricity 510 (30 kWh × 17) + water 150 + WiFi 0 = total due 5,160, paid 0,
balance 5,160. Room 101: total due 6,300, paid 6,300, balance 0. Bill Sheet for June: 102 row present
with the Moved Out badge; Total Billed 6,300 + 5,160 = 11,460.00; Balance 0 + 5,160 = 5,160.00;
header "2 of 2 rows billed". Under print media with printing-billsheet the 102 row, its badge and
the balance total stay visible. No data writes other than display preferences.
Mutation check: changing the filter to active-only rooms makes the spec fail (row count 0), so it
detects the BQ-004 defect. Existing bill-sheet.spec.js vacancy/history tests still pass.
Review rework: full suite 195/195 (2 new tests in billsheet-moved-out.spec.js).
- Phase 1 history record: room 102 management {occupied, regular, history: true, terms: []}, status still
  'active', June bill 5,160 unpaid → room cell shows Moved Out; 101 room cell has no badge; totals
  11,460.00 / 5,160.00 unchanged.
- Current Phase 1 room with legacy status 'inactive' → row shown, no room-cell badge.
Both new tests fail on ee53e08 (badge rule roomStatus(r) !== 'active') and pass after the change.
Mutation check recorded exactly: in renderBillSheet(), replacing `getBill(r.id, p) ||` in the rooms filter
with `(roomStatus(r) === 'active' && getBill(r.id, p)) ||` makes the first spec fail (102 row count 0).
## 2026-12-21 — TASK-003 Quick Entry preview equals the saved bill
Full suite 196/196 (4 new in tests/quick-entry-total.spec.js). Period June 2026, electricity 17/kWh,
water 150/person, WiFi 300 (default seed). Preview equality uses computeBill() with saveQuickEntry()'s
own arguments; away handled by computeBill()'s saved-state fallback (legacy) / arrangement flag (Phase 1).
(a) Carry-in + extra: room 101 June bill carryIn 1,000, extras [Repair 250]; prev 100, curr 200:
    rent 5,000 + electricity 100 × 17 = 1,700 + water 2 × 150 = 300 + WiFi 300 + carry-in 1,000
    + extras 250 = 8,550. Preview ₱8,550.00; saved totalDue 8,550 (rent 5,000, elec 1,700, water 300,
    WiFi 300, carryIn 1,000).
(b) Away: room 102 June bill water 0, WiFi 0; prev 200, curr 280: rent 4,500 + 80 × 17 = 1,360 + water 0
    + WiFi 0 = 5,860. Preview ₱5,860.00 (breakdown 💧0); saved totalDue 5,860, water 0.
(c) Credit: room 102 May balance −10,000 (overpaid). Room 101 curr 200 → 7,300. Room 102 curr 230 →
    4,500 + 30 × 17 = 510 + 150 + 0 − 10,000 = −4,840. Grand ₱2,460.00 = 7,300 − 4,840 = sum of saved
    totals. On origin/main the grand shows ₱12,140.00 (the credit's minus sign is lost by text parsing);
    the fixed spec passed 20/20 repeated runs.
(d) A reading below the previous one ('—') and a cleared reading drop out of the grand total.
Rooms with no carry-in/extras/away: per-room figures unchanged (computeBill untouched); existing
billing-math tests pass.
Review should-fix recheck: suite 196/196. Breakdown line now names carry-in and extras (test (a) asserts
'100kWh ⚡1700 💧300 📶300 +carry 1000 +extras 250'; rent is shown only in the total, as before).
Contract deviation noted: the tests live in tests/quick-entry-total.spec.js rather than billing-math.spec.js,
and the suite is now 196 tests (the July contract expected 32).
## 2026-12-21 — TASK-006 Billing-cycle selectors open on the month being billed
Full suite 197/197 (5 new in tests/period-defaults.spec.js, browser clock fixed per test). 3 of the 5
fail on origin/main (all selectors on the current month), proving they detect the defect.
Worked cases (date → dash/bill/bs | pay/exp/mort/rep):
- 2026-12-10 → November 2026 | December 2026.
- 2026-12-25 → December 2026 | December 2026 (boundary day itself uses the current month).
- 2027-01-10 → December 2026 (year rolled back) | January 2027.
- 2025-01-05 → December 2024 | January 2025; year options 2024, 2025, 2026 (2024 added only because
  it is the defaulted year); month lists still 12 options.
- Manual change: Billing set to June 2026 stays selected; getPer('bill-m','bill-y') = 2026-06 and the
  grid renders for June.
Other tests run on the real date (2026-12-21, before the 25th) with the new defaults and all pass.
## 2026-12-22 — TASK-025 Billing grid re-render keeps other rooms' unsaved input
Full suite 216/216 with 3 workers (7 new in tests/billing-grid-preserve.spec.js). The new spec passed 35/35
with --repeat-each=5. Against the unfixed index.html (a12547d) 4 of the 7 fail: Save Bill, Save All skip,
Reset and payment re-render each lose the typed value (expected "260"/"220"/"250"/"4", received ""/""/""/"2").
Worked cases (period July 2026; seeded June readings give room 101 prev 150, room 102 prev 230;
electricity 17/kWh, water 150/person, WiFi 300):
- Room 102 typed curr 260, persons 3, WiFi on; room 101 curr 200 saved. 101's July bill stored curr 200,
  persons 2 and shows "unpaid"; 102 keeps 260 / 3 / WiFi, kWh 30, TOTAL DUE equal to the value shown before
  the save; no July bill exists for 102; billingGridDirty() true.
- Save All with 101 curr 210 and 102 curr 220 (< 230): 101 saved (curr 210); 102 skipped, keeps 220 and the
  "LOWER than previous" warning.
- Reset of 101 (after editing it to 999): 101 bill deleted, inputs blank; 102 keeps 250.
- fixBillBalance on 101: 101 keeps the unsaved persons edit 4; 102 keeps 250.
- August selected then July again: no typed value carried over; grid clean.
- Plain re-render with nothing typed: grid clean, 102 prev 230.
- Session user changed then re-render: typed value not restored.
No bill amount changes: computeBill() and the save paths are untouched (billing-math and write-path specs pass).
## 2026-12-22 — TASK-025 review rework
Correction: the first run was 217 tests, not 216. Full suite now 220/220 with 3 workers (10 in
tests/billing-grid-preserve.spec.js). The 3 new tests fail against the first TASK-025 version (b8e46b2) and
pass now:
- Grid 102 typed 260, 101 typed 205; Quick Entry saves 102 at 270 → grid shows 270 for 102 and 205 for 101;
  Save All then stores 101 = 205 and leaves 102 = 270 (b8e46b2 showed 260 and would re-save 260).
- Grid 102 typed 260, 101 typed 205; switch to Dashboard; a July bill for 102 at 280 arrives (as a refresh
  would deliver it); back on Billing → 102 shows 280, 101 keeps 205 (b8e46b2 showed 260).
- Room 102 persons undefined (rendered "undefined", sanitized empty) → no edit recorded, grid clean.
## 2026-12-22 — TASK-025 recheck rework (per-room restore)
Full suite 221/221 with 3 workers (11 in tests/billing-grid-preserve.spec.js). New test (reviewer's scenario):
July, room 102 typed reading 260, persons 4, WiFi on, previous 231; Dashboard; another device's July bill
arrives (reading 280, persons 1, WiFi 0, water 150, total 10,660); back on Billing → 102 shows 280 / 1 / WiFi
off / previous 230. Save All with 101 = 200 → 101 saved 200; 102 stored as reading 280, persons 1, water 150,
WiFi 0 (aa4871d showed persons 4 and would save water 600, total 11,110). Fails on aa4871d (persons "4"),
passes now.
## 2026-12-22 — TASK-027 Loading reads every row past the per-request cap
Full suite 227/227 except the known Quick Entry flake (see below), 3 workers; 6 new in tests/paged-load.spec.js,
all 6 fail against main (677c69f) and pass now. Server cap modelled with __TEST__.readCap.
- 2,500 extra bills (2,502 total), cap 1,000: all 2,502 loaded, ids unique, oldest and newest present, the
  June 2026 seed bill found. Same with cap 400. On main: 1,000 (resp. 400) bills loaded, silently.
- 1,500 bills: bills read in ≥ 2 pages; every select on the seven list tables carries user_id = user-1.
- A bill inserted between page 1 and page 2: loadDB() throws isReadFailure for ['bills'], detail "rows changed
  while loading; retry"; db.bills keeps its previous length.
- A payments page with no rows but count 5: refused, detail "loaded 0 of 5 rows".
- 1,201 cash handovers, cap 1,000: _hoState ready with 1,201 rows.
- Initially phase1.spec.js "current tenants, history…" failed: id-ordered paging changed db.rooms order
  (getOccupancy lists followed it). Fixed with loadedOrder(); passes.
Known flake, pre-existing: quick-entry-total.spec.js fails ~2-3 of 40 repeats on main and on this branch
(₱3,407,810.00 / ₱5,010.00). Cause found: openQuickEntry() focuses the first empty reading box 100 ms after
opening; under load that timer fires while Playwright is typing and the digits land in another box. Not changed
here; recorded in ROADMAP Known issues.
## 2026-12-22 — TASK-027 review rework: page by id, not by position
Full suite 228/228, 3 workers; tests/paged-load.spec.js now 7.
- Reviewer's case: 1,502 bills, cap 1,000; between page 1 and page 2 another device deletes bill-1 and inserts
  zzz-new. Now: all untouched rows load including bulk-00998, zzz-new loads, no duplicate ids (bill-1 was read
  in page 1 before the delete). On e51366a (position paging) the same test fails: bulk-00998 missing.
- A row inserted mid-load that sorts before the boundary: no error; every pre-existing row loads, no duplicates.
- Count 5 with an empty page: refused, "5 more rows were counted but none returned".
- Caps 1,000 and 400 with 2,502 bills: all load. User_id on every page. 1,201 handovers load.
## 2026-12-22 — TASK-026 "Today" dates use the Manila calendar
Full suite 229/229 with 3 workers (8 new in tests/manila-dates.spec.js). Against main (677c69f) 7 of the 8 fail;
the late-evening guard passes on both, as intended.
Worked cases (clock fixed at 2026-12-01 06:30 +08:00 = 2026-11-30 22:30Z; device time zone Asia/Manila and UTC):
- Payment, expense, mortgage, maintenance and settlement forms: before 2026-11-30, now 2026-12-01.
- Payment of 1,000 on bill-2 recorded then: stored date 2026-12-01, so it falls in December.
- Quick-resolve of repair mnt-1: resolvedDate 2026-12-01.
- 2026-11-30 23:30 +08:00: payment form still 2026-11-30.
- manilaDate(2026-11-30T17:00Z) = 2026-12-01; manilaDate(2026-11-30T15:59Z) = 2026-11-30.
Pre-existing flake (not caused by this task): quick-entry-total "grand total … keeping a credit negative"
sometimes shows ₱3,407,810.00 for room 101. It failed 2 of 40 repeats on main and 2 of 40 with this change.
## 2026-12-22 — TASK-028 New payments start at the bill's remaining balance
Full suite 234/234 with 3 workers (5 new in tests/payment-prefill.spec.js; branch includes TASK-026). Against
TASK-026's index.html (d63ee25) the 2 prefill tests fail (empty amount); the 3 guard tests pass on both.
Worked cases (seed: bill-2 June 2026 room 102, totalDue 5,160, unpaid):
- Pay on bill-2 → amount 5160; Record → one payment of 5,160; bill-2 balance 0, status paid.
- Overwrite with 2,000 → bill-2 balance 3,160.
- Payments tab: empty → choose bill-2 → 5160 → choose bill-3 (balance 1,234.50) → 1234.5 → none → empty →
  bill-2 → type 1000 → choose bill-3 → stays 1000.
- Edit pay-1 (6,300 on a paid bill) → 6300.
- bill-2 balance −500 (credit) → empty; bill-1 balance 0 → empty.
## 2026-12-22 — TASK-030 Compact Dashboard on phones
Full suite 247/247 with 3 workers (6 new in tests/phone-dashboard.spec.js). Against main 4 of the 6 fail (layout,
desktop class hook, escaping); the Pay-opens-bill tests pass on both.
Data: 14 rooms, November 2026 unpaid ₱7,130.00 each (16 days late on 22 Dec), October paid.
- 360×740: Dashboard 3,231 px tall, tallest room row 88 px (audit, same kind of data at 390: 9,247 px, ~290 px per
  room); 390×844: 3,175 px. No horizontal scroll; buttons ≥ 44×44; Total Due / Paid hidden; 5 overdue rows, Show
  all → 14, Show fewer → 5 (aria-expanded false/true).
- Pay on the third room row opens the payment form with b-3-2026-11 selected.
- 1280×800: 7 columns, all 14 overdue rows, no toggle.
- A tenant named <img src=x onerror=…> shows as text in the overdue list; the handler never runs (on main it did
  not appear as text).
UI verification @ 360, 390, 1280 (Playwright full-page screenshots dash-360.png, dash-390.png, dash-1280.png in the
scratch folder, viewed). First render at 360 showed the three overdue actions squeezing the tenant name to one letter
and overlapping the balance; fixed by switching from a 3-column grid to wrapping rows with actions on their own line.
Pending human: real-device check.
## 2026-12-22 — TASK-030 rework
New test (360 and 390): tenant "Maria Concepcion Dela Cruz-Villanueva y Santos" on room 101 (overdue), a moved-out
room with a long name, and a No-bill room with a long name. Expect no page sideways scroll, every visible row's
right edge ≤ viewport width, and the Moved Out badge > 30 px wide and inside the screen. On a125cf5 it fails at 360
(row right edge 381 px > 360); now passes. tests/phone-dashboard.spec.js 8/8; full suite 249/249 with 3 workers.
UI verification @ 360 (dash-long-360.png in the scratch folder, viewed): long names end in "…" on one line, the
Moved Out badge shows beside "Tenant …", rows stay inside their cards. 200% text not re-measured by the builder
(reviewer's injected equivalent fix measured 200 px vs 232 px on main). Pending human: real-device check.
## 2026-12-22 — TASK-029 A visible banner when a script error escapes
Full suite 247/247 with 3 workers (6 new in tests/error-banner.spec.js). Against main (b818831) 4 of the 6 fail
(no banner); the "no banner in normal use" and "ResizeObserver ignored" tests pass on both, as intended.
False-alarm check: the whole suite was run once with a temporary fixture hook (not committed) that logged any
visible banner at the end of every test: none in 239 passing tests (the 2 failures in that run were a test
hard-wired to port 4173 while the run used 4174, and the known quick-entry flake).
Cases: uncaught Error → banner, "Everything you saved before this is safe", detail shows the message; Dismiss
hides; second error → "(2 errors)". Expenses table offline, 2 expenses added → 2 queued; a rejected promise →
"2 changes are still waiting to save. They are kept on this device…". Billing reading typed, then an error →
the lost-on-reload warning. 360×740 phone: banner within the viewport, buttons 44 px tall, no horizontal scroll.
UI verification: error banner @ 360×740, Playwright screenshot (scratch error-banner-360.png) viewed: bottom bar,
readable, two full-width buttons. Contrast: #991b1b on #fee2e2 ≈ 7.6:1; white on --err #dc2626 ≈ 4.8:1.
Pending human: real-device look (iOS Safari, Android Chrome).
## 2026-12-22 — TASK-029 review rework
Full suite 250/250 with 3 workers (9 in tests/error-banner.spec.js). New cases: expenses table rejecting
writes, 1 expense → hardError; after an error the banner says "1 change was NOT saved (the server refused it).
Tap Dismiss, then the red "NOT saved" warning" and neither "waiting to save" nor "Everything you saved".
ErrorEvent "Script error." with no error object → no banner; Promise.reject(undefined) → banner, detail "No
details". 360×740 phone at 200% text on Billing with 1 pending change and unsaved input: banner top ≥ 0, bottom
≤ viewport, left/right within the visible width, content scrolls, Dismiss reachable. Screenshots viewed
(scratch error-banner-360.png, error-banner-360-200pct.png): normal fits with a visible "Technical details"
marker; 200% fits the visible width and scrolls.
Pre-existing, not caused by this task: at 200% text on a 360 px phone the pages themselves are wider than the
screen (Dashboard 511 px, Billing 476 px) and existing toasts are clipped. Recorded in ROADMAP Known issues.
## 2026-12-22 — TASK-031 Bills settle to the centavo; a carried balance cannot be paid twice
tests/billing-carry.spec.js 7/7 (6 of 7 fail on main 5653a92; the arrangement-stop test passes on both, as
main never carries). Full suite 265/265 with 3 workers.
Worked examples (room 102; own charges as rent; today 20 Jul 2026):
- Float: due 0.1 + 0.2 = 0.30000000000000004, pay 0.3 → paid 0.3, balance 0, paid (main: balance 5.6e-17,
  partial). retotalBill rent 1000.1 + water 0.2 + extras 0.1 + 0.2, paid 1000.6 → total 1000.6, balance 0, paid.
- Chain: Apr 1,000 unpaid; May 1,500 + prev 1,000 = 2,500; Jun 2,000 + prev 2,500 = 4,500.
  Pay Apr 1,000 → Apr 0 paid; May prev 0, total 1,500, balance 1,500; Jun prev 1,500, total 3,500, balance
  3,500 (main: May 2,500 and Jun 4,500 unchanged = the 1,000 charged twice). Three bill upserts (apr, may, jun),
  each a single row with user_id. Delete that payment → May 2,500, Jun 4,500 again.
- Hand-adjusted carry: May prev 1,200 (Apr owed 1,000). Pay Apr 400 → Apr 600 partial; May prev 800, total
  2,300; Jun prev 2,300, total 4,300 (the 200 offset is kept).
- Phase 1: legacy Oct 1,000 → Nov arrangement bill prev 1,000, total 1,500. Pay Oct 1,000 → Oct 0; Nov stays
  prev 1,000, balance 1,500 (arrangement snapshots are frozen, as in recomputeBillsFrom).
- Payment form on the chain: options list Jun, not Apr or May. Pay on Apr → Jun selected, amount 4,500, note
  "Room 102's April 2026 balance is included in the June 2026 bill, so the payment goes there." Record → Jun 0,
  paid; Apr still shows 1,000 (settled through Jun). Pay on May afterwards → "...which has nothing left to pay",
  nothing selected.
- Edit payment pa (200 → 300) on Apr (Apr paid 200, May prev 800, Jun prev 2,300): edit form opens on Apr, no
  note; Apr balance 700; May prev 700, balance 2,200; Jun prev 2,200, balance 4,200.
- Overdue (≥ 7 days): chain Apr–Jun → one entry: Jun balance 4,500, from Apr, 76 days (Apr due 5 May), month
  "April 2026 – June 2026". Room 101: Apr 4,120 and May 3,000 with May prev 0 (does not cover Apr) → two
  entries, 76 and 45 days. Card total ₱11,620.00 = 4,500 + 4,120 + 3,000 (main: Apr, May and Jun of room 102
  all listed, 1,000 + 2,500 + 4,500 for one debt of 4,500). After paying Jun 4,500 → room 102 leaves the list.
UI verification (screenshots in the scratch folder, viewed): t31-overdue-360.png, t31-overdue-1280.png (range
fits, no sideways scroll at 360 or 1280), t31-pay-360.png (note above the bill details).
Not verified: production data. Existing mismatched carries found by the health check are not corrected by this
change (only future payment changes move by the difference). Pending human: real-device check.
## 2026-12-22 — TASK-031 rework
tests/billing-carry.spec.js 12/12 (the 5 new tests fail on the first build 5e513f7). Full suite 270/270, 3 workers.
Worked examples (today 20 Jul 2026 unless stated):
- Out of order (review must-fix 1): Apr 4,120 unpaid, May 3,000 with prev 0. Pay Apr 4,120 → Apr 0 paid; May stays
  prev 0, total 3,000, balance 3,000 unpaid (first build: May prev −4,120, total −1,120, paid).
- Charge added later: Apr 1,200, May 500 + prev 1,000 = 1,500. Payment form lists both. Pay Apr 1,200 → May stays
  prev 1,000, total 1,500 (first build: May prev −200, total 1,300).
- Payment made before this change: Apr 1,000 paid by 'old' (balance 0), May prev 1,000 (stale), total 2,500. Delete
  'old' → Apr 1,000 unpaid; May stays prev 1,000, total 2,500 (first build: May prev 2,000, total 3,500).
- Not confirmed due date (must-fix 3): chain Apr–Jun with Apr's rental due date Not confirmed → one entry: Jun
  4,500, from May, 45 days late (first build: room missing from the list).
- Phase 1 (must-fix 2; 22 Dec 2026): legacy Oct 1,000 → Nov arrangement bill prev 1,000, total 1,500. Overdue: one
  entry, Nov 1,500 from Oct. Pay on Oct opens Nov with 1,500; Record → Nov 0; room 'T1' leaves the overdue list;
  Oct still shows 1,000 (settled through Nov) (first build: Oct stayed overdue at 1,000 and could not be paid).
- Earlier examples still hold (float, chain, hand-adjusted carry, payment form, edit, overdue chain/total).
## 2026-12-22 — TASK-031 rework 2
tests/billing-carry.spec.js 14/14 (the 2 new tests fail on 00137c4). Full suite 272/272, 3 workers.
Worked examples (chain Apr 1,000 / May 2,500 / Jun 4,500, nothing paid):
- May Not confirmed, 8 Jul → one entry: Jun 4,500 from Apr, 64 days late (00137c4: from Jun, 3 days, not listed).
- May and Jun Not confirmed, 20 Jul → Jun 4,500 from Apr, 76 days late (00137c4: room missing).
Known (recorded, not changed): a carry lowered by hand (May prev 800 when Apr owed 1,000) still charges 800 twice
if both are paid, as on main.
## 2026-12-22 — TASK-034 A carry lowered by hand is not charged twice
tests/billing-carry.spec.js 19/19; 4 of the new/changed tests fail on main 8ad6e4f (the "200 first" and "rise"
tests are guards and pass on both). Full suite 276/277 at 3 workers; the 1 failure is bill-sheet "another fresh
browser…", which hard-codes port 4173 and fails the same way on main when run on another port (scratch server on
4174); it is unrelated.
Worked examples (Room 102, today 20 Jul 2026; Apr 1,000 / May 1,500 + prev 800 = 2,300 / Jun 2,000 + prev 2,300 =
4,300; 800 of April's 1,000 was carried):
- Pay Apr 1,000 → Apr 0 paid; May prev 0, total 1,500; Jun prev 1,500, total 3,500 (main: May 2,300 and Jun
  4,300 unchanged, so 800 was charged twice). Writes: apr, may, jun, one row each, user_id set.
- Pay Apr 200 → Apr 800 partial; May 800 unchanged. Apr is now fully carried: Pay on Apr opens Jun. Pay 300 more on
  Apr → Apr 500; May prev 500, total 2,000; Jun prev 2,000, total 4,000.
- Overpay Apr 1,200 → Apr −200 paid; May prev 0, total 1,500; Jun 3,500. Delete it → Apr 1,000 unpaid; May 1,500,
  Jun 3,500; overdue: Apr 1,000 + Jun 3,500 = 4,500.
- Apr 1,000 with 100 paid (900), May prev 800: delete the 100 → Apr 1,000; May stays prev 800, total 2,300.
- Before any payment: overdue Apr 200 + Jun 4,300 = 4,500 (main: Apr 1,000 + Jun 4,300 = 5,300). Reminder for April
  "₱200.00". Payment form on April: prefill 200, note "₱800.00 of this balance is already in the May 2026 bill".
  Typing 1,000 and recording → May prev 0, total 1,500.
- Charge added later (TASK-031 case): Apr 1,200, May 500 + prev 1,000. Pay Apr 1,200 → May prev 0, total 500
  (main: May stays 1,500, the 1,000 paid twice).
Not verified: production data (Alyssa's account has carried-balance mismatches; not touched). Pending human: real
device.
## 2026-12-22 — TASK-034 rework
tests/billing-carry.spec.js 20/20; 3 new/changed tests fail on the first build a6e5816 (Phase 1 split, credit,
label). Full suite 276/278 at 3 workers (run alongside another suite): bill-sheet "another fresh browser"
(hard-codes port 4173; known) and bill-sheet "monthly notes … vacant rooms" (passed 3/3 when rerun alone: load flake).
Worked examples:
- Review must-fix: legacy Oct 1,000; Nov Phase 1 arrangement bill prev 800 + 500 = 1,300; 22 Dec. Overdue: Oct
  1,000 (first build: Oct 200, the room under-asked); ownBalance 1,000, no note; Pay on Oct prefills 1,000; paying
  it leaves Nov at prev 800, 1,300 (frozen, as on main and as for a full carry into an arrangement bill).
- Overpay Apr 1,200 (Apr 1,000 / May prev 800 + 1,500 / Jun +2,000): Apr −200; May prev −200, total 1,300; Jun
  prev 1,300, total 3,300; overdue Jun 3,300 = the room's net debt (first build: May prev 0, Jun 3,500, 200
  stranded on April). Delete → May prev 1,000, total 2,500; Jun 4,500; overdue Jun 4,500.
- Payment form list: April "Owed here: ₱200.00 of ₱1,000.00".
Not changed (pre-existing, reviewer should-fix): the move-out settlement modal's "Total Outstanding" sums every
unpaid bill's balance, so carried chains are counted more than once there (its deposit loop is correct).
## 2026-12-22 — TASK-032 / TASK-033 Dashboard sort with a no-bill row; credits read as credit
tests/dashboard-sort-credit.spec.js 10/10; 8 fail on main 8ad6e4f (saved sort on Balance/Status with a no-bill row
throws "Cannot read properties of undefined (reading 'trim')"; "₱-500.00" shown). Full suite 281/282 at
3 workers; the 1 failure is bill-sheet "another fresh browser…", which hard-codes port 4173 and fails the same way
on main when run on another port (scratch server on 4176); unrelated.
Examples (June 2026: 101 paid 6,300; 102 overpaid by 500; 103 no bill):
- Saved sort Balance desc/asc, Status asc, Total Due desc, Paid asc → renders, no page error, 103 last.
- Balance asc → 102 (₱500.00 credit), 101 (₱0.00), 103; desc → 101, 102, 103.
- Dashboard 102 balance "₱500.00 credit"; bill sheet "₱500.00 credit", no "₱-"; db balance still −500.
- July bill with prevBalance −500 → "Previous Credit … −₱500.00" line.
- fmtBal: −500 → ₱500.00 credit; 0 → ₱0.00; 1234.5 → ₱1,234.50; −0.001 → ₱0.00; null → ₱0.00.
UI quick checks (tier 1): 360 px Dashboard rendered and viewed (credit-360.png in the session scratchpad): "₱500.00
credit" fits the compact row, no sideways scroll, no-bill row last with its Generate button; same tokens and
classes. Pending human: real device.
## 2026-12-22 — TASK-033 rework
tests/dashboard-sort-credit.spec.js 11/11 (the new Bill Sheet test fails on 53c83af); tests/bill-sheet.spec.js
passes except the port-4173 test (known, unrelated). Full suite 281/283 at 3 workers: the port-4173 test and
quick-entry-total (known flake; 16/16 when rerun alone).
Examples: June Bill Sheet, room 102 Balance "₱500.00 credit" (was "₱-500.00"). July (prevBalance −500, total
4,160): PREV. BAL "−₱500.00" in the row and the TOTAL row (was "—" and "₱-500.00"); no "₱-" anywhere in the table.
Not changed (reviewer should-fix, outside the contract): Edit Payment on an overpaid bill shows "Bal: ₱-500.00"
(that code is also edited by TASK-034; follow-up after both land); Billing tab TOTAL DUE and summed totals
(Dashboard Outstanding Balance) still use fmt().
## 2026-12-23 — TASK-035 Credits read as credit on the payment form and the Bill Sheet summary
tests/dashboard-sort-credit.spec.js 15/15; with main's index.html (afa6979) the 2 credit tests fail (Edit Payment
"Bal: ₱-500.00"; Bill Sheet summary "₱-500.00"); the 2 "still owes, stays red" tests pass on both (no regression).
Full suite 292/293 on port 4174: the 1 failure is bill-sheet "another fresh browser…" (hard-codes port 4173, known).
Examples (June 2026: room 101 paid 6,300, balance 0; room 102 paid 5,660 on 5,160, balance −500):
- Edit Payment on 102: "Bal: ₱500.00 credit"; Balance "₱500.00 credit" (green after updatePaymentInfo()); amount 5660.
- 102 with 5,000 paid (balance 160): "Bal: ₱160.00"; Balance ₱160.00 red.
- Bill Sheet June: summary Balance "₱500.00 credit" green; TOTAL Balance "₱500.00 credit" green.
- Bill Sheet July (102 prevBalance −500, total 4,660 unpaid): summary and TOTAL ₱4,660.00, red.
UI quick checks (tier 1): rendered and viewed in the session scratchpad shots035/ — Edit Payment at 360 px and 360 px
with 200% text (wraps, readable), Bill Sheet header at 360 px, Bill Sheet at 1280 px. Same tokens and components.
At 200% text the page is 511 px wide on a 360 px phone, identical on main (pre-existing header overflow, known).
Green (--ok) on white is the existing colour already used for "Collected" and row balances. Pending human: real device.

## 2026-12-25 — TASK-036 To-do list, reminders and inventory
Full suite on the final code, three parallel shards: 349/350 (30 + 171 + 148 passed). Before this task: 293 tests;
new: 57. The 1 failure is bill-sheet "width controls, Auto-fit and Reset…", which is intermittent without this change:
repeated 40 times, it failed 10 times on this branch and 11 times on untouched main (5641819).
SQL: both files parse with a PostgreSQL parser. They were NOT executed against any database; RLS, grants and the
verify query are unproven until the approved run.
Examples (Manila today = 2026-12-25):
- Next due: 2026-01-31 + 1 month = 2026-02-28; 2023-08-31 + 6 = 2024-02-29; 2026-11-30 + 3 = 2027-02-28;
  2026-09-25 + 3 = due today while UTC is still the 24th; 2026-09-24 + 3 = overdue by 1 day; no date = "No date yet".
- Costs: a ₱300 repair and a ₱150 bought item: Total Repair Costs ₱300.00; footer "Repair cost: ₱300.00 · Bought:
  ₱150.00"; Repairs This Month ₱300.00.
- Beds: 3 in rooms + 3 in storage + 1 damaged = 7. Move 2 from storage to Room 102 with the second write refused:
  total stays 7, badge "1 change NOT saved"; after retry the server has storage 1, Room 102 2.
- Missing tables: rooms and bills load, both features say not set up, a Fix still saves without the new column.
UI (tier 2; the app is light-only): rendered and viewed at 390 px, 1280 px and 360 px with 200% text, plus the
not-set-up states. Automated at 360, 390, 1280 px and 360 px with 200% text: new content does not spill sideways and
its controls are at least 44 px. Changed after viewing: the desktop quick add is one row; room lines read "Beds 2".
Known, not changed: at 200% text the existing page header is wider than a 360 px phone (same as TASK-035 noted).
Untested: real phones, real Supabase, two real devices at once.

## 2026-12-25 — TASK-036 rework
Full suite, three parallel shards: 374/374 (31 + 211 + 132); 24 new tests in tests/ordered-saves.spec.js. Run against the
c3bb463 app, 23 of them fail; the other guards dates that must not change.
Reviewer's probes rerun: restore of 284 rows offline 284 requests (was 10,744); 60 refused maintenance rows 60 requests
(was 2,491); hung save: the second repair and the bill reach the server; full storage: server 9 as wanted, and an
offline save says it is not saved.
Two-tab probe (C): still ends at 4. There the old value is already being sent when the other tab saves, and the
simulated server applies it last. The case where the old copy is only waiting in the queue is fixed and tested.
Examples: storage 8 gets no reply, then 9 is saved, then 8 arrives late: server ends at 9. Roof check done 2025-12-20,
reopened, Done on 2026-12-25: last done 2026-12-25, next 2027-12-25 (to-do Done, log Done and Edit form).
SQL executed on a throwaway local Postgres 17 (Supabase image, no network, removed afterwards): main's schema, the task
file twice, the full schema. Removing SELECT, INSERT, UPDATE or DELETE from signed-in users one at a time gives
signed_in_can_write = false each time; giving anon any one of the four gives anon_has_access = true each time.
UI: Edit hint, room number dialog and done strip viewed at 390 px and at 360 px with 200% text; no sideways overflow in
the dialogs; new buttons at least 44 px.
Untested: real phone keyboard, real Supabase, two real tabs or devices, a real stalled mobile connection.

## 2026-12-24 — TASK-036 second rework
Full suite, final code, four parallel shards: 389/391 (34 + 137 + 177 + 41); 17 more tests than before. The 2 failures
are bill-sheet layout tests ("width controls…", "new optional fields reorder…"), both the same page-width check. They
are intermittent without this change: 20 repeats each gave 9 failures of 40 on main (5641819) and 2 of 40 here, and all
bill-sheet tests passed in the run just before with the same index.html.
tests/ordered-saves.spec.js 41/41. An earlier version of it (40 tests) run on dbe41da: 16 failed, covering both must-fixes
and items 3 and 4.
Combinations: save/delete as first and second change x five outcomes each (accepted; applied but reply lost, thrown and as
supabase-js reports it; never arrived; refused) x first answered at once or after callers stopped waiting x two gaps
= 400 cases. Each ends with the newest change on the server, an empty queue, never two requests at once for the record,
and no moment where "All changes saved" was shown while screen and server differed.
Example: count 8 gets no reply, 9 is tapped: badge "1 change pending", 9 queued; 8 then lands and its reply is lost;
9 is sent; server 9.
Deliberate breaks: not clearing the date on reopen, not sending the waiting change, several requests per record and never
giving up were each caught. Treating a lost reply as a refusal was not, so a test was added. The retry after each round
was redundant and was removed.
Bills, payments, expenses, rooms, mortgages, settings: 92 steps (accepted, offline, refused, outdated; two saves, delete,
save again, recovery) run on main and here: return value, message, badge, queue and requests identical.
Real supabase-js 2.108.2 (the pinned file) against a local fake server: a lost connection resolves as an error without a
code, abortSignal() ends a hung request, a refusal carries its code.
Test doubles changed: the stub accepts abortSignal(); the half-failed move test now refuses at the reply.
Untested: real phones and mobile networks, real Supabase, two real devices.
