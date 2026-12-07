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
