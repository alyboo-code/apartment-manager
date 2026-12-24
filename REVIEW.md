# REVIEW

> Claude's review verdicts. Append-only. Never rubber-stamp.
>
> Each entry ends by stating which merge gate was chosen (`done` = reversible, auto-merges ·
> `approved` = red-zone, HELD for human merge) and why. See CLAUDE.md "Risk-gated merge".

## TASK-002 — Fix "Go to Billing": correct target month, target room, and nav highlight · 2026-07-24

**Verdict: APPROVED** · branch `task-002` · reviewer: Claude (autonomous)

### Guardian Gauntlet

Both specialists were run via the Task tool against `git diff main...task-002` as READ-ONLY
advisors (explicitly instructed not to edit/write/fix any file; commit-scope guard intact — the
working tree is clean and only `index.html`, `CHANGELOG.md`, `TASKS.md`, `TEST_REPORT.md`, and
`.gitignore` changed on the branch).

- **security-guardian — RAN. CLEAN, no findings.** Confirmed this is a pure UI-navigation change:
  no Supabase queries, no read/write path, no auth, no `user_id` scoping — Hard Rules 3–7 and
  PII/financial exposure are not implicated. Traced the one genuine XSS sink
  (`renderNotices()` → `el.innerHTML = notices.join('')`): the interpolated period `'${p}'` in
  `onclick="goGenerateBill(null, '${p}')"` is a computed `NNNN-NN` date string
  (`${y}-${String(m+1).padStart(2,'0')}` from `Date` integers), never user/DB data — no injection.
  `navBtn()` only *reads* existing onclick attributes via `.includes()`; `roomId` is used only in a
  `getElementById`/`scrollIntoView` DOM lookup. Verified `tmp-verify.config.js` contains only
  comment lines — no secrets — and is untracked/gitignored, so it cannot leak via git. (One
  informational **pre-existing** note, NOT introduced by this diff: `renderNotices()` also
  interpolates landlord-entered room numbers into the same innerHTML — unchanged context, self-XSS
  only in a single-tenant-per-account model. On the record; not a finding against this branch.)
- **quality-guardian — RAN. All 5 acceptance criteria MET,** traced criterion-by-criterion against
  the real code (nav order confirmed from `<nav>` markup: Dashboard0 Rooms1 Tenants2 Billing3 …
  Mortgage6 Maintenance7 — validating both "wrong index" diagnoses):
  - **AC-1 MET** — `checkMonth` passes its already-computed `p` into `goGenerateBill(null, '${p}')`;
    `goGenerateBill` sets `bill-m`/`bill-y` from `perParts(p)` **before** `showTab('billing', …)`,
    which synchronously re-renders Billing off `getPer('bill-m','bill-y')`. Month-value convention
    verified consistent (options 0-indexed; `perParts` returns 0-indexed `m`; round-trips correctly).
  - **AC-2 MET** — room-table button is `goGenerateBill('${r.id}')` (roomId only), so the default
    `getPer('dash-m','dash-y')` carries the dashboard month (not the notice period); scroll targets
    `#bill-room-<roomId>`, which `renderBilling` builds synchronously before the scroll; `if (card)`
    guards null.
  - **AC-3 MET** — `showTab('billing', navBtn('billing'))`; `navBtn` matches by
    `showTab('billing'` target, and `showTab` clears `.active` from all nav buttons before setting
    the one passed. Old hardcoded `[2]` (Tenants) is gone. Prefix match can't collide with
    `showTab('billsheet'`.
  - **AC-4 MET** — "View Maintenance" → `showTab('maintenance', navBtn('maintenance'))`; old
    `nth-child(7)` (Mortgage) removed.
  - **AC-5 MET (recorded)** — 32 tests total (billing-math 9 + read-failures 7 + smoke 5 +
    user-scoping 5 + write-path 6); all five spec files are unchanged on the branch. A dedicated nav
    Playwright test was *allowed but not required* by AC-5; none committed — compliant.

**Gauntlet PASSED** — both guardians ran; no CONFIRMED security finding; no unmet acceptance
criterion.

### Independent reviewer verification

Traced `goGenerateBill`, `navBtn`, `showTab`, `renderNotices`/`checkMonth`, `renderDashboard`'s
Generate call site, and the `per`/`perParts`/`getPer` helpers directly. The month/period plumbing
is internally consistent and the four navigation ACs hold in code. Confirmed the branch touches no
persistence, arithmetic, or read-path code.

**Test caveat:** I could **not** independently re-run `npm test` this run — the autonomous
permission layer blocked every `npm test` invocation (the same wall quality-guardian hit). The
`32 passed, 0 failed` result therefore rests on (a) the recorded `TEST_REPORT.md`/`CHANGELOG.md`
evidence, (b) the fact that no file under `tests/` changed on the branch (`--stat` confirmed), and
(c) both guardians' confirmation that the index.html change is syntactically clean vanilla JS that
would not break page load. Not a gate failure — the mandatory gauntlet both ran — but the human
merge step should confirm the green suite and eyeball the browser click-through.

### Nits / cleanup (non-blocking — do not gate approval)

1. **`.gitignore` was modified** — technically outside the task's "do not modify any other file"
   scope (tests were the only allowed extra). The addition is benign and additive (ignoring a stray
   scratch artifact) and is honestly documented in `CHANGELOG.md`. Noted, not a must-fix.
2. **`tmp-verify.config.js` left at repo root** — untracked, gitignored, no secrets (security-
   guardian confirmed). A write-permitted run should `rm tmp-verify.config.js` and revert the
   one-line `.gitignore` addition, as the CHANGELOG itself requests. (Minor: CHANGELOG says the file
   was "emptied"; it is actually four comment lines / 351 bytes — immaterial, no secrets.)
3. **No end-to-end DOM click-through assertion** was committed (sandbox write-protected `tests/` and
   blocked an ad-hoc runner). The three navigation ACs rest on code review + full-suite regression.
   Given this is High-risk (wrong `period` → Hard Rule 7 by consequence), the human merge is the
   right place to click through Go-to-Billing / Generate / View-Maintenance in a real browser.

### Merge gate

**Gate chosen: `approved` (HELD for human merge) — not `done`.** Although the change itself is
reversible UI navigation, its blast radius is which `period` a saved bill is written against — a
wrong target month corrupts the carried-balance chain via `computeBill()` → `prevPer(period)`
(Hard Rule 7 by consequence). The task is classified `Risk: High` and its own reviewer note plus
the D-032/D-042 tie-break both dictate `approved`. When torn between `done` and `approved`, choose
`approved`. `main` is NOT merged; the human eyeballs the branch (ideally the browser click-through)
and merges.

## TASK-007 — APPROVED, held for human merge · 2026-12-06

Independent reviewer: Codex in a fresh context supplied with the task contract and repository
diff/evidence, without the builder conversation or private reasoning. Same-provider model blind
spots remain. Reviewed the uncommitted task-007 changes against main, including the separate
planning/GLOBAL-INSTRUCTION-AMENDMENT.md proposal. No other task is reviewed or restatused here.

### Review checks

Security: audited the changed instructions and actual runner safeguards. Application Hard Rules
3–9, account/data restrictions, credential authorization boundaries and Git protections remain
binding. The excluded household account is explicit. No application, schema, test, package or live
data change is present. Changed runner logic is confined to prompt/disclosure strings and comments;
builder deniedPatterns, reviewer allowedPatterns/tool restrictions, fresh process launches, locks,
test verification for both approval states and fast-forward release logic are preserved. No secret
or unsafe data-handling change found. Existing CLI account inheritance remains an instruction
boundary, not a newly implemented technical account guard.

Acceptance: all seven TASK-007 criteria pass by inspection and verification:

- CLAUDE.md Roles and authorization, AGENTS.md and WORKFLOW.md assign roles to either authorized
  provider and require a fresh independent context; builder approval of its own work is forbidden.
- WORKFLOW.md Select the path permits bounded reversible explicit requests without a task entry,
  while protected/complex work retains a formal contract and independent review.
- Interactive work and existing automation are distinguished; authorized agents initiate handoffs.
  The narrower planning adapter and existing builder file/test guards remain binding.
- Existing filenames, task headings, status tokens, commands and result protocol are retained.
  The reviewed script diffs preserve executable safeguards; status approved still takes the held
  branch rather than the automatic done merge path.
- Application hard rules, household account exclusion, privacy, credential and production-data
  restrictions remain binding; no account or production access was performed for this review.
- The global amendment is a proposal only. The diff does not modify the canonical global source
  or generated global copies.
- CHANGELOG.md and TEST_REPORT.md contain implementation/self-check and verification evidence;
  this entry records the independent review. TASK-007 remains subject to human-held integration.

Independent verification: npm test passed 32 tests, 0 failed (6.0s). The three changed PowerShell
scripts parsed with 0 errors; git diff --check passed. Check-DocsConsistency.ps1 reported no drift
and Verify-Decisions.ps1 passed all 6 pointers in the native PowerShell 7 shell. Windows PowerShell
5.1 -File execution was blocked by local execution policy; no policy change was made. Builder
evidence additionally records all-script parsing, generator/parser checks and the final successful
single-worker test run after environment/setup and local-server failures.

No live runner, provider CLI, remote scheduler, messaging, deployment or merge was exercised.
These unchanged integrations are assessed statically; no end-to-end operational claim is made.
No must-fix findings remain. The two documentation nits raised during inspection were corrected
and their final diff was rechecked.

Gate: approved only, never done. Engineering instructions and automation are red-zone surfaces;
TASK-007 is High risk / Solo and requires the human's merge approval. main is unchanged.


## TASK-008 — REWORK · 2026-12-06

Independent reviewer: Codex, fresh context supplied with task contract, diff and repository evidence;
no builder conversation or private reasoning. Reviewed uncommitted task-008 changes against main
9d4d964. Only REVIEW.md and TASK-008 status are changed by this review. No release performed.

### Must-fix

1. index.html, `.bs-options label` and `.bs-options summary`: enlarge the new clickable controls to
   at least 44 CSS px in height while preserving at least 8 px separation. Independent Chromium
   measurements at 360/390/768/1280 px found the vacancy label and every column checkbox label only
   19 px tall, and the Columns summary 37 px tall. These fail the mandatory ui-design touch-target
   quick check and make the new mobile interaction unnecessarily difficult (H7 severity 2).
   Scoped min-height/padding on these controls is sufficient; no global component redesign needed.
   Remeasure at 360/390 px, inspect the open chooser and verify keyboard focus/toggling afterward.

### Acceptance and security findings

No financial, persistence or account-isolation defect found in the reviewed diff. renderBillSheet
reuses getOccupancy(period), deduplicates physical vacancy numbers, includes retained historical
bills, displays saved tenant/room snapshots and adds no charges for vacancies. Existing occupied
unbilled records remain. BILL_SHEET_COLUMNS keeps Room/Tenant fixed, preserves existing default
fields and leaves readings off initially; DOM controls preserve choices for page-session navigation.
Selected-month saved readings preserve zero and fractional values; missing values remain absent.
Header/body/footer column counts stay rectangular, including no optional fields and unbilled rows;
readings are not summed. Financial summaries derive from saved bills/payments, unchanged by report
controls. Tests verify unchanged db/write log and foreign-user exclusion. No arithmetic, auth,
schema, read/write path or automation implementation changed. TASK-004 through TASK-006 unchanged.
The recorded ROADMAP limitations remain documentation only within the supplied authorization.

Worked example independently checked against fixtures/tests: 6300 active + 5160 moved-out + 1200
inactive = 12660 billed; 6300 collected; 6360 balance. Adding the single physical vacancy for two
historical room-103 tenancies changes none of these sums. No estimated rent reaches the report.

### Independent verification

- npm test: 35 passed, 2 failed (10.1s); both failures occurred during browser.newContext with
  browser/context closed, before test assertions. Reran with reduced concurrency to resolve this.
- npm test -- --workers=1: 37 passed, 0 failed (19.1s), including all 5 report tests and 32 existing
  regression tests. No tests changed by reviewer.
- Check-DocsConsistency.ps1: no drift; Verify-Decisions.ps1: all 6 pointers pass; git diff --check:
  pass. PowerShell 7 used. No live runner invoked.
- Independent fixture-only Chromium rendering and screenshot inspection at 360, 390, 768, 1280 px
  and print media. No page-level horizontal overflow. Mobile report cards fit; wider screen tables
  retain existing table-container scrolling. Selected readings/vacancy rows survive print and controls
  are hidden. Generated landscape A4 PDF as a local artifact; no physical printer claim.
- Screenshots: C:/Users/DevLabs-Test/AppData/Local/Temp/task008-review/360.png, 390.png, 768.png,
  1280.png and print.png in the same folder; print.pdf also generated there. Every screenshot viewed.
- UI quick checks: FAIL for new touch targets above; labels, report feedback and layout inspected.
  Full keyboard walkthrough, computed contrast audit, 200% zoom, real devices and physical printers
  are not verified in this pass. No blanket accessibility or device certification is claimed.

Gate: rework; TASK-008 returns to status codex until the must-fix is addressed and affected checks
repeated. Financial report selection is High risk / Solo; any eventual approval must be approved
(held for human merge), never done. main and production remain unchanged.

## TASK-008 — APPROVED, held for human merge · 2026-12-06

Independent recheck by the same fresh-context reviewer. The previous review's only must-fix is
resolved: `.bs-options label` and summary now have 2.75rem minimum height, with scoped focus-visible
outlines and fieldset separation. No feature logic changed during rework. Rechecked the final diff,
including the authorized recorded-only ROADMAP limitation note; no unrelated implementation added.

Independent affected verification:

- Chromium at 320, 360, 390, 768 and 1280 CSS px: all new clickable labels/summary at least 44 px
  high and 89.5 px wide; grid gap 12 px, control gap 16 px. No normal-text page overflow.
- Keyboard Tab/Space/Enter reaches and toggles vacancy, Columns disclosure and optional columns;
  rerender preserves focus. Final scoped focus styling is visibly rendered; checkbox computes to a
  solid 2 px primary-color outline with 2 px offset. Summary also has a visible primary-color outline.
- Computed new-control text contrast: labels 9.86:1, Columns 5.17:1, legend 4.63:1. These pass AA;
  primary-color outline versus the light control/background also exceeds 3:1.
- New controls reflow at 320 px and 200% root text without their own horizontal overflow; labels
  wrap legibly and remain operable. Whole-page 200% text is NOT a pass: independently reproduced
  header action overflow on main as well as the working branch. Existing report/footer layout also
  remains outside a full accessibility certification. These pre-existing page issues are disclosed,
  not attributed to the bounded new controls or silently marked verified.
- Independently rendered and inspected final screenshots in
  C:/Users/DevLabs-Test/AppData/Local/Temp/task008-review-final/: 320.png, 360.png, 390.png,
  768.png, 1280.png, 360-text200.png, 320-focus.png and 320-text200-controls.png.
- npm test -- --workers=1 tests/bill-sheet.spec.js: 5 passed, 0 failed (6.8s) after the target-size
  fix. Final focus-only addition independently exercised with keyboard and screenshots; builder
  additionally records 5/0 after it (9.0s). Prior independent full-suite 37/0 (19.1s) remains relevant:
  subsequent production changes are scoped CSS only. git diff --check passes.

All six TASK-008 acceptance criteria pass by the combined independent inspection and verification
recorded here and in the prior entry. Saved report values, physical vacancy deduplication, financial
inclusion/totals, optional-column extremes, session persistence, printing and no-write/account isolation
checks remain satisfied. No must-fix findings remain. UI quick checks for the new controls: pass.
Physical iOS/Android devices and printers remain pending human verification; no live data accessed.

Gate: approved only, never done. Financial report record selection is High risk / Solo and remains
held for explicit human merge approval under D-032. TASK-008 is approved; no push, merge, deployment,
live automation, credential access or production-data access was performed by this reviewer.

## TASK-009 — REWORK · independent final Notes review · 2026-12-06

Reviewed task-009 against main, including WIP95647b7 and the uncommitted final Notes implementation,
contract, changed reference docs, CHANGELOG.md and TEST_REPORT.md. Fresh independent context; synthetic
fixtures only. No application/test/docs fixes made by reviewer. TASK-009 returns to status codex.

### Must-fix

1. **Newer note can be overwritten by an older queued note on retry.** In saveBillSheetNote, the new
   settings row is passed to persistUpsert before existing settings outbox operations have settled.
   That writer accepts the new row and then asynchronously calls flushOutbox, which replays the older
   settings snapshot afterward. Independently reproduced through the actual editor: fail settings
   writes with network error; save `OLD offline text`; restore network; edit the still-open textarea
   to `NEW recovered text`; click Save without manually flushing. Memory held NEW, server held OLD,
   outbox became empty; loadDB then restored OLD visibly. The modal also retained its waiting-to-sync
   message after the queue emptied (H1/H9 severity 3). This breaks retained edits/retry correctness;
   it is a single-session sequence, beyond the documented concurrent-device last-write-wins tradeoff.
   Fix the Notes call-site ordering so older queued settings cannot replay after a newer note write;
   retain unsaved textarea edits with explicit feedback if the prior queue cannot drain. Keep generic
   persistence/outbox architecture unchanged. Add regression coverage for OLD offline -> network recovery
   -> NEW edit/Save -> server reload, with no manual flush, plus retry while still offline and rejection.
   Current tests manually flush before verification and do not exercise the failing newer-edit path.

### Findings and independent evidence

- npm test -- --workers=1: **44 passed, 0 failed (25.4s)**. The extra independent retry scenario above
  failed outside the suite. Passing existing tests does not resolve that acceptance failure.
- Check-DocsConsistency.ps1: no drift; Verify-Decisions.ps1: **8/8** pointers pass; git diff --check: pass.
- Diff audit: notes are keyed to physical room/month in optional settings.config.billSheetNotes; escaped
  note text, textarea content and dataset attributes prevent markup execution. No new SQL/schema/auth
  or persistence-layer implementation. Owner guard prevents an editor opened by one account from writing
  after a session change. Existing single-row test stub now honors eq owner filters. Existing settings
  fields are spread into the new snapshot, and financial room/bill/payment records are untouched.
- Default/cleared/month-specific notes, vacant notes without phantom bills, server reload, account
  exclusion, rejected/offline feedback, and replay of an unchanged queued note pass the existing tests.
  The changed-note retry case remains blocked above. No broad concurrency guarantee is claimed.
- Reference audit: active-first and deterministic most-recent tenancy ordering, same-number history,
  valid zero/missing handling and exclusion of future readings are present. References never enter
  financial totals. Fixture worked example remains 6300 + 5160 + 1200 = 12660 billed; 6300 collected;
  6360 balance. Configured rent4000 remains separate from saved billed rent0.
- ui-design tier2 independent Chromium render: 360/390/768/1366/1600, all17 table columns enabled,
  escaped multiline notes and vacant reference row. Screenshots generated and individually viewed in
  C:/Users/DevLabs-Test/AppData/Local/Temp/task009-independent-final/: 360.png, 390.png, 768.png,
  1366.png, 1600.png, editor.png and print.png. Mobile cards contain content; no page-level horizontal
  overflow. Tablet table retains contained horizontal scrolling. Desktop all-column table fits at1366
  and1600. The report-only full-width rule leaves other tabs'1200px cap intact (also suite-verified).
- Editor measured16px textarea; Cancel/Save44px high and77.6/95.1px wide, with8px gap. Row note actions
  at least44px high. Visible focus rendered; initial textarea focus, Tab/ShiftTab loop, Escape and row
  focus return independently exercised. Labels and explicit empty-note help present. Print render retains
  multiline literal notes/references, hides editing controls/toast and uses aligned table layout.
- UI quick checks: layout/targets/labels/focus pass for changed controls; retry feedback fails above.
  No new color tokens or animation introduced. Fresh computed contrast audit,200% text zoom, long2000-
  character print pagination, physical devices and printers were not verified in this final pass; no
  blanket accessibility or device certification. Existing mobile totals presentation is unchanged.

Gate: **rework**, one persistence/retry must-fix. After scoped fix, affected regression/UI checks and
independent recheck are required. Any eventual approval is **approved**, held for explicit human merge
under D-032 due to financial-report context and note persistence, never done. No credentials, live data,
automation, push, merge or production write used/performed.

## TASK-009 — APPROVED, held for human merge · final recheck · 2026-12-06

The prior must-fix is resolved. saveBillSheetNote drains this owner's older queued settings before
mutating/writing a newer note. If the queue remains pending or replay is already in flight, it retains
unsaved textarea text, reenables Save and gives an explicit retry instruction. Owner is rechecked after
awaiting replay. This is a bounded caller ordering guard; the shared queue algorithm is unchanged.

Independently exercised OLD offline -> NEW while still failing -> recovery -> Save without manual flush
-> loadDB. Repeated for both network and server-rejection failures: NEW survived on the server/reload,
queue emptied and editor closed only after success. The failed intermediate attempt retained NEW in
the textarea and OLD in the existing queue. New regression covers this previously missing sequence.

A further truthful-status edge identified during finalization is also resolved: persistUpsert now returns
true only after its original successful server path, false after original error handling. Notes consumes
this acknowledgement instead of interpreting empty local storage as success. All other callers ignore
the return value (the two bulk-replace awaits also ignore it); existing queries, error classification,
queue handling and notifications remain unchanged. The contract/docs record this narrow exception.
Independently injected network failure plus QuotaExceededError for apt_outbox: editor/draft remained,
Save stayed enabled, queue was empty, status explicitly said cloud/offline storage not saved, and final
toast said Note not saved. Restored storage/network and retried: server reload retained the draft and
confirmed success. No unsupported offline-retention claim remained in the Notes UI.

Final independent verification:

- npm test -- --workers=1 tests/bill-sheet.spec.js tests/write-path.spec.js: **20 passed,0 failed (15.1s)**,
  including both new regressions and all existing writer/outbox/account/note/report cases. Earlier recheck
  focused13/0 (12.3s); prior independent full44/0 (25.4s). Builder final full46/0 (22.9s) inspected as
  recorded evidence; reviewer does not claim to have rerun that final full suite.
- Check-DocsConsistency: no drift; Verify-Decisions **8/8**; git diff --check passes.
- Independent computed new text contrasts: textarea/help17.74:1, status10.31:1, Cancel9.37:1,
  Save/Edit5.17:1; all exceed4.5:1. Visible focus and keyboard checks from the initial review remain
  applicable; no CSS changed in rework.
- Additional independent screenshots rendered and individually viewed in
  C:/Users/DevLabs-Test/AppData/Local/Temp/task009-independent-recheck/: network-pending.png,
  reject-pending.png, editor-360-text200.png and quota390.png. Errors retain the editor with recovery
  instructions, labels and visible actions. At360px/200% root text the modal is296px wide with no inner
  horizontal overflow; it uses existing vertical scrolling. Whole-page enlarged-text overflow remains
  outside this bounded editor check (previously documented baseline); no blanket zoom certification.
- Prior independently viewed mobile/desktop/17-column/print screenshots and checks remain applicable.
  There are no new UI/layout changes. Long-note print pagination, physical devices/printers remain
  pending human verification; inherited cross-device settings last-write-wins remains disclosed.

All TASK-009 acceptance criteria pass by combined code audit, independent checks and recorded builder
regression evidence. Notes remain distinct from bills/tenancy notes, room reference amounts are never
billed or totaled, no arithmetic/auth/schema change or live data use occurred. No must-fix remains.
UI quick checks for the new controls: pass. Notes retry/status heuristic finding is resolved.

Gate: **approved**, never done. TASK-009 is held for explicit human merge under D-032 because it touches
financial reporting and persisted notes plus the narrow writer acknowledgement. Only REVIEW.md and
TASK-009 status edited by reviewer; no application/test fix, credential access, live automation,
production write, push, merge or deployment performed.

## TASK-010 independent review — 2026-12-07 — REWORK

Reviewer: codex, fresh authorized review context. Branch task-010; uncommitted scoped diff against
main d087dfb. Read contract, AGENTS/CLAUDE/WORKFLOW, architecture/decisions, QA/SELF_REVIEW and builder
evidence. Tier2 ui-design rendered review performed independently with installed Playwright, local
fixture server and intercepted Supabase stub; all external requests blocked. No credentials/live data.
STATUS.md's appended pending-device evidence is required by QA.md and is appropriate evidence-only scope.

Must fix before approval:

1. **H5 severity3: phone-set widths become unsafe desktop widths on breakpoint change.** Reproduce
   with June2026 report, readings and room details enabled: at390px open Columns, set Tenant width220
   and Total Due64 (Tab commits each); resize to1366px without switching tabs or changing the month.
   applyBillSheetWidths measures other columns against mobile card/header geometry, installs fixed
   column widths, and never refreshes them when desktop CSS resumes. First-row Rent has clientWidth55
   versus scrollWidth61; Paid has52 versus61. Footer monetary values run together, moved-out/inactive
   badges spill into Tenant, and note actions are compressed. Custom-width minimum safety must apply
   to every displayed field after the mobile/desktop breakpoint changes, including fields left Auto.
   Preserve requested stable-key widths while measuring against desktop content; add a real viewport
   transition regression with no intervening rerender. A month/tab rerender currently repairs this,
   confirming why static-viewport screenshots and existing tests missed it.
2. **H7 severity2 / UI-design zoom check failed: new Columns panel does not reflow at200% text.**
   At360px viewport with document root font-size200%, its fieldset is378px wide and its content408px
   wide, so move controls extend beyond the panel/view. Make the added panel/rows reflow at enlarged
   text with accessible controls. Existing enlarged-text page-header overflow is outside this finding;
   no request to redesign unrelated navigation. Recheck bounded panel geometry and keyboard access.

Independent verification:

- npm test -- --workers=1: **49 passed,0 failed (25.8s)**. These passing tests do not cover finding1.
- Check-DocsConsistency: no drift. Verify-Decisions: **8/8**. git diff --check passes.
- Independently rendered and individually viewed screenshots in
  C:/Users/DevLabs-Test/AppData/Local/Temp/task010-independent-review/:
  review-360.png, review-390.png, review-768.png, review-1366.png, review-1600.png,
  review-print.png, review-custom.png, review-mobile-width-to-desktop.png,
  review-zoom200.png and review-320.png. A fixture-only A4 landscape PDF was also generated.
- Normal360/390/768/1366/1600 have no document horizontal overflow. At768 the1223px all-column table
  scrolls inside its702px wrapper. Desktop natural/desktop-sized custom widths show financial values,
  historical identities, vacancy/unbilled dashes, references and multiline notes without clipping.
  Printed custom layout clears fixed widths, hides actions, keeps moved Total Due first and its
  corresponding12660 footer value aligned. Physical printer output remains pending.
- Independent real header drag, Alt+Arrow and focus-visible checks performed; full suite independently
  exercised menu grip drag, move buttons, sort after drag, hidden/month/tab retention, Reset/Auto-fit,
  all-selected/no-optional cases and exact header/body/footer stable-key associations. Tenant220 survives
  tab rerender. Setting TotalDue64 on desktop expands safely to84. Native width fields/buttons measure
  at least44px high at normal text. Existing blue/control/text tokens retained; no new color values.
- Sort state clears when renderBillSheet replaces the table after a move; no wrong indexed sort is
  silently restored because this renderer does not invoke restoreSort. This matches prior bill-sheet
  rerender behavior. Clicking moved headers still sorts their actual current column. No global sort
  redesign required by this review.
- Independent snapshot comparison confirms db (including notes/settings) and stub write log unchanged
  by layout operations. Code diff changes report presentation and one scoped sort-click guard only;
  financial selection, arithmetic, persistence, outbox, reads/auth/schema remain unchanged. Worked
  fixture remains12660 billed,6300 collected,6360 balance. Existing report/note regressions all pass.
- UI quick checks: normal-size layout/targets/focus/labels/feedback pass; breakpoint safety and enlarged
  text panel reflow fail as above. No new loading/error/request state exists. Human checks for physical
  iOS/Android touch/drag, feel and printers remain pending in STATUS.md; long-note pagination inherited.

Verdict: **rework**, TASK-010 status returns to codex. Fix both findings and repeat affected/full checks,
then request independent recheck. Eventual approval remains held **approved**, never done, under D-032
because financial artifact alignment is protected. Reviewer edited only REVIEW.md and TASK-010 status;
no app/test changes, commit, push, merge, deployment or production operation performed.

## TASK-010 final independent recheck — 2026-12-07 — APPROVED (held)

Both must-fix findings are resolved in the final diff. applyBillSheetWidths avoids mobile card geometry;
the scoped matchMedia breakpoint listener rerenders only the active bill sheet when card/table modes
change. New disclosure/fieldset bounds and wrapping mobile control rows keep enlarged-text controls
inside the panel. No additional financial/data/persistence surface changed in rework. STATUS.md is
explicitly listed only for QA.md-required pending physical verification, consistent with its actual diff.

Independent verification of final code, using the isolated local fixture and external-network blocking:

- npm test -- --workers=1: **51 passed,0 failed (28.9s)**, including both new regressions. Docs check:
  no drift; Verify-Decisions **8/8**; git diff --check passes.
- Repeated the original390px Tenant220/TotalDue64 edit then1366px resize without month/tab action.
  Tenant remains220; TotalDue safely becomes84; **no tbody/footer cell has horizontal text overflow**,
  and no badge/note action spills. The table is1428px and remains contained in its report wrapper.
  Repeat transitions are also exercised by the passing new regression. Tab rerender keeps Tenant220.
- Repeated360px/root200% text: panel outer width288, clientWidth286, scrollWidth286. Labels wrap and
  move controls remain contained and usable. Existing enlarged-text header/page overflow remains
  inherited and outside this bounded fix; this is not a blanket application zoom certification.
- Independently rerendered and individually viewed final screenshots under
  C:/Users/DevLabs-Test/AppData/Local/Temp/task010-independent-recheck/:
  review-360.png, review-390.png, review-768.png, review-1366.png, review-1600.png,
  review-print.png, review-custom.png, review-mobile-width-to-desktop.png,
  review-zoom200.png and review-320.png. Final normal-size mobile captures wait for the existing
  table-label observer after breakpoint rendering; field labels are present and correctly associated.
  Normal320/360/390 have no document horizontal overflow; tablet overflow remains contained. Desktop
  financial amounts/reference dates and multiline notes remain readable, with mandatory identities.
- Real header drag, Alt+Arrow retained focus/solid visible outline, desktop width edit, sorting after
  drag and no-write snapshot checks repeated independently. Full51-case suite also verifies menu drag,
  move buttons, keyboard, reset/fit, hidden/reference/month/tab retention and exact financial cell keys.
  Screen-only fixed widths clear for print, moved Total Due remains first with its12660 total, and note
  controls/layout controls remain hidden. Printed layout independently viewed; printer hardware pending.
- New controls retain existing tokens. Calculated text/control contrast: blue/white5.17:1,
  blue/g50 background4.95:1, g700/g50 background9.86:1, g500/g50 background4.63:1; AA text passes.
  Normal-size buttons/width fields are >=44px high; full keyboard alternatives, labels and live feedback
  remain. No motion or new request/loading/error states were added. UI quick checks: pass for scope.
- db including settings/notes and stub write log remain byte-identical after layout operations; worked
  fixture remains12660 billed,6300 collected,6360 balance. Final diff still excludes billing arithmetic,
  auth/scoping, persistence/outbox/schema and production data. No new heuristic issue remains.

All TASK-010 acceptance criteria pass by final diff inspection, independent rendered/interaction QA
and51-case regression verification. Physical iOS Safari/Android Chrome interaction, printer output and
long-note pagination limitations remain honestly pending/disclosed; session-only layout resets on reload.

Gate: **approved**, never done. TASK-010 remains held for explicit human integration under D-032 because
financial artifact alignment is protected. This fresh-context same-provider review satisfies the role
separation; same-provider correlated blind spots remain possible. Reviewer changed only REVIEW.md and
TASK-010 status; no app/test fixes, credential access, live writes, commit/push/merge or deployment.

## TASK-011 independent review — 2026-12-07 — APPROVED (held)

Reviewed task-011 uncommitted diff against main fc2dccc in a fresh authorized context. Read contract,
CLAUDE.md/AGENTS.md/WORKFLOW.md, relevant architecture/data/decision sources, prior REVIEW.md and builder
CHANGELOG/TEST_REPORT evidence. UI skill tier2 applied against the task's existing design brief.
No must-fix finding. All acceptance criteria pass within the disclosed fixture/headless scope.

Independent verification:

- npm test -- --workers=1: **62 passed,0 failed (39.9s)**. Check-DocsConsistency: no drift;
  Verify-Decisions: **8/8**; git diff --check passes. Existing billing/read/write/account safety
  regressions and new optional-fields/preference cases pass. Only scoped files changed.
- Due date uses unchanged dueDateInfo for saved bills; June2026 -> Jul5,2026 and December2026 ->
  Jan5,2027. No-bill/vacant dates are dashes. Security deposit is exact row rooms.deposit, excludes
  advance, retains zero, and shows missing/null/empty/invalid/vacant values absent. Historical row
  cannot borrow another tenancy's deposit. Reference label/footer dash prevents treating it as rent
  or a monthly total; this is configured tenancy data, not a historical snapshot.
- Additional independent scratch browser (not the implementation test code) rendered moved-out Ben
  deposit0, replacement same-number tenancy9900, Ana deposit7000 despite advance9000, vacancy103
  deposit absent. Actual doLogout/doLogin switching plus reload restored first account's deposit
  selection, hidden Room rent, order and180px width; second account began with default selections,
  order and auto width. First account's serialized settings remained unchanged by second-account
  changes. Browser had zero page errors, zero stub writes and byte-identical db after returning.
- Full suite verifies independent Room rent/Last reading controls and master preservation; saved
  optional selections, stable order/width, vacancy/details flags, no month/year/notes/records in
  preferences; unknown/duplicate keys, new columns, invalid widths, malformed/versioned data,
  mandatory identities and fresh-account reset. Restore sanitizes data against BILL_SHEET_COLUMNS;
  save requires current authenticated preference owner. getItem denial falls back visibly and
  setItem/quota denial explicitly reports not saved. Confirmed local success alone reports saved.
- Full independent suite exercised real header/menu drag, Alt+Arrow, native checkbox keyboard/focus,
  sorting, arbitrary header/body/footer key alignment, Auto-fit/Reset and print. Optional due/deposit
  selection/width/order remain associated with the correct field through hiding/month/tab/reload.
  Worked suite totals remain12660 billed,6300 collected,6360 balance. Scratch two-bill example remains
 11460 billed,6300 collected,5160 balance with all toggles/layout/account roundtrips; deposits excluded.
- Independently generated and individually viewed eight scratch screenshots in
  C:/Users/DevLabs-Test/AppData/Local/Temp/task011-independent-review/:
  review-320.png, review-360.png, review-390.png, review-768.png, review-1366.png, review-1600.png,
  review-print.png and review-200.png. Also viewed independently rerun suite screenshot
  test-results/bill-sheet-saved-display-p-1e287--setItem-failure-truthfully-chromium/preferences-not-saved-390.png.
  New fields/mobile labels and saved/not-saved feedback remain readable. Normal320..1600 have no
  document overflow; wide tables scroll within report wrapper. At360/root200%, Columns panel
  clientWidth286 equals scrollWidth286; controls/hints/status wrap within their panel.
- UI quick checks pass for changed scope: existing tokens/native controls, Print hierarchy,
  explicit reference/master labels, keyboard feedback/focus, >=44px changed label targets, no new
  color values; independently rerun computed hint contrast meets4.5:1. Read-only missing/zero/
  historical/unbilled states, success and local-storage error states covered. No new network/loading,
  destructive or animation state. Heuristic pass H1..H10: no new severity1..4 issue identified.
  Whole-page enlarged-text header overflow is inherited/outside scope; no global AA claim is made.

Security and scope: financial calculations, auth functions, scoped cloud reads/writers, outbox, schema,
notes and production configuration unchanged. Account-keyed localStorage contains only display choices;
no financial/cloud writes or additional external origins. Diff and source tracing satisfy hard rules.
FEATURES/DATA_MODEL describe device-only persistence and tenancy-reference semantics; earlier append-only
page-session build evidence is explicitly superseded by the saved-settings extension.

Limits: the eight saved-preference tests and scratch browser block service workers, deliberately keeping
reload on intercepted fixture HTML/CDN double. This is a valid focused test of preferences, not evidence
for deployed/offline PWA cache/update behavior; production service worker remains unchanged. Existing
SRI/CDN substitution is the project's documented fixture tradeoff. Physical iOS Safari/Android Chrome,
real printer output/feel, offline PWA reload/cache behavior and long-note pagination remain pending or
inherited limitations. Dark mode/reduced motion not separately verified; no related change introduced.

Gate: **approved**, never done, held for explicit human release under D-032 because report financial
identity/alignment is protected and this is a High/Solo task. Fresh same-provider review satisfies role
separation; correlated blind spots remain possible. Reviewer edited only REVIEW.md and TASK-011 status.
No code/test fixes, credential access, live data operation, commit, push, merge or deployment performed.

## TASK-011 cloud revision independent review — 2026-12-07 — REWORK

Reviewed main fc2dccc..task-011 working tree, including cloud extension after4b765ba, in a fresh
authorized context. Prior device-only approval does not cover this revision. Read project workflow,
contract, relevant architecture/data/decisions and evidence; applied UI tier2 and Supabase skills.

Must fix (P1), stable anchors saveBillSheetNote / saveBillSheetNoteNow:
The new serialized Notes callback reads the current editor only after waiting for a preference write.
It does not capture the submitted form/room/text or disable Save/show progress at submission. A user
can cancel the queued editor and open another room; the callback then saves the replacement editor's
unsubmitted text to the replacement room, closes it, and reports Note saved. This violates Notes
preservation, user control and truthful feedback (H1/H3/H5 severity3).

Independent reproduction using scratch Playwright with the existing fixture double, blocked service
workers and no external Supabase traffic: hold a preference settings upsert; submit room101 June2026
text Submitted room101 note; observe Save still enabled and empty note status; Cancel; open room102;
type Unsubmitted room102 private draft without submitting; release preference write. Server fixture
contains only room102's unsubmitted draft, room101's submitted note is lost, replacement modal closes,
and final toast is Note saved. Zero page errors. Scratch reproduction and screenshot:
C:/Users/DevLabs-Test/AppData/Local/Temp/task011-cloud-review.cjs and task011-cloud-wrong-note.png.
Capture submission identity/text and immediate in-flight feedback before enqueueing, then guard the
original editor/session across waits; cancel/replacement must never cause a replacement draft write
or replacement UI mutation. Add this exact regression and repeat affected/full verification.

Independent verification on reviewed final code: npm test -- --workers=1 **61 passed,0 failed(42.1s)**;
Check-DocsConsistency no drift; Verify-Decisions **8/8**; git diff --check passes. Passing suite covers
fresh second browser/reload, ignored obsolete local preferences, sanitization, delayed coalescing,
Notes/preference ordering, offline older snapshot drain, dirty refresh, account switch and reject/quota.
Those existing cases do not cover the reproduced queued-editor replacement interaction.

Independently viewed screenshots from this rerun: test-results/bill-sheet-cloud-display-p-f6016-e-status-
is-truthful-reject-chromium/cloud-reject-390.png, bill-sheet-cloud-display-p-4c9ae-s-is-truthful-network-
quota-chromium/cloud-network-quota-390.png, and bill-sheet-new-optional-fi-0ae3e-ues-and-responsive-controls-
chromium/optional-1366.png. Changed sync/error copy and Retry remain readable; quota final toast correctly
says not saved; desktop optional identities/reference cells and synced feedback align. Passing runner
also performs keyboard,320..1600 reflow,200% Columns panel,contrast and print checks; remaining screenshots
were generated but not visually inspected in this review. The independent scratch browser verified the
failed delayed Note interaction at390px. No blanket UI pass while that failure remains.

Cloud source/versioned display-only config, current-account preference state checks, scoped writer and
outbox drain appear consistent with the contract. No schema/auth/generic writer modification. Existing
whole-settings-row cross-device/rate-editor last-write-wins and keep-page-open memory draft limits are
explicitly disclosed and acceptable within the approved bounded contract; they do not excuse the new
local editor regression. No live cloud, physical device/printer or PWA cache verification performed.

Verdict: **rework**, TASK-011 returned to status: codex. After fixes, a fresh recheck is required; any
approval remains **approved**, never done, held for human integration under D-032. Reviewer changed only
REVIEW.md and TASK-011 status; no fixes, production/credential access, commit, push, merge or deployment.

## TASK-011 cloud revision recheck — 2026-12-07 — APPROVED (held)

Independently reviewed final Notes rework and two added regressions in the same fresh review context.
The previous P1 is resolved. saveBillSheetNote now captures original form/text/button/status before
queueing, checks its owner immediately, disables Save and announces Saving note immediately. The worker
checks original form identity and open state before starting and after awaits; completion cannot read,
close or alter a replacement editor. No remaining must-fix identified in the bounded final diff.

Repeated independent original reproduction with scratch task011-cloud-recheck.cjs: held preference
write, submitted101, observed disabled Save and Saving note, canceled/opened102/typed unsubmitted draft,
released. No Notes entry written, replacement overlay remains open, its exact text is retained, Save
enabled, no status/toast falsely reports saved, zero page errors. Independently captured and viewed
C:/Users/DevLabs-Test/AppData/Local/Temp/task011-cloud-queued-saving-fixed.png and
task011-cloud-replacement-fixed.png at390px; pending progress and retained replacement draft are readable.
Full-suite second new regression also proves an already-started original101 write saves only its captured
101 text and cannot close/change the new102 editor. Existing invalid-owner submission behavior passes.

Independent final npm test -- --workers=1: **63 passed,0 failed(42.0s)**. Docs consistency: no drift;
Verify-Decisions **8/8**; git diff --check passes. All cloud synchronization, queue/rejection/quota,
keyboard/native focus, optional date/deposit/room-reference identities, financial preservation and
account-scoping cases pass on final code. Reviewed these tests against the contract; fresh second
context restoration uses acknowledged fixture settings rather than local cached preferences.

Expanded independent visual inspection to all optional-field screenshots generated by this final rerun:
test-results/bill-sheet-new-optional-fi-0ae3e-ues-and-responsive-controls-chromium/optional-320.png,
optional-360.png, optional-390.png, optional-768.png, optional-1600.png, optional-print.png and
optional-zoom200.png. Together with prior inspected1366 and reject/quota390 captures, these verify the
changed report controls and feedback fit existing tokens/hierarchy, mobile reference labels remain
readable, numeric/total field associations survive layout, print hides controls, and200% Columns panel
remains contained. Automated final checks verify no normal-size document overflow,44px targets,keyboard
and hint contrast>=4.5:1. Wider tables scroll within the report; inherited whole-page enlarged-text
header overflow remains disclosed. UI quick checks pass for scope; earlier H1/H3/H5 finding resolved.

All acceptance criteria pass within fixture/headless verification. Existing whole-settings-row
last-write-wins across concurrent devices/rate editors and newer offline draft keep-page-open limit
are documented accepted contract limits. Physical iOS/Android, actual printer output, live production
cloud/device synchronization and deployed PWA cache/update behavior remain unverified; tests use the
documented CDN double/SRI substitution and service-worker block for reload determinism. No claim of
real-time collaboration, field-level conflict resolution or global application accessibility is made.

Gate: **approved**, never done. Held for explicit human integration under D-032 because settings
persistence and financial artifact identity are protected. This supersedes the immediately preceding
cloud rework verdict only after the verified fix. Same-provider review is a separate authorized context;
correlated blind spots remain possible. Reviewer changed only REVIEW.md and TASK-011 status. No app/test
fix, credential/live data access, commit, push, merge or deployment performed.

## TASK-012 independent local Phase 1 review — 2026-12-07 — REWORK

Fresh independent context, task-012 uncommitted against main8dec264. Reviewed TASK-012,
PLAN, compatibility proposal, application diff, fixture/test changes and builder evidence under
CLAUDE/WORKFLOW and the required ui-design (tier2) / Supabase skills. Review scope is LOCAL only.
No deployed-schema verification, credentials, real account/notes access, migration, commit, push,
merge or deployment. Reviewer changes only this entry and TASK-012 status.

Must-fix findings:

1. P1 — Property acceptance fixture/evidence contradicts confirmed included residential water.
   Stable anchors: tests/support/phase1-fixtures.js terms; tests/phase1.spec.js worked bills;
   TEST_REPORT.md TASK-012 Worked financial examples; docs/PHASE1_COMPATIBILITY.md explicit examples.
   propertyRows() gives ordinary residential terms water150. Independently booting that fixture and
   computeBill('R01','2026-12',100,150,2) returns rent3750 + electricity1100 + water300 = total5150.
   The confirmed property arrangement includes residential water, so this property scenario must
   have water0 and total4850, with away:false. R09 needs the same explicit assertion. Configure the
   property fixture accordingly, retain charged-water coverage in a separately explicit synthetic
   override, and append corrected worked examples (including confirmed-carry totals) without
   rewriting append-only logs. Preserve historical November bill values and baseline records.
   This is an acceptance/evidence failure; do not install account/property defaults in application code.

2. P2 — Future caretaker arrangement falsely advertises free rent before its effective month.
   Stable anchors: renderTenants card/rentLabel; occupancyLabel; isCaretaker display callers.
   Independent reproduction: fixture boot; fix clock2026-12-07; openManagementModal('R17'); set
   effective2027-01 and stay caretaker; Save; close. Current tenant card immediately says
   'Free rent' and 'Occupied · Caretaker', while computeBill('R17','2026-12',0,50,2).rent is10000.
   renderTenants chooses currentTerms, then overrides them using managementOf(r).stay, which is
   already the future stay. The future caretaker state also leaks through occupancyLabel/current
   badges. Make current financial/stay presentation use effective terms; any future designation
   shown alongside current status must be clearly labeled with its effective date. Audit other
   current caretaker display callers, and add a date-boundary regression asserting the visible
   December rent/stay remains regular10000 while January billing/presentation becomes caretaker/free.
   Screenshot independently captured and viewed:
   C:/Users/DevLabs-Test/AppData/Local/Temp/task012-review-future-caretaker.png.
   H1/H2 severity3: the current card contradicts the amount the landlord must collect.

Independent verification:
- Exact npm test -- --workers=1:83 passed,0 failed (runner duration1.0m). Passing existing tests do
  not satisfy the two missing assertions above. Ad hoc browser reproduction had0 page errors.
- Check-DocsConsistency.ps1: no drift. Verify-Decisions.ps1:10/10. git diff --check: pass.
- Audited metadata validation/fallback, opaque rooms.data retention, opt-in/no login setup, baseline
  exclusion, saved legacy bill protection, per-bill snapshots, billing/Quick Entry, repricing exclusions,
  historic label snapshots, current/history and reserved eligibility, transfer/settlement refusal,
  per-row writer acknowledgements, existing ownership/read-error/outbox paths and settings save lane.
  No additional confirmed must-fix in these paths. The generic writer/auth and concurrent whole-settings
  row limitations remain documented; this review does not certify new transaction/allocation behavior.
- Fixture tests retain account21 room records/18 bills/7 receipts28250,8 cross-fixture orphan receipts,
  old R13 Reymart bill/payment, current R15 identity, explicit R03/R14/C03 vacancies, R06/R13 reservations,
  R04/R06 context-only reported amounts and R08 reminder. These are synthetic assertions, not verified
  production counts or inferred receipts. C03 'Salon' remains visibly in the vacant group with an
  explicit vacancy badge; it is not made bill eligible or presented as a current occupied tenant.

Independent rendered UI: used the project's installed Chromium/Playwright with Supabase double and
service workers blocked; the full run independently renders320/360/390/768/1366/1600 plus200% and print.
Personally viewed these images in that new run's output:
 test-results/phase1-rendered-management-7c4de--print-fit-supported-widths-chromium/
 management-320.png, management-360.png, management-1366.png, management-bottom-200.png,
 tenants-390.png, billing-390.png, schedules-desktop.png, bill-print.png;
 test-results/phase1-missing-metadata-co-9d82a--never-writes-fake-fallback-chromium/rejected-save.png.
The management form reflows, labels remain visible, enlarged Save stays reachable by modal scrolling,
zero water is independent from away, R17 schedule/deadline remain distinct and print preserves11100.
The rejected draft and global NOT saved badge are visible. Current/history hierarchy and primary
Manage action fit the existing UI. No blanket UI pass because of finding2. Other generated screenshots
were not personally inspected. Full keyboard/modal/screen-reader audit, real iOS/Android, printer
pagination/feel and live cloud/PWA compatibility remain unverified; inherited small legacy buttons
and enlarged whole-page header behavior are outside this bounded form verification.

Verdict: REWORK, TASK-012 status: codex. Both findings require correction and independent recheck.
Any later approval is approved (held), NEVER done: metadata persistence and financial behavior are
red-zone under D-032. Release also remains separately held for authorized exact deployed columns,
types/defaults/constraints/policies/grants and rooms.data ownership inspection, separately approved
additive migration, baseline reconciliation, physical mobile/printer QA and human integration approval.
The SQL in docs/PHASE1_COMPATIBILITY.md is a proposal only; nullable management/arrangement columns
are not verified or released. No production action is authorized by this review.

## TASK-012 local Phase 1 recheck — 2026-12-07 — APPROVED (held, local only)

Rechecked the two must-fix findings in the existing independent context after builder rework.
Both are resolved; no remaining must-fix identified within the local implementation contract.
This verdict supersedes the preceding TASK-012 rework only for the reviewed final changes.

Property fixture terms now explicitly have included residential water0. Both R01 and R09 independently
compute3750 rent +1100 electricity +0 water +0 WiFi =4850, away:false. Historical November bills remain
unchanged. Charged water150/person is a separately explicit override regression returning5150.
The appended TEST_REPORT correction supersedes the old property5150/10900 examples and correctly
states confirmed carry4850+5750=10600; compatibility examples now state included residential water.
No property rates or names were inserted into global application defaults.

currentStay now selects the effective Manila-current month's terms. occupancyLabel, isCaretaker and
tenant rentLabel use that result; billing continues using its selected-period arrangement snapshot.
Independently repeated the original390px reproduction with clock2026-12-07 and a2027-01 caretaker
arrangement: December card says10000/month and Occupied Regular; advancing to2027-01-01 shows Free rent
and Occupied Caretaker. Captured and personally viewed:
 C:/Users/DevLabs-Test/AppData/Local/Temp/task012-review-fixed-dec.png
 C:/Users/DevLabs-Test/AppData/Local/Temp/task012-review-fixed-jan.png
Additional ad hoc adverse checks: a February regular arrangement cannot displace January caretaker;
no effective opt-in terms safely uses legacy room type; legacy caretaker and null input handled.
No page errors in independent browser reproduction. Audited currentStay/isCaretaker/occupancyLabel
callers; no remaining early future-stay override in current tenant/room presentation.

Independent final exact npm test -- --workers=1:84 passed,0 failed (runner1.6m).
Check-DocsConsistency: no drift; Verify-Decisions:10/10; git diff --check: pass.
Passing tests retain the read-error, ownership, outbox, queue/rejection, settings-lane, historical
identity, eligibility, legacy account and snapshot regressions described in the first review.
The date-pinned caretaker regression now checks both visible rent/status states and billing arithmetic.
Personally viewed final rerun management-360.png, tenants-390.png and schedules-desktop.png under
 test-results/phase1-rendered-management-7c4de--print-fit-supported-widths-chromium/.
Together with independently viewed320/1366/200%/print/error images from the original run and the new
December/January captures, bounded UI quick checks pass; the prior H1/H2 finding is resolved.
Remaining real-device, printer, full keyboard/screen-reader/modal audit, inherited legacy control and
whole-page enlarged-header limitations remain as recorded; uninspected generated images are not
claimed visually verified. No new global accessibility or live synchronization claim is made.

Gate: approved, NEVER done, held under D-032 because metadata persistence and financial behavior are
protected. This approves the LOCAL implementation and fixture evidence only. Before release, obtain
separately authorized exact deployed schema-only evidence (columns/types/defaults/constraints/grants/
RLS and unknown rooms.data ownership), separately approve/generate/apply the narrow additive migration,
reconcile authorized account baseline/counts, complete pending physical mobile/printer QA and obtain
human integration approval. Proposed nullable management/arrangement columns remain unverified and
unreleased. User-reported seven-table RLS,8 orphan receipts and21/18/7/28250 account baseline remain
reported facts, not independently verified production evidence. Phase2/3 remain plans only.
Reviewer edited only REVIEW.md and TASK-012 status. No credential/production access, code/test fix,
migration, commit, push, merge or deployment occurred during review.


## TASK-013 independent readiness review — 2026-12-07 — APPROVED (held, artifacts only)

Fresh independent context on task-013 against immutable9866484. Reviewed TASK-013, the public
readiness packet, all three SQL artifacts, immutable old-client tests, builder evidence and the
explicitly supplied private source/preview. Applied CLAUDE/WORKFLOW and Supabase security checks.
No remaining must-fix identified within the readiness-only contract. This is NOT approval to execute
a migration, configure an account, merge, deploy or activate billing. Phase2/3 remain plans only.

Manual SQL inspection: $guard$ refuses existing target columns, altered rooms.data type/nullability/
literal default, non-bypass snapshot roles and a different owner-only seven-table RLS contract.
The whole-file transaction takes bounded locks before snapshots; SHARE locks block writes on the
other five tables, with ACCESS EXCLUSIVE on rooms/bills. Its only persistent mutation is adding
nullable JSONB management/arrangement without defaults. Temporary full-row snapshots and both
EXCEPT ALL directions preserve all original seven-table rows, owners, financial references and opaque
values; original column/default/ACL, table owner/RLS/ACL, policy, constraint and index comparisons
abort on differences. New values must remain SQL NULL. No backfill, persistent snapshot/function,
security repair, drop, grant, policy or financial write is introduced. PostgreSQL parsing/execution
was NOT performed; deployed-version/catalog compatibility and transaction behavior remain unverified.

Read-only pre/post scripts use a private NULL-by-default UUID parameter and explicitly flag missing
owner evidence. They cover seven-table owner counts/payment totals, database-wide missing versus
cross-owner references, opaque-data SQL-null markers/hashes, original-row SHA-256 fingerprints and
security/default/constraint metadata. Only additive fields are removed from original-row fingerprints.
Privileged visibility, identical owner parameters and a maintenance window are required for meaningful
comparison. Reported production aggregates/security facts remain owner-supplied, not independently
verified. Backup/PITR availability, isolated recovery proof, abort/uncertain-commit inspection and
leaving unused additive columns as rollback are explicit. Canonical-schema rerun and blind Restore
are prohibited by the packet.

Private review: independently compared the authorized supplied export with the corrected private
JSON/Markdown preview outside Git/vault. Exact source checksum, all room IDs, opaque values, notes
hashes and typed existing references match; reviewed due-day candidates remain candidates. Latest
occupancy/current-history distinctions, reserved/vacant exclusion, separate reminder/move-in dates,
unknown rental dates and prospective terms are retained without fabricated receipts or carry.
Rechecked builder clarifications: unknown away is explicit, deposit pending is separate from payment,
and the obsolete inferred-occupancy flag is corrected. All write-readiness flags are false; exact
owner UUID/effective period remain absent. No private identifiers, notes or tenant values are copied
into this review. The preview is NOT a write payload or configuration approval.

Independent verification:
- npm test -- --workers=1 tests/older-client-compatibility.spec.js:3 passed,0 failed (3.7s).
- npm test -- --workers=1:87 passed,0 failed (runner1.1m).
- Check-DocsConsistency: no drift; Verify-Decisions:10/10; git diff --check: pass.
- index.html and supabase-schema.sql unchanged against9866484; task-012 still points to9866484.
- Actual8dec264 HTML runs against the fixture double with null/populated metadata and eight opaque
  rows. Owner-filtered reads make no writes; one ordinary room-edit payload retains loaded unknown
  fields; other fixture rows/financial values remain exact and outbox empty. Stub row replacement
  proves submitted payload/browser retention only, not database RLS, PostgREST omitted-column
  behavior, schema cache, stale queued clients or concurrent writes.
- The third regression confirms null rental day is invalid and empty terms fall back to legacy
  billing/due date. This is a verified CONFIGURATION/DEPLOYMENT BLOCKER, never a safe billing hold.
  No application fix or inferred date is authorized by readiness work. No new UI/device/printer pass
  is claimed; this change contains no application/UI edit and earlier physical QA holds remain.

Gate: approved, NEVER done, under D-032. Approval covers readiness artifacts and bounded fixture/
private-preview evidence only. Migration execution stays blocked pending separate exact-SQL approval,
authorized exact deployed-version/schema/security inspection, protected backup and isolated recovery
proof, fresh private before/after evidence and real API/two-owner compatibility checks. Account
configuration/deployment additionally require exact owner/effective terms, unresolved date/away/rate
decisions, reviewed safe behavior for unknown/no-rent dates, stale client/outbox reconciliation,
physical device/printer QA and separate human integration/release approval. No production query,
credential access, migration, account write, commit, push, merge or deployment occurred in this review.

Reviewer edits are limited to this REVIEW.md entry and TASK-013 status. TASK-012 status is also
reconciled from review to approved solely from its already recorded final local approval at9866484;
that bookkeeping does not broaden its approval or alter its original commit/branch.

## TASK-014 independent unconfigured rental-date hold review — 2026-12-07 — REWORK

Fresh independent context, task-014 uncommitted working tree against 5e77765 plus untracked
tests/rental-hold.spec.js and docs/sql/nonprod/*. Reviewed TASK-014, the CHANGELOG/TEST_REPORT
entries, the full diff and the hold, display, save, recompute, payment, reminder, overdue, Quick
Entry, Generate All, Bill Sheet and dashboard paths in index.html. No credentials, private data,
docker containers, production access, commit, push, merge or deployment. Reviewer changes only
this entry and the TASK-014 status line.

What holds: rentalUnresolved()/billingHeld() correctly hold rent-bearing null-day terms and empty
terms; the newest applicable term wins (an older day-configured term never leaks forward, a newer
null-day term holds); saved bills bypass the hold and re-save unchanged; computeBill null is guarded
in updateBillRow, saveSingleBill, saveQuickEntry/generateAllBills (saveBill(null) is a no-op) and
renderBilling (held rooms return before preview use); generateAllBills skips rooms with no input;
openQuickEntry excludes held rooms and lists them escaped in #qe-held. dueDateInfo().due null is
only reached for arrangement bills, whose callers (payment modal, reminder, Bill Sheet) use
dateLabel/badge; getOverdueBills excludes arrangement bills. arrangementOf accepts rentalDue null
only for null-day no-rent terms. Rate recompute/repricedParts already exclude managed rooms.
Legacy unmanaged arithmetic and due dates unchanged; reserved/vacant never billed. No change to
persistUpsert/persistDelete, outbox, classifyWriteError, loadDB or auth; writes stay per-row and
user_id-scoped; management save still reports "Saved to cloud." only on acceptance. New HTML
escapes room number/tenant; rentalDay in the tenant label is a validated integer.

Must-fix findings:

1. P1 — Independently configured electricity obligations are held for rent-bearing unresolved terms.
   Stable anchors: index.html rentalUnresolved, billingHeld, computeBill, renderBilling held card,
   openQuickEntry. Scenario: R08 terms {fixed 3750, electricity 22, readingDay 25,
   electricityDay any, rentalDay null}; December 2026 readings 100 -> 150. computeBill returns
   null and the held card has no meter inputs, so the configured 50 x 22 = 1,100 electricity
   charge cannot be billed and the December reading cannot be recorded at all. With no retroactive
   billing, that consumption is later either lost (next prev reading entered as the held month's
   end) or merged into one later month. Every valid terms entry requires an electricity rate and
   reading day, so electricity here IS independently configured; preserving it only for free/
   caretaker terms is not a reasonable reading of "preserve independently configured electricity
   obligations". Required: either bill electricity (and a recorded reading) for rent-bearing
   unresolved terms while rent stays explicitly held as "Not configured" (never a silent 0, never
   the legacy rent/5th, with a reviewed way to add rent once the day is confirmed), or obtain and
   record an explicit human decision accepting the full hold, including how held-month readings and
   electricity are handled. This is a product decision: the builder must not guess; ask the human
   first. Add worked examples to TEST_REPORT.md for whichever behavior is chosen (Hard Rule 7).

2. P2 — The dashboard acceptance criterion has no real regression test.
   Stable anchors: tests/rental-hold.spec.js "Not configured shows on tenant card and bill sheet
   due column; dashboard does not demand a held bill"; index.html renderNotices. The test
   recomputes its own copy of the predicate (billEligible && !rentalUnresolved) in page.evaluate
   instead of rendering the dashboard, so it would pass even if renderNotices still demanded a bill
   for R08/R05. Add a test that renders the dashboard (clock fixed so the previous/current month
   reminder fires) and asserts the missing-bill notice omits held rooms while still naming an
   ordinary unbilled room.

Should-fix:

- Periods before a managed room's first term still use legacy rent and the legacy 5th
  (termsFor null -> rentalUnresolved false -> legacy branch), e.g. terms only
  [{from 2027-01, rentalDay null}] bills December 2026 at room.rent due the 5th. This matches the
  approved D-008 prospective design, but empty-terms rooms are held for ALL unbilled periods,
  including historical ones. Record the intended pre-term behavior in docs/DATA_MODEL.md and
  docs/DECISIONS.md and add a boundary test.
- renderTenants: an empty-terms managed room shows legacy rent ("₱X/mo") next to "Rental due: Not
  configured"; show the rent as not configured too.
- renderDashboard room table shows held rooms as "No bill generated" with a Generate button and
  counts them in the Bills Generated denominator; show "On hold · Rental due: Not configured".
- Add a docs/DECISIONS.md entry for the hold semantics (no bill at all vs partial bill) once item 1
  is decided.
- noRentDue/rentalUnresolved/renderTenants fall back to the room's current management stay for
  terms lacking a frozen stay; that can be a future stay (same class as the TASK-012 P2 finding).
- docs/sql/nonprod evidence is candid about its limits (synthetic data, local PostgreSQL 17.12 vs
  reported 17.11, auth.uid() replaced, migration run as postgres, no hosted backup/PITR, no
  GoTrue/browser/service-worker clients, no stale queues, confirmed last-write-wins overwrite by a
  client resubmitting management:null). But it commits no raw run output, the docker/psql command
  sequence is not reproducible from the README, the script's usage line names api-test.js rather
  than phase1-api-compat.js, and it exercises supabase-js query shapes, not index.html itself. The
  pass counts are builder-attested and were not re-executed in this review (containers left
  untouched as instructed). Commit run logs or a reproducible runbook before claiming this as
  production-approval evidence.

Independent verification:
- npx playwright test --workers=1 --reporter=line: 94 passed, 0 failed (1.6m), against the
  already-running static server on 127.0.0.1:4173.
- tools/Check-DocsConsistency.ps1: no drift. git diff --check: pass (untracked files also clean).
- Code-level checks above were by reading the stable anchors; the electricity and pre-term findings
  are derived directly from computeBill/rentalUnresolved control flow.

Gate: rework. TASK-014 returns to status codex. Even after rework this task is red-zone (billing
arithmetic, bill generation, Phase 1 persistence shape) and can land only as approved (held human
merge) under D-032, never done. No production migration, configuration or deployment is authorized.

## TASK-014 independent re-review after D-049 rework — 2026-12-07 — REWORK

Fresh independent context, task-014 uncommitted working tree against 5e77765 plus untracked
tests/rental-hold.spec.js and docs/sql/nonprod/**. Reviewed TASK-014, the previous REWORK entry,
the CHANGELOG/TEST_REPORT rework entries, D-049, the full diff and the hold, snapshot, validation,
compute, save, Generate All, Quick Entry, payment, reminder, print, ledger, Bill Sheet, reports,
tenant and dashboard paths in index.html. No credentials, private data, docker containers,
production access, commit, push, merge or deployment. Reviewer changes only this entry and the
TASK-014 status line.

What holds:
- Previous must-fix 1 is resolved per D-049. rentHeldTerms() bills R08 (fixed 3750, rentalDay
  null, water 150, WiFi 300; 100 -> 150) as electricity 1100 + water 300 + WiFi 300 = 1700 with
  rent 0 excluded, arrangement rentHeld true, rentalDue null, reading 2026-12-25; the reading is
  recorded. billingHeld() is now empty-terms only. phase1Snapshot returns a saved bill's own
  arrangement, so configuring a day later never adds rent to an existing held bill automatically.
- arrangementOf: every TASK-012 bill (valid rentalDue date, no rentHeld) still validates; null
  rentalDue requires a null terms day and rentHeld exactly when the terms are rent-bearing, with
  noRentDue evaluated on the same terms.stay-or-stay value phase1Snapshot used. No legitimate saved
  bill falls back to legacy display or due date.
- Rent display: billing grid summary (preview and saved), printed rent row, ledger statement and
  Bill Sheet rent cell/reference use rentText()/"Not configured"; no held bill shows rent as a
  money amount. Reminder for a held bill uses the arrangement notice ("Rental schedule: Not
  configured. Rent held ..."), never "was due"; getOverdueBills excludes arrangement bills.
- Carry-forward and status: totalDue/balance exclude held rent, so prevBalance carries only real
  charges; recalcBill/retotalBill operate on stored components unchanged.
- Months before the first term keep legacy billing (R07 Dec 2026 rent 3750, no arrangement);
  boundary test present. Legacy unmanaged arithmetic and 5th-day dates unchanged; reserved/vacant
  never billed; historical R10 Nov bill re-saves identically.
- No change to persistUpsert/persistDelete, outbox, classifyWriteError, loadDB or auth; writes stay
  per-row and user_id-scoped (asserted in tests); saveSingleBill toasts only on acceptance and the
  management form reports "Saved to cloud." only on acceptance (Hard Rule 6). New HTML escapes room
  number/tenant; onclick ids follow the existing r.id pattern.
- Dashboard behavior is correct: a probe with the clock pinned to 2026-12-26 rendered "No December
  2026 bill yet for Room R01, R02, R04, R07, R08, ..." without R05/R10; held rows show "On hold"
  with Manage; Bills Generated 0/13.

Must-fix findings:

1. P2 — The printed bill tells the tenant of a rent-held room that no rent is due.
   Stable anchor: index.html buildBillHTML, the dueDate expression
   `arrangementOf(bill).rentalDue || 'Not configured (no rent due)'`. Scenario: R08 December 2026
   rent-held bill (rentHeld true) -> printed header reads "Rental schedule: Not configured (no rent
   due)", immediately followed by the notice saying rent is held. Confirmed by rendering
   buildBillHTML(computeBill('R08','2026-12',100,150,2)). A tenant-facing statement that no rent is
   due for a rent-bearing room contradicts D-049 and invites a dispute when the reviewed rent
   charge is added (Hard Rule 7). Required: show "Not configured" (or "Not configured (held)") when
   rentHeld, keep "(no rent due)" only for noRentDue bills, and assert in tests/rental-hold.spec.js
   that the R08 print does not contain "no rent due".

2. P2 — Previous must-fix 2 is not actually resolved: the notice-omission assertions are vacuous.
   Stable anchor: tests/rental-hold.spec.js "rendered dashboard: empty-terms rooms are not
   demanded, counted or offered Generate". The two `not.toMatch` regexes contain literal backspace
   bytes (0x08) around R08/R05 (a mangled word-boundary escape; visible with cat -A), so they match
   nothing and pass for any text; they also sit beside `toMatch(/R08/)`. If renderNotices dropped
   the billingHeld() exclusion, the test would still pass. Required: assert on the December notice
   element that it does not contain R05 or R10 and does contain R07 and R08 (note R08 also appears
   in the deposit reminder, so scope to the missing-bill notice), using plain-ASCII patterns.

Should-fix:
- Bill Sheet "Room rent (reference)" for unbilled managed rows (empty-terms R05, rent-held rooms)
  still shows legacy rooms.rent via reference(); show "Not configured" for unresolved rooms.
- Bill Sheet totals row and Reports "Rent" total sum held bills' stored 0 without a note; add a
  "excludes held rent" marker when any held bill is included.
- A rent-held bill whose utilities are paid shows status "paid"; consider "paid (rent held)".
- Document the reviewed one-off rent charge procedure (saveCharges extras on the held month) and
  that an already saved next-month arrangement bill keeps its frozen prevBalance.
- The test "Not configured shows on tenant card and bill sheet due column; dashboard does not
  demand a held bill" no longer covers the dashboard; rename it.
- docs/sql/nonprod/run-2026-12-07/*.out have trailing whitespace (psql output) that git diff
  --check will flag once staged; the API pre run output is not committed (only post). Evidence
  limits remain candidly disclosed (synthetic data, local 17.12, replaced auth.uid(), no hosted
  PITR/GoTrue/browser clients/stale queues, last-write-wins management:null overwrite). Not
  re-executed here (containers untouched as instructed).

Independent verification:
- npx playwright test --workers=1 --reporter=line: 97 passed, 0 failed (1.2m), against the
  already-running static server on 127.0.0.1:4173. rental-hold.spec.js 10/10 (see finding 2).
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1: 12/12 hold.
  git diff --check: pass for tracked changes.
- Scratchpad probe (outside the repo) confirmed the dashboard notice content and the print label.

Gate: rework. TASK-014 returns to status codex. Both must-fix items are small, but the task is
red-zone (billing arithmetic, bill generation, Phase 1 persistence shape) and after rework can land
only as approved (held human merge) under D-032, never done. No production migration,
configuration or deployment is authorized.

## TASK-014 independent re-review after second rework — 2026-12-07 — APPROVED

Fresh independent context, task-014 uncommitted working tree against 5e77765 plus untracked
tests/rental-hold.spec.js and docs/sql/nonprod/**. Reviewed TASK-014, both previous REWORK entries,
the CHANGELOG/TEST_REPORT TASK-014 entries, D-049, the full index.html diff and the hold, snapshot,
validation, compute, print, reminder, payment-modal, ledger, Bill Sheet, dashboard, notices, tenant,
Quick Entry and Generate All paths. No credentials, private data, docker containers, production
access, commit, push, merge or deployment. Reviewer changes only this entry and the TASK-014 status
line.

Previous must-fix items:
1. Resolved. buildBillHTML now prints "Not configured" for rentHeld bills and keeps
   "Not configured (no rent due)" only for noRentDue bills; arrangementNotice uses the same split.
   The rent-held test asserts the R08 print does not contain "no rent due". Mutation check: reverting
   the buildBillHTML expression to the old fallback makes "rent-bearing unknown due date: utilities
   bill, rent held out and never legacy" fail.
2. Resolved. The dashboard test scopes to the December missing-bill notice, parses its room list and
   asserts R07/R08 present and R05/R10 absent. The file contains no control bytes (only the UTF-8
   peso sign and em dash are non-ASCII). Mutation check: removing billingHeld() from renderNotices
   makes "rendered dashboard: empty-terms rooms are not demanded, counted or offered Generate" fail.
   index.html was restored byte-identically (sha256 matched) after both mutations.

Previous should-fix items: Bill Sheet unbilled reference shows "Not configured" for unresolved rows
and a held-rent note appears under the table (tested); test renamed; D-049 documents the ➕ Charge
procedure, frozen next-month prevBalance, "paid" status semantics, Reports rent totals and the stay
fallback; raw .out files are whitespace-clean and the pre-migration API run is honestly labelled as
console-transcribed. All accepted as documented owner tradeoffs.

What holds (re-verified): rentHeldTerms/phase1Snapshot/arrangementOf agree on rentHeld using the same
terms.stay-or-stay value; TASK-012 bills (dated rentalDue, no rentHeld) still validate; computeBill
zeroes only held rent and leaves electricity/water/WiFi/prevBalance arithmetic unchanged
(R08: 1100 + 300 + 300 = 1700); saved bills keep their frozen arrangement; empty terms return null
and are skipped by Generate All, Quick Entry, notices and the Bills Generated denominator; months
before the first term keep legacy billing; legacy unmanaged arithmetic and 5th-day dates unchanged;
reserved/vacant never billed. dueDateInfo().due null is only reached for arrangement bills, whose
callers use dateLabel/badge/daysLate 0. No change to persistUpsert/persistDelete, the outbox,
classifyWriteError, loadDB or auth; test writes are per-row and user_id-scoped.

Must-fix: none.

Should-fix (non-blocking):
- docs/PHASE1_PRODUCTION_READINESS.md: the older-client section warns generally that old clients can
  overwrite metadata, but should name the TASK-014-specific consequence: 8dec264 computeBill uses
  room.rent, so an un-updated client re-saving a rent-held bill would silently add legacy rent and
  show the legacy 5th. Make "update every client before configuring a null rental day" an explicit
  rollout step.
- Non-production DB/API pass counts remain builder-attested; not re-executed here (containers
  untouched as instructed). Limits are candidly disclosed.

Independent verification:
- npx playwright test --workers=1 --reporter=line: 97 passed, 0 failed (1.0m), static server
  started on 127.0.0.1:4173. Mutation run (both mutations applied): rental-hold.spec.js 2 failed,
  8 passed, failing exactly the two targeted tests; file then restored.
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1: 12/12 hold.
- git diff --check including the untracked files (intent-to-add, then reset): pass.

Gate: approved, not done. TASK-014 is red-zone under D-032 / Hard Rule 7 (bill arithmetic and bill
generation, the Phase 1 bills.arrangement persistence shape, and the Generate All / Quick Entry
write triggers), so it is held for human merge; main is not merged. No production migration,
configuration or deployment is authorized by this approval.

## TASK-015 independent stale-client guard and Room 8 review — 2026-12-07 — APPROVED (held)

Reviewed in a fresh context: git diff bea51f6 plus untracked docs/sql/phase1-stale-client-guard.sql,
docs/sql/nonprod/phase1-stale-client-guard-test.js, run-2026-12-07-guard/guard-api.out and
tests/stale-client-and-room8.spec.js; TASK-015 contract, CHANGELOG/TEST_REPORT entries, D-050, the
readiness packet's stale-client and prospective-month paragraphs; 8dec264 read via git show.

What holds:
- Client: createClient global X-Client-Info is exactly `supabase-js-web/2.108.2 apt-manager-phase1/1`;
  supabase-js keys its default under the same header name, so the value is replaced, not duplicated,
  and no new header name (no new CORS preflight requirement) is introduced. SRI/CDN tag unchanged.
- Outbox: enqueue() is the only producer and stamps gen 1; writeOutbox is only called by enqueue and
  flushOutbox, which keeps op objects intact, so a current op cannot lose gen and an old op cannot gain
  it. Gen-less ops replay with setHeader(LEGACY_CLIENT_INFO). postgrest-js 2.108.2 setHeader copies
  the builder Headers, so the override does not leak into the shared client (confirmed in the installed
  package and by the matrix: current writes still pass after a legacy replay). Queue order,
  classifyWriteError, hardError and badge logic unchanged; user_id filter kept on replayed deletes.
- Hard Rule 6: a P0001 guard rejection is a structured online error, so both the new client and
  8dec264 (identical classifyWriteError) queue it with hardError and show red "NOT saved" with the
  readable message; never reported as saved.
- Guard SQL: fail-closed precondition (Phase 1 columns) and no-rerun check; SECURITY INVOKER with
  search_path '' and schema-qualified lookups, so EXISTS reads run under the caller's RLS (owner sees
  own rows; owner equality is also explicit). Upsert semantics are right: BEFORE INSERT judges the
  proposed row, then BEFORE UPDATE judges OLD vs merged NEW, so omitting or clearing management is
  caught on the UPDATE leg; the settings INSERT leg defers to UPDATE when a row exists (fixes the
  defect found in the first run). OLD/NEW null access is guarded by TG_OP and safe on PG >= 11.
  Returns OLD for DELETE, NEW otherwise. No policy, grant or data change; rollback is schema-only.
- Exemption: only sessions with no request.jwt.claims (privileged SQL) skip the guard; every PostgREST
  request sets claims, so an API request cannot be exempt without the marker. A stale client cannot
  produce the marker accidentally (8dec264 sends `supabase-js-web/2.108.2`).
- Current flows not blocked: Restore (replaceCloudWithDb/bulkReplaceCloud) and every persistUpsert/
  persistDelete use the global header; payments, deletes, settings notes/preferences pass.
- Room 8 (synthetic values): 1200 -> 1290 = 90 kWh x 22 = 1980; water 0; Wi-Fi 0; rent held (0,
  "Not configured (held)"); prev balance 0 (carryBlocked); legacy 3,750 rent and 5th never shown in
  grid, saved row or print. December 2026 baseline confirmedFrom 2026-12 / unreconciled 2026-11;
  November bills identical after save + recompute; a 2026-11 arrangement start is refused.

Must-fix: none.

Should-fix (non-blocking; recommend resolving before production configuration):
- index.html flushOutbox / saveManagementDraft / refreshFromCloud: a gen-less op touching a protected
  row is rejected on every replay forever. Scenario: an un-updated phone edits Room 8 after
  configuration, the write is rejected and queued; after reload the op is still gen-less, still
  rejected, the red badge still says "reload the app to update", saveManagementDraft refuses
  ("Resolve pending sync"), and refreshFromCloud never refreshes while the outbox is non-empty. There
  is no in-app way to discard it. D-050's "keep the write queued until reloaded" reads as if reload
  resolves it. Add an owner-visible discard path for guard-rejected legacy ops (or at minimum document
  the manual recovery and the message) before configuring.
- index.html syncLocalBackup: the one-time apt_local_db whole-db upload runs bulkReplaceCloud with the
  current marker, so a very old backup would bypass the guard (user-confirmed prompt; no version in
  history writes that key, so risk is remote). Consider sending it with the legacy header.
- docs: note that service_role API requests (scripts, edge functions) without the marker are also
  gated (probed: P0001); only no-claims SQL sessions are exempt.
- Hosted gateway passthrough of the extended X-Client-Info value remains unverified (disclosed).

Independent verification:
- npx playwright test --workers=1 --reporter=line: 100 passed, 0 failed (1.1m); server on
  127.0.0.1:4173. Mutation: flushOutbox `legacy` forced false -> stale-client spec 1 failed (old op
  had no legacy header), 2 passed; index.html restored byte-identically (cmp) and diff stat unchanged.
- Non-production rerun from reset (PostgreSQL 17.12 + PostgREST, supabase-js 2.108.2): 20/20 ALL
  PASSED. Installed function body md5 equals the repo SQL body. Reviewer probes: legacy delete replay
  via setHeader rejected; PATCH update and multi-row upsert containing a managed room rejected
  atomically (unmanaged sibling unchanged); `apt-manager-phase1/0` treated as legacy; current payment
  insert/delete on a held bill allowed; legacy payment with null billId allowed (unprotected, as
  designed); service_role without marker rejected. State reset afterwards; probe script removed.
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1: 14/14 hold.
- git diff --check including untracked files (intent-to-add, then reset): pass.

Gate: approved, not done. TASK-015 is red-zone under D-032: it changes the apt_outbox queue and
flushOutbox replay (Hard Rules 3/6 surface), the Supabase client used by every read and write, and
adds database triggers on rooms, bills, payments and settings (schema). Held for human merge; main is
not merged. No production migration, guard installation, configuration or deployment is authorized
by this approval.

## TASK-016 independent failed-save recovery review — 2026-12-09 — REWORK

Reviewed in a fresh context: git diff 2021290..task-016 (0515147); TASK-016 contract, CHANGELOG and
TEST_REPORT entries, D-050, D-051, docs/sql/phase1-stale-client-guard.sql, tests/failed-save-recovery.spec.js
and the tests/support/supabase-stub.js changes. index.html read by function ranges.

What holds:
- Hard Rule 3: no whole-db write added. Discard and reloadRecordFromServer only remove the local op and
  SELECT; no server upsert or delete is reachable from discard (confirmed in code and by the spec's
  write log). bulkReplaceCloud stays per-row and is reached only from Restore and the legacy upload.
- Hard Rule 4: reloadRecordFromServer returns false on .error before touching db; a null settings
  row maps to defaults exactly as loadDB does; a null row for an id removes it only after a successful
  read (server truth).
- Hard Rule 5: the re-read filters user_id (+ id); persistUpsert payloads still go through rowPayload.
- Hard Rule 6: outdated refusals stay hardError (red), the quiet legacy path still queues with
  hardError and shows a summary error toast; "All changes saved" is set only when flushOutbox removed
  accepted ops and the queue is empty.
- Hard Rule 7: no billing arithmetic touched; Room 8 and billing specs unchanged and passing.
- Generation tagging: clientInfoFor/tagForGen replay each op under its own gen; flush copies ops with
  spread and never adds gen; legacy-upload offline/refused ops are enqueued with gen 0 (no gen field),
  so nothing is laundered into the current identity. The version marker is documented as
  compatibility only (D-051).
- Old ops without opId get one in loadOutbox and it is persisted before use. flushOutbox merges by opId
  into the queue as it is at the end, so mid-flush enqueues survive; discard is refused while
  _flushing and is synchronous from the check through writeOutbox (confirm blocks), so it cannot
  interleave with a flush merge.
- syncLocalBackup restores db in finally; refused legacy rows are held in the outbox before
  apt_local_db is removed. refreshFromCloud only ignores outdated ops; any op that can still save
  still blocks refresh.
- Escaping: every user-derived string in the panel (d.what, hardError, the JSON detail) goes through
  esc(); confirm/toast/title are text contexts.
- Stub guard model matches the SQL rules for rooms/bills/payments/settings including the settings
  upsert INSERT-then-UPDATE leg; it is opt-in (staleGuard) and a configured failure takes precedence,
  so existing tests are unaffected. The single-select change returns the first row matching all
  filters, which is stricter-or-equal to the old rows[0] check for every existing caller.

Must-fix:
1. index.html reloadRecordFromServer — re-applies queued settings ops from ANY account. The settings
   branch takes the last non-outdated settings upsert in the outbox without checking
   op.payload.user_id. The outbox survives doLogout (the app already guards this state elsewhere:
   "Sign in to the account with pending changes first"). Reproduced with a temporary probe spec
   (deleted): signed in as user-1 with a queued user-2 settings op (rejected by RLS) and a rejected
   user-1 settings op; discarding the user-1 op set db.settings to user-2's config (elecRate 999,
   note "OTHER ACCOUNT"). Refresh stays blocked by the other account's non-outdated op, so user-1 keeps
   billing at another landlord's rates, and any settings save writes that config under user-1's
   user_id. Hard Rules 5 and 7. Fix: re-apply only ops whose payload.user_id equals the session user
   (also for non-settings tables, for consistency).
2. index.html renderOutboxReview / describeOutboxOp / outboxDetailText / copyOutboxOp — the review
   panel renders, copies and offers discard for another account's queued ops on this device. Same
   probe: user-1's panel showed "Secret Tenant of user-2" with full JSON and a Discard button.
   This is a new surface (the badge previously showed only counts and error text) and is exactly
   Hard Rule 5's "one landlord seeing another's tenants". Fix: list only the session user's ops in
   detail; summarise others as "N changes belong to another account on this device — sign in to that
   account to review them", without details, Copy or Discard. Add a regression test for both items.

Should-fix (non-blocking):
- index.html renderOutboxReview: opId is put in onclick="copyOutboxOp('…')" via escAttr. HTML entity
  decoding turns &#39; back into a quote before the JS parses, so escAttr does not protect a JS string
  in an attribute. opId is always uid()-generated today, so not exploitable, but prefer
  data-op + this.closest('[data-op]').dataset.op.
- index.html syncLocalBackup: the refused count counts every gen-less hardError op, including
  pre-existing ones, not only those from this upload.
- index.html syncLocalBackup (pre-existing pattern): db is swapped to the backup across awaits; the
  'online' listener runs syncLocalBackup and refreshFromCloud together, so a refresh can land mid-upload
  and finally then restores the older prev. Display staleness only; capture-and-compare or skip
  refresh while the upload runs.
- updateSyncStatus re-renders the open panel on every status change, collapsing an open details
  block during a flush; minor on mobile.
- Pre-existing, outside this diff: queued delete ops carry no user_id, so another account's delete
  replays as a zero-row success and is silently dropped; the cross-account guards in
  saveManagementDraft and the bill-sheet writer also miss them. Track separately.

Independent verification:
- npx playwright test --workers=1 --reporter=line: 108 passed, 0 failed (1.2m); server on
  127.0.0.1:4173.
- Mutation 1: removed `if (op.outdated) continue;` in flushOutbox -> failed-save-recovery 3 failed,
  5 passed (outdated-not-retried, multi-op, legacy backup). Mutation 2: legacy upload as
  bulkReplaceCloud({ quiet: true }) (current gen) -> 1 failed (legacy backup test), 7 passed. Both
  restored with git checkout index.html.
- Cross-account probe (temporary tests/zz-reviewer-probe.spec.js, deleted): confirmed must-fix 1 and 2.
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1: 16/16 hold.
- git status after review: only REVIEW.md modified.

Gate: rework -> status: codex. When re-approved, TASK-016 lands approved, not done: it changes the
apt_outbox queue, flushOutbox replay, persistUpsert/persistDelete error handling, write-status
reporting and the legacy bulkReplaceCloud upload (Hard Rules 3-6 surface), so it is red-zone under
D-032 and held for human merge. No production access, merge or deploy.

## TASK-016 independent re-review after rework — 2026-12-09 — APPROVED (held)

Reviewed in a fresh context: git diff 2021290..task-016 (full task) and git diff 0515147..e4e06c4 (rework);
the previous REWORK entry, TASK-016 contract, CHANGELOG and TEST_REPORT rework entries, the DATA_MODEL,
ARCHITECTURE and readiness-packet edits. index.html read by function ranges (persistDelete, flushOutbox,
updateSyncStatus, the unsaved-change review block, reloadRecordFromServer, syncLocalBackup,
refreshFromCloud, bindCloudListeners/init). The stub is unchanged by the rework.

Previous must-fix:
1. Resolved. reloadRecordFromServer skips any op failing isOwnOutboxOp(), so another account's queued
   settings (or row) op is never re-applied; the server re-read is still user_id-scoped and returns
   false on .error before touching db (Hard Rules 4, 5, 7). The new spec discards user-1's settings op
   with a user-2 settings op queued and asserts db.settings stays at user-1's server config (17, not 999).
2. Resolved. renderOutboxReview lists only the session user's ops and shows a count-only line for the
   rest; copyOutboxOp and discardOutboxOp both refuse a foreign op even when called directly (spec
   asserts nothing copied and the op kept). Ownership: upsert payload.user_id (always set by rowPayload,
   including legacy-upload and settings ops), delete `owner` (new). Deletes queued before TASK-016 have
   no owner and are treated as this account's; they are described from this account's db only, so at most
   an opaque record id is shown, and discarding one changes nothing a flush would not already do (flush
   replays deletes under the session user_id, a zero-row no-op for a foreign id). No leak found.

Should-fix handling: escAttr-in-onclick replaced by data-op + dataset (resolved; data-op is a
double-quoted attribute escaped by esc). Legacy refused count now counts only ops not present before the
upload (resolved, asserted: toast 4, badge 5). Refresh during the legacy upload: _legacyUploading is set
synchronously before the first await, so the 'online' listener's refreshFromCloud() is skipped (resolved).
Open details survive the sync re-render (resolved, tested). Foreign-delete replay recorded in the
readiness packet as pre-existing (acceptable; out of scope).

Other checks: discard still issues no server write or delete; flush merge by opId and the _flushing
refusal in discard are unchanged; per-op generation tagging unchanged (legacy ops keep gen 0, nothing
laundered); no billing arithmetic touched; Hard Rule 3 unchanged.

Must-fix: none.

Should-fix (non-blocking):
- updateSyncStatus still counts another account's ops in the badge (red "N NOT saved") and puts their
  hardError strings in its title, while the panel for that account can say "All changes are saved to the
  cloud". Scope the badge to own ops (with a separate "other account" hint) or word the panel line as
  "Your changes are saved" so the two never contradict.
- Pre-existing, unchanged: flushOutbox still replays another account's queued upserts under the current
  session (RLS refuses them, so they turn red) and drops their deletes as zero-row; the new `owner`
  field and isOwnOutboxOp() make a follow-up "hold foreign ops until their owner signs in" easy.
- Pre-existing, unchanged: the apt_local_db legacy backup carries no owner, so it is uploaded under
  whoever signs in first on that device (now under the legacy identity, so protected records are refused).

Independent verification:
- Static server on 127.0.0.1:4173 already up (HTTP 200).
- npx playwright test --workers=1 --reporter=line: 110 passed, 0 failed (1.2m).
- Mutation 1: dropped `!isOwnOutboxOp(op)` in reloadRecordFromServer -> failed-save-recovery 1 failed
  (cross-account test), 9 passed. Mutation 2: renderOutboxReview lists all ops (q = all) -> same 1 failed,
  9 passed. Mutation 3: dropped the ownership check in discardOutboxOp -> same 1 failed, 9 passed. Each
  restored with git checkout index.html.
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1: 16/16 hold.
- git status after review: only REVIEW.md modified.

Gate: approved (held), not done. TASK-016 changes the apt_outbox queue, flushOutbox replay,
persistUpsert/persistDelete error handling and queued-op shape, write-status reporting and the legacy
bulkReplaceCloud upload (Hard Rules 3-6 surface), so it is red-zone under D-032: main is not merged; the
human reviews branch task-016 and merges. No production access, merge or deploy.

## TASK-017 independent review — 2026-12-09 — APPROVED (held)

Reviewed in a fresh context: git diff baa9215..task-017 (commit 24ba5fe); TASK-017 contract, CHANGELOG and
TEST_REPORT entries, D-051/D-052, the TASK-016 review entries, tests/account-isolation.spec.js, the changed
assertions in tests/failed-save-recovery.spec.js and tests/phase1.spec.js, and the stub change. index.html
read by function ranges (loadOutbox/enqueue, classifyWriteError, persistUpsert/persistDelete, flushOutbox,
bulkReplaceCloud/replaceCloudWithDb, updateSyncStatus, the unsaved-change review block, discardOutboxOp,
reloadRecordFromServer, syncLocalBackup and the legacy prompt functions, saveManagementDraft, the bill-sheet
settings guards, refreshFromCloud, bindCloudListeners/init).

Requirement checks:
1. Badge wording: updateSyncStatus and renderOutboxReview now share the same own/foreign split
   (isOwnOutboxOp). With only another account's ops the badge reads "✓ Your changes are saved · N held for
   another account" and the panel "✓ Your changes are saved to the cloud." Foreign hardError strings no
   longer reach the badge title. Resolves the TASK-016 should-fix.
2. No cross-account replay: flushOutbox skips any op failing isOwnOutboxOp (upsert payload.user_id, delete
   owner). Every replay path goes through flushOutbox (persistUpsert/persistDelete opportunistic flush,
   syncLocalBackup, refreshFromCloud, bill-sheet settings, saveManagementDraft via persistUpsert), so no
   path writes another account's op under the signed-in user. Ops with no owner: upserts always carry
   user_id via rowPayload (including legacy-upload and settings ops); only pre-TASK-016 deletes are
   ownerless. Those now replay as delete().eq(id).eq(user_id = session).select('id'): they can only ever
   remove a row of the signed-in account (client filter plus RLS), a matched row counts as done, and a
   zero-row result is kept as a red hardError op (shown, discardable, retried per flush as a harmless
   no-op). No loop beyond one request per flush, no own data lost, no foreign row reachable.
   discardOutboxOp/copyOutboxOp/reloadRecordFromServer still refuse or skip foreign ops (unchanged).
3. Legacy backup: syncLocalBackup no longer uploads on any path (init or the 'online' listener); it only
   opens openLegacyBackupPrompt once per signed-in user per page load (_legacyPromptFor). Upload is
   disabled until the checkbox is ticked, and uploadLegacyBackup re-checks the box, the tick, and
   box.dataset.owner === current session user before reading apt_local_db. "Not my data", ✕ and overlay
   click all leave apt_local_db in place; it is asked again on the next load. Upload still runs
   bulkReplaceCloud under gen 0 (legacy identity, TASK-016 unchanged); a wrongly confirmed foreign row id
   is still refused by RLS on update, never overwritten. Unparseable backups are removed (as before).
   XSS: room numbers and email go through esc(), owner id through escAttr(); probe with
   `<img onerror>` as a room number rendered no element and ran nothing. Mobile 360x740: prompt fits, no
   horizontal scroll, buttons 44px tall, label is tappable for the checkbox.
4. Tests: 6 new specs cover each criterion.

Changed pre-existing assertions (judged legitimately superseded, not weakened):
- failed-save-recovery legacy tests: the native confirm() text assertion is removed because the confirm()
  no longer exists; it is replaced by an explicit tick-and-upload step, and every downstream assertion
  (legacy header, refused/held counts, uploaded values) is unchanged.
- failed-save-recovery cross-account test: previously asserted the foreign op became `outdated`, which
  means it WAS sent under user-1 and refused. It now asserts no rooms write at all, a stronger statement
  of the same privacy intent; the rest of the test is unchanged.
- phase1 "pending outbox prevents stale configuration": the blocking case now uses this account's own
  pending op (the protection the test name describes is still asserted) and adds the new requirement
  that a foreign held op does not block and is never written.
- Stub: delete().select() returning the removed rows as {id} matches postgrest-js 2.x (select() after
  delete sets Prefer: return=representation; PostgREST returns only rows the RLS policies let the user
  see, which are exactly the rows it could delete). Plain delete still returns { error: null }.

Hard Rules: 3 unchanged (per-row persistUpsert; bulkReplaceCloud only from the explicit confirmed
upload). 4 unchanged (no read path touched). 5 strengthened (no foreign replay; every delete still
filters user_id). 6 preserved (zero-row ownerless delete shown red, never reported saved or silently
dropped). 7 untouched (no billing arithmetic in the diff; billing specs pass).

Must-fix: none.

Should-fix (non-blocking):
- A held zero-row ownerless delete is red but not `outdated`, so refreshFromCloud's
  `ownOutbox().some(op => !op.outdated)` gate keeps flushing instead of refreshing, and
  saveManagementDraft refuses arrangement saves, until the owner discards it. Verified by probe: with
  {type:'delete',table:'rooms',id:'room-x'} held, a server-side edit to room-2 never appeared after
  refreshFromCloud(). Before TASK-017 such an op was dropped silently. It is visible (red badge, Discard
  works) and only affects deletes queued by the pre-TASK-016 app, so not a release blocker; consider not
  letting this specific held op gate refresh.
- saveBillSheetNoteNow and syncBillSheetPreferences still check
  `loadOutbox().some(op => op.payload && op.payload.user_id !== owner)`, so another account's held op
  blocks this account's bill-sheet notes/preferences ("Sign in to the account with pending changes
  first"). Pre-existing guard, but foreign ops now persist until that account signs in, so the block can
  last indefinitely. Use ownOutbox() there for consistency with refresh/arrangement saves.
- The prompt summary lists rooms, bills, payments and expenses only; the upload also writes maintenance
  and mortgages and replaces this account's settings row with the backup's (pre-existing
  bulkReplaceCloud behaviour). Say so in the prompt.
- Minor: _legacyPromptFor is not reset on sign-out, so the same user signing back in within one page
  load is not re-prompted (next reload is); a declined backup re-prompts on every load. The checkbox is
  13px on mobile (label is tappable).

Independent verification:
- Static server on 127.0.0.1:4173 already up (HTTP 200).
- npx playwright test --workers=1: 116 passed, 0 failed (1.2m).
- Probes (temporary spec, deleted): ownerless held delete blocks refresh (see should-fix 1); mobile
  prompt layout; XSS in room number; foreign op blocks bill-sheet guard (should-fix 2).
- Mutation 1: flushOutbox skip reduced to `if (op.outdated) continue;` -> account-isolation 2 failed
  (foreign upsert test, owned foreign delete test) plus the failed-save-recovery cross-account test
  (3 failed, 13 passed across the two specs).
  Mutation 2: syncLocalBackup auto-ticks and calls uploadLegacyBackup -> account-isolation 2 failed,
  4 passed. Each restored with git checkout index.html.
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1: 18/18 hold.
- git status after review: only REVIEW.md modified.

Gate: approved (held), not done. TASK-017 changes flushOutbox replay and the apt_outbox ownership rules,
write-status reporting (badge) and the legacy bulkReplaceCloud upload trigger (Hard Rules 3, 5, 6
surface), so it is red-zone under D-032: main is not merged; the human reviews branch task-017 and
merges. No production access, merge or deploy.

## TASK-018 — independent review · 2026-12-10 · verdict: APPROVED

Reviewer: fresh context (claude1), branch task-018-bill-due-correction at 9ba3c5c, base main.
Read: TASK-018 contract, `git diff main...task-018-bill-due-correction`, CHANGELOG/TEST_REPORT entries,
D-053, docs/sql/phase1-stale-client-guard.sql (settings branch), and index.html ranges for
rentalDueCorrection, legacyDueDate, billDueDate, dueDateInfo, getOverdueBills, buildReminderMsg,
buildBillHTML, renderBilling due line, payment picker, openDueCorrection, saveDueCorrection, saveBaseline,
saveManagementDraft, baselineOf, arrangementOf, validCalendarDate, esc/escAttr and every settings writer.

Acceptance criteria:
- Storage and write path: PASS. saveDueCorrection writes only via saveManagementDraft('settings', …),
  which rebuilds `{...db.settings, phase1Baseline}` after waiting and calls persistUpsert('settings') (the
  per-row outbox path; refuses while this account has pending ops). No bill, payment or room write in the
  diff; the spec asserts every write is `settings` with user_id user-1 and deep-equal bills/payments/rooms.
- Display: PASS. Card badge, payment picker (via dueDateInfo), bill-sheet column (via dueDateInfo),
  printed bill (buildBillHTML via legacyDueDate) and reminder all read the correction. Overdue days use the
  corrected date; Not confirmed returns due null, daysLate 0, is filtered out of getOverdueBills and the
  dashboard overdue card, and the reminder says "is still open". billDueDate is now only reached through
  legacyDueDate, so uncorrected bills keep the 5th unchanged.
- Arrangement / no baseline / invalid values / saveBaseline: PASS. rentalDueCorrection returns undefined
  for arrangement bills, missing baseline, non-object/array maps, non-own keys (hasOwnProperty, so
  prototype keys such as `constructor` are ignored) and values that are neither null nor a valid calendar
  date (validCalendarDate rejects 2026-02-30 and numbers). Control rendered only when
  `!arrangementOf(existing) && baselineOf()`; openDueCorrection/saveDueCorrection re-check both.
  saveBaseline carries rentalDueCorrections over.
- Amounts unchanged: PASS. No change to computeBill, totals, balances, carry-forward or payment code;
  spec compares all financial fields and a recompute before/after.
- Arrangement metadata not reused: PASS, recorded in D-053.

Specific checks:
- Timezone: corrected date parsed as `new Date(y, m-1, d)` (local midnight), same as legacy billDueDate,
  so daysLate math is consistent. (Arrangement branch still uses UTC; pre-existing, untouched.)
- XSS: bill id goes into `data-bill` through escAttr and is read with this.dataset.bill (no string
  interpolation into JS); modal text uses esc; the date input value is a validated YYYY-MM-DD.
- Stale clients: the guard's settings UPDATE branch rejects any generation-0 write where
  `config->'phase1Baseline'` differs from the stored value, so an old app writing its old settings
  snapshot (without, or with different, corrections) is refused, and DELETE of a row holding the baseline
  is refused. Corrections cannot be clobbered by outdated versions once the guard is installed.

Hard Rules: 3 unchanged (single settings row through persistUpsert). 4 untouched (no read path change).
5 unchanged (settings row carries user_id; asserted). 6 unchanged (existing saveManagementDraft status
reporting; "Saved to cloud." only on accepted). 7: no amount arithmetic changed; overdue-day calculation
changes only by its input date, with a worked example in TEST_REPORT.

Must-fix: none.

Should-fix (non-blocking):
- Current-version stale snapshot: every other settings writer (saveMortgageGoal, rate settings, backup
  timestamp, bill-sheet notes/preferences) upserts the whole in-memory db.settings. A second device or tab
  running the current version that loaded before a correction was saved will, on its next settings write,
  send its older phase1Baseline and silently remove the correction (generation >= 1 passes the guard).
  Pre-existing last-writer-wins on the settings row (D-053 tradeoff), but corrections are edited more often
  than the baseline. Until merged-on-write, enter November corrections from one device and reload others.
- saveManagementDraft builds phase1Baseline from the click-time baseline; a cloud refresh landing during
  the serial-lane wait would be overwritten. Very small window; same as saveBaseline.
- Corrections for bills later deleted remain as orphan keys (harmless; never read).
- Payment picker text reads "(Due Not confirmed …)"; wording nit, not covered by a test.

Independent verification:
- Static server on 127.0.0.1:4173 already up (HTTP 200; serves this checkout, contains rentalDueCorrection).
- npx playwright test tests/due-date-correction.spec.js --workers=1: 4 passed, 0 failed.
- npx playwright test --workers=1: 120 passed, 0 failed (1.5m).
- Mutation: getOverdueBills reverted to billDueDate(b.period) -> Not confirmed/overdue test failed
  (1 failed, 3 passed); restored with git checkout index.html.
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1: 20/20 hold.
- Scope: index.html, one new spec, D-053, DATA_MODEL, FEATURES, TASKS, CHANGELOG, TEST_REPORT only. No
  schema, SQL, auth or unrelated change.

Gate: approved (held), not done. TASK-018 changes the settings write path for phase1Baseline and the
overdue-day calculation (Hard Rules 6-7 surface), so it is red-zone under D-032: main is not merged; the
human reviews branch task-018-bill-due-correction and merges. November values are applied only after the
owner approves the preview. No production access, merge or deploy.

## TASK-019 — independent review · 2026-12-10 · verdict: REWORK

Reviewer: fresh context (claude1), branch task-019-cash-handover at 97d7dbd, base main.
Read: TASK-019 contract, `git diff main...task-019-cash-handover`, CHANGELOG/TEST_REPORT entries, D-054,
docs/sql/phase1-stale-client-guard.sql (settings branch), and index.html ranges for every new handover
function plus queueBillSheetSettingsWrite, pendingBillSheetSettings, persistUpsert, rowPayload,
classifyWriteError, flushOutbox, reloadRecordFromServer, saveManagementDraft, syncBillSheetPreferences,
the bill-sheet notes writer, saveMortgageGoal, rate settings, downloadBackup, esc/escAttr, moneyValue,
validCalendarDate, fmt.

Acceptance criteria:
- Record contents and defaults: PASS. Date, period, payment lines (caretaker/owner, bill/rent/electricity),
  expenses (salary shown separately), prior, cash, transfer, note. Cash defaults to caretaker, other modes
  to owner.
- Arithmetic: PASS. Expected = caretaker payments − expenses − prior; difference = (cash + transfer) −
  expected; sums rounded to centavos; monthly totals summed from per-handover totals; difference shown as
  Balanced / Short / Over. Worked example re-derived: 4000 + 1500 − 2500 − 1000 = 2000; 1500 + 300 = 1800;
  Short 200. Owner-direct payments stay outside expected. A negative expected (expenses > collections)
  displays as "₱-500.00"; acceptable.
- One current handover per payment/expense, checked against the server at save: FAIL (must-fix 1).
- Correction keeps the old version: PASS for the normal path (append-only, supersedes; a second
  correction of an already-superseded entry is refused once the server copy is read). Fails under a read
  error (must-fix 1).
- History, monthly totals, changed-record flag, imported report read-only and excluded: PASS.
- No payment, bill, expense or room write: PASS. The only write is persistUpsert('settings', db.settings)
  inside queueBillSheetSettingsWrite, payload user_id from the session, refused when another account has
  queued ops or this account has queued settings ops that do not flush. Success toast only after
  persistUpsert returns true (server acknowledgement); offline/rejected keeps the modal open with
  "Not saved to cloud". Revenue, reports, dashboard and balances never read cashHandovers.

Must-fix:
1. index.html → saveHandover: a failed server re-read is treated as "no other handovers".
   `if (!error && data && data.config)` silently skips the merge and allocation re-check on error, then
   upserts the whole settings row. Reproduced with a temporary probe: another device's handover holding
   p-gcash is on the server; the settings select returns an error; this device saves a handover with
   p-gcash; the server row now contains only this device's handover. The other device's handover is
   erased and p-gcash is allocated twice. Offline the same happens later: the read fails, the upsert is
   queued, and flushOutbox replays the stale whole row without any re-check. This breaks the contract
   ("checked again against the server copy at save") and is the Hard Rule 4 pattern (a failed read
   looks like empty data). Fix: on `error`, refuse with a clear "Not saved, could not check the saved
   copy; retry when online" and write nothing. Add a test.
2. index.html → handoverCandidates / renderHandoverLines: every payment or expense ever displayed stays
   in the draft and stays included after the period is narrowed (`inRange(p.date) || _hoDraft.pay[p.id]`,
   `_hoDraft.exp[e.id] !== undefined`). Reproduced: open, set From 2026-10-01, then From 2026-12-05;
   the 2026-11-01 Cash payment of 999 remains listed and ticked, expected becomes 4,999 instead of 4,000,
   and saving allocates a November payment to the December handover (it is then unavailable to the right
   handover). With a date picker, intermediate values trigger this easily. Fix: keep out-of-range lines
   only when they belong to the handover being corrected; drop other out-of-range draft entries on
   re-render. Add a test that widens then narrows the period.
3. index.html → validHandover / renderHandovers: a stored entry with a finite but out-of-range createdAt
   (e.g. 1e20) passes validation, and `new Date(v.createdAt).toISOString()` throws RangeError when the
   entry is shown as an earlier version. renderPayments calls renderHandovers first, so the whole
   Payments tab stops rendering (reproduced: "Invalid time value"). Fix: bound createdAt (e.g. integer
   0 < t < 8.64e15) in validHandover, or format defensively. Add a malformed-store test.

Should-fix:
- index.html → openHandoverModal / renderHandoverLines: a correction pre-ticks in-range payments and
  expenses that the original handover deliberately left out (they are unallocated, so they get
  on:true by default). Saving the correction silently adds them. Pre-tick only the original's lines.
- index.html → handoverList / saveHandover: entries that fail validHandover are dropped on the next save
  (both local and server copies are filtered before writing). A future version-2 entry, or a slightly
  malformed one, is permanently erased from the append-only history. Carry unrecognised entries through
  unchanged and only exclude them from display and totals.
- D-054 residual risk is accurate but incomplete: (a) the handover save itself writes this device's whole
  settings row, so it can overwrite newer notes, preferences, rates or phase1Baseline saved on another
  current-version device (pre-existing last-writer-wins, same as other writers); (b) the stale-client
  guard protects only phase1Baseline, so an outdated app version (any device still on main) writing
  settings drops cashHandovers. Say so, and advise saving handovers from one device and reloading others.
- renderHandovers: an imported report with a non-finite totalReportedCashReceived (NaN/Infinity is
  typeof number) prints "₱NaN"; use Number.isFinite.
- Mobile: the modal fits at 390px (tested), but the history is a 10-column table that scrolls sideways
  inside .tbl-wrap; the 390px test does not check the history. Acceptable for now; consider stacked rows.
- Offline save: the entry appears in history immediately with no pending marker (only the global sync
  badge). Consistent with other settings writers; consider a "not yet synced" label.

Other checks:
- XSS: PASS. ids go into data-ho / data-pay / data-exp via escAttr and are read through dataset (no ids in
  inline JS strings); note, category, description, mode, dates, imported key escaped with esc; date input
  values are validated dates; option values are constants; numbers go through fmt.
- Account isolation: PASS. form.dataset.owner checked against the session; re-read filtered by user_id;
  live() re-checked after each await; payload user_id from the session (Hard Rule 5).
- Imported reportedCashHandovers: preserved by the spread and asserted deep-equal in test 1.
- Other settings writers (saveManagementDraft, bill-sheet notes/preferences, saveMortgageGoal, rates,
  downloadBackup) all write `{...db.settings}` or mutate db.settings in place, so on the same device they
  keep cashHandovers. Cross-device/outdated-version loss is the residual risk above.
- Scope: index.html, one new spec, D-054, DATA_MODEL, FEATURES, TASKS, CHANGELOG, TEST_REPORT. No schema,
  SQL, auth or unrelated change. No new architecture.

Tests: the four tests are meaningful for the worked example, the single settings write, unchanged
records, local and server-copy duplicate refusal, correction history and the 390px modal. They do not
cover a failed re-read, period narrowing, correction pre-selection, malformed stored entries or an
offline save; must-fix 1-3 need regression tests.

Independent verification:
- Static server on 127.0.0.1:4173 already up (HTTP 200).
- npx playwright test tests/cash-handover.spec.js --workers=1: 4 passed, 0 failed.
- npx playwright test --workers=1: 124 passed, 0 failed (1.3m).
- Temporary probes (deleted afterwards, not committed) reproduced must-fix 1, 2 and 3.
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1: 22/22 hold.

Gate: REWORK → TASK-019 returns to status: codex. When it is approved it lands `approved` (held), not
`done`: it writes the settings row and adds money arithmetic (Hard Rules 3, 6, 7 surface), so it is
red-zone under D-032 and main is merged only by the human. No production access, merge or deploy.

## TASK-019 — independent re-review (rework round 1) · 2026-12-10 · verdict: APPROVED

Reviewer: fresh context (claude1), branch task-019-cash-handover at f0e7720, base main.
Read: TASK-019 contract, previous TASK-019 review (REWORK), `git diff fbd4a6f..task-019-cash-handover`,
`git diff main...task-019-cash-handover`, CHANGELOG/TEST_REPORT rework entries, D-054, and index.html
ranges for validHandover, handoverList, currentHandovers, handoverAllocated, handoverTotals,
renderHandovers, openHandoverModal, handoverCandidates, renderHandoverLines, buildHandoverEntry,
renderHandoverSummary, saveHandover, queueBillSheetSettingsWrite, pendingBillSheetSettings.

Must-fix from the previous review:
1. Failed server re-read: FIXED. saveHandover now returns on `error` with "Not saved: could not check the
   latest handovers…" before touching db.settings or calling persistUpsert. Probe: another device's
   handover holding p-gcash on the server, settings read fails → status shown, server row still holds
   only that handover, outbox empty, no settings write. Null row (no settings row yet, no error): merges
   nothing from the server and saves (probe). Success: local entries plus server-only entries with a
   string id are merged; allocation and the "already corrected elsewhere" check run against
   `merged.filter(validHandover)`, so valid server entries are still re-checked (probe: other-device
   p-gcash refused as "already in another handover"; after unticking it the save keeps other-device and
   an unknown version-2 server entry). Offline: the read fails, so nothing is queued.
2. Period narrowing: FIXED. handoverCandidates keeps out-of-period items only when they are in
   `_hoDraft.own` (the corrected handover's items). buildHandoverEntry takes lines from
   handoverCandidates, so dropped lines cannot be saved. Probe: widen to 2026-10-01, narrow to 2026-12-05,
   untick p-gcash and e-rep → expected 4000 + 1500 − 2000 = 3500, p-old not saved.
3. Out-of-range createdAt: FIXED. validHandover bounds createdAt to 0…8.64e15 (the Date range), so
   toISOString cannot throw; the 1e20 entry is excluded from display and the Payments tab renders (test).

Should-fix from the previous review:
- Corrections pre-tick only the original items (`on: fresh` / `fresh` for new lines): fixed, tested.
- Unrecognised entries carried through: fixed. `merged` keeps every local raw entry and server-only
  entries with a string id unchanged; tested byte-identical for createdAt 1e20 and version-2 entries.
- D-054: restated (failed read refuses, no offline handover saves, whole-row settings risk, stale-client
  guard covers only starting balances, reload other devices). Adequate.
- Imported total: Number.isFinite; "see original record" instead of NaN (tested).
- Offline pending marker: largely moot, since a handover cannot be saved without a successful read.

Arithmetic: handoverTotals, hoRound, hoDiffText and the monthly totals are unchanged by the rework.
Worked examples re-derived: 4000 + 1500 − 2000 − 500 − 1000 = 2000, received 1800 → Short 200;
rework test 5500 − 2500 = 3000, received 3000 → Balanced; probe 5500 − 2000 = 3500.

Hard Rules 3-7: the handover code has one write, persistUpsert('settings', db.settings), inside
queueBillSheetSettingsWrite; the re-read filters on user_id from the session; no payment, bill, expense
or room write (probe write log: settings only). Success toast only when persistUpsert returns true.

Remaining should-fix (not blocking):
- The history table is still a 10-column table that scrolls sideways inside .tbl-wrap at 390px.
- Narrow window: if the read succeeds and the connection drops before the upsert, the whole row is
  queued and flushOutbox later replays it without a re-check (pre-existing settings behaviour, now only a
  read-to-write gap; the modal stays open with "Not saved to cloud").
- A server-only entry without a string id is not carried by the merge (only reachable from a future or
  corrupt writer). Items in an unrecognised entry do not count as allocated, so they can be offered again.

Independent verification:
- Static server on 127.0.0.1:4173 responded HTTP 200.
- npx playwright test tests/cash-handover.spec.js --workers=1: 7 passed, 0 failed.
- npx playwright test --workers=1: 127 passed, 0 failed (1.3m).
- Temporary probe spec (4 tests: failed read with other-device entry, merge + re-check with unknown
  entry, null row, widen-then-narrow): 4 passed; deleted afterwards, not committed.
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1: 22/22 hold.

Gate: APPROVED → status: approved (held), not done. The task writes the settings row and adds money
arithmetic (Hard Rules 3, 6, 7 surface), so it is red-zone under D-032; main is merged only by the human.
No production access, merge or deploy.

## TASK-019 — review of deployment conditions (a9a3579)

Reviewer: independent, fresh context. Scope: diff 6d22fae..a9a3579 (cash_handovers table, D-055).
Verdict: **REWORK** → status: codex.

Must-fix:
1. Re-tapping Save after a server refusal saves a different, duplicate handover. saveHandover()
   re-enables #ho-save after a refusal and reloads _hoState, but does not re-render the lines. On the
   next tap buildHandoverEntry() rebuilds from handoverCandidates(), which now drops every item the other
   device allocated, while the checkboxes on screen stay ticked and the summary is stale. If cash or
   transfer was entered, the "Nothing to save" guard passes and a second handover with no payments and
   the same cash is inserted. Reproduced (probe spec, synthetic data): device A saves p-cash1 + p-cash2
   with cash 5500; this device had the same week open with cash 5500 → first tap refused ("Another device
   saved first"), 2 boxes still ticked, Save enabled → second tap stores a row with payments [] and cash
   5500. History then shows two handovers (one "Over 5,500") and the monthly Received is doubled. The
   same happens after a lost response to a committed insert ("check your connection and retry", then
   retry): the retry gets a new uid(), so it is not idempotent. Insert-only means the bad row can never
   be removed, and it cannot be zeroed by a correction either (the "Nothing to save" guard refuses a
   correction with no items and 0 received). This breaks owner condition 2 (two-device saves) and the
   "no reliance on manual reloads" part of condition 1 (the message asks the user to close and reopen).
   Fix direction (builder decides): keep the entry id fixed per open form, so a retry of a committed
   insert hits the primary key and is shown as saved after the reload; after an allocation or
   correction refusal, re-render the lines from the fresh state (or keep Save disabled), and never save
   an entry whose item set differs from what the user ticked. Add a test for both paths.

Should-fix:
- loadHandovers() has no request sequence: two overlapping loads for the same account (saveHandover's
  un-awaited refresh plus another trigger) can resolve out of order and leave an older list in place. The
  server still refuses duplicate allocation, so this is display-only; add a generation counter.
- A mistaken handover cannot be neutralised: allow a correction to zero (no items, 0 received) with a
  note, or document how to void one.
- Evidence durability and accuracy: tests/cash-handover.spec.js and supabase-stub.js say the real SQL
  is tested in docs/sql/nonprod, but no handover test is there; it exists only in a temporary scratchpad.
  Commit the script (no secrets) and its output under docs/sql/nonprod. The "anonymous access denied"
  check passed on a JWT parse error from the placeholder anon key, not on the grants, so it does not
  prove the anon REVOKE; the concurrent-insert check is one Promise.all run with no forced overlap (for
  example pg_sleep after the lock, or a loop), so it shows the outcome but not that the lock path ran.
- SQL nits: the trigger's correctness relies on READ COMMITTED (new snapshot per plpgsql statement
  after the lock). That holds for PostgREST/Supabase defaults; note the assumption in D-055. No size cap
  on entry jsonb and duplicate ids inside one entry are not refused (own account only). REVOKE on the
  function from PUBLIC does not remove Supabase's default EXECUTE grants to anon/authenticated
  (harmless for a trigger function). _hoState is not cleared on logout (never displayed: every read is
  keyed by owner).
- Deployment order: apply the SQL before merging; until then the deployed client shows "Could not load
  handovers" and blocks new ones (safe, but state it in the release steps).

SQL review (docs/sql/task-019-cash-handovers.sql): sound apart from the nits above. RLS owner-only on
SELECT and INSERT; REVOKE ALL then GRANT SELECT, INSERT to authenticated only, so no UPDATE/DELETE/upsert
for API roles. Advisory transaction lock per account, then the checks: under READ COMMITTED each
statement in the volatile plpgsql function takes a fresh snapshot, so a second transaction waiting on
the lock sees the first's committed row once the lock is released at commit. The unique partial index
on supersedes independently stops double corrections. SECURITY INVOKER is sufficient: the trigger
only needs the invoker's own rows, which RLS makes visible; a forged user_id fails the RLS WITH CHECK
after the trigger (at worst it briefly takes another account's advisory lock). The supersedes check
requires the same user_id, so another account's row cannot be corrected even though the FK itself
bypasses RLS. Forged entry ids affect only the forger's own allocation check (reference-only). search_path
pinned, rerun refused, rollback noted.

Client review: reads filter .eq('user_id', owner) and the insert stamps user_id (Hard Rule 5). A failed
read shows an error with Retry and blocks new handovers, never an empty history (Hard Rule 4). "Saved"
only after the insert returns no error; no outbox (Hard Rule 6). Responses after logout or account switch
are discarded and handoverList() is gated on the session owner. Restore, bulkReplaceCloud and the outbox
never touch cash_handovers. No settings, payment, bill or expense write from the handover path. Rendered
entry fields are escaped (esc/escAttr) or validated numbers/dates. Double-submit: the button is disabled
while saving. Hard Rule 3 exception (direct insert) is recorded in D-055.

Owner conditions:
1. No stale phone/tab can overwrite or lose a handover — MET for overwrite/loss (insert-only, no UPDATE or
   DELETE grant, outside db/settings/Restore; stale-settings test and real-PostgreSQL denial checks). The
   "no manual reload" part is NOT MET while must-fix 1 stands.
2. Concurrent saves, corrections, duplicate allocations, settings changes across two devices — NOT MET:
   server-side refusals are correct (real-PostgreSQL race checks, stub tests), but the refusal path lets
   the next tap store a duplicate handover (must-fix 1).
3. Two accounts sharing one property's history — truthfully documented, not built: D-055 states handovers
   are per account and two accounts do not share a history. Isolation holds (RLS, user_id filter, foreign
   row with the same payment id neither shown nor blocking; real-PostgreSQL other-account checks). MET.
4. Phone layout — MET: cards with labels and no sideways scroll at 320–430px (6 tests); reviewer
   screenshot at 360px after a save and a correction: cards, page overflow 0.
5. Historical amounts preserved after edits — MET: totals use stored snapshots; edit/delete test keeps
   cells and stored amounts unchanged and flags the change.

Independent verification:
- npx playwright test --workers=1: 133 passed, 0 failed (1.4m).
- Probe spec outside the repo (re-tap after refusal; 360px screenshot): reproduced must-fix 1.
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1: 25/25 hold.
- Real-PostgreSQL test script and output read (17/17 PASS); limits noted under should-fix.

Gate: on approval this is APPROVED → status: approved (held), not done. It adds a schema migration,
a direct write path and money records (Hard Rules 3, 5, 6, 7 surface), so it is red-zone under D-032.
No production access, merge or deploy.

## TASK-019 — re-review of rework (44aeb2b)

Reviewer: independent, fresh context. Scope: diff a9a3579..44aeb2b (saveHandover, openHandoverModal,
buildHandoverEntry, loadHandovers, doLogout, stub hooks, cash-handover tests, nonprod handover test, D-055).
Verdict: **REWORK** → status: codex.

What the rework fixes (verified): one id per open form, so a retry after a lost reply hits the same id and
is confirmed by the re-read instead of stored twice; after an allocation refusal with a successful re-read
the lines are re-rendered and Save stays off until the form is touched; "already corrected / not found"
keeps Save off; the ticked-on-screen vs entry check refuses a save when a background re-read changed the
candidate list; loadHandovers has a sequence guard; a correction with no items and a note cancels a
handover; doLogout clears _hoState after signOut (sign-out behaviour otherwise unchanged; a late read is
discarded by the owner/sequence checks); D-055 states READ COMMITTED and release order; the real-PostgreSQL
test is committed (19/19 output read; real anon token, forced overlap with pg_sleep, waited ~2.1 s then refused).

Must-fix:
1. The duplicate-cash handover from the previous must-fix is still reachable through the new
   "history not loaded" path in saveHandover(). That path re-reads, calls renderHandoverLines() and then
   saves in the same tap. The ticked-vs-entry check is computed after that re-render, so it always agrees,
   and the owner never sees the list that is saved. Reproduced (probe spec outside the repo, synthetic data):
   a. Offline save: the insert fails with a network error and the re-read fails ("check your connection
      and retry"). Device A then saves the same two cash payments with the same cash. This device
      reconnects and taps Save. The re-read drops both payments, nothing is ticked, the cash is still
      entered, and a handover with payments [] and the same cash is stored. The form closes with
      "Handover saved", and the monthly Received is doubled.
   b. The refusal "Already in another handover" arrives, then its re-read fails. renderHandoverLines()
      runs on an empty history (handoverList() returns [] while the status is error). It shows every item,
      including the taken ones, still ticked, under the message "the list now shows only open items".
      Typing a note enables Save, and the tap stores the same empty, same-cash duplicate as in a.
   The table is insert-only, so the extra row can only be cancelled by a correction, and only if the owner
   notices it. Fix direction: in the not-loaded path, compare the ticked set before and after the
   re-render (or always stop after re-rendering, with "The list changed…"), so that only a tap on an
   unchanged, freshly checked list saves. After a refusal whose re-read failed, do not re-render from an
   empty history: keep Save off with a retry message. Add tests for a and b.
2. "Confirmed after reconnecting" can report a different amount as saved. The reply is lost and the
   re-read fails, so the owner sees "Not saved … retry", changes the cash (for example 5500 → 5000) and
   taps Save. The re-check finds this form's id and closes the form with "Handover saved (confirmed after
   reconnecting)", but the stored row holds 5500 (reproduced). Hard Rule 6: what is reported as saved must
   be what the server holds. Compare the stored entry with the form (items, prior, cash, transfer, dates,
   note). If they differ, keep the form open with "An earlier version was saved; correct it from history",
   or open the correction directly. Add a test.

Should-fix:
- A cancelled handover (correction with no items and 0 received) still counts in the monthly "Handovers"
  number and shows as a row of zeros. Label it "Cancelled" (note shown) and leave it out of the count.
- The "not found" pattern in the client also matches any future error text containing "not found", and
  then Save stays off. Closing the form recovers, so this is low risk. Matching the exact trigger messages
  (or the P0001 code plus the text) is tighter.
- docs/sql/nonprod/README.md records 19/19, but the raw output is not committed beside the script (it
  exists only in a temporary folder). Commit it, without secrets.
- The full-database re-read after every refusal and save is fine at current volumes. Note it if
  handover counts grow.

Not issues (checked): the ticked-vs-entry check does not misfire for out-of-period items of the handover
being corrected (they are both rendered and in the candidates via _hoDraft.own), for released items, or
when the period is invalid (the entry is null first). An id collision across forms needs a uid() collision
(crypto.randomUUID in secure contexts), and an in-flight save from a closed form confirms by its own
captured entry id, never the new form's. Save cannot stay disabled in a recoverable state except after
"already corrected / not found", where closing and reopening is the intended recovery. Hard Rule 4: a
failed read still shows the error with Retry, never an empty history (but see must-fix 1b for the form).
Hard Rule 5: the read filter and the insert user_id are unchanged.

Owner conditions:
1. No stale device can overwrite or lose a handover, server-enforced, no manual reloads — overwrite/loss
   MET (insert-only, real-PostgreSQL denial checks). The "no manual reload / no wrong record" part is NOT
   MET while must-fix 1 stands: a reconnecting device can still store a duplicate cash handover.
2. Concurrent saves, corrections, duplicate allocation, settings changes across two devices — server side
   MET (forced-overlap and racing-correction checks on real PostgreSQL). Client side NOT MET (must-fix 1a/1b
   when a refusal coincides with a failed re-read or an offline first attempt).
3. Two accounts sharing history — MET as documented: per account, not shared (D-055). Isolation verified
   (RLS, user_id filter, cross-account read, insert and correction refused on real PostgreSQL).
4. Phone layout — MET: unchanged by this rework, and the 320–430px tests pass.
5. Historical amounts preserved after payment/expense edits — MET for stored snapshots. Must-fix 2 is the
   one way the reported amount can differ from the stored one.

Independent verification:
- npx playwright test --workers=1: 136 passed, 0 failed (1.4m).
- Probe spec outside the repo (3 scenarios: offline then the other device saves; refusal plus failed
  re-read; lost reply plus edited cash): all three reproduce the must-fixes above.
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1: 25/25 hold.
- docs/sql/nonprod/task-019-handover-test.js read, and its 19/19 output read.

Gate: on approval this is APPROVED → status: approved (held), not done. It is red-zone under D-032
(schema migration, direct write path, money records; Hard Rules 3, 5, 6, 7 surface). No production
access, merge or deploy.

## TASK-019 — second re-review (ebba84a)

Reviewer: independent, fresh context. Scope: `git diff 44aeb2b ebba84a` (index.html `sameHandover()`,
`handoverCancelled()`, `saveHandover()` rewrite, `renderHandovers()` months filter and Cancelled label;
tests/cash-handover.spec.js; docs).

**Verdict: REWORK** (one small must-fix; everything else from the last review is fixed).

Prior items, re-checked:
- Must-fix 1 (offline first attempt, and refusal + failed re-read, then a repeated tap) — FIXED. The
  earlier probe spec now shows: the retry tap re-reads, re-draws, sees the ticked set changed, stores
  nothing and waits for an edit; the server holds only the other device's handover in both paths.
- Must-fix 2 (confirmed-after-reconnecting with an edited amount) — FIXED in the stub: the edited form is
  not reported saved, Save stays off, the stored row keeps the original amount. But see new must-fix 1.
- Should-fix: cancelled handovers labelled "Cancelled" and left out of the monthly table — FIXED.
  Refusal matching narrowed to the exact trigger texts — FIXED. Raw real-PostgreSQL output committed
  (task-019-handover-test.out, 19/19, no secrets) — FIXED.

Must-fix:
1. `sameHandover()` never matches a stored handover that has any payment, on real PostgreSQL. The
   `entry` column is jsonb, which returns object keys shortest-first, then bytewise: a payment line the
   client builds as {id, by, kind, amount} comes back as {by, id, kind, amount} (confirmed with a plain
   SELECT of a jsonb literal on the disposable non-production PostgreSQL 17 container). `sameHandover()`
   compares `JSON.stringify` of the payments/expenses arrays, so key order makes them differ. Reproduced
   by making the stub return jsonb key order (probe spec outside the repo): after a lost reply with
   nothing edited, both the immediate re-read path and the "tap Save to check again" path show "This
   handover was already saved before your last change. Close this form and use Correct to change it." with
   Save off. Nothing wrong is stored, but in production every lost reply on a normal handover gets an
   untrue message that sends the owner to make a correction they do not need, and the "confirmed after
   reconnecting" outcome D-055 and the tests describe is unreachable. Fix: compare line fields explicitly
   (payments by id/by/kind/amount, expenses by id/amount/category) or a key-sorted serialisation, and make
   the stub return cash_handovers entries in jsonb key order so the suite catches this.

Should-fix:
- While the history is not loaded (after a failed re-read), changing "Collected from"/"until" re-draws the
  list with an empty allocation set: items already in a saved handover reappear, pre-ticked, and the
  summary shows an inflated expected total (probe: one open 700 item plus two already-handed-over items →
  expected 6,200 instead of 700). The next tap safely stores nothing, but the message says "another
  device saved some of these items" when it was this account's own earlier handover. Either keep the
  period fields' re-draw off until the history loads ("Handover history not loaded; tap Save to check"),
  or word the stop neutrally ("The list changed after checking the latest handovers").
- A payment amount edited between the lost reply and the retry also produces the "before your last
  change" message (the snapshot amount differs). Rare and safe; the wording could just say the saved
  version differs from the form.

Not issues (checked): corrections through the not-ready path (own items kept via `_hoDraft.own`,
correction stored once with the corrected amount); another device's correction of the same handover
(its items become taken → stop, then the server refuses "already corrected"); released items appearing
after the re-check (stop, safe). Save can be off only after "already saved"/"already corrected/not found"
(close and reopen recovers) or after "another device saved" (any edit re-enables). Hard Rule 4: a failed
read shows the error with Retry; the form never saves without a successful re-read. Hard Rule 5: read
filter `eq('user_id', owner)` and insert `user_id: owner` unchanged. Only write: one insert into
cash_handovers; no settings/payment/expense writes. The normal path is unchanged (no new dialogs or steps).

Owner conditions:
1. No stale device can overwrite or lose a handover, server-enforced, no manual reloads — MET (insert-only,
   real-PostgreSQL denial checks; the client never stores an unseen list).
2. Concurrent saves, corrections, duplicate allocation, settings changes across two devices — MET for data
   (server checks plus the client re-check). Messaging after a lost reply is wrong in production (must-fix 1).
3. Two accounts — MET as documented: per account, sharing not built (D-055); RLS, user_id filter and
   cross-account refusal verified on real PostgreSQL.
4. Phone layout — MET: only the "Cancelled" text changed; the 320–430px tests pass.
5. Historical amounts preserved after payment/expense edits — MET (snapshots stored; changed items flagged).

Independent verification:
- npx playwright test --workers=1: 139 passed, 0 failed (1.4m).
- Earlier probe spec (3 scenarios) against ebba84a: all safe now. New probes: jsonb key order (must-fix 1,
  reproduced in both lost-reply paths); period widened while not loaded (should-fix 1); correction via the
  not-ready path (correct).
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1: 25/25 hold.

Gate: on approval this is APPROVED → status: approved (held), not done. Red-zone under D-032 (schema
migration, direct write path, write-status reporting, money records; Hard Rules 3, 5, 6, 7 surface). No
production access, merge or deploy.

## TASK-019 — third re-review (61fa082)

Reviewer: independent, fresh context · 2026-12-09 · scope: `git diff ebba84a 61fa082` (index.html
`sameHandover()`, `renderHandoverLines()`, `saveHandover()` messages; tests/support/supabase-stub.js;
tests/cash-handover.spec.js; CHANGELOG.md; TEST_REPORT.md).

Verdict: **REWORK**

Fixed and verified:
- Must-fix 1 of the previous round (jsonb key order) is fixed. A literal entry selected through the real
  PostgreSQL container (am-phase1-pg) came back with keys reordered (payment lines `by,id,kind,amount`,
  `prior` 1e-7 printed as 0.0000001); the extracted `sameHandover()` returns true for it against the
  original object, false after a cash edit, false when line order differs, true for -0 vs 0. Amounts such
  as 4000.5 and 0.30000000000000004 round-trip exactly. Browser probes: lost reply (D) and lost reply with
  failed re-read (E, and a 4000.5 payment with a non-ASCII note) now confirm and close; an amount edited
  after the lost reply (B) stays open with the new neutral wording and no "saved" toast.
- Should-fix wording from the previous round: both messages are now neutral and true.

Must-fix:
1. Regression from the new "no list while not loaded" state: a handover the owner never saw is saved and
   reported "Handover saved". `renderHandoverLines()` removes `#ho-pays`, so `saveHandover()`'s
   not-ready path captures `before = ''`; but `renderHandoverSummary()` (via `buildHandoverEntry()` →
   `handoverCandidates()`) still counts previously ticked `_hoDraft.pay` items, allocated against an
   empty history. After the re-read, if the refreshed list has no ticked items, `tickedKeys()` is also
   `''`, the stop is skipped, and the insert goes through in the same tap.
   Reproduced (stub, scratchpad probe I): new handover, one open 700 cash payment ticked, cash 700 →
   Save offline (insert and re-read fail) → meanwhile another device saves a handover holding that payment
   → owner adjusts "Collected from" (list becomes "Could not load…"; summary still shows collected 700,
   expected 700, Balanced) → back online, tap Save (the screen says "Tap Save to check again") → the form
   closes with "Handover saved" and the server holds a new handover with no items and cash 700 (expected 0,
   "Over 700"), a second record of the same cash. The stored record differs from what the summary showed
   and was never reviewed (Hard Rule 6 / "save only what is on screen"). Fix: when the list was not on
   screen at the tap, always stop after a successful re-read and show the refreshed list (e.g. `before =
   null` when `#ho-pays` is absent), and blank or label the summary while the history is not loaded. Add
   this scenario as a test.

Should-fix:
- While not loaded, the summary keeps showing totals for items that are not listed (computed against an
  empty history). Covered by the must-fix if the summary is blanked or marked "not checked".
- After "the list was refreshed" the owner must touch a field before Save turns on even if the list is
  already what they want; the message could say so ("change anything or re-tick to save").

Not issues (checked): corrections through the not-ready path, including a period change while not loaded
(probe H): the original items reappear ticked, the tap stops, the next edited tap stores one correction
with `supersedes` set and the corrected cash. The plain retry paths (A, C, F, G) stop or save correctly.
Owner cannot get stuck: Save is off only after "already saved/differs", "already corrected/not found"
(close and reopen recovers) or "list refreshed" (any edit re-enables). Hard Rule 4: failed reads show the
error, never an empty history, and the form never inserts without a successful re-read. Hard Rule 5: read
`eq('user_id', owner)` and insert `user_id: owner` unchanged. Only write remains one insert into
cash_handovers. Stub change affects only cash_handovers `entry` order. The earlier probe "re-tap after clash
refusal" now fails only on its outdated wording assertion; behaviour is unchanged and correct.

Owner conditions:
1. No stale device can overwrite or lose a handover, server-enforced, no manual reloads — MET (insert-only,
   server checks unchanged).
2. Concurrent saves, corrections, duplicate allocation, settings changes across two devices — NOT MET yet:
   items are never double-allocated, but must-fix 1 lets an offline device record the same cash a second
   time as an empty handover after another device saved it.
3. Separate accounts, isolation documented truthfully (sharing not built) — MET (unchanged; D-055).
4. Phone layout — MET: 360px probe shows no horizontal overflow; suite width tests pass.
5. Historical amounts preserved after payment/expense edits — MET (snapshots; changed items flagged).

Independent verification:
- npx playwright test --workers=1: 140 passed, 0 failed (1.6m).
- Real PostgreSQL: read-only `select '<entry>'::jsonb` on am-phase1-pg; node check of the extracted
  `sameHandover()` as above.
- Scratchpad probes A–J re-run against 61fa082 (I reproduces must-fix 1).

Gate: when approved this lands APPROVED → status: approved (held), not done. Red-zone under D-032 (schema,
direct write path, write-status reporting, money records; Hard Rules 3, 5, 6, 7 surface). No merge,
production access or deploy.

## TASK-019 — fourth re-review (b3806c9)

Reviewer: independent, fresh context. Scope: `git diff 61fa082 b3806c9` (index.html → `saveHandover()`
not-ready branch `listShown` stop, `renderHandoverSummary()` not-ready message; tests/cash-handover.spec.js
1 new test; CHANGELOG.md, TEST_REPORT.md), then a final pass over the whole `saveHandover()` state machine.

Verdict: **APPROVED**

Previous must-fix (unseen, item-less handover saved in the same tap after an unreadable history) — FIXED.
Re-ran the third re-review's probe I unchanged: a new handover, offline save fails, another device saves
the only open item, the period is changed while unreadable (no list; summary now reads "Totals appear when
the latest handovers are loaded."), back online, one tap → "Not saved: the list was refreshed…", Save off,
server holds only the original and the other device's handover. Probe H (correction through the same path)
stops on the first tap and stores exactly one correction (`supersedes` set, corrected cash) after an edit.
Probe J (lost reply, then re-tap) closes the form as saved with exactly one stored row for that id.

Final state-machine pass (new probes, scratchpad only):
- K: list visible, save and re-read both fail (list stays on screen), another device takes the ticked
  item, back online, tap → stops with the refreshed list, Save off, nothing inserted.
- L: same, but another device cancels the earlier handover, releasing its items into the period; they
  reappear pre-ticked → ticked set differs → stops, nothing inserted.
- Visible list with only unticked items taken elsewhere → the ticked set is unchanged and the tap saves
  exactly the ticked items on screen (correct: that is what the owner sees).
- (a) No reachable path stores a list the owner has not seen: the not-ready branch saves in the same tap
  only when `#ho-pays` was on screen and the ticked set is unchanged after the refresh; the ready path keeps
  the ticked-vs-entry check. (b) "Saved" is reported only on insert success or `sameHandover()` against
  the stored row; a differing stored row turns Save off and points to Correct. (c) Save is off only after
  "already saved/differs" or "already corrected/not found" (close and reopen recovers) or "list refreshed"
  (any edit re-enables, and the message now says so). (d) A failed read shows an error in history, the form
  refuses to open, and the form never inserts without a successful re-read. `refreshFromCloud()` skips while
  the form is open, so payment amounts cannot change under the open list.

Must-fix: none.

Should-fix (non-blocking):
- After a failed save plus failed re-read the old list stays visible while the summary reads "Totals appear
  when the latest handovers are loaded." Safe, but slightly confusing; consider a "not checked" label on
  the list too.
- `waitForEdit()` registers two once-listeners; when only one fires, the other stays and can re-enable Save
  during a later "Saving…" (e.g. an edit made mid-save). Worst case is a second insert with the same id,
  which the primary key refuses and `settleStored()` reports truthfully — no wrong data, but remove the
  sibling listener when either fires.
- An edit typed during "Checking the latest handovers…" is not in the snapshot compared by `settleStored()`;
  the toast reflects what was on screen at the tap. Same exposure as editing during "Saving…"; low risk.

Owner conditions:
1. No stale device can overwrite or lose a handover, server-enforced, no manual reloads — MET (insert-only
   table, server allocation/correction checks unchanged; no outbox or settings path).
2. Concurrent saves, corrections, duplicate allocation, unrelated settings changes across two devices —
   MET: probes I, K, L and the suite show no double allocation and no unseen save; real-DB forced overlap
   refused (docs/sql/nonprod/task-019-handover-test.out, 19/19 PASS).
3. Separate accounts, isolation documented truthfully (sharing not built) — MET (unchanged: read filtered
   by `user_id`, insert carries `user_id`, RLS second layer; D-055 states sharing is not built).
4. Phone layout at common widths — MET (unchanged layout; suite width tests pass).
5. Historical amounts preserved after payment/expense edits — MET (snapshotted amounts; changed items
   flagged, snapshot never rewritten).
Normal path (open, check, save) is unchanged: the new stop applies only when the history was unreadable.

Independent verification:
- npx playwright test --workers=1: 141 passed, 0 failed (1.5m).
- Scratchpad probes H, I, J (rv5) re-run and K, L (rv6) added against b3806c9: all behave as above.
- Real-DB evidence file re-checked: 19 PASS lines, ALL PASSED (not re-run; no database access used).

Gate: APPROVED → status: approved (held for human merge), not done. Red-zone under D-032: new table and
RLS in supabase-schema.sql, a direct write path, write-status reporting (Hard Rule 6) and money records
(Hard Rules 3, 5, 6, 7 surface). No merge, production access or deploy performed.

## TASK-020 — review (b5bc476)

Reviewer: independent, fresh context (did not build this). Scope: `git diff 9782b5b..b5bc476` (index.html →
`validHandover()`, `handoverFromRow()`, `handoverTotals()`, `renderHandovers()`, `openHandoverModal()`,
`renderHandoverExtras()`, `hoExtra*()`, `hoRoomBill()`, `buildHandoverEntry()`, `renderHandoverSummary()`,
`sameHandover()`, `handoverCancelled()`, `saveHandover()`, `handoverBreakdown()`, `openHandoverDetails()`,
`renderDashReceipts()`, `renderDashboard()` labels, CSS; tests; docs D-056, DATA_MODEL, FEATURES; TASKS,
CHANGELOG, TEST_REPORT), against the owner's six requirements and the TASK-020 acceptance criteria.

Verdict: **APPROVED**

Checked:
- Arithmetic. `handoverTotals()`: expected = caretaker payments + collections lines − expenses − deductions
  − prior; received = cash + transfer; rent/electricity include collections of that kind; `unallocated` =
  lines missing room or cycle. Worked example re-derived: 7,500 + 800 − 250 − 1,000 = 7,050; received 7,072
  → Over 22. Owner-direct payments stay outside expected, as in TASK-019.
- Dashboard card (`renderDashReceipts()`): current, non-cancelled handovers dated in the selected month;
  value = cash + transfer + paid-to-you-directly; `prior` shown on its own line and never added; separate
  from `#dash-stats` (Tenant Collections and Net Income computed from bills/payments/expenses exactly as
  before; only labels changed). No path adds a handover or a collections line to revenue.
- Imported report once: legacy settings line hidden only when a current handover carries
  source `reportedCashHandovers:<key>`; that row's payments enter `handoverAllocated()` (client) and the
  unchanged D-055 trigger (server), so they are never offered or accepted again.
- Version rule: lines present ⇒ version 2 required; plain weekly handovers stay version 1. TASK-019 clients
  (`h.version === 1` only) skip v2 rows rather than misreading them; v1 rows written now carry empty
  `collections`/`deductions` keys and optional `source`, which TASK-019 `validHandover()` and
  `sameHandover()` ignore. New clients read old v1 rows via the `handoverFromRow()` defaults.
- `saveHandover()` safety paths unchanged and still sound with the new lines: ticked-items equality still
  compares only payment/expense checkboxes (lines come from `_hoDraft`, not from ticks); the not-ready
  re-check and `listShown` stop are untouched; lost reply → `sameHandover()` now includes collections and
  deductions with key-order-safe canon and undefined→[] mapping, so a stored v2 row confirms only when the
  lines match. `handoverCancelled()` requires no lines. Correction prefill keeps `source`, lines and the
  original out-of-period payments (`_hoDraft.own`).
- Hard Rule 4: card shows "Loading handovers…" or the error with Retry whenever `handoversReady()` is false;
  never ₱0 (asserted by test). Hard Rule 5: read `.eq('user_id', owner)`, insert carries `user_id`,
  `handoverList()` checks owner; no new query. Hard Rule 3/6: no new write path; still one insert, no
  outbox; no bill, payment, reading or expense write anywhere in the diff.
- XSS: room numbers (`esc`/`escAttr`), deduction labels, collection rooms/cycles, expense descriptions,
  dates, notes and error messages are escaped; kind labels are static. `source` is never rendered.
- Scope: nothing unrelated. Stat relabels serve requirement 6; the `Caretaker handover` mode default only
  affects who is pre-selected for candidate payments.

Independent verification:
- `npx playwright test tests/handover-reconciliation.spec.js tests/cash-handover.spec.js --reporter=line`:
  33 passed, 0 failed.
- tools/Verify-Decisions.ps1: 27/27 hold; tools/Check-DocsConsistency.ps1: no drift.
- Production data step not observed (private, not in Git); no database access used.

Must-fix: none.

Should-fix (non-blocking):
- Release order. TASKS.md lists the insert before fast-forwarding main. Until a device runs the TASK-020
  build (service-worker cache included), it skips the v2 imported row: it still shows the legacy line and
  pre-ticks the imported payments in a new handover, which the server then refuses ("Already in another
  handover") until they are unticked. Safe, but confusing: deploy first, confirm the new build on the
  owner's phone, then insert.
- `hoRoomBill()` uses `db.rooms.find(x => x.number === room)`; when several room records share a number
  (past tenant profiles, imports without skip-duplicates) it can pick one without the bill and hide the
  "already has a bill" warning. Match bills by `billRoomLabel(b).number === room && b.period === cycle`.
- Browsers without `<input type=month>` (desktop Safari/Firefox) fall back to text; a mistyped cycle makes
  the entry invalid but the message only mentions dates, amounts and deduction descriptions. Mention the
  reading cycle format (YYYY-MM).
- A cancelled imported handover (correction with nothing left) still carries `source`, so the legacy
  line stays hidden; acceptable, but consider showing it again when the import row is cancelled.
- Before the insert, confirm the settings key is exactly `2026-12-07` so the source string hides the
  legacy line.

Gate: APPROVED → status: approved (held for the owner-authorized release), not done. Red-zone under D-032:
money and payment arithmetic (Hard Rule 7), the cash_handovers write path and its lost-reply reporting
(Hard Rules 3, 6), and a one-time production data insert. No merge, production access or deploy performed.

## Bill sheet compact density — review of 26dfa0f

Reviewer: claude1, independent fresh context (did not build). Lightweight UI-only path, branch
`billsheet-compact-density` against main 2300323.

Verdict: **APPROVED**

Checked against the owner's request:
- Compact default on desktop: `#bs-compact` checked by default; `renderBillSheet()` reads `apt_bs_density`
  only to opt out (`'comfortable'`). 21 rooms at 1366x768: rows measured 31px (last row 32px), body text
  13px. Vertical padding reduced only under `.bs-compact` inside `@media screen and (min-width: 641px)`.
- Compact note icons: `+` / `✎` icon buttons, accessible names Add note / Edit note via a visually hidden
  label (icon `aria-hidden`), `title` tooltip, 24px on fine pointers, 44px under `(pointer: coarse)`.
- Truncation and click-to-expand: one-line ellipsis, full text in `title`; click, Enter and Space toggle
  (Space verified not to scroll the page); `aria-expanded` kept in sync; expanded state survives
  `renderBillSheet()` (`billSheetExpandedNotes`); focus ring visible (screenshot).
- Sticky header and totals pinned to the window (no ancestor clips; header bar is not sticky, so top: 0 is
  correct); wider-than-window sheet switches to its own scroll box (`fitBillSheetScroll()`); zebra rows on
  `tbody tr:nth-child(even)`, subtle g50 against white; cell text colours unchanged.
- All columns preserved: all column checkboxes on at 1920px render every column; totals text identical
  between Compact and Comfortable.
- Phone: every new layout rule is inside the min-width 641px screen query; `.bs-note-cell` is
  `display: contents` and the icon hidden elsewhere. Cell geometry of the first four cards at 390px is
  byte-identical to main (measured both builds); screenshots match visually; toggle hidden; no sideways scroll.
- Print: sticky/zebra/compact rules are screen-only; print still hides `.bs-note-edit`; note text keeps its
  base pre-wrap styling. `.bs-hscroll` has no print effect (print forces `.tbl-wrap` overflow visible).
- Financial arithmetic, persistence, settings sync, user scoping: diff touches none of `value()`,
  `totalValue()`, bill/payment code, `persistUpsert()`/`persistDelete()`, `saveBillSheetPreferences()`,
  queries or `_headers`. New state is a device-local localStorage key and an in-memory Set only.
- XSS: note text goes through `esc()` in content and `escAttr()` in `title`; `data-note-key` is
  `escAttr(room|period)`. Rendered a note containing `<img src=x onerror=...>`, double and single quotes:
  shown as literal text, title round-trips exactly, handler never ran. Inline `onkeydown` is static code
  (CSP already permits inline handlers used throughout).
- Column regressions: Auto-fit columns and Alt+Arrow reorder still work in compact; `applyBillSheetWidths()`
  measures the now-smaller note button, so the notes column minimum shrinks accordingly (intended).

Must-fix: none.

Should-fix (non-blocking):
- `tests/bill-sheet-density.spec.js` (notes test) still contains debugging leftovers: a monkeypatch of
  `window.toggleBillSheetNote` that logs into `window.__log`, capture listeners, and
  `console.log('DBG', ...)`. Remove them; the Enter assertion does not need them.
- Outside compact desktop (phones, Comfortable view) the note text is still `role="button"`, `tabindex="0"`
  and toggles `aria-expanded`, but nothing changes visually because the full note is already shown. That
  adds a tab stop and announces an expandable control that does nothing. Only expose the button semantics
  when compact desktop truncation applies, or omit `aria-expanded` when not truncated.
- `fitBillSheetScroll()` re-checks overflow only on render and window resize. Every current width change
  re-renders, so this holds today; a future width change that skips `renderBillSheet()` must call it too.
  A one-line comment beside `applyBillSheetWidths()` would keep that visible.
- Coarse-pointer desktops/tablets in compact get 44px note buttons, so rows grow to about 44px there;
  acceptable for touch, but the 28-32px target only holds for fine pointers. Worth one line in FEATURES.md.

Evidence:
- Full suite `npx playwright test`: 154 passed, 2 failed (cash-handover two-devices race,
  phase1 billing preview) under parallel load; both are unrelated to this diff and passed on a serial rerun
  of those files (42/42). `tests/bill-sheet-density.spec.js tests/bill-sheet.spec.js`: 34 passed.
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1: 27/27 hold.
- Rendered myself with a scratch Playwright script (outside the repo, synthetic 21-room data, stubbed
  Supabase, no production or credentials) and viewed: 1366x768 top, scrolled (header pinned), note expanded
  with focus ring, Comfortable view; 1920x1080 with every column on; 390px phone viewport for this branch and
  for main (identical), plus 390px full-page and measured card geometry (identical to main).

Gate: `done` (reversible UI). Only CSS, rendering markup for the note cell, a device-local display preference
and a scroll-box helper changed; no Hard Rule 3-7 surface (reads, writes, outbox, user_id scoping, write
status, bill/payment arithmetic), no auth, schema or `_headers`. A bad result is reverted by a revert commit.
Not merged or deployed by the reviewer.

Recheck of f5b9411 (same reviewer, `git diff 26dfa0f f5b9411`): CONFIRMED, all four should-fixes applied.
(1) Debug code gone from the notes test; it now re-renders and asserts the note stays expanded. (2) Note
text gets role/tabindex/aria-expanded/title only when compact and min-width 641px. Rendered: present in
compact 1366px, absent in Comfortable 1366px and at 390px, and restored with expanded state after resizing
390px back to 1366px (matchMedia listener re-renders the active sheet). The 390px card looks the same as
before. (3) Comment on `fitBillSheetScroll()` present. (4) FEATURES.md touch-desktop row height line present.
`tests/bill-sheet-density.spec.js tests/bill-sheet.spec.js`: 34 passed. Verdict stays APPROVED; gate `done`
(reversible UI, no Hard Rule 3-7 surface).



## TASK-021 independent Standards review — 2026-12-15

Verdict: REWORK (Standards axis only). Spec review remains independent and pending aggregation.
Reviewer: codex, fresh Standards context, detached review worktree ledger-standards-review-70fb49e.
Pinned base: 7370fa96b229d28778b8c54f9d7c71d3f2c33384.
Pinned head: 70fb49e49423624193a96a6384618f3dbef365c3.
Reviewed git diff 7370fa9..70fb49e and commits 4d925e6, 9bfc149, 70fb49e.

Must-fix:
- P1 — index.html / loadCashFacts, renderCashReport, cashProjection: reject partial source/history
  reads before certifying remaining. The event loader performs one unpaginated owner-filtered select,
  requests no exact count, and marks any valid returned array ready. Cash also relies on existing
  unpaginated db and cash_handovers arrays without a completeness check. A successful limited response
  can omit a correction, cancellation or transaction and still produce verified remaining. This
  violates TASK-021's explicit no-partial-read acceptance and CLAUDE.md Hard Rule 4's read-error safety
  principle. Supabase documents a default maximum of 1,000 rows; production settings were not inspected.
  Primary reference: https://supabase.com/docs/reference/python/select (project-wide result ceiling);
  pagination order reference: https://supabase.com/docs/reference/javascript/range .
  Reproduction: a Node VM extracted and executed this pinned head's actual loadCashFacts and
  deriveCashLedger functions with synthetic responses. Return opening100 dated2027-01-01 plus999
  future remittances, omitting the1001st event correcting opening to200. Result: received1000,
  cashState.status ready, verified true, remaining10000 cents; complete history gives20000 cents.
  Separately,1001 January payments of1 with zero opening yield100100 cents; feeding the first1000
  yields certified100000 cents. A missing final handover can likewise hide reconciliation evidence;
  comparing returned raw rows with interpreted rows detects malformed rows, not server truncation.
  Small bounded remedy: ordered paginated event reads with exact completeness verification, plus
  Cash-only owner-scoped count guards for bills/payments/expenses/mortgages/handovers against loaded
  arrays; fail visibly closed on missing count, mismatch or any failed page/count. Preserve legacy
  loadDB/Restore/outbox behavior. Exercise capped event/source results and second-page/count failures,
  including account/request changes during all additional awaits.

Should-fix:
- P3 — docs/DECISIONS.md / TASK-021 planning decision: the new persisted design choice uses a
  TASK-021 heading rather than the required D-0NN decision heading. QA.md Documentation requires a
  new D-0NN for a non-obvious choice; CLAUDE.md Tooling Gotchas documents the exact machine-readable
  decision shape. Give the decision its next available stable identifier and valid Verify pointers.
  Verify-Decisions passes the prior27 pointers; that does not validate the unregistered decision.

Evidence:
- python tests/sql/cash-ledger-security.py:23 passed,0 failed; existing local am-phase1-pg only.
  Script created/dropped synthetic database cash_ledger_test_017edbfb7b8d. Owner RLS/forgery/foreign
  source, anonymous access, append-only grants, correction uniqueness, date/kind/version rejection,
  cancellation, reimbursement concurrency/corrections and source fingerprint checks passed.
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1:27/27 pointers hold.
- git diff --check 7370fa9..70fb49e: passed. No browser/UI suite run by this Standards reviewer;
  that belongs to the independent Spec context. DESIGN.md absent. No speculative baseline-smell
  refactoring finding; the documented one-file vanilla architecture takes precedence.
- Reviewed AGENTS.md, CLAUDE.md hard rules, WORKFLOW.md, TASKS.md TASK-021, QA.md, SELF_REVIEW.md,
  STATUS.md, relevant architecture/model/decision/glossary changes, TEST_REPORT.md, CHANGELOG.md,
  source diff, test changes and SQL proposal. No credentials or production APIs accessed.

Gate: held red-zone. This change touches schema, financial selection/totals, reads, owner scoping
and write status. Even after independent recheck passes, the permitted status is approved, held
for explicit human merge/migration authorization; never done or automatic deployment. No approval,
TASKS status change, source fix, commit, push, merge or production migration performed here.

# TASK-021 independent Spec and rendered UI review — 2026-12-15

Reviewer: fresh Codex context; no implementation edits. Verdict: **rework**.
Pinned base `7370fa9`, implementation commits `4d925e6`, `9bfc149`, `70fb49e`;
reviewed diff `7370fa9..70fb49e`. This review covers requirements and rendered UI;
the separate standards/security reviewer owns the SQL/security verdict. No approval,
production operation, credential access, push or merge performed.

## Must fix

**S1 / P1 — Source-date changes remain silently certified after annotation.**
Criterion: “Source edits preserve annotations and flag source change.”
At `saveCashFact` only `amountSnapshot` captures the canonical source state;
`deriveCashLedger` compares only that amount. Repro: opening January1=100;
payment p originally January2=10; confirm its actual date January2, storing
amountSnapshot10. Edit the original payment date to February2 without changing10.
January projection still returns collections1000 cents, remaining11000 cents,
verified=true and warnings=[]; it never flags the changed source. Preserve the
explicit annotation but snapshot relevant source fields at review and flag later
changes. Comparing annotation date with current source date alone is insufficient,
because a deliberate date override may differ from the original source already.
Add regression for a non-amount edit after annotation, including date/month and
other relevant source identity/classification changes.

**S2 / P1 — Suspected duplicates can produce a certified doubled balance.**
Criterion: “Suspected duplicates warn, never auto-match.” `deriveCashLedger`
warns about equal-date/equal-amount mortgage/expense pairs only. Distinct payment
IDs for the same bill/date/amount produce two collections and no warning. Similarly,
canonical payment10 January2 plus a reported collection10 confirmed January2
without a linked record produces collections2000 cents and remaining12000 cents
against opening100, verified=true, warnings=[] when handover reconciliation is
otherwise clean. Confirming a date is not explicit duplicate reconciliation.
Warn about plausible canonical/canonical and reported/canonical overlap without
silently matching or deleting either. Require explicit resolution before certifying
remaining. Preserve legitimate separate payments through an explicit distinctness
decision rather than treating matching values as proof of duplication.

**S3 / P2 — Some new Cash actions miss the required44px touch target.**
Criterion/design brief: “Existing cards/forms/buttons, 44px targets and 8px gaps.”
At390px, expand Saved openings, remittances and review history: Correct and Cancel
fact measure34px high. A failed Cash read's Retry cash records also measures34px.
The main toolbar and ledger Review actions correctly measure44px. Apply the Cash
minimum consistently and check spacing in expanded history and errors. Evidence:
`test-results/review-ui/history.png`, `error-normal.png`. Nielsen H7 severity2:
small correction/recovery targets impede frequent phone operations.

## Criterion assessment

| Contract criterion | Result and evidence |
|---|---|
| Billing unchanged; actual cash dates and bill references; no period/receipt-date fallback | Pass for reviewed diff and fixtures. Existing Billing report arithmetic is unchanged; crossmonth fixture retains bill period while placing receipt by date. Full baseline suite passes. |
| Canonical once; current noncancelled handover provenance; internal amounts excluded; snapshot/link discrepancies; suspected duplicate warning | Partial: explicit links, snapshot mismatch, cancellation/supersession and no internal income covered. S2 misses suspected duplicate warnings and can certify doubled collections. |
| Missing/range/unallocated history explicit; opening zero/unknown/midmonth/rollover; future exclusion; uncertainty blocks certification | Partial: tested zero/unknown/midmonth and future flow exclusion pass. Existing conservative global warnings may block later months even after opening; this is explicitly disclosed, not a claimed regression. Incomplete API-history risk belongs to separate standards review. |
| Payer distinction; partial/owed/reimbursed; reimburse once; serialized limits; external Mom; separate mortgage/deposit | Pass in reviewed synthetic projection/UI fixtures for known scenarios; SQL concurrency requires separate security verdict. Personal repair75 with partial repayment25 leaves50 owed; no second expense. Deposit Applied creates no new cash; deposit annotations label liability. |
| Owner insert-only missing-fact event store; no duplicate transaction store/settings/Restore/outbox/auth changes; validation/history/idempotency; proposal only | Reviewed design/diff fits intended surface. Final owner/security/correction/concurrency acceptance depends on separate standards/SQL review. No production migration claimed. |
| Separate lazy reads; errors/Retry; epochs/acknowledged saves; legacy Reports/core usable; annotations survive source edits and signal change | Partial: lazy/error/retry, stale-account and unknown-response fixture checks pass. S1 misses non-amount source changes. Complete-history assurance also needs standards finding resolution. |
| Selectors, summary, chronological rows, discrepancies, minimal controls/corrections, Messenger detail/warnings/equal totals, truthful verification | Functional fixtures pass for implemented scenarios. Copy shares projection and itemizes expenses/Mom/reimbursements; uncertain remaining stays explicit. S2 can feed a wrong certified total to both screen and Messenger. S3 violates touch-target brief. |

No unrelated feature expansion found. Source records, Billing, settings and existing
outbox paths are preserved by the reviewed Cash actions. No fabricated historical
fix or live verification claim was introduced.

## Independent verification

Local dependency setup: `npm ci --ignore-scripts`, existing lockfile, no dependency
changes. `npm test -- --workers=1`: **174 passed,0 failed (1.9m)** on70fb49e.
Tests loaded this review checkout's fixture/stub. Before reusing loopback4173,
HTTP/index and checkout/index SHA256 both equaled
`524986087B404C5DEA1E4D4DE262BF35C26445468E602B925C0BFA8662D784F5`.
After the parent resumed rework, additional state checks intercepted index.html
with this checkout's frozen70fb49e bytes and its own stub. Projection repros above
used the frozen deriveCashLedger implementation and synthetic sources only.

UI tier2 skill and its verification/principles references applied. Chromium
screenshots independently rendered and **visually inspected**:
`test-results/review-ui/cash-{320,360,390,768,1366,1600}.png`,
`empty-opening.png`, `remittance.png`, `remittance-200-top.png`,
`remittance-200-bottom.png`, `error.png`, `loading.png`, `long-unknown.png`,
`personal.png`, `history.png`, `rejected.png`, `saving.png`, `error-normal.png`.
Some immediately captured responsive cells precede the existing50ms table-label
decorator; settled viewport captures show labels. Do not mistake that capture timing
for a persistent missing-label finding.

No page overflow at six requested widths. The200% form reflows, its date is readable,
and Save/Cancel remain reachable by scrolling. Remaining uncertainty is textual;
opening unknown, first-run empty movements, loading, retry error, personal payer,
long description, rejected save, disabled Saving and acknowledged-save modal exit
were exercised. Native visible labels and focused date outline inspected. Keyboard
activation opens Set opening balance and submits through amount/note/Cancel/Save
tab order; amount focus was placed explicitly because date fields contain native
subfields. Primary blue/white contrast computed5.17:1; muted gray/light background
4.63:1. No new motion added. Main financial numbers are readable, but amount columns
are left aligned rather than the skill's preferred right alignment (minor follow-up).

Heuristic findings: H7 severity2 for S3; H1/H5 severity3 for S1/S2 falsely certifying
unreviewed changes/overlap. Real iOS/Android devices, assistive technology and physical
printing remain unverified; print was unchanged. Existing enlarged whole-page header
overflow remains outside the changed Cash form and is not certified here. No axe
package was present; no automated whole-page accessibility compliance claimed.

Release remains held pending must-fix recheck, separate SQL/security verdict,
independent final review and the project's human migration/release authorization.



## TASK-021 independent Standards recheck — 2026-12-15

Verdict: STANDARDS PASS at 5301bfe562899ee40f51b3b63b0a802f548b326b.
This closes the Standards P1 completeness finding and P3 decision-identifier finding from the
70fb49e review. Final combined task approval remains with independent Spec aggregation.
Reviewer: codex, fresh dedicated detached ledger-standards-recheck-5301bfe worktree.
Reviewed pinned diff70fb49e49423624193a96a6384618f3dbef365c3..5301bfe562899ee40f51b3b63b0a802f548b326b,
commit5301bfe, original TASK-021 contract and applicable previously loaded project standards.

Must-fix: none found in this Standards recheck.
Should-fix: none added. No speculative refactoring recommendation.

Fix verification:
- loadCashFacts uses owner-filtered, stable-ID-ordered pages and exact counts; it rejects missing or
  changing counts, overlapping IDs, premature empty pages and any failed page. Only a complete,
  validated result replaces cashState. Session identity, explicit owner identity and request sequence
  guard state replacement after page and count awaits. Cash-only source counts guard payments,
  expenses, mortgages, bills and handovers before rendering/copying a certifiable report. Existing
  loadDB, Restore and generic outbox behavior remain unchanged.
- D-057 now identifies the persisted Cash design choice and adds two valid Verify pointers.
- Reviewed new source snapshot/separate-candidate confirmation fields, SQL type checks and custom
  option escaping. They preserve owner-scoped insert-only history and do not introduce source writes,
  a new framework, dependencies or production execution. UI rendering itself remains Spec review's
  responsibility; this reviewer checked the security/data paths rather than claiming device QA.

Independent evidence at this exact frozen head:
- python tests/sql/cash-ledger-security.py:25 passed,0 failed in existing local am-phase1-pg only.
  Synthetic database cash_ledger_test_e3c4db9b693c created and dropped by the script. Includes owner
  RLS, foreign source/forged owner denial, anonymous denial, insert-only grants, serialized concurrent
  reimbursements/corrections, amount/date/version checks, confirmation type checks and source
  fingerprint preservation. No real Supabase/PostgREST or production validation claimed.
- Node VM extracted the actual pinned loadCashFacts, renderCashReport and copyCashMonth functions:
  8/8 independent cases passed.1002 valid events loaded in3 pages with5 owner-filtered source counts;
  a source-count mismatch blocked report rendering and copying. Overlapping pages, changed count,
  premature empty page, missing count, second-page failure and count failure each yielded error with
  no partial history. Switching to account B during account A's second page preserved B's state.
- tools/Check-DocsConsistency.ps1: no drift. tools/Verify-Decisions.ps1:29/29 pointers hold.
- git diff --check70fb49e..5301bfe: passed. Source snapshot and tests/evidence diff inspected.
  Full browser suite was not rerun by this Standards reviewer; independent Spec reviewer owns it.

Gate: approved/held red-zone is appropriate only after combined independent review passes. Schema,
financial record selection/totals, reads, scoping and write status remain protected. Never done or
automatic merge/deploy; explicit human merge and separately authorized migration/release required.
Only REVIEW.md was changed in this worktree. No TASKS status edits, source fixes, credentials,
production APIs, commit, push, merge or database migration performed.



## TASK-021 Spec/UI recheck — 5301bfe — 2026-12-15

Fresh independent recheck of70fb49e..5301bfe562899ee40f51b3b63b0a802f548b326b.
Verdict: REWORK, remaining S2 effective-date case. No source/TASKS edits.

S1 is resolved for new annotations: sourceSnapshot retains the reviewed canonical
record; date-only edits now warn while preserving explicit annotation/history.
S3 resolved: expanded Correct/Cancel fact and error Retry measure44px at390px.
Annotation separate-transaction checkbox200% label is fully readable and clickable
with no internal overflow (262px scroll/client width); Save/Cancel remain reachable.
Independently rendered and inspected test-results/spec-recheck/history390.png,
annotation200-top.png, annotation200-checkbox.png, annotation200-bottom.png and
error390.png. Existing enlarged page header remains an acknowledged prior limitation.

Residual S2 / P1: criterion “Suspected duplicates warn, never auto-match.”
Duplicate candidates use raw record.date instead of the ledger's explicitly
confirmed actual date. Browser repro with actual app helpers: opening January1=100;
canonical payment p raw February2=10 with current sourceSnapshot and confirmed
actual date January2; reported collection10 explicitly confirmed January2, no link
or separate confirmation, handover cash10 with no discrepancy. January projection
contains two January2 movements and returns collections2000 cents, remaining12000
cents, verified=true, warnings=[]. Two canonical payments with differing raw dates
overridden to the same actual date have the corresponding gap. Compare effective
actual dates consistently in projection, duplicate candidates and separateSources
acknowledgement keys; changed effective candidate dates must invalidate old consent.
Parent notified before approval.

Before local testing, HTTP4173 index and this checkout SHA256 both matched
4852837B4990FC8133D7E48B88A52E2646C71EF8568610413690664685213646.
Local npm ci --ignore-scripts used unchanged lockfile. Full180-test independent
run is recorded in the following completion entry. Additional browser probes used
this checkout's own frozen HTML and stub. Standards PASS5301bfe was relayed by
parent: SQL25/25, completeness/owner Node8/8 and docs29/29; final approval still
requires the effective-date correction and independent recheck.

Independent full-suite completion on5301bfe: npm test -- --workers=1 —180 passed,0 failed (2.0m). This green run does not cover the effective-date residual above.


## TASK-021 final affected Standards recheck — 2026-12-15

Verdict: STANDARDS PASS at bfb64966c63abb3e02838acc2818ea318b5266bb.
Reviewed pinned5301bfe562899ee40f51b3b63b0a802f548b326b..bfb64966c63abb3e02838acc2818ea318b5266bb
in the dedicated detached ledger-standards-final-bfb6496 worktree. No must-fix or should-fix found.

The shared cashRecordDate helper keeps effective-date selection consistent between canonical rows,
overlap detection and acknowledgement gathering. cashSeparateKey binds acknowledgement candidates
by source type, original-record fingerprint and effective date, preserving explicit confirmation
without automatic matching. Deposit Applied retains its no-new-cash label despite conflicting
classification. No SQL, read-completeness guard, owner boundary, write acknowledgement, generic
persistence/outbox/Restore, dependency or architecture change in this affected diff.

Independent checks: six Node VM assertions executed the actual pinned date/key helpers, confirming
confirmed/source/unknown date selection and distinct keys after type, effective-date or record changes.
Check-DocsConsistency: no drift. Verify-Decisions:29/29 pointers hold. git diff --check5301bfe..bfb6496:
passed. Existing independent SQL25/25 and completeness/ownership8/8 evidence from5301bfe remains
applicable because those paths are unchanged. Browser/visual recheck belongs to the independent Spec
reviewer; no additional browser, device or live persistence verification claimed here.

Standards accepts the final head; final combined verdict remains with Spec aggregation. The release
gate remains approved/held red-zone, never done or automatic merge. Explicit human merge and separate
migration/release authorization remain required. Only REVIEW.md changed here; no source fixes,
TASKS edits, production access, credentials, commit, push, merge or migration performed.

## TASK-021 final independent combined verdict — 2026-12-15

**Verdict: APPROVED — HELD for human merge.** Reviewed final implementation head
bfb64966c63abb3e02838acc2818ea318b5266bb, base7370fa9. Independent Spec/UI
reviewer aggregates the separate final Standards PASS entry above. All recorded
must-fixes are resolved; no new must-fix identified in the bounded affected diff.
This is approval of the local implementation/proposed SQL, not authorization to
apply a production migration, modify live records, push, merge or deploy.

S1 sourceSnapshot captures reviewed source state and flags non-amount changes while
preserving explicit annotations and history. S2 uses shared cashRecordDate for
canonical rows, reported overlap, same-type duplicates, mortgage/expense overlap
and form candidate gathering. cashSeparateKey binds source type, raw-record
fingerprint and effective actual date. Explicit separate confirmations work for
reviewed candidates; a changed candidate/date or new candidate warns again. The
previous February2-recorded/January2-confirmed payment plus January2 reported10
repro now warns and returns null remaining. S3 scoped44px history/retry targets
were independently measured and rendered at5301bfe, unchanged in this final diff.
The separate complete-history/security fixes passed independent Standards checks;
Cash fails closed on capped/mismatched legacy source arrays rather than silently
certifying a partial balance. The legacy loader itself remains unchanged.

Final independent focused command: npx playwright test tests/cash-ledger.spec.js
--workers=1 — **25 passed,0 failed (15.2s)**. Before reuse, HTTP4173 and local index
SHA256 both matched
7AA3AFFFA7C1A375F4664012EAE8DE3EFDE057B065EB91ECCF16FF858C7300BC.
This checkout supplied fixtures/stub. npm ci --ignore-scripts used the existing
lockfile without dependency changes. Five additional independent assertions using
the actual frozen projection/date/key functions passed: overridden reported match
blocks certification; exact effective candidate acknowledgement permits legitimate
separate collection; changed effective date invalidates old reported acknowledgement;
old canonical candidate acknowledgement also invalidates; Deposit Applied retains
zero-new-cash treatment despite conflicting liability annotation. The prior full
independent suite was180/180 at5301bfe; the bounded final date-logic change adds one
focused regression, making181 total tests. A full181 run is not claimed. No SQL or
read/owner guard changes occurred after their independent passing evidence.

Rendered UI evidence carries forward: initial6 widths320/360/390/768/1366/1600 and
200% form, plus five affected annotation200%/history/error screenshots inspected
independently at5301bfe in the preserved ledger-spec-recheck-5301bfe worktree under
test-results/spec-recheck. Final affected diff changes date/duplicate logic and
Deposit Applied wording only; no further layout/control render changes. Focused
responsive regression still passes. Real iOS/Android/assistive technology and
production Supabase/PostgREST/cross-device persistence remain unverified, not passed.
Existing enlarged global header behavior, conservative unresolved-history warnings,
legacy-loader API ceiling (Cash refuses certification), and event backup outside
generic Restore remain disclosed limitations. Production schema compatibility,
backup/recovery and live read-only verification belong to separately authorized
release/migration work.

Gate chosen: **approved**, never done. TASK-021 touches financial report selection,
owner-scoped reads/writes and proposed SQL; CLAUDE.md D-032 red-zone requires held
human merge plus separate migration/release authorization. No production action
was performed. Reviewer changes are limited to this append-only REVIEW.md and
TASK-021 review→approved status.

## 2026-12-17 — TASK-021 Messenger report fix (owner Option 1) — APPROVED
Independent fresh-context reviewer (claude2 subagent; not the builder context) reviewed b120e5a..672dc70,
then rechecked 672dc70..f503681. Verdict APPROVED both times; no must-fix.
Checked: diff limited to cashMonthText, one CSS rule (cash table buttons nowrap), tests and docs;
deriveCashLedger, SQL and accounting unchanged. Every id path traced (payment rooms from labels,
expense names from category/description or the word "Expense", fixed mortgage/reimbursement/deposit
labels, handover id used only to look up its date, reported labels, undated as count/total, unknown
warnings as a count): no id reaches the text. Groups partition the rows behind r.collections and sum
to it. Remaining shown only when verified. Null amounts/dates safe. Nothing new reaches innerHTML.
Full suite 184/184 (reviewer run). Real data (private local seed, temp spec deleted): December 33
lines, November 31, no ids, groups equal collections, copy equals shown text.
Should-fixes applied in f503681 (caretaker-copied dates flagged per line, "records" wording, deposit
labels kept) and rechecked. Left as labelled: "Still to confirm" lists all months' items.
Optional: a committed test for the refunded-deposit label.
Gate: **approved** (red-zone TASK-021 as a whole); the owner's consolidated release approval of
2026-12-17 authorizes the held merge and migration under the qualified release procedure.

## 2026-12-18 — TASK-022 Cash Ledger opening-based reconciliation — APPROVED (after one rework)
Independent fresh-context reviewer (claude2 subagent; not the builder context) reviewed e11dc89: REWORK,
one must-fix (duplicate-ID warning took the record date and could be classed as history; structural
items must stay current). Rework 9ba8ba3 also took should-fixes: historical collection dates scoped by
the later of recorded and handover date; snapshot mismatch dated by the record's effective date;
caretaker-held counts only handovers up to the viewed month. Recheck: APPROVED.
Checked: tracked = opening + same-interval movements; verified remaining unchanged in form; handover
cash, reported lines and pre-opening flows never added; caretaker-held a subset of tracked; every
issue text free of record IDs; Reimburse only while owed; new HTML escaped; no writes, schema or event
changes; billing untouched. Suite 188/188 (reviewer run). Real data (read-only private seed): December
verified, remaining equals the reviewer's independent recomputation; 24 items before opening, 0 current.
Nit: importedDates keeps the last of two imported handovers linking one payment (data that should not exist).
Data note for the owner: the confirmed opening is dated 2026-12-19, so every record through 12-18 is history.
Gate: **approved** (red-zone cash arithmetic); the owner's request "Test and review before deployment"
authorizes the merge after this approval.

## 2026-12-21 — TASK-023 Messenger family money update — APPROVED (after one rework)
Independent fresh-context reviewer (claude2 subagent; not the builder context) reviewed 71fb445: REWORK.
Must-fix: undated payments out could vanish from the message; the handover line counted owner-received
links and hid recorded dates; the reserved-deposit figure netted refunds of older deposits. Should-fix:
later-month handovers shown, per-amount payment method, unlinked receipts merged, invalid repayment
wording, footnote per month. Rework 9abf1c6 fixed all; recheck with the original probes: APPROVED.
Checked: total always equals the ledger's tracked amount, formula only when it reconciles, no double
counting (handover cash/transfer, reported lines, superseded handovers, pre-opening rows), no IDs,
deriveCashLedger additions change no amount or verification rule. Suite 191/191 (reviewer run).
Design decisions accepted: receipt split shown and opening split reported as not recorded; provisional
rule; deposit room via a unique room deposit record; handover cash proof; unknown-tenant-date items
blocking verification but omitted from the message note; header date rule.
Nit: an undated personally funded expense is included in the "payments out not deducted" note.
Real data (read-only private seed): the owner's example reconciles exactly (opening, newly received,
total, cash/GCash receipts, reserved deposit, groups, provisional footnote).
Gate: **approved** — held for human merge (red-zone: deriveCashLedger and money presentation).


## 2026-12-21 — TASK-024 Messenger wording simplified — APPROVED
Independent fresh-context reviewer (claude2 subagent; not the builder context) reviewed c8481d3 against
base 1a5d45e. Diff touches only cashMonthText (presentation) plus tests and evidence; deriveCashLedger,
allocations, date confirmations, verification rules, schema, writes, auth and sync are unchanged.
Checked: handover line "Received from the caretaker on <date>: <amount>" with no tenant-date wording;
ending order Total apartment funds held → formula → "The <received> newly received consists of:" →
"Includes <amount> reserved for refundable deposits."; total is r.tracked; formula terms omit zeros,
"Same as the previous balance…" when nothing moved, and the exact-cents check (integer centavos)
drops the formula and adds "The total does not match the items listed above; it is being checked."
on mismatch. Breakdown sums the same receipts as "newly received" (always reconciles); physical cash
only from Cash mode or a handover whose own cash/transfer totals prove it, otherwise handover-mode
money is "Method not recorded"; recorded modes (GCash, Maya, banks, Check, "Other method", unknown
legacy strings) kept, PAY_MODES order with unknown strings next and "Method not recorded" last;
Deposit Applied rows carry zero cash and never appear. Breakdown is labelled as new receipts and is
omitted without an opening, so it cannot read as the split of all funds held. Deposits stay gross
with refunds stated separately; caretaker-held line kept; amount-affecting notes (funding unknown,
undated in/out, reported amounts, other current issues) kept. The app's Cash Ledger rendering and
issue texts are untouched, so verification status and unknown tenant dates remain visible in-app
(asserted in the family fixture test). No IDs or hardcoded names, dates or amounts.
Tests: suite 192/192 (reviewer run, local static server). The new test covers deductions-only,
no-movement, unproven handover cash, Maya/Check kept, and the mismatch note.
Must-fix: none.
Should-fix: (1) label() maps the internal channel token 'cash' to "Physical cash", so a legacy
payment whose raw mode is lowercase "cash" would be shown as physical cash although channel() treats
it as unrecorded; use a distinct internal token or compare modes case-insensitively in one place.
(2) STATUS.md is listed in the contract's files but was not updated; update it at release.
Gate: **approved** — held for human merge. Contract is Risk: High and the change is money
presentation inside the Cash Ledger red-zone surface; when torn, D-032 says choose approved.
Recheck 85b7745 (fresh reviewer context): both should-fixes resolved. method() now trims the recorded
mode and treats /^(cash|caretaker handover)$/i as no recorded method, so legacy lowercase "cash" is
"Method not recorded" (new t5 assertion, ₱70); proven cash still comes only from channel(). STATUS.md
has the "Awaiting owner merge" entry. No other code change; no new findings. Suite 192/192 (reviewer
run). Verdict stays APPROVED; gate stays **approved** — held for human merge.

## 2026-12-21 — TASK-005 Background refresh keeps unsaved Billing readings — APPROVED
Independent fresh-context reviewer (claude2 subagent; not the builder context) reviewed 192043f against
base a22d08f. The code change is one helper, billingGridDirty(), and one early return in
refreshFromCloud() placed after the open-overlay guard. loadDB(), renderAll(), the write path,
persistUpsert()/persistDelete(), the outbox and the failed-refresh catch/toast are unchanged; no
whole-db write is introduced (Hard Rules 3-4 hold).
Acceptance criteria: (1) held on the active Billing tab when any #billing-content input differs from
its rendered value/checked state: no loadDB(), no renderAll(); (2) Billing-only, untouched grid and other
tabs refresh normally under the existing guards; (3) failed-refresh behaviour unchanged, the
read-failures refreshFromCloud test still passes; (4) Save Bill / Save All Bills re-render the grid via
renderBilling(), which resets the rendered defaults, so refresh resumes; showTab('billing') and the
period selectors also re-render; (5) suite passes.
Edge cases checked: no false positive on a fresh grid. The inputs are all rendered through value/checked
attributes and nothing assigns .value/.checked afterwards. A browser-sanitised number attribute (for
example persons rendered as "undefined") is compared through a same-type probe. Held rows and caretaker
rows render no extra inputs, and the period selects sit outside #billing-content. No false negative:
updateBillRow() updates text only and never re-renders inputs. A save that fails validation (curr < prev,
or no reading) keeps the grid dirty, which is correct because nothing was saved. The guard cannot freeze
refresh beyond the landlord's own action: saving, changing the tab or changing the period clears it, and
a rejected or offline save still re-renders. Cost per focus is one querySelectorAll over about 5 inputs
per room, and a probe element is created only for a changed text value; it is negligible.
Tests: suite 197/197 (reviewer run, local static server serving this worktree, hash verified). Mutation
check: with base a22d08f index.html swapped in, all 5 new tests fail. Three fail on behaviour (loadDB
called) and two only on a ReferenceError for the missing helper. The worktree file was then restored
and its hash verified.
Must-fix: none.
Should-fix: (1) CHANGELOG says the observed issue was "Recorded in ROADMAP known issues", but
planning/ROADMAP.md is unchanged. The issue is that saveSingleBill() and generateAllBills() re-render the
whole grid, which discards other rooms' unsaved readings, including rooms skipped for curr < prev. Add
that known issue or correct the CHANGELOG line.
(2) The dirty check runs before the outbox flush line, so while the grid is dirty, focus and
visibilitychange no longer replay pending outbox ops. The online handler and each successful write
still flush. flushOutbox() never re-renders, so placing the dirty check after the flush early-return
would keep replay without risking the grid.
(3) STATUS.md has no TASK-005 entry; add one at release.
Nit: the "fresh grid" test covers only an empty-reading seed. A caretaker room and a held room would
pin the false-positive guarantee more tightly. The saved-bill render is covered indirectly by the
post-save test.
Gate: **approved**, held for human merge. refreshFromCloud() is the read path (Hard Rules 3-4 red
zone). The contract is Risk: High and its reviewer notes require approved, not done.
Recheck dba2e02 (fresh reviewer context): should-fix (2) resolved. billingGridDirty() now runs after the
outbox flush early-return, and only the order changed. The new test (queued save flushes on refresh while
the grid holds unsaved input, with no reload and the typed reading kept) passes here and fails against
192043f index.html. Should-fixes (1) and (3) are deferred to the docs-planning-cleanup branch. The
CHANGELOG line is now accurate about where the known issue is recorded. That branch did not exist in
this local repo at recheck time, so the ROADMAP and STATUS entries remain open until it lands. No new
findings. Suite 198/198 (reviewer run, served index.html hash verified). Verdict stays APPROVED; gate
stays **approved**, held for human merge.

## 2026-12-21 — TASK-004 Bill Sheet keeps moved-out tenants with a saved bill — REWORK
Independent fresh-context reviewer (claude2 subagent; not the builder context) reviewed ee53e08 against
base a22d08f. Diff adds only tests/billsheet-moved-out.spec.js plus CHANGELOG/TEST_REPORT/TASKS evidence;
index.html is unchanged. Builder's claim checked against today's code:
- Criterion 1 (filter): holds in Phase 1 form. renderBillSheet() keeps `getBill(r.id, p) ||
  (billEligible(r) && !vacantNumbers.has(...))`, the same "eligible or has a bill" predicate as
  renderDashboard() / renderBilling() (billEligible replaces roomStatus === 'active').
- Criterion 2 (totals): holds. Total Billed, Balance and every per-column sum come from the same `rows`;
  Collected sums db.payments by the rows' bill ids, the same method as the Dashboard.
- Criterion 4: holds. Unbilled eligible rooms still render "No bill generated"; the header
  "N of M rows billed" counts rows that have a bill.
- Print: printBillSheet() prints the same DOM; print CSS hides no badge. Confirmed by the new spec.
- Worked numbers recomputed by hand from seedRows(): 101 = 5,000 + 50 kWh × 17 (850) + 150 + 300 =
  6,300, paid 6,300; 102 = 4,500 + 30 × 17 (510) + 150 + 0 = 5,160, unpaid. Total Billed 11,460.00,
  Collected 6,300.00, Balance 5,160.00. TEST_REPORT.md figures are correct.
- Criterion 3 (moved-out mark): FAILS for Phase 1 managed rooms. The Bill Sheet badge is
  `roomStatus(r) !== 'active' ? statusBadge(r) : ''`. A managed room marked "History record (no longer
  current)" in the arrangement modal gets management.history = true, but saveManagementDraft does not
  change r.status, which stays 'active'. Reviewer probe (temporary spec, deleted): seedRows() with
  room-2 managed, history true, status 'active', June bill 5,160 unpaid → Bill Sheet June row "102"
  with NO badge (balance correctly in totals), while the Dashboard shows "Ben Santos Moved Out"
  (!isCurrentRoom) and Billing shows "History · Regular". The past tenant's unpaid row looks like a
  current tenant on the printed collection sheet, the case this task exists for. The new spec only
  covers the legacy status:'moved-out' path, so it misses this.
Tests: suite 193/193 (reviewer run, static server hash-matched to the worktree index.html).
Must-fix: (1) In renderBillSheet(), mark every non-vacant row whose room is not current, using
isCurrentRoom(r) (the Dashboard's predicate), so managed History rooms with a saved bill carry the
Moved Out mark (`badge b-moved`, as the contract and Dashboard use) on screen and in print; legacy
moved-out/inactive behaviour unchanged. (2) Extend tests/billsheet-moved-out.spec.js with the managed
History case (status 'active', management.history true, saved bill) asserting the badge and totals.
Should-fix: (1) A managed current room whose legacy r.status is not 'active' gets statusBadge's
gray occupancy label on the Bill Sheet; keying the mark on isCurrentRoom() fixes that too.
(2) TEST_REPORT.md cites a mutation check; record the exact mutation made, for reproducibility.
Gate: **approved** when it passes — held for human merge. Contract is Risk: High and the change decides
what appears on the printed collection sheet (Hard Rule 7 by consequence); D-032 red zone.
Recheck eadbb24 (fresh reviewer context): both must-fixes and both should-fixes resolved. renderBillSheet()
badge is now `!isCurrentRoom(r) ? (managementOf(r) ? b-moved "Moved Out" : statusBadge(r)) : ''`, so
legacy non-current rooms keep statusBadge() exactly as before, Phase 1 History records get Moved Out
(matching Dashboard), and current Phase 1 rooms get no stale grey label. Display-only one-line change:
filter, totals, Collected and the print path are untouched. Two new specs cover the History record
(badge + totals 11,460.00 / 5,160.00) and the current managed room with legacy 'inactive' (no badge).
TEST_REPORT records the exact mutation. No new findings. Suite 195/195 (reviewer run; server hash
matched the worktree). Verdict: **APPROVED**. Gate: **approved** — held for human merge (Risk: High;
collection-sheet content, Hard Rule 7 by consequence; D-032 red zone).

## 2026-12-21 — TASK-003 Quick Entry preview equals the saved bill — APPROVED
Independent fresh-context reviewer (claude2 subagent; not the builder context) reviewed 015aa98 against
base a22d08f. Code diff touches only qeCalc() and qeGrand() (preview and roll-up); computeBill(),
saveQuickEntry(), persistence, reads, auth and schema are unchanged.
July branch task-003 (7e8a192/13f5d8a): confirmed obsolete. It patched an older qeCalc() that rebuilt
the total itself (no carryIn/extras, unconditional water). Since TASK-012 (9866484) qeCalc() calls
computeBill(roomId,p,prev,curr,persons,wifiOn), so applying the July diff would conflict and add nothing.
Criteria 1-2 (per-room preview == saved totalDue): verified by argument-for-argument comparison with
saveQuickEntry(). Both use qePrev(), the same curr guards (empty/0 and curr < prev), caretaker → persons 1
and WiFi off via billingCaretaker(room,p), persons `+value || 1`, the WiFi checkbox, and no away argument.
Away therefore comes from computeBill()'s saved-state fallback (legacy, existing water === 0) or the
arrangement's own away flag (Phase 1), identically on both sides. carryIn and extras come from the
existing bill inside computeBill(). The managed-room-without-snapshot path returns the existing bill
unchanged on both sides. Held rooms are excluded from the modal, so saveQuickEntry() finds no input and
skips them. Rooms with no eligible bill now show '—', matching saveBill(null) saving nothing (before,
`if (!calc) return` left a stale total). The new tests for (a), (b) and (d) also pass against main
a22d08f, which confirms the per-room equality already held there.
Criterion 3 (qeGrand == sum of saved totalDue): fixed. Main summed the formatted text with
/[^0-9.]/g, which drops a credit's minus sign. Now qeCalc() clears data-total on every call before any
early return and sets it only alongside a displayed total; qeGrand() sums the finite data-total values.
Rows shown as '—' (empty, below previous, null calc) are exactly the rows saveQuickEntry() does not save.
Reviewer reproduced the defect: the new credit test fails on main with "₱12,140.00" (expected ₱2,460.00)
and passes on the branch.
Worked examples re-derived from seedRows() (June 2026, 17/kWh, water 150, WiFi 300, legacy path):
(a) room 101 prev 100 (June bill, no May bill), curr 200: 5,000 + 1,700 + 2×150 + 300 + 0 + 1,000 + 250
= 8,550 ✓. (b) room 102 June water 0 → away: 4,500 + 80×17 = 1,360 + 0 + 0 = 5,860 ✓. (c) May bill
currReading 200 locks prev; 4,500 + 510 + 150 + 0 (WiFi unchecked, bill wifi 0) − 10,000 = −4,840;
room 101 = 7,300; grand 2,460 ✓, and the old parse gives 7,300 + 4,840 = 12,140 ✓.
Criterion 4: the per-room text and breakdown are unchanged for plain rooms. A grand total of positive
totals is unchanged. The stated change, where a grand total summing to exactly 0 with rows present now
shows ₱0.00 rather than '—', is accepted. Those rows will be saved, so ₱0.00 is the true figure, and '—'
now means "nothing to save".
Tests: suite 196/196 (reviewer run, --workers=2, static server verified serving this worktree by
sha256). Two --workers=3 runs each had one different bill-sheet.spec.js layout test fail (382, then 523).
Each passed when rerun alone (3/3), and bill-sheet code is untouched, so these are load flakes, not
caused by this change.
Must-fix: none.
Should-fix: (1) The breakdown line under each Quick Entry total shows kWh, electricity, water, WiFi and
balance, but not carry-in or extras. A room with a transfer or extra therefore shows components that do
not add up to its total (presentation only, and older than this change). (2) TEST_REPORT (c) cites an
unexplained "once ₱3,407,810.00" figure on main; drop it or explain it. (3) The contract asked for the
assertion in billing-math.spec.js and named "32 tests"; the new quick-entry-total.spec.js file is an
acceptable substitute, but note the deviation in the contract or CHANGELOG.
Gate: **approved** — held for human merge. Risk: High, Hard Rule 7 (the bill-total preview and roll-up
the landlord acts on); the contract itself requires approved, not done.
Recheck 3ba7950 (fresh reviewer context): all three should-fixes resolved. (1) qeCalc() breakdown appends
" +carry N" / " +extras N" from computeBill()'s own carryIn/extras (caretaker and regular forms); empty
for plain rooms, so their breakdown is unchanged; totals, data-total and qeGrand() untouched; test (a)
asserts "100kWh ⚡1700 💧300 📶300 +carry 1000 +extras 250". (2) Unexplained ₱3,407,810.00 removed from
TEST_REPORT. (3) Spec-file and suite-count deviation recorded in TEST_REPORT. No new findings (a negative
carry-in would read "+carry -500", same style as the existing "+bal"). Suite 196/196 (reviewer run,
--workers=3, server hash verified). Verdict stays APPROVED; gate stays **approved** — held for human merge.
## 2026-12-21 — TASK-006 Billing-cycle selectors default to the month being billed — APPROVED
Independent fresh-context reviewer (claude2 subagent; not the builder context) reviewed b149626 against
base a22d08f. Diff touches only initPeriodSels() plus a new test file and evidence/TASKS status.
Checked every acceptance criterion:
1. dash/bill/bs → previous month when the device date is before the 25th, current month from the 25th.
   initPeriodSels() and renderNotices() both use device-local new Date(), so the boundary matches
   exactly. Neither uses manilaToday(); for a device outside Asia/Manila near midnight on the 24th/25th
   or a month end the preselected month can differ from Manila's by one day's worth of boundary, but
   it is only a preselect with a visible label (dash-lbl, Billing header) and stays consistent with
   the Dashboard notices, so no impact on stored data. Acceptable.
2. pay/exp/mort/rep stay on the current month (asserted in all four dated tests).
3. January rolls back to December of the prior year (new Date(cy, cm-1, 1)); startY now includes
   cycleY, so the 2025-01-05 case lists 2024–2026 and selects December 2024; cy+1 upper bound unchanged.
4. Month lists unchanged (12 options); only the year list can gain the defaulted prior year, which is
   required for criterion 3. initPeriodSels() is called only from init(), so a manual choice is never
   reset by refreshFromCloud/tab switches; manual-change test confirms getPer('bill-m','bill-y') and the
   rendered grid follow it.
Side effects: Dashboard stats (billed, collections, expenses, net), receipts and the room-row
"Generate" button now follow the previous month together, and goGenerateBill() carries dash's period
into Billing, so Dashboard → Billing agree. Notice buttons pass their own period (unchanged). Billing,
saveSingleBill/generateAllBills, charges, Quick Entry, printAllBills and Bill Sheet all read bill-m/bs-m
via getPer(), so a bill saved without touching the selector is written against the previous month —
the intended month to bill before the 25th. No code assumes bill-m equals the current month:
manilaToday() uses (room terms display, terms validation, cash ledger, handovers) are independent of
the selectors; carry-forward uses prevPer(p) of the selected period, as before. Rep (cash ledger) stays
current.
Tests: reviewer run, local static server confirmed serving this worktree (sha256 match): 197/197 passed.
New tests fix the browser clock per test; by inspection tests 1, 3 and 4 fail on main (current-month
defaults; no 2024 year option), consistent with TEST_REPORT.
Must-fix: none.
Should-fix: none.
Nits: (1) the header hdr-period still shows the current month while Dashboard opens on the previous
month before the 25th; harmless (dash-lbl names the shown month) but could read as a mismatch.
(2) Defaults are computed once at init, so an app left open across the 25th or a month end keeps the
earlier default until reload (pre-existing behaviour). (3) Contract criterion 5's "32 tests" count is
stale; suite is now 197.
Gate: **approved** — held for human merge. The change is a UI default, but it decides which period an
unattended bill save targets (billing data, Hard Rule 7 blast radius); the contract is Risk: High and
D-032 says choose approved when torn.

## 2026-12-21 — Planning-doc cleanup (docs-planning-cleanup) + integration check (integrate-billing-fixes) — A: REWORK · B: APPROVED
Independent fresh-context reviewer (claude2 subagent; not the builder or integrator context).
A) docs-planning-cleanup, c6e87d9 vs base a22d08f (= origin/main). Docs only (8 files, no code).
Status evidence: all seven cited commits (3fbf87b, b1dd942, baa9215, 2021290, bea51f6, 5e77765,
9866484) and their branch tips (task-018-bill-due-correction, task-017, task-016, task-015, task-014,
task-013, task-012) pass `git merge-base --is-ancestor … origin/main`; TASK-012…018 approved → done is
backed. TASKS.md diff contains only those seven status lines plus one "release evidence" line each;
24 `### TASK-NNN — ` headings and bare `status:` lines still parse. ROADMAP keeps `## Current Objective`
+ bold line (Generate-Digest regex returns the new objective). Known-issue claims verified: no
`typeof mortgages` in index.html; loadDB() filters results on `r.error`; TASK-001 commit 3aa21db is in
origin/main; index.html has no http-equiv; live `curl -sI` of the Pages URL serves only HSTS (no CSP,
no X-Frame-Options); saveSingleBill() and generateAllBills() both call renderBilling(). Hosting:
`gh api …/pages` → status built, build_type legacy, source main `/`, https_enforced; latest three
"pages build and deployment" runs completed success. CLAUDE.md intro/core files/Deploy, README,
ARCHITECTURE and MAC_RUNTIME now say GitHub Pages and that `_headers` is not applied — accurate.
AI-DEV-OS.md has no host claim; SYSTEM-OVERVIEW.md already says GitHub Pages — no contradiction.
Check-DocsConsistency: no drift. Verify-Decisions: all 29 pointers hold.
Must-fix (A): (1) STATUS.md "Needs human verification" item 1 still says the deploy target is
unconfirmed, cites the CLAUDE.md UNVERIFIED warning this branch removed, and tells agents to confirm
in the Netlify dashboard. STATUS.md is the first file agents read and the request was to correct the
hosting docs to GitHub Pages; resolve that item (GitHub Pages, verified as above).
B) integrate-billing-fixes (6dd9871). All five branches (task-005-billing-refresh 81e166b,
task-004-billsheet-moved-out f7369a3, task-003-quick-entry-total e658854, task-006-period-defaults
4af59e9, docs-planning-cleanup c6e87d9) fork at a22d08f and are contained. Rebuilding a22d08f + each
branch's own diff (all files except CHANGELOG/TEST_REPORT/REVIEW/TASKS/STATUS) gives a tree with zero
diff to the integration — no lost or extra hunks in index.html, tests/ or docs. TASKS.md equals the
union of the branches' TASKS diffs: 003–006 approved, 012–018 done, nothing else. STATUS.md equals the
docs branch. CHANGELOG and TEST_REPORT: base prefix byte-identical, appended text is exactly the
branches' appends in merge order (005, 004, 003, 006). REVIEW.md: same, except two-blank-line entry
separators collapsed to one in three places (cosmetic; no content lost). No conflict markers.
Tests: static server on 4173 served the integration index.html (SHA-256 match). `npx playwright test
tests/ --workers=3`: run 1 209/210 — phase1.spec.js:132 "billing preview and quick entry use the same
snapshot arithmetic…" failed; it passed alone, run 2 was 210/210, and phase1.spec.js ×3 repeats at
3 workers was 63/63. Treated as a load flake, not a regression, but it is in the Quick Entry area
TASK-003 changed.
Must-fix (B): none for integration fidelity. Re-merge A's rework into this branch before the owner
merges; that re-merge needs only a STATUS.md recheck.
Should-fix: (1) record the phase1.spec.js:132 parallel-load flake next to the bill-sheet flake in
ROADMAP Known issues (or stabilise it). (2) SYSTEM-OVERVIEW.md (pre-existing) says the app is "Three
files: app.js, index.html, style.css"; only index.html exists. Fix with Hard Rule 0 in mind.
(3) docs-planning-cleanup must not land alone: its STATUS/PLAN/ROADMAP say TASK-003…006 are approved
while its own TASKS.md still shows review/codex; land it only via the integration branch.
Gate: **approved** — held for human merge. B carries red-zone changes (bill/Quick Entry arithmetic,
refresh/read path), and A edits CLAUDE.md (AI Dev OS) and release-status records; D-032 says approved.
Recheck de0dc6b + integration 99ba369 (same reviewer context): must-fix resolved — STATUS "Needs human
verification" item 1 marked RESOLVED with the GitHub Pages facts; item 2 RESOLVED is backed by
PROPOSALS.md (PROP-002…006 approved 2026-07-24) and BUILD_QUEUE.md. Should-fixes 1–3 resolved (ROADMAP
load-flake note; SYSTEM-OVERVIEW Layer 1 = single index.html; STATUS says land the docs branch only via
integrate-billing-fixes). c6e87d9→de0dc6b touches only STATUS, SYSTEM-OVERVIEW, ROADMAP and REVIEW (append).
99ba369 merges de0dc6b only: STATUS/SYSTEM-OVERVIEW/ROADMAP identical to de0dc6b; no index.html, tests,
TASKS, CHANGELOG or TEST_REPORT change; REVIEW prefix intact and the appended entry matches; no conflict
markers. Doc tools clean in both worktrees (no drift; 29/29 pointers). Suite 210/210 at 3 workers
(server on 4173 hash-matched). No new findings. A: APPROVED. B: APPROVED. Gate stays **approved** — held
for human merge.

## 2026-12-22 — TASK-025 Billing grid re-render keeps other rooms' unsaved input — REWORK
Independent fresh-context reviewer (claude2 subagent; not the builder context) reviewed b8e46b2 against
base a12547d. index.html diff: renderBilling(discardRooms) + billingGridEdits()/restoreBillingEdits() and
_billingRenderedKey (session user id + period); saveSingleBill → [roomId], generateAllBills → attempted
rooms, resetBill → [roomId]. computeBill(), saveBill(), persistUpsert()/persistDelete(), the outbox,
loadDB(), refreshFromCloud(), schema and auth are unchanged (Hard Rules 3-6 untouched). Every
renderBilling() caller checked: bill-m/bill-y onchange, showTab, renderAll (via refreshFromCloud and
doLogin), saveDueCorrection, fixBillBalance, resetBill, deletePayment and its undo, the electricity
recompute, saveCharges, savePayment, saveQuickEntry, saveSingleBill, generateAllBills.
Acceptance: criteria 1-5 and 7 hold (new spec plus code reading). generateAllBills discarding every
attempted room is right even when saveBill() returns false: saveBill() writes db before persisting, so
the rebuilt card shows the typed values as stored; a session change mid-loop returns before any render.
Held rooms render no inputs and caretaker cards drop persons/WiFi/away, so restore skips them; a
disappearing room is skipped (getElementById null). Cross-user: the key carries _session.user.id, and
restore only copies values typed in this tab; the spec's user-switch case passes. Criterion 6 holds while
the Billing tab is active, but billingGridDirty() is false on any other tab, and that gap is must-fix 2.
Must-fix:
(1) saveQuickEntry() calls renderBilling() with no discard list, so stale grid input is restored over the
bills Quick Entry just saved, and the next Save All or Save Bill writes the stale value back (Hard Rule 7
blast radius: the wrong bill is stored). Reviewer probe (temporary spec, deleted): July, grid room 102
curr typed 260; Quick Entry room 102 = 270, saved (stored 270); grid then shows 260 under the saved bill's
"unpaid" badge; typing room 101 = 200 and Save All stores room 102 = 260. Before this change the grid
showed 270 and Save All re-saved 270.
(2) Switching tabs now keeps grid input (CHANGELOG notes this), but refreshFromCloud() is not held while
Billing is hidden. If another device saves the same room, returning to Billing restores the old typed
value over the newly loaded bill. Probe: room 102 typed 260, switch to Dashboard, a bill with curr 280
arrives in db (as a refresh would deliver), back to Billing: the grid shows 260 on a saved card, and Save
All would overwrite the other device's 280. Before, the tab switch discarded the typed value.
Suggested fix for both: in billingGridEdits() also record each input's rendered default, and in
restoreBillingEdits() restore an edit only when the rebuilt input's defaultValue/defaultChecked equals the
default it was typed against (the stored data underneath did not change). Keep the explicit discard lists
and pass the rooms saveQuickEntry() saved. Add specs for both scenarios.
Should-fix: (1) billingGridEdits() compares value with defaultValue without the sanitizing probe that
billingGridDirty() uses. A non-numeric attribute (for example persons rendered as "undefined" or "null")
records a phantom edit, and restore then runs updateBillRow(), which replaces a saved bill's stored summary
with a recomputed preview. Share one comparison helper. (2) generateAllBills() pushes a room to attempted
before computeBill() can return null (not saved, db unchanged), so that room's typed input is discarded.
Push only when computeBill() returns a bill. (3) The contract lists planning/ROADMAP.md and STATUS.md, but
the branch does not touch them. Close the ROADMAP Known Issue ("Saving one room re-renders the whole
Billing grid") when this lands.
Nits: TEST_REPORT says the full suite is 216/216, but it is 217 tests in 23 files. doLogout() leaves the
grid DOM in place, so the same user signing back in for the same month gets the typed input back.
Refresh hold (TASK-005): kept input stays dirty, so a background refresh stays held while Billing is open
until those rooms are saved or reverted, or the month or tab changes. That is a real unsaved edit, not a
permanent freeze, and it is acceptable.
Tests (reviewer run; the static server on 4173 served this worktree's index.html, SHA-256 matched):
`npx playwright test --workers=3`: 217/217 passed. The new spec against a12547d's index.html (swapped in
temporarily, then restored; hash and git status verified clean): 4 failed (Save Bill, Save All skip,
Reset, payment re-render) and 3 passed, which matches TEST_REPORT.
Verdict: **REWORK** → status: codex. Gate when approved: **approved**, held for human merge. The Billing
grid inputs feed bill saves (Hard Rule 7 surface; Risk: High), and D-032 says choose approved.
Recheck aa4871d (same reviewer context), diff b8e46b2..aa4871d and the whole a12547d..aa4871d — REWORK.
Fixed and verified:
- Must-fix 1: saveQuickEntry() passes the rooms it saved as discardRooms.
- Must-fix 2: billingGridEdits() records each input's rendered value, and restoreBillingEdits() skips an
  input whose rebuilt default differs.
- Should-fix 1: billingInputChanged() is shared with billingGridDirty().
- Should-fix 2: generateAllBills() and saveQuickEntry() discard a room only when computeBill() returned a
  bill, and saveBill() still gets the same argument as before.
- Should-fix 3: the ROADMAP known issue is closed and STATUS is updated. The TEST_REPORT count is
  corrected.
- Symmetric paths re-checked: Save Bill, Save All, Quick Entry, Reset, payments and charges, due-date
  correction, refresh/renderAll and the period selectors. Hard Rules 3-6 are still untouched (no change to
  computeBill, saveBill, persistence, the outbox or loadDB).
Must-fix (new, the remainder of must-fix 2):
(1) restoreBillingEdits() checks each input on its own, not each room. When a room's stored bill changes
underneath, inputs whose rendered value happens to be unchanged still get the old typed values back. The
card then mixes the new bill with stale edits, and Save All writes them into the other device's bill.
Reviewer probe (temporary spec, deleted): July, room 102 rendered persons 1. Typed curr 260 and persons 4,
then switched to Dashboard. Another device's bill arrived (curr 280, persons 1, water 150, total 10,660).
Back on Billing: curr 280 (correct) but persons 4 (stale), and billingGridDirty() is true. Typing room 101
= 200 and Save All rewrote room 102 to persons 4, water 600, total 11,110, a +450 change to the other
device's bill. The WiFi and away checkboxes and a manually typed previous reading have the same gap.
Fix: make the check per room. Record every rendered default of the room's prev/curr/persons/wifi/away
inputs, and restore that room's edits only if all of them, plus the set of inputs present, render the same
again. Otherwise drop all of that room's edits. Add this probe as a spec (persons edit plus a bill
arriving while Billing is hidden).
No other findings.
Tests (server on 4173 served aa4871d's index.html, SHA-256 matched):
- Suite at 3 workers: 220/220 passed.
- The 3 new specs fail on b8e46b2's index.html (swapped in temporarily, then restored; hash matched and
  git status was clean) and pass on aa4871d.
Verdict: **REWORK** → status: codex. Gate when approved: **approved**, held for human merge (red zone,
Hard Rule 7 surface).
Recheck 2: 3932b3d (same reviewer context). Diffs read: d4ec19c..3932b3d, b8e46b2..3932b3d and the whole
a12547d..3932b3d. Verdict: APPROVED.
Must-fix resolved. restoreBillingEdits() now decides per room. billingGridEdits() stores, for each edited
room, a signature of every prev/curr/persons/wifi/away input that room was rendered with (billingRoomRendered():
id plus rendered value, in DOM order). After the rebuild, the room's typed values come back only if the
signature is identical. Otherwise none do: the bill changed underneath, the room turned caretaker or held,
or the room disappeared. Matching signatures guarantee the same input ids exist, so the restore never
touches a missing element.
Paths re-checked:
- Save Bill, Reset: the room's own edits are discarded.
- Save All: discards the rooms with a computed bill; rooms it skipped keep their edits.
- Quick Entry: discards the rooms it saved; any other change shows up through the signature check.
- Payments, charges, balance re-sync, due-date correction, the electricity recompute and deletePayment
  undo: they change no input defaults, so edits are kept as intended.
- refresh/renderAll while Billing is hidden: a changed room is dropped; unchanged rooms keep their edits.
- Month or user change: starts clean.
Acceptance: criteria 1-7 hold. Hard Rules 3-6 remain untouched: computeBill(), saveBill(),
persistUpsert()/persistDelete(), the outbox, loadDB(), refreshFromCloud(), schema and auth are unchanged.
Saves still read the visible inputs.
Nit (not blocking): the signature covers rendered input values only, not whether a bill exists. Another
device's bill could arrive with every input default unchanged; the only realistic case is a bill saved with
a blank reading (currReading 0 renders as empty). The room would then keep its typed values, and Save All
would save them over that blank bill. That is the intended re-entry flow for a blank bill, so it is
acceptable.
Tests (server on 4173 served 3932b3d's index.html, SHA-256 matched):
- Suite at 3 workers: 221/221 passed.
- The new per-room spec fails on aa4871d's index.html (swapped in temporarily, then restored; hash matched
  and git status was clean): 1 failed, 10 passed.
Verdict: **APPROVED** → status: approved. Gate: **approved**, held for human merge. The Billing grid feeds
bill saves (Hard Rule 7 surface; Risk: High), and D-032 holds red-zone work for the owner.

## 2026-12-22 — TASK-027 Loading reads every row past Supabase's per-request cap — REWORK
Reviewer: claude2, fresh context (did not build it). Diff read: 677c69f..e51366a (index.html, tests/paged-load.spec.js,
TASKS.md, CHANGELOG.md, TEST_REPORT.md, planning/ROADMAP.md). Verdict: REWORK.

Must-fix:
1. **Offset paging silently skips an untouched row when another device deletes one row and inserts another between
   pages.** selectAllOwned() pages with range(rows.length, …) over order('id'). If a row that sorts before the page
   boundary is deleted and a row that sorts after it is inserted between two page requests, the count does not
   change. Every later page then starts one row late, so the row at the old boundary is never read. The pages do not
   overlap, the count matches and the load is accepted. Reproduced with the stub: 1,502 bills, cap 1,000. Between
   page 1 and page 2, delete bill-1 (sorts first) and insert zzz-new (sorts last). loadDB() resolves with 1,502
   bills, zzz-new present and bulk-00998 (untouched, the first row of the original page 2) missing. No error.
   This happens in practice: flushOutbox() replays a device's queued delete and upsert back to back on reconnect
   (for example, resetBill() then re-entering the bill, or deleting one payment and recording another while
   offline). Two devices in use at once can do the same. Consequences of a missing row:
   - A missing payment makes recalcBill(), on the next payment edit for that bill, write a wrong paidAmount and
     balance to the server (Hard Rule 7).
   - A missing bill invites re-entry, which creates a duplicate (Hard Rule 4).
   - A Backup taken then is partial.

   This is exactly the silent partial list the task exists to prevent, and the code comment ("Any mismatch …
   resolves as an error, never as a partial list") is not true for this case.

   Suggested fix: keyset paging. After the first page, use .order('id').gt('id', <last id read>) with a page
   limit, keep .eq('user_id', owner), and loop until a page returns no rows, or use a per-page count of the
   remaining rows. With keyset paging every row that exists for the whole load is read exactly once. A
   concurrent insert behind the cursor is missed, which is the same as reading just before that insert. A
   concurrent delete ahead of the cursor just drops that row. The count can still reject a total that does not
   add up. Add this probe as a spec: delete before the boundary plus insert after it, between pages. It must
   either load every untouched row or refuse.

   The same offset pattern is in loadCashFacts(). That code predates this task and the ledger is append-only, but
   the builder should check it too.

Checked and fine:
- All six list tables and cash_handovers go through selectAllOwned(); settings is unchanged (maybeSingle).
- Every page carries .eq('user_id', owner) (Hard Rule 5); the spec checks this against the select log.
- **Server cap below 1,000.** The offset advances by rows actually received, so a 400-row cap reads 400 per page
  (spec passes).
- **Empty table.** A count of 0 takes one request and returns [].
- **Missing count.** A null or absent count fails as PARTIAL_READ.
- **Count changes mid-read.** An insert alone or a delete alone changes the count and is refused (spec). Overlap
  is refused. A short or empty page before the count is reached is refused.
- **Network error mid-loop.** The page's own { error } (no code, "Failed to fetch") is returned unchanged, so
  classifyReadError() still says offline. No partial list escapes. The thrown-exception path also resolves as
  { data: null, error }.
- **PARTIAL_READ classification.** It carries a code, so it is classified as a rejection. The boot screen shows
  the detail with Retry; refresh shows a toast and keeps the screen.
- **Session change mid-load.** Unchanged in substance. loadDB() had no session guard before either. After
  signOut, later pages run anonymously, RLS returns count 0, and the load is refused, so the window is no worse
  than before.
- **Hard Rule 4.** db is built off to the side and swapped only when all seven reads succeed. refreshFromCloud()
  keeps the screen on failure; the spec checks that db.bills keeps its length.
- **loadedOrder().** Rooms are sorted by number with a natural compare; the other tables by createdAt (bigint).
  Rows with no createdAt sort last, and ties keep id order (stable sort, NaN || 0). Expenses have no createdAt,
  so they stay in id order. Every display list sorts itself.
  - getOccupancy(), migrateBillSnapshots(), recalcBill() and getBill() do not depend on order. With unique
    (roomId, period), getBill() finds the same bill in any order.
  - Bill-sheet payment rows are now in creation order, which is an improvement.
- **Performance.** Small tables still take one request each (now with count=exact).

Should-fix / nits (not blocking):
- hoRoomBill() takes db.rooms.find(x => x.number === room), the first record with that number. With a moved-out
  record and a current record sharing a number, which one wins is now decided by id (random). Before, it was the
  Postgres heap order, which was equally arbitrary. This predates the task. Prefer the current record
  (isCurrentRoom) when sorting rooms with the same number, or in hoRoomBill() itself.
- Under offset paging, deletes between pages can push the offset past the end. PostgREST then returns 416
  (PGRST103), which is classified as a rejection with a technical message. Keyset paging removes this case.
- Out of scope, as the CHANGELOG says: replaceCloudWithDb() still lists ids with one select (index.html, inside
  replaceCloudWithDb). Past the cap it sees only the first N ids, so it can only skip deleting absent rows. It
  never deletes a row it was told to keep. The CHANGELOG's "errs toward deleting fewer" claim is correct.
  Restore can therefore leave stale rows behind once a table passes the cap.
- No other select reads a whole table in one go: reloadRecordFromServer() reads one row by id;
  loadCashFacts() pages, and its source counts are head-only.

Acceptance: criterion 1 (every row read) fails under concurrent delete and insert (must-fix 1). Criteria 2-5 hold.

Tests (server on 4173 served e51366a's index.html, SHA-256 matched):
- Full suite at 3 workers, run twice: 226/227 both times.
  - Run 1: bill-sheet.spec.js:210 failed; it passed 5/5 alone. This is the known parallel-load flake in ROADMAP.
  - Run 2: the known quick-entry-total flake.
- tests/paged-load.spec.js on main's index.html (swapped in temporarily, then restored; hash matched and git status
  was clean): all 6 fail. On e51366a: all 6 pass.
- The must-fix probe was a temporary spec, run and then deleted (not committed).

Verdict: **REWORK** → status: codex. Gate when approved: **approved**, held for human merge (red zone: the
loadDB() read path, Hard Rule 4). The owner has pre-authorized the release once the change is approved.
Recheck: b622abc (same reviewer context). Diffs read: a889b2d..b622abc and the whole 677c69f..b622abc.
Verdict: APPROVED.

Must-fix 1 resolved. selectAllOwned() now pages by id. Each request is
select('*',{count:'exact'}).eq('user_id',owner), plus .gt('id',lastId) after the first page, then
.order('id').limit(1000).
- **Ordering in Postgres.** Every paged id column is text PRIMARY KEY: the six tables in supabase-schema.sql, and
  cash_handovers in docs/sql/task-019-cash-handovers.sql. The id > x filter and ORDER BY id use the same
  operator and the column's (deterministic) collation, so the keyset order matches the sort order. The PK makes
  ids unique and non-null.
- **Count in PostgREST.** count=exact counts the filtered set (user_id and id > lastId) and ignores the limit.
  So "count = rows still to come" is correct, and the count and data come from one statement.
- **Filter values.** Ids come from crypto.randomUUID() or base36, so they need no escaping in id=gt.<value>.
- **Offset gone.** Paging no longer uses an offset, so the 416 range-not-satisfiable case from the first review's
  nit cannot occur.
- **Termination.** Each iteration either breaks or sets lastId to the last (largest) id of a non-empty ordered
  page, so the cursor strictly increases. The loop ends on an empty page with count 0, or when a page holds all
  the rows counted.
  - Empty table: one request.
  - Small table: one request.
  - Server cap below the limit: data.length < count, so the loop continues from the last id. The 400-cap spec
    passes.
- **Concurrent changes.** A row present for the whole load has an id either at or below lastId (already
  returned, because order plus limit returns the smallest remaining ids) or above it (still to come). So it is
  read exactly once.
  - Delete plus insert: the reviewer's case is now a spec and passes.
  - Delete of the lastId row itself: harmless, since gt does not need that row to exist.
  - Insert behind the cursor: missed, which is the same as reading just before the insert. Acceptable.
- **Refusals.** These all return PARTIAL_READ, and loadDB() refuses the whole load:
  - missing or invalid count;
  - count > 0 with an empty page;
  - more rows than counted;
  - a repeated id.

  A network or PostgREST error on any page is returned unchanged, so classifyReadError() still says offline for
  "Failed to fetch".
- **Hard Rule 5.** Every page keeps .eq('user_id', owner); the spec checks this against the select log.
- **Hard Rule 4 and the rest of the first review.** These conclusions still hold (swap-only-on-success,
  refreshFromCloud() keeps the screen, loadedOrder(), settings unchanged).
- **Stub change.** gt() and a working limit() are additive. index.html has no other .limit() or .gt() callers,
  and no test calls them. They apply only in the select branch, gt before the count (as PostgREST does) and limit
  after order. No existing test is weakened.
- **loadCashFacts().** Unchanged; acceptable. The ledger is insert-only, so the only page-shifting change is an
  early insert. That changes the count and causes an overlap, and either one is refused.
- **Acceptance.** All five updated criteria hold.

Nits (not blocking):
- The "more rows than counted" and "repeated id" refusals have no spec. The code is one line each.
- The spec "a short page before the count is reached" hooks limit(), so it only exercises id paging. Fine for
  regression purposes.
- hoRoomBill() first-match on a duplicate room number is still arbitrary. This predates the task and is noted by
  the builder.

Tests (server on 4173 served b622abc's index.html, SHA-256 matched):
- Full suite at 3 workers: 227/228. The one failure is the known quick-entry-total flake (ROADMAP).
- tests/paged-load.spec.js, 7 tests. For each run, the older index.html was swapped in temporarily, then
  restored; the hash matched and git status was clean.
  - On e51366a: 3 fail (delete+insert, early insert, short page) and 4 pass.
  - On main 677c69f: all 7 fail.
  - On b622abc: all 7 pass.

Verdict: **APPROVED** → status: approved. Gate: **approved**, held for human merge (red zone: the loadDB() read
path, Hard Rule 4; Risk: High). The owner has pre-authorized the release.
## 2026-12-22 — TASK-026 "Today" dates use the Manila calendar, not UTC — APPROVED
Independent fresh-context reviewer (claude2 subagent; not the builder context) reviewed ebdf44c against
base 677c69f. index.html diff: new manilaDate(d) (Intl, Asia/Manila, en-CA format); manilaToday() now
calls manilaDate(new Date()) and returns the same value as before. 11 UTC "today" defaults replaced:
quickAddWifi, openMortgageModal, openSettlementModal, confirmSettlement fallback, openPaymentModal,
openExpenseModal, openMaintenanceModal, submitMaintenance resolvedDate, quickResolveMaintenance,
downloadBackup file name, confirmExpenseImport fallback. renderHandovers "Saved <date>" label now uses
manilaDate(new Date(v.createdAt)).
Acceptance: all criteria hold.
- 06:30 Manila on 1 Dec 2026, device in Asia/Manila and in UTC: payment, expense, mortgage, maintenance and
  settlement forms default to 2026-12-01; a payment recorded then is stored as 2026-12-01; quick-resolve
  stamps 2026-12-01 (new spec, both time zones).
- 23:30 Manila stays on 2026-11-30 (spec).
- addDaysIso() is unchanged (still UTC arithmetic on a date string, which is correct).
- Existing records: no migration and no rewrite. Only defaults and blank fallbacks change.
Call sites checked by reading:
- Backup file name: the landlord's calendar day. Display only.
- CSV import fallback: used only when parseDate() fails; same default as the expense form.
- confirmSettlement fallback: used only if settle-date is cleared. It feeds both r.moveOut and the
  Deposit Applied payment dates, matching the modal default.
- submitMaintenance / quickResolveMaintenance: set only when resolvedDate is blank; existing dates are kept.
- Handover "Saved" label: createdAt is a Date.now() millisecond value, so the label is now the Manila day
  it was saved on. Display only, never persisted. An invalid createdAt throws RangeError, as
  toISOString() already did, so there is no regression.
Remaining date logic (whole-file grep for toISOString, slice(0,10), getUTC, T00:00:00, new Date(),
getMonth/getFullYear/getDate): the only toISOString() left is addDaysIso(), plus the created_at timestamp
in the handover insert, which is a timestamp, not a date. Month bucketing (getExpenses, payments,
net-income, cash ledger and maintenance filters) parses date+'T00:00:00' and reads local fields, so it
always lands in the date string's own month whatever the zone. No UTC/local mix remains for "today".
Hard Rules 3-6: no amounts or arithmetic, and no change to persistUpsert()/persistDelete(), the outbox,
classifyWriteError(), loadDB(), user_id scoping, schema or auth. The only change on a write path is the
default date value handed to the existing addPayment/addExpense/persistUpsert calls.
Must-fix: none.
Should-fix (non-blocking, pre-existing, not introduced here): period defaults and "now" logic still use
device-local time. That covers initPeriodSelectors, the Payments default period, hdr-period,
renderNotices' 25th boundary and previous month, the billing-cycle default (day 25), dueDateInfo /
getOverdueBills daysLate, maintenance "open for N days" and mortgage elapsed months. On a phone set to
Manila these now agree with manilaToday(); before this change they disagreed before 08:00. On a device
not set to Manila they can still disagree. Example: a UTC device at 06:30 Manila on 1 Dec. The payment is
dated 2026-12-01, but the Payments tab opens on November, so the new payment is not in the visible month.
manilaToday() already drove termsFor and the handover/cash-ledger defaults before this task, so this is
an existing split. Candidate follow-up: derive the "current month" defaults from manilaToday().slice(0,7).
Nits:
- The spec does not exercise quickAddWifi, the CSV import fallback, the backup file name,
  submitMaintenance, the confirmSettlement fallback or the handover label. All were verified by reading.
- The test "…counted in December" asserts only the stored date, not the December view.
Tests (server on 4173 served ebdf44c's index.html, SHA-256 3367c5ca… matched):
- Suite at 3 workers: 229/229 passed (the known quick-entry-total flake did not occur).
- tests/manila-dates.spec.js: 8/8 pass on ebdf44c. With 677c69f's index.html swapped in (served hash
  58ec4e6a… matched), 7 failed and 1 passed (the late-evening guard, as intended). The file was then
  restored with git checkout; the hash matched the commit and git status was clean.
Verdict: **APPROVED** → status: approved. Gate: **approved**, held for human merge. Payment, expense and
settlement record dates are red zone (Hard Rule 7 surface; Risk: High), so D-032 holds the change. The
owner pre-authorized release together with audit item 3.

## 2026-12-22 — TASK-028 New payments start at the bill's remaining balance — APPROVED
Independent fresh-context reviewer (claude2 subagent; not the builder context) reviewed c8abbae against
base d63ee25 (TASK-026 approved). index.html diff: new payPrefill(bill) (stored balance rounded to
centavos, '' when not positive); openPaymentModal() uses it as the new-payment amount default and records it
in data-auto, oninput clears data-auto; updatePaymentInfo() refills the amount on a bill change only while
the select is enabled and the amount is empty or still equals data-auto. Nothing else changed.
Acceptance: all criteria hold.
- Pay on a bill fills its balance rounded to centavos; Record as-is pays it in full (bill-2: 5160 → balance 0,
  status paid, one payment of 5,160).
- No bill: empty. Choosing a bill fills; another bill or none follows while the amount is still the auto value
  or empty. A typed amount is kept (oninput clears data-auto, so even a typed value equal to the balance is
  treated as typed and never replaced).
- Edit shows the stored amount (data-auto '' and the select is disabled, so updatePaymentInfo never refills).
  Zero and credit balances fill nothing.
- submitPayment(), addPayment(), recalcBill() and validation are byte-identical to d63ee25. The prefill only
  sets an input value; nothing is saved until Record Payment is pressed.
Entry paths checked by reading: Payments tab "+ Record Payment" (no bill), dashboard bills table Pay, overdue
alerts Pay, Billing card "Record Payment" (all only when balance > 0), Payments list Edit (editId; select
disabled). No other caller. The bill sheet has no payment entry.
Risk probes:
- Stale balance while the modal is open: refreshFromCloud() returns early while the overlay is open, so db
  cannot change under an open modal in this session. Another device's payment is not visible until refresh;
  that was already true of the shown Balance and the option's "Bal:" label.
- Consistency: the prefill is the same stored bill.balance shown as "Balance" in the modal and in the option
  label (recalcBill / retotalBill keep it equal to totalDue − paidAmount). Moved-out, arrangement and Phase 1
  bills use that same field, so the prefill never differs from what the modal shows as owing.
- Float: rounding to centavos absorbs float tails (3120.8999999999996 → 3120.9; paying it leaves −4.5e-13,
  status paid). Very large values are not realistic for a room bill.
- Record twice: unchanged pre-existing behaviour; prefill does not add a second save path.
- Browser autofill fires input, which clears data-auto, so an autofilled amount is treated as typed.
Hard Rules 3-6: no change to persistUpsert()/persistDelete(), the outbox, classifyWriteError(), loadDB(),
user_id scoping, schema or auth. No arithmetic changed (Rule 7): only a display default derived from the
stored balance.
Must-fix: none.
Should-fix (pre-existing, not introduced here; candidate follow-ups):
- recalcBill()/retotalBill() decide status with balance <= 0 and no tolerance. A total with a positive float
  tail stays partial after full payment, e.g. totalDue 0.1+0.2 = 0.30000000000000004 paid 0.3 → balance
  5.6e-17 → partial, Pay button still shown. Typing 0.30 gives the same result, so the prefill does not make it
  worse. Fix by rounding the balance to centavos (red-zone arithmetic, separate task).
- Carried balances: a newer bill's prevBalance includes an older unpaid bill's balance, and the older bill
  still shows its own balance > 0 in overdue alerts. Pay on both would now prefill both amounts, so accepting
  both defaults records the carried amount twice. The same amounts were already shown as "Balance" before
  this change, and the landlord still has to press Record, so this is an existing model question, made one
  step easier to trip. Consider hiding or labelling older bills whose balance was carried forward.
Nits:
- An invalid partial entry in the number input (value '') is treated as empty, so a bill change replaces it
  with the balance. Visible and harmless.
- Tests drive openPaymentModal/submitPayment via page.evaluate rather than clicking the Pay buttons; the
  callers were verified by reading.
Tests (server on 4174 served c8abbae's index.html, SHA-256 f7316207… matched the worktree):
- Suite at 3 workers: 234/234 passed (the known quick-entry-total flake did not occur).
- tests/payment-prefill.spec.js against d63ee25's index.html (served hash 126ddc49… matched): the 2 prefill
  tests fail (empty amount), the 3 guard tests pass, as TEST_REPORT states. index.html restored with git
  checkout; hash matched the commit and git status was clean.
Verdict: **APPROVED** → status: approved. Gate: **approved**, held for human merge. Payment entry is a
red-zone-adjacent surface (Risk: High; it decides the amount a payment is recorded at), so D-032 holds it.
The owner pre-authorized releasing it together with TASK-026.

## 2026-12-22 — TASK-030 Compact Dashboard on phones — REWORK
Reviewer: independent, fresh context (claude2). Branch task-030-phone-dashboard @ a125cf5, base main b818831.
Read: TASK-030 contract and design brief, CHANGELOG and TEST_REPORT entries, `git diff b818831..a125cf5`,
renderDashboard(), renderOverdueAlerts(), getOverdueBills(), toggleOverdueRows(), applySort()/restoreSort(),
decorateTables(), the phone table CSS block and the print block.
Must-fix:
1. Horizontal scroll on phones when a tenant name is long (acceptance: "no horizontal scroll at 360"; main has
   none). The new .dr-tenant cell is `white-space: nowrap`, and the table is still `display: table` with auto
   layout, so the unwrapped name sets the table's minimum width and the flex rows grow past the card.
   Scenario: tenant "Maria Concepcion Dela Cruz-Villanueva y Santos" (or "Jonathan Christopher Bartholomew
   Reyes") on the Dashboard at 360×740 → document scrolls 49 px sideways; #tbl-dash-rooms 368 px wide, its rows
   end at x=409, the status badges and "16 days" sit partly off the card. At 390 → 19 px. Same data on b818831:
   0 px. Short names (the builder's "Tenant Number N") give 0 px, which is why the spec passed. At 200% text the
   page already overflowed on main (232 px) but this change doubles it (456 px).
   Verified in-page fix direction (not applied): inside the phone block, give `#tbl-dash-rooms` and
   `#dash-overdue table` `display: block; width: 100%` → overflow 0 at 360, and 200 px at 200% (better than
   main). Add a long-name case to tests/phone-dashboard.spec.js asserting no overflow at 360 and 390.
Should-fix:
- The Moved Out badge lives inside the ellipsis tenant cell, so with a long name it is cut off entirely on
  phones (the 1002 row above shows "…Bartholomew R…" and no badge; main showed it). Put the badge outside the
  clipped text (e.g. wrap the name in its own ellipsis span) or let the badge take the status position.
Pre-existing (not introduced here; candidate follow-ups):
- applySort() throws when a saved Dashboard sort uses column 4+ (Balance/Status) and a "No bill generated" /
  "On hold" row exists: those rows have only 4 cells, `(a.children[4] || {}).textContent` is undefined →
  TypeError in renderDashboard(). Same cells on main.
- At 768 px (desktop layout) the overdue table's Remind / Text buttons are past the card edge inside the
  scrolling .tbl-wrap. Desktop CSS is unchanged by this task.
- A credit balance renders "₱-500.00" (fmt()).
Nits:
- After "Show all", focus stays on the button, which is now below the newly revealed rows. Acceptable
  (Shift+Tab reaches them); moving focus to row 6 would be kinder.
Checked and fine:
- Ordering: getOverdueBills() sorts by daysLate descending, so the 5 shown first are the most overdue
  (138, 107, 77, 46, 16 days in the probe); ties keep bill order.
- Counts: 0 overdue → card empty, no button; exactly 5 → 5 rows, no button; 6 → 5 rows + "Show all 6 overdue";
  Show all → all, Show fewer → 5, aria-expanded false/true. Re-render (month change) rebuilds the card collapsed.
- Other tables: every new rule is scoped to #tbl-dash-rooms / #dash-overdue; the shared main .tbl-wrap card
  rules are byte-identical; the new min-width 641px rule only hides .od-more. decorateTables() still labels
  cells (labels suppressed by `::before { content: none }` only on these two tables). Print: `@media print`
  hides everything but #print-area / the bill sheet, so the Dashboard never prints; the phone block is
  `screen` only.
- Sort: restoreSort('tbl-dash-rooms') with a saved Room sort reorders the compact rows correctly.
- "No bill generated" / "On hold" rows: note on line 2, Generate / Manage on the right, ≥ 44 px.
- 4-digit rooms, ₱1,234,567.89 and ₱-500.00 balances: never clipped (scrollWidth ≤ clientWidth).
- Escaping: esc() on room number and tenant, escAttr() on the phone and aria-label "Text <tenant>".
- Contrast: od-month #6b7280 on the white row card 4.8:1; tenant #374151 10:1. Touch targets ≥ 44×44
  (59×59 at 200%). Focus order: Pay, Remind, Text per visible row, then "Show all", then Room Status.
UI verification report (Playwright, server 4174 serving a125cf5's index.html, SHA-256 1e4fb005… matched;
temporary reviewer spec with 8 edge rooms: long names, moved-out, credit, no bill, on hold, partial without
phone, 4-digit room, ₱1,234,567.89; 7 overdue spread over 5 months):
- 360 (review30-360.png), 390 (review30-390.png): rows 87–88 px (≤ 110 ✓), 5 overdue + Show all ✓, buttons
  ≥ 44 ✓, but rows overflow the card and the page scrolls sideways (must-fix 1); Moved Out missing.
- 360 expanded (review30-360-expanded.png): all 7, Show fewer ✓; same right-edge clipping.
- 360 at 200% (review30-360-200.png): 456 px overflow vs 232 px on main (review30-main-360-200.png).
- 768 (review30-768.png), 1280 (review30-1280.png): table layout, 7 columns, all overdue rows, no toggle —
  unchanged from main ✓.
Screenshots in the session scratchpad, viewed. Real-device check still pending (human).
Tests: full suite with the 4174 config, 3 workers: 247/247 passed (quick-entry-total flake did not occur).
The temporary reviewer spec and test-results were deleted; worktree left as committed.
Verdict: **REWORK** → status: codex. Gate once fixed: **done** — UI/CSS only, no Hard Rule surface (no
persistence, read path, user_id, write status or arithmetic change; escaping is display-only), reversible.

## 2026-12-22 — TASK-030 Compact Dashboard on phones (recheck) — APPROVED
Reviewer: independent, fresh context (claude2). Rework 3f7a315, diff 1160467..3f7a315. Server 4174 served
3f7a315's index.html (SHA-256 9179db0b… matched the worktree).
Rework read: phone block adds `#tbl-dash-rooms, #dash-overdue table { display: block; width: 100% }`; the tenant
cell is a flex row with the name in span.dr-name (ellipsis) and the badge `flex: none`; renderDashboard() (all
three row kinds) and renderOverdueAlerts() wrap the name in span.dr-name. Sorting reads cell textContent, which
is unchanged; desktop rules untouched (the new rules sit inside the phone media block).
Must-fix 1 (sideways scroll with long names): fixed. Same edge data as the first review (long names, moved-out,
credit, no bill with a long name, on hold, 4-digit room, ₱1,234,567.89, 7 overdue):
- 360: page overflow 0 px (was 49); no Room Status or overdue row extends past its card; rows ≤ 88 px.
- 390: overflow 0 px (was 19). Expanded overdue (7 rows): 0 px at both widths.
- 360 at 200% text: the Dashboard tables no longer reach past the screen; the page's scroll width is 592 px on
  both this branch and main b818831 with this data, set by the pre-existing header/nav and overdue title. On main
  the Room Status table also reached x=577; on the branch it no longer does. Not worse than main.
Should-fix (Moved Out badge clipped): fixed. Badge visible beside the ellipsed name at 360 and 390 ("1002
Jonatha… Moved Out paid"). At 200% it wraps under the name and stays visible (it extends a little past its own
narrow cell but stays inside the row and screen). Nit, no action needed.
New test (long names / Moved Out / no bill at 360 and 390) read: asserts no overflow and a visible badge.
Pre-existing items from the first review (applySort() with note rows, 768 overdue actions, "₱-500.00") and the
focus nit remain as recorded; not part of this task.
UI verification report (viewed): recheck30-360.png, recheck30-390.png, recheck30-360-200.png, recheck30-1280.png
in the session scratchpad. 360/390: compact rows inside cards, 5 overdue + full-width Show all, buttons ≥ 44×44,
status badges and days late fully visible. 1280: 7-column tables, all 7 overdue rows, no toggle — unchanged.
Real-device check still pending (human).
Tests: full suite, 4174 config, 3 workers: 249/249 passed. Temporary reviewer spec and test-results deleted.
Verdict: **APPROVED** → status: approved. Gate: **done** — UI/CSS and display escaping only; no persistence,
read path, user_id scoping, write-status or arithmetic change; reversible. The owner pre-authorized the builder's
release.
## 2026-12-22 — TASK-029 A visible banner when a script error escapes — REWORK
Reviewer: claude2, independent fresh context (did not build). Branch task-029-error-banner @ 6871043, base main
b818831. Read: TASK-029 contract and design brief, CHANGELOG/TEST_REPORT entries, `git diff b818831..6871043`
(index.html +59: .app-error CSS, #app-error markup, APP ERROR BANNER script block; tests/error-banner.spec.js).
Acceptance criteria:
- No banner in normal use: PASS. Builder's suite-wide hook plus my own probe (offline expense save, synthetic
  focus/online/visibilitychange → refreshFromCloud/flushOutbox/syncLocalBackup, all tabs, doLogout): no banner.
- Uncaught error / unhandled rejection shows it; Dismiss hides; later error shows it again with the count;
  ResizeObserver ignored: PASS (the count appears only inside the collapsed details — see nits).
- Message variants (queued N / "Everything you saved…" / unsaved Billing input): present, but the queued
  wording is wrong for refused ops — must-fix 1.
- Never writes, never reloads by itself: PASS (only location.reload() on the button; no persist/outbox writes;
  ownOutbox()/loadOutbox() only rewrite the queue when an op lacks an opId — pre-existing normalisation).
- 360 px inside viewport, buttons ≥ 44 px, no horizontal scroll: PASS at 100% text; FAILS at 200% text —
  must-fix 2.
Safety: text set with textContent (an error message containing `<img src=x onerror=…>` rendered as text, no
element injected). Listener registered at the top of the main script; ownOutbox()/billingGridDirty() are
wrapped in try, so a boot-time error before `_session` initialises (TDZ) degrades to "Everything you saved…"
instead of throwing. No recursion: a rejection with a null-prototype reason makes String(r) throw inside the
handler; the browser reports it once as a second error event, which shows the banner — terminates.
False-alarm audit (fire-and-forget async): flushOutbox() (per-op try, finally writeOutbox), persistUpsert/
persistDelete (catch everything; unawaited flushOutbox inside), refreshFromCloud (try around loadDB/renderAll),
syncLocalBackup on online, loadCashFacts/loadHandovers (try → state), syncBillSheetPreferences (try/catch),
service worker register (.catch), both clipboard paths (.catch / try), window.print (sync): none rejects in
normal use. Residual: persistDelete's catch dereferences `_session.user.id`, so a delete after the session went
null would now surface as a banner — that would be a real failure, correctly shown.
Must-fix:
1. Wrong reassurance for server-refused changes (Hard Rule 6 spirit; the task's own goal is "whether their data
   is safe"). appErrorSummary() counts ownOutbox(), which includes ops with hardError and ops marked outdated.
   Scenario (reproduced): expenses table rejects ("column foo does not exist") → add an expense → header badge
   "⚠ 1 change NOT saved — tap to review" → any error → banner says "1 change is still waiting to save. It is
   kept on this device and will sync after you reload." Outdated ops never replay at all, and refused ops are
   refused again on reload. Fix: split the count — pending (no hardError) "…kept on this device and will be
   sent when the connection allows" (reloading is not what makes them sync); refused (hardError/outdated) "N
   change(s) were refused by the server and are NOT saved — open the red sync warning before reloading". Add a
   test for the refused case.
2. At 200% text on a phone the banner's heading and message are cut off above the viewport and cannot be
   reached (position: fixed, no max-height/overflow). Measured with root font-size 200% and details closed:
   360×740 → banner 978 px tall, top −262 px, heading at −233 px; 390×844 → top −119 px. Only the end of the
   message plus the buttons are visible (screenshot review29-360-zoom200-closed.png). It also covers the whole
   screen. Fix: e.g. `max-height: calc(100dvh - 1.5rem - env(safe-area-inset-bottom, 0px)); overflow-y: auto;`
   (with a vh fallback) and re-verify 360/390 at 200% that the heading is visible and the box scrolls.
Should-fix:
- Cross-origin "Script error." events (message only, no filename/error — typically browser extensions or
  injected scripts; the Supabase CDN tag is crossorigin so its own errors carry detail) show the banner with
  detail "Script error.". Verified with a synthetic ErrorEvent. Ignore events where !e.error && !e.filename and
  the message is "Script error." (log only), or the banner can cry wolf on devices with extensions.
- Unsaved-Billing warning tells the user to "save them first if the screen still works", but at 1280×800 the
  banner covers Room 101's Save Bill button (and on phones covers the bottom third). Suggest "…tap Dismiss and
  save them first if the screen still works."
Nits:
- "(N errors)" is shown only inside the collapsed Technical details; the brief lists repeated errors as a
  state. Acceptable, but consider showing it next to the heading.
- Error stack in Firefox/Safari does not start with the message; prefix e.message to the stack lines.
- Promise.reject(undefined) → detail "undefined"; a null-prototype reason makes String(r) throw (banner still
  shows via the rethrow). Use a safe stringify.
- The transient toast and undo-toast (z-index 2000/2001, bottom) overlap the banner's details row briefly.
- Dismiss button fill #f3f4f6 on #fee2e2 is 1.11:1 (its label is 9.37:1, so it remains identifiable; not a
  WCAG failure, cosmetic).
UI verification report:
- Method: temporary Playwright spec (tests/zz-review29*.spec.js, deleted) on the static server at 4173, served
  index.html SHA-256 72cbd2b8… = worktree. State: Billing tab, reading typed, 1 offline-queued expense, then an
  uncaught error (message contains HTML).
- 360×740: bottom bar x 12–348, bottom 728 ≤ 740, height 259; scrollWidth 360 (no horizontal scroll); buttons
  147×44 side by side; summary 44 px. Screenshot viewed: readable heading, message, red Reload / grey Dismiss.
- 390×844: x 12–378, bottom 832, height 239; buttons 162×44; scrollWidth 390. Viewed.
- 1280×800: centred 640 px wide (x 320–960), bottom 788; buttons 299×44. Viewed; covers Save Bill (should-fix).
- Contrast (WCAG): text #991b1b on #fee2e2 6.80:1 (TEST_REPORT's 7.6 is slightly high, still AA); details
  #7f1d1d 8.2:1; Reload white on #dc2626 4.83:1; Dismiss #374151 on #f3f4f6 9.37:1; focus outline #991b1b vs
  banner 6.8:1. All pass AA for text.
- Keyboard: Tab from the banner start → Reload app → Dismiss → Technical details (all three reachable, in
  visual order); summary toggles details.
- 200% text: buttons grow to 88 px and stay inside the width, but the box overflows the top of the viewport
  at 360 and 390 (must-fix 2). At 1280 the box fits (top 267, bottom 776).
- role="alert" present; focus is not stolen. Real-device check (iOS Safari, Android Chrome) still pending
  human, as TEST_REPORT states.
Tests: full suite at 3 workers: 247/247 passed (quick-entry flake did not occur). Worktree left as committed
(temporary specs removed before the run; git status clean).
Verdict: **REWORK** → status: codex. Gate when re-approved: **done** confirmed — CSS/markup/read-only listeners,
no change to persistUpsert()/persistDelete(), the outbox, classifyWriteError(), loadDB(), user_id scoping,
billing arithmetic, auth, schema or _headers; reversible by revert.

## 2026-12-22 — TASK-029 recheck (rework 4528280) — APPROVED
Reviewer: claude2, independent fresh context (did not build). Rechecked `git diff 951608f..4528280` and the whole
`b818831..4528280`. Static server on 4173 served index.html SHA-256 42d16c7a… = worktree.
Previous must-fixes:
1. Refused changes no longer told they will sync: FIXED. appErrorSummary() counts hardError or outdated ops as
   refused and the rest as pending. Rendered with a mixed queue (1 outdated + 1 refused expense, 1 offline
   payment): "2 changes were NOT saved (the server refused them). Tap Dismiss, then the red "NOT saved" warning at
   the top, to review them before reloading. 1 change is still waiting to save. It is kept on this device and will
   be sent when the connection allows, also after a reload." Header badge at the same time: "⚠ 2 changes NOT saved
   · 1 pending" — consistent. Outdated ops are stale-client server refusals, so "the server refused" is accurate;
   pending ops do replay after reload (init → syncLocalBackup → flushOutbox), so "also after a reload" is true.
   New spec test covers the refused-only case.
2. 200% text: FIXED for the reported case. max-height (vh fallback, dvh − margins − safe area) + overflow-y:auto.
   Desktop-emulated 360×740 at 200%: box 24–716 px, heading at 53 px, content scrolls, Dismiss reachable by
   scrolling the box; 390×844: 24–820, heading at 53. Screenshots viewed.
Should-fix/nits from the first review: "Script error." without error object is logged only (test); Billing
warning now says "tap Dismiss and save them first"; error count in the title ("(2 errors)."); appErrorText()
puts the message before the stack, returns "No details" for empty reasons and never throws (try → "Unreadable
error"); Dismiss is white with a red border; summary is list-item (▶ marker visible) at 44 px. Toast overlap
left as a nit — acceptable.
New code review: fitAppError() only sets inline left/width when visualViewport.width < innerWidth, else clears
them; text still via textContent; no writes, no auto-reload; listeners still at the top of the main script.
Should-fix (new, non-blocking):
- With mobile emulation (isMobile, 360×740, 200% text) the page is wider than the screen (pre-existing, now in
  ROADMAP Known issues), so Chrome enlarges the layout viewport to 624×1283. fitAppError() pins the width to the
  visible screen, but the box stays anchored to the layout viewport's bottom: on first show it spans y 567–1259
  while the visible area is 0–740, so only the heading is on screen; one swipe up brings the whole banner,
  including Reload and Dismiss, into view (verified: Dismiss inside visualViewport after a 600 px wheel). The
  new spec's "bottom ≤ innerHeight" check measures the layout viewport, so it cannot catch this. Suggest also
  positioning by visualViewport (top = offsetTop + height − box height) and listening to visualViewport
  'scroll'. Not blocking: the heading and role="alert" announce the failure, and everything is reachable; the
  root cause is the logged page-reflow issue.
Nits: after text size returns to 100% without a visualViewport resize, fitAppError()'s inline left/width stay
until the next show/resize (at 360 they equal the CSS values, harmless). Dismiss fill #fff vs banner 1.22:1 and
border #fca5a5 1.55:1 (non-text; the label identifies the button).
UI verification report:
- 360×740: banner 12–348, bottom 728, heading at 464; buttons 147×44; summary 44 px list-item; scrollWidth 360.
- 390×844: 12–378, bottom 832; buttons 162×44. 1280×800: centred 320–960, bottom 788; buttons 299×44.
- 200% text (desktop emulation): see must-fix 2 above; buttons 88 px. 200% with mobile emulation: see should-fix.
- Contrast: message #991b1b on #fee2e2 6.80:1; details/summary #7f1d1d 8.2:1; Reload white on #dc2626 4.83:1;
  Dismiss #374151 on #fff 10.31:1; focus outline #991b1b 6.8:1. All AA.
- Keyboard: Tab order Reload app → Dismiss → Technical details at all five sizes.
- Screenshots viewed: scratch recheck29-360, -1280, -360-z200, -mixed, -m360-z200, -m360-billing-b.
- Real-device check (iOS Safari, Android Chrome) still pending human.
Tests: full suite at 3 workers: 249/250; the one failure was phase1.spec.js "billing preview and quick entry use
the same snapshot arithmetic…", a known parallel-load flake listed in ROADMAP Known issues before this task. It
passed on rerun of the file (21/21) and 27 of 28 isolated repeats (failure message not captured on the one miss).
Temporary reviewer specs deleted; git status clean before commit.
Verdict: **APPROVED** → status: approved. Gate: **done** — CSS, markup and read-only listeners; no change to
persistUpsert()/persistDelete(), the outbox, classifyWriteError(), loadDB(), user_id scoping, billing arithmetic,
auth, schema or _headers; reversible by revert. Status set to approved for the builder's pre-authorized release.

## 2026-12-22 — TASK-031 Bills settle to the centavo; a carried balance cannot be paid twice — REWORK
Reviewer: independent, fresh context (claude2). Branch task-031-billing-carry @ 5e513f7, base main 5653a92.
Read: TASK-031 contract, CHANGELOG and TEST_REPORT entries, `git diff 5653a92..5e513f7`, money(), billStatus(),
computeBill(), recalcBill(), carryBalanceChange(), carriedInto(), carryChainEnd(), fixBillBalance(), resetBill(),
addPayment()/deletePayment() and its undo, submitPayment(), getOverdueBills(), renderOverdueAlerts(),
buildReminderMsg()/copyAllReminders(), recomputeBillsFrom(), retotalBill()/saveCharges(), executeTransfer(), the
move-out settlement loop, openPaymentModal(), persistUpsert()/enqueue().
Counter-examples run in a temporary spec (deleted), today pinned to 20 Jul 2026 22:00 Manila; charges as rent.
Must-fix:
1. carryBalanceChange() moves the change into the next month even when the next bill never carried this bill's
   balance. It only checks that the next bill exists and is legacy, so a payment on an older bill lowers a
   newer bill that did not include it, and the tenant is credited twice.
   a) Out-of-order bills (May made before April, or April re-entered after resetBill): this is the builder's own
      Room 101 overdue fixture. April 4,120 unpaid; May 3,000 with prev 0. Pay April 4,120 → April 0 paid;
      May prev −4,120, total −1,120, balance −1,120, status paid. Correct (and main): May 3,000 unpaid. So
      3,000 of real debt disappears and becomes a 1,120 credit. This is a regression on data that was correct.
   b) A charge added to last month after this month's bill exists (saveCharges() → retotalBill(), which does
      not carry): April 1,000 → 1,200; May prev stays 1,000 (so April is not "carried" and both bills are
      listed). Pay April 1,200 → May prev −200, total 1,300. Correct: May 1,500. The tenant is undercharged
      200. Re-saving last month's readings after this month is billed has the same effect.
   Fix direction: on each hop, carry only when the next bill carried this bill's balance before the change
   (next.prevBalance >= old balance − 0.005, which is carriedInto() on the old balance). Otherwise stop. This
   keeps the builder's hand-adjusted-carry case (May prev 1,200 ≥ 1,000) and the delete/undo round trip, and
   returns (a) to May 3,000 and (b) to main's behaviour. Add tests for (a) and (b).
2. Legacy → Phase 1 arrangement chain: once the debt is paid, the older bill stays overdue and cannot be paid.
   Setup: legacy Oct 1,000 unpaid; Nov arrangement bill (carryBlocked false) prev 1,000, total 1,500; today
   22 Dec. Pay on Oct is redirected to Nov ("Room T1's October 2026 balance is included in the November 2026
   bill"), prefilled 1,500. Record → Nov 0 paid. But Oct is still on the overdue card as 1,000, and Copy All
   Reminders still asks the tenant for it. Oct is no longer in the payment form either (carriedInto(Oct) = Nov),
   so the landlord cannot clear it. The cause: openPaymentModal() treats Oct as carried, while getOverdueBills()
   deliberately keeps a legacy bill whose next bill is an arrangement bill. Make the two agree. For example,
   leave Oct off the list (or cap it at the chain end's balance) once the arrangement bill no longer owes it,
   or stop redirecting into arrangement bills. Add a test that goes through the form.
3. Overdue: a "Not confirmed" due date on the oldest month hides the whole chain. getOverdueBills() takes the
   due date from "from", and an entry with no due date is dropped. Setup: April 1,000 → May prev 1,000, total
   2,500; phase1Baseline.rentalDueCorrections { apr: null }. Result: room 102 is not listed at all. Main
   listed May at 2,500, 45 days late. May's own 1,500 is overdue no matter what April's due date is. Fix: walk
   back only through bills that have a due date, or fall back to the chain end's own due date. Add a test.
Should-fix / owner decisions:
- Release condition: production already holds mismatched carries (health check, 2026-12-22). After this
  change, editing or deleting a payment on such an older bill moves the stale figure by the difference.
  Example: April was paid 1,000 before this change, and May still has prev 1,000. Deleting that payment gives
  May prev 2,000, so April is charged twice. Repair or align those rows, and re-run the health check, before
  merging (or in the same release). TEST_REPORT discloses that existing mismatches are not corrected; this is
  the consequence.
- The builder's Phase 1 test pays Oct directly through addPayment(), which the payment form no longer allows;
  it does not test the user path (see must-fix 2). fixBillBalance() and payment-delete undo have no tests of
  their own. They share recalcBill(), so the risk is low.
- Each payment now upserts every later bill of the chain as a whole row. That widens the last-write-wins
  surface when a second device holds stale copies of those bills. This is the same class of risk as
  recomputeBillsFrom(); note it, but no change is required.
- buildReminderMsg(bill) uses the chain end's month and due date ("your June 2026 bill of ₱4,500.00 … was due
  last Jul 5, 2026"), while the card shows "April 2026 – June 2026, 76 days". The amount is right; consider
  naming the range in the reminder.
Nits:
- money(): −0 → 0, NaN/null/undefined → 0, 1e12 + 0.01 kept; money(2.675) = 2.68. Float halves:
  money(1.005) = 1. Ties round asymmetrically by sign: money(0.125) = 0.13, but money(−0.125) = −0.12.
  money('1,000') = 0. Inputs are numeric centavo amounts, so none of these matter in practice.
- Days late count from the oldest bill that still shows a balance, even when payments on the chain end
  already exceed that bill's amount (a first-in-first-out reading would call April settled). This is
  conservative, but it can overstate lateness.
Pre-existing (not introduced here): resetBill() of a middle month leaves the next bill's prev stale. With the
gap, propagation stops (correctly), and carriedInto() of the older bill is null, so both the older bill and
the later bill are listed. computeBill() re-save and retotalBill() (charges, transfers) still never carry
forward.
Verified correct:
- computeBill() re-save after a propagated payment: April paid 1,000 → May recomputes to prev 0, total 1,500,
  which matches the propagated figure.
- recomputeBillsFrom() after a propagated payment (rate 10/kWh, 10 kWh each): April total 1,100, balance 100;
  May prev 100, total 1,700; June prev 1,700, total 3,800. Consistent, with no double apply.
- Overpayment and credit: April paid 1,500 → April −500; May prev −500, balance 1,000. Correct.
- Move-out deposit 5,000 over the chain April 1,000 / May 2,500 / June 4,500 → applies 1,000 + 1,500 + 2,000
  = 4,500, with 500 left. Main would apply 5,000 against a 4,500 debt, so this is an improvement.
- Writes: payments row, then bills apr, may, jun. Each is a single-row persistUpsert carrying user_id; there
  is no array or whole-db write. No change to loadDB(), persistUpsert()/persistDelete(), the outbox,
  classifyWriteError(), user_id scoping, the schema or _headers.
- Partial propagation: each upsert snapshots the row synchronously. When offline, every row queues in order.
  When a row is refused, it queues with hardError and the NOT saved badge appears. The in-memory db is
  consistent, and a refused middle row leaves the cloud inconsistent only until the outbox replay. This is
  the same exposure as recomputeBillsFrom(), and it is acceptable.
UI: overdue range and #pay-carried note rendered at 360×740 and 1280×900. The range wraps cleanly; no sideways
scroll at either width (scrollWidth 360 / 1280). Screenshots viewed: scratch review31-overdue-360, -1280,
review31-pay-360, -1280.
Tests: tests/billing-carry.spec.js 7/7 (in the full run). Full suite at 3 workers: 265/265 passed, no flakes.
The tests are meaningful for the clean-chain cases but miss every counter-example above: all of their chains
were built with prev = the older balance, except the Room 101 fixture, which is never paid.
Verdict: **REWORK** → status: codex. Gate when approved: **approved** (held for the owner's merge). This is
Hard Rule 7 bill and payment arithmetic plus multi-row bill writes, so it never auto-ships.

## 2026-12-22 — TASK-031 recheck (rework 00137c4) — REWORK
Reviewer: independent, fresh context (claude2). Branch task-031-billing-carry @ 00137c4. Diff 9b33589..00137c4:
carries(), carryBalanceChange(), carriedInto() and getOverdueBills() in index.html; 5 new tests; CHANGELOG and
TEST_REPORT. Ports 4173 and 4174 served index.html byte-identical to the worktree (sha256 dcdbb39a…). The UI code
is unchanged since the first review (renderOverdueAlerts and #pay-carried untouched), so it was not re-rendered.
First-review must-fixes:
1. FIXED. A carry moves only into a bill that carried the old balance, hop by hop.
   - April 4,120 with May prev 0 → May stays 3,000.
   - April raised to 1,200 with May prev 1,000 → May stays prev 1,000.
   - Deleting a pre-change April payment (May still holding the stale 1,000) → May stays 2,500. The stricter
     rule stops at the old mismatch and does not move it further, as claimed.
   Re-checked that changes which should move still move:
   - May made after April was paid (prev 0); delete that payment → May prev 1,000, total 2,500, one overdue
     entry 2,500 from April, 76 days.
   - Three months with May partly paid: pay April 1,000 → May prev 0; June prev 1,000.
   - Overpay April by 1,500 → May prev −500; delete it → May prev 1,000 again.
   - A float tail on April (1,000.0000001) still matches May's prev 1,000.
   - Hand-raised carry (May prev 1,200): pay April 1,000 → May prev 200.
2. FIXED. Overdue entries are the bills with a balance that are not carried, so they agree with the Pay
   redirect.
   - Legacy Oct 1,000 → Nov arrangement 1,500: one entry, Nov from Oct.
   - Pay 600 on Nov → the entry shows 900. Its reminder uses the arrangement wording at ₱900.00.
   - carryBlocked true: Oct is listed alone and Nov is not.
   - An arrangement bill with no legacy month before it is not listed, as before.
   - The builder's form-path test covers Pay → Record → the room leaves the list.
3. PARTLY FIXED. The builder said "Not confirmed" months are skipped in the walk back. They are not: the loop
   stops at the first month whose legacyDueDate() is null. The builder's test passes only because the
   undated month (April) is the oldest one. With an undated month in the middle or at the chain end, real
   overdue debt still disappears (chain April 1,000 → May 1,500 + 1,000 → June 2,000 + 2,500, nothing paid):
   - May Not confirmed, today 8 Jul: the walk from June stops at May, so "from" = June (due 5 Jul, 3 days late).
     The room is not listed although April is 64 days late. Main lists April (1,000, 64 days). The debt reappears
     on 12 Jul.
   - May and June both Not confirmed, today 20 Jul: "from" = June, which has no due date, so the room is
     dropped completely, with ₱4,500 owed and April 76 days late. Main lists April (1,000, 76 days). The room
     stays off the list until a later month has a confirmed due date.
   The owner sets "Not confirmed" per bill (D-053), so consecutive undated months are realistic.
Must-fix:
1. In getOverdueBills(), walk back through undated legacy bills instead of stopping at them, and set "from"
   only to bills that have a due date. For example, keep the walk going on `prev`, and update `from` only when
   legacyDueDate(prev) is set. When the chain end itself is undated, use the oldest dated bill in the chain.
   Add tests for both scenarios above: "from" should be April, 64 days on 8 Jul and 76 days on 20 Jul.
Should-fix / known limitations (not blocking):
- A hand-lowered carry (May prev 800 while April owed 1,000) is not a carry by the new rule. Paying April 1,000
  leaves May at prev 800, total 2,300, so the 800 is charged twice. Before the payment, the overdue card lists
  April 1,000 and May 2,300, which also counts 800 twice. This matches main and errs against the tenant rather
  than the landlord. It is ambiguous, so record it in the ROADMAP Known issues or the health check rather than
  guessing.
- A hand-raised carry that is paid in full and then the payment deleted (April 1,000, May prev 1,200 → 200 →
  delete) leaves May at prev 200 and lists April 1,000 again on its own. The total is right (2,700) and nothing
  is counted twice; it is just not re-merged into the chain.
- Carried from the first review: reminder wording names only the chain end's month; days late can be
  overstated. Release condition (owner): repair the existing production mismatches before merging. The new rule
  no longer compounds them, but the old double charges stay until repaired.
Hard Rules 3–6: unchanged from the first review. Single-row persistUpsert calls with user_id, and no change to
loadDB(), the outbox, classifyWriteError() or scoping.
Tests: billing-carry 12/12 within the full suite; full suite at 3 workers 270/270, no flakes. Reviewer
counter-example spec (8 cases) deleted; worktree clean before commit.
Verdict: **REWORK** → status: codex (one must-fix, small and contained to getOverdueBills()). Gate when approved:
**approved**, held for the owner's merge (Hard Rule 7 red zone).

## 2026-12-22 — TASK-031 recheck 2 (rework 8fa5ecd) — APPROVED
Reviewer: independent, fresh context (claude2). Branch task-031-billing-carry @ 8fa5ecd. Diff 5f271e2..8fa5ecd: only
getOverdueBills() in index.html, plus 2 tests, CHANGELOG and TEST_REPORT. Ports 4173 and 4174 served index.html
byte-identical to the worktree (sha256 7aa92028…). No UI change.
Recheck must-fix 1: FIXED. The walk back now follows `cur` through every carried legacy month with a balance,
undated ones included, and sets `from` only to months that have a due date. It still stops at a missing month, a
month with no balance, a Phase 1 bill, or a month not carried into `cur`. The entry is dropped only when no month
in the chain has a due date, the same as main for a single undated bill. A Phase 1 chain end is still listed only
through a dated legacy month (the start value is null for an arrangement bill).
Both of my scenarios are now tests, with the expected numbers:
- May undated, 8 Jul → jun from apr, 64 days, ₱4,500.
- May and June undated, 20 Jul → jun from apr, 76 days, ₱4,500.
The earlier test with April undated (from may, 45 days) still passes.
The hand-lowered carry limitation is recorded in TEST_REPORT.md.
Still open, not blocking: the reminder names only the chain end's month; days late can be overstated. Owner
release condition from the first review stands: repair the existing production carry mismatches found by the
health check before or with the merge. The new carry rule stops at those mismatches instead of moving them.
Hard Rules 3–6: unchanged (single-row persistUpsert with user_id; no change to loadDB(), the outbox,
classifyWriteError(), scoping, the schema or _headers). Worked examples are in TEST_REPORT.md for every rule
(Hard Rule 7).
Tests: full suite at 3 workers 272/272 (billing-carry 14/14 included), no flakes. Worktree clean before commit.
Verdict: **APPROVED** → status: approved. Gate: **approved**, held for the owner's merge. This is red zone:
Hard Rule 7 bill and payment arithmetic, plus multi-row bill writes from recalcBill(). main is NOT merged.

## 2026-12-22 — TASK-034 A carry lowered by hand is not charged twice — REWORK
Reviewer: independent, fresh context (claude2). Branch task-034-partial-carry @ 79a1b17, base main 8ad6e4f. Port 4180
served index.html byte-identical to the worktree (sha256 4de90a47…).
Read: TASK-034 contract, CHANGELOG and TEST_REPORT entries, the three TASK-031 review entries, `git diff main..HEAD`,
recalcBill(), carryBalanceChange(), carries(), partlyCarries(), ownBalance(), partCarriedNote(), carriedInto(),
carryChainEnd(), getOverdueBills(), renderOverdueAlerts(), buildReminderMsg(), copyAllReminders(), payPrefill(),
openPaymentModal(), updatePaymentInfo(), submitPayment() (edit path), addPayment(), deletePayment() and its undo,
fixBillBalance(), recomputeBillsFrom(), computeBill(), openSettlementModal()/confirmSettlement(), roomLatestBill(),
retotalBill(), executeTransfer().
Counter-examples ran in a temporary spec (deleted). Today was pinned to 20 Jul 2026 22:00 Manila (22 Dec for Phase 1),
and charges were entered as rent.
Must-fix:
1. A partial carry into a Phase 1 arrangement bill takes real debt off the overdue list. partlyCarries() and
   ownBalance() count a next bill that carryBalanceChange() never lowers (an arrangement bill, whose previous balance
   is frozen; the same applies to a managed room). Setup: legacy Oct 1,000 unpaid; Nov arrangement bill
   (carryBlocked false) prev 800 + 500 = 1,300; today 22 Dec. This state is reached when a payment on Oct is deleted
   or reduced after Nov was made, or when a charge is added to Oct.
   - Overdue: one entry, Oct ₱200. Nov is not listed (it does not carry Oct in full, so the walk back finds no
     dated legacy month). The room owes 1,500, the card shows 200, and Copy All Reminders asks for ₱200.00. On main
     the card shows Oct 1,000.
   - Payment form on Oct: prefill 200, with the note "₱800.00 of this balance is already in the November 2026 bill".
     If the landlord types 1,000 anyway (what main prefilled), the result is Oct 0, Nov still prev 800, total
     1,300. The 800 is charged twice. That is the double charge this task removes for legacy bills, and the note
     implies it would not happen.
   Fix direction: use the same scope as carryBalanceChange(). Treat a next bill as partly carrying only when it is
   a legacy bill of a room without managed terms (no arrangementOf(next), no managementOf(room)); otherwise
   ownBalance() returns the full balance, as on main. If the owner wants the arrangement case shown as a split
   instead, the arrangement bill must also be listed (from Oct), and a payment above Oct's own part must be capped
   or warned about. Add a test for this setup either way.
Should-fix / owner decisions:
- An overpayment on a partly carried bill strands the credit. Apr 1,000 / May prev 800 / Jun 4,300; pay Apr 1,200
  → Apr −200, May prev 0, Jun 3,500. The overdue card and reminder ask ₱3,500, while the room's net debt is 3,300.
  With a full carry, TASK-031 carries the −200 (May prev −200). Re-saving May's readings (computeBill takes April's
  balance) would also give prev −200. "Never below 0" is in the contract, so this is spec-conformant. The owner
  should decide whether the leftover credit should flow into the next bill (min(pb, new balance) without the 0
  floor gives exactly that, and it agrees with the full-carry rule).
- Pre-existing, not introduced here: the move-out settlement modal lists every bill with a balance. Chain Apr 1,000
  / May 2,300 / Jun 4,300 shows "Total Outstanding ₱7,600.00", and its refund/still-owes line is based on 7,600. The
  apply loop is right: deposit 5,000 → payments 1,000 + 1,500 + 2,000 = 4,500, every bill at 0. Record it in Known
  issues.
- The payment form's bill dropdown still labels April "Bal: ₱1,000.00" while the prefill and the note say 200. The
  note explains it, but the dropdown label could show the own part.
Nits:
- A one-centavo difference makes its own overdue entry: Apr 1,000.01, May prev 1,000 → Apr listed for ₱0.01
  (Jun chain 4,500 from May). Paying Apr 1,000.01 then settles correctly (May prev 0, Jun 3,500).
- The contract says the TASK-031 reviewer named May prev 0 as correct for the "charge added later" case. The first
  TASK-031 review actually wrote "Correct: May 1,500"; the recheck recorded the double charge as a limitation. The
  new expectation is arithmetically right: April 1,200 includes the 1,000 that May carried, so 1,700 is owed in
  all, and after paying 1,200 the tenant owes 500 (May prev 0, total 500). Only the citation is off.
Verified correct (legacy rooms):
- Contract examples: pay Apr 1,000 → May prev 0 / 1,500, Jun 3,500. Pay 200 → May unchanged, then 300 → May prev 500,
  Jun 2,000. Overpay, then delete → Apr 1,000, May 1,500, Jun 3,500, overdue 1,000 + 3,500. A rise into a partial
  carry is not moved. Overdue before payment: Apr 200 + Jun 4,300 = 4,500. Reminder ₱200.00. Form prefill 200 with
  the note; typing 1,000 → May prev 0.
- Two partial hops (Apr 1,000; May prev 800 + 1,500 = 2,300; Jun prev 2,000 + 2,000 = 4,000; owed 200 + 300 + 4,000
  = 4,500):
  - Pay Apr 1,000 → May prev 0, Jun prev 1,500, total 3,500.
  - Edit the payment to 400 through submitPayment() → Apr 600, May prev 600, Jun 4,100.
  - Delete → Apr 1,000, May 1,000 / 2,500, Jun 4,500, one entry (Jun from Apr) 4,500.
  - Undo → 4,100 again. fixBillBalance() afterwards changes nothing.
  The room total was right at every step, and nothing was counted twice.
- Full hop, then a partial hop (Apr 1,000; May prev 1,000 = 2,500; Jun prev 2,000 = 4,000; overdue May 500 + Jun 4,000):
  - Pay Apr 300 → May prev 700, Jun unchanged; overdue May 200 + Jun 4,000 = 4,200.
  - Pay 700 more → May 1,500, Jun prev 1,500 = 3,500; one entry.
- Move-out loop over a partial chain: applies exactly 4,500 (main would have over-applied).
- Writes: one single-row persistUpsert per changed bill, carrying user_id, through the unchanged recalcBill() path.
  No change to loadDB(), persistUpsert()/persistDelete(), the outbox, classifyWriteError(), user_id scoping, the
  schema, _headers, Phase 1 amounts or Restore.
- Float: partlyCarries() and carries() are exact complements for a positive balance (0.005 tolerance); d is passed
  through money().
Tests: tests/billing-carry.spec.js is included in the full suite. Full suite at 3 workers on port 4180: 276/277. The
1 failure is bill-sheet cloud display ("another fresh browser"), which hard-codes port 4173 (known, unrelated).
Reviewer counter-example spec (6 cases) deleted; worktree clean before commit.
Verdict: **REWORK** → status: codex (one must-fix, contained to partlyCarries()/ownBalance() scope plus a test).
Gate when approved: **approved**, held for the owner's merge (Hard Rule 7 red zone: bill and payment arithmetic,
multi-row bill writes).

## 2026-12-22 — TASK-034 recheck (rework 29072e6) — APPROVED
Reviewer: independent, fresh context (claude2). Branch task-034-partial-carry @ 29072e6. Diff a6e5816..29072e6:
partlyCarries(), carryBalanceChange() and the payment-form option label in index.html; billing-carry tests (1 new,
2 changed); CHANGELOG, TEST_REPORT and the TASK-034 contract.
Must-fix 1: FIXED. partlyCarries() returns false for a Phase 1 arrangement bill or a managed room's bill, the same
scope as carryBalanceChange(). Oct 1,000 / Nov arrangement prev 800 → overdue Oct ₱1,000, prefill 1,000, no note.
That matches main. The new test covers this case through the form.
Should-fix (credit): DONE. The partial carry is now min(pb, new balance), with no 0 floor. Counter-examples
(temporary spec, deleted):
- Two partial hops: Apr 1,000; May prev 800 + 1,500; Jun prev 2,000 + 2,000. Overdue at the start: Apr 200 + May 300
  + Jun 4,000 = 4,500.
  - Pay Apr 1,500 → Apr −500, May prev −500 / 1,000, Jun prev 1,000 / 3,000; overdue Jun 3,000.
  - Edit the payment to 300 through submitPayment() → 4,200.
  - Edit it back to 1,500 → 3,000.
  - Delete → 4,500, one entry (Jun).
  - Undo → 3,000.
  The room total was right at every step.
- Full hop, then partial hop: Apr 1,000; May prev 1,000 + 100; Jun prev 500 + 2,000. Overdue May 600 + Jun 2,500 =
  3,100. Pay Apr 2,000 → May prev −1,000 / −900, Jun prev −900 / 1,100; overdue Jun 1,100 (3,100 − 2,000).
- Move-out after an overpayment: Apr 1,200 on Apr 1,000 / May prev 800 / Jun, then deposit 5,000 → applies May
  1,300 + Jun 2,000 = 3,300; every bill at 0; nothing applied to April's credit.
Should-fix (label): DONE. The option for a split bill reads "Owed here: ₱200.00 of ₱1,000.00" (tested).
Contract wording: corrected to the arithmetic (April 1,200 + May's own 500 = 1,700; after paying 1,200, May owes 500).
Still open, not blocking:
- Pre-existing: the move-out modal's "Total Outstanding" sums every bill with a balance. It shows 7,600 for a
  4,500 debt, and its refund line uses that figure. The apply loop is right. This is recorded.
- Pre-existing: paying more than a legacy bill's own part when the next bill is a Phase 1 arrangement bill leaves
  the arrangement's frozen carry in place. Oct 1,000 paid in full → Nov stays prev 800 / 1,300. The new test
  documents this as "as on main". The 800 is then owed twice. The fix needs a decision about Phase 1 frozen amounts
  and is outside this task. Add it to Known issues.
- Nit: a one-centavo difference gets its own overdue entry (₱0.01).
Hard Rules 3–6: unchanged. Each changed bill gets one single-row persistUpsert carrying user_id. There is no change
to loadDB(), the outbox, classifyWriteError(), scoping, the schema, _headers, Phase 1 amounts or Restore. Worked
examples are in TEST_REPORT.md (Hard Rule 7).
Tests: billing-carry 20/20, run together with the reviewer spec (3/3). Full suite at 3 workers on port 4180:
276/278. The 2 failures:
- bill-sheet "another fresh browser" hard-codes port 4173 (known).
- quick-entry-total "away room" is a known flake; it passed when re-run alone.
Worktree clean before commit.
Verdict: **APPROVED** → status: approved. Gate: **approved**, held for the owner's merge. This is red zone: Hard
Rule 7 bill and payment arithmetic, plus multi-row bill writes from recalcBill(). main is NOT merged.
## 2026-12-22 — TASK-032 / TASK-033 Dashboard sort with a no-bill row; credits read as credit — TASK-032 APPROVED, TASK-033 REWORK
Reviewer: independent, fresh context (claude2). Branch task-032-033-dashboard-display @ 53c83af, base main 8ad6e4f.
Read: CLAUDE.md (Hard Rules, D-032), TASK-032 and TASK-033 contracts, their CHANGELOG.md and TEST_REPORT.md entries,
`git diff main..HEAD` (index.html: fmtBal(), applySort(), renderDashboard(), renderBilling() summary, renderReports()
per-room table, buildBillHTML(), printStatement(); new tests/dashboard-sort-credit.spec.js). Also read every other
fmt() call on a balance (renderBillSheet(), openPaymentModal() / updatePaymentInfo(), getOverdueBills() and the
reminder text, move-out settlement, printReceipt()) and the header-click sort handler.

Must-fix (TASK-033):
1. The Bill Sheet tab still shows a credit as "₱-500.00", and hides a carried credit. The contract says "bill sheet …
   no '₱-' left there", and the app's tab is named Bill Sheet (it is printed and handed to the caretaker).
   renderBillSheet() → value() still uses fmt(b[c.key]) for the balance column and returns "—" for any prevBalance
   that is not > 0. Reproduction (fixture data; June 2026: room 102 total 5,160, paid 5,660, balance −500; July bill
   prevBalance −500, total 4,660): Bill Sheet, June → room 102 BALANCE "₱-500.00" (green, see
   rev33-billsheet-jun.png). July → room 102 PREV. BAL "—", so rent 4,500 + electricity 510 + water 150 does not
   add up to TOTAL DUE 4,660; the TOTAL row's PREV. BAL then shows "₱-500.00". Fix: use fmtBal() for the balance
   cell, and show a negative prevBalance in that row the same way the printed bill does ("−₱500.00" or
   "₱500.00 credit"), and in the totals row. Add a test for both months.

Should-fix (not blocking):
- Edit Payment on an overpaid bill: the bill option reads "Bal: ₱-500.00" and the info line "Balance: ₱-500.00" in
  red (openPaymentModal() option label, updatePaymentInfo() and the initial info line). Not claimed by the contract;
  same one-word fix with fmtBal().
- Billing tab summary: "Previous Balance ₱500.00 credit" is clear enough, but TOTAL DUE there (and the live update in
  updateBillRow()) still uses fmt(), so a credit larger than the month's charges would show "₱-". Rare.
- Totals that can net negative (Dashboard "Outstanding Balance" stat, Bill Sheet "Balance:" summary and TOTAL row)
  still use fmt(). They are sums, not one room's balance, so outside this contract.
Nits:
- buildBillHTML(): a prevBalance between −0.005 and 0 would print a "Previous Credit −₱0.00" line. Compare against
  −0.005 as the statement does.
- Pre-existing, unchanged: at 200% text on a 360 px phone the whole page scrolls sideways (scrollWidth 624 on this
  branch and on main 8ad6e4f alike); decorateTables() labels the note row's action cell with the "Paid" header.

Verified correct:
- TASK-032: cellAt() walks colspan correctly. The Dashboard note rows (room, tenant, one cell over columns 2–5,
  action) return null for columns 2–5 and sort last in both directions; the action column (6) still finds the
  action cell. Saved sort on every column 0–6 in both directions, with 3 bills (one credit, one partial) and a
  no-bill row: renders, no page error, expected order every time (14 cases). Header clicks with a note row: no error.
  Other sortable tables (rooms, payments, expenses, mortgage, maintenance, overdue card, Bill Sheet) have no colspan in
  data rows, so ordinary sorting is unchanged; one-row empty states return early as before. Rows with no cell are
  compared stably (0 between two of them).
- toNum(): "₱500.00 credit" → −500; Balance asc → 102 (credit), 101 (0), 104 (3,650), 103 (no bill).
- TASK-033 display only: no change to computeBill(), recalcBill(), payments, persistUpsert()/persistDelete(),
  loadDB(), the outbox, user_id scoping, the schema or _headers. db balance stays −500 after render.
- Printed bill: June overpaid bill ends "✅ PAID IN FULL  ₱500.00 credit"; July bill prints "Previous Credit
  (overpaid last month) −₱500.00" and 4,500 + 510 + 150 − 500 = 4,660 = TOTAL DUE.
- Statement: running balance "₱500.00 credit" after the overpayment; July charge 5,160, closing 4,660; no "₱-".
  Reports per-room table: no "₱-".
- Reminders, overdue card, move-out settlement and receipt only show positive balances (filters b.balance > 0 or
  Math.max(0, …)), so they cannot show "₱-".

UI verification (tier 1, rendered and viewed; screenshots in the session scratchpad):
- rev33-dash-360.png, rev33-dash-390.png, rev33-dash-1280.png: Dashboard sorted Balance ▼ with a credit row and a
  no-bill row; "₱500.00 credit" fits the compact row, no sideways scroll (scrollWidth = viewport at all three), no-bill
  row last with its Generate button, same tokens.
- rev33-dash-360-200pct.png: 200% text on a 360 px phone; the credit wraps under the amount inside the card. Page-wide
  sideways scroll exists, identical on main (pre-existing).
- rev33-print-bill-2.png, rev33-print-bill-3.png: print media; credit and Previous Credit lines as above.
- rev33-billsheet-jun.png: Bill Sheet tab showing the must-fix "₱-500.00".
Not verified: real device; actual printer output.

Tests: tests/dashboard-sort-credit.spec.js 10/10. Full suite on port 4181 at 3 workers: 281/282; the one failure is
bill-sheet "another fresh browser…" (hard-codes port 4173, known, unrelated). Reviewer spec (18 cases: 14 sort
orders, screenshots, printed bills, Bill Sheet / payment modal / statement / reports text) deleted before commit.

Verdict:
- TASK-032: **APPROVED** → status: done. Gate: **done** — sort and display only, reversible, no Hard Rule surface.
- TASK-033: **REWORK** → status: codex (one must-fix, small, renderBillSheet() display only). Gate when approved:
  **done** — display only; no arithmetic, stored value, persistence or scoping changes.
Both tasks are in the same commit 53c83af, so the branch should not be merged until TASK-033 is re-approved.

## 2026-12-22 — TASK-033 recheck (rework bc3ac4b) — APPROVED
Reviewer: independent, fresh context (claude2). Branch task-032-033-dashboard-display @ bc3ac4b. Diff 929359e..bc3ac4b:
renderBillSheet() value() / totalValue() and the buildBillHTML() Previous Credit condition in index.html, plus one
test, CHANGELOG, TEST_REPORT and the TASKS status. Display only; no arithmetic, persistence, scoping, schema or
_headers change. money() is the global rounding helper (no local shadow in either function).
Must-fix 1 (Bill Sheet tab): FIXED. Fixture data, June 2026: room 102 BALANCE "₱500.00 credit" (green), TOTAL row
"₱500.00 credit". July (prevBalance −500): room 102 PREV. BAL "−₱500.00", and 4,500 + 510 + 150 − 500 = 4,660 = TOTAL
DUE; TOTAL row PREV. BAL "−₱500.00", 14,000 + 1,870 + 450 + 300 − 500 = 16,120 = TOTAL DUE. No "₱-" in #bs-table in
either month at 1280 or 360 px.
Nit (tiny credit): FIXED. A prevBalance of −0.001 prints no Previous Credit line on the bill and "—" on the Bill Sheet.
Should-fix (not blocking, carried):
- Bill Sheet summary line above the table still reads "Balance: ₱-500.00" (red) when the month nets to a credit, and
  the TOTAL row's "₱500.00 credit" is red while the room row's credit is green. Summed totals, outside the contract;
  now visibly inconsistent on the same screen, so worth a small follow-up.
- Edit Payment "Bal: ₱-500.00" and Billing TOTAL DUE: deferred by the builder to after TASK-034 lands (agreed).
- Builder's new test seeds the July bill with totalDue 4,160 where its lines sum to 4,660. It only checks display text,
  so it passes, but the fixture is inconsistent; correct it when the file is next touched.
UI verification (rendered and viewed, session scratchpad): rev33b-billsheet-jun-1280.png, rev33b-billsheet-jul-1280.png,
rev33b-billsheet-jun-360.png, rev33b-billsheet-jul-360.png. 360 px: stacked cards, no sideways scroll (scrollWidth =
viewport), credit fits. Not verified: real device, printer output.
Tests: dashboard-sort-credit 11/11 within the full suite; full suite on port 4181 at 3 workers 282/283, the one
failure being the known bill-sheet "another fresh browser…" port-4173 test. Reviewer spec deleted before commit.
Verdict: **APPROVED** → status: done. Gate: **done** — display only, reversible, no Hard Rule surface. TASK-032 was
approved earlier (929359e), so the branch is clear to land under the D-032 `done` gate.

## 2026-12-23 — TASK-035 review (fa94a0a) — APPROVED
Reviewer: independent, fresh context (claude2). Branch task-035-credit-display-2 @ fa94a0a, diff main...HEAD: index.html
(openPaymentModal() bill option "Bal:" and info box Balance; updatePaymentInfo() info box Balance and colour;
renderBillSheet() summary Balance and TOTAL row Balance colour), tests/dashboard-sort-credit.spec.js, CHANGELOG,
TEST_REPORT, TASKS. Five lines in index.html, all inside template strings: fmt() → fmtBal() and a colour chosen by
money(balance) > 0. No arithmetic, stored value, persistence, outbox, scoping, auth, schema or _headers change; the
"Owed here: ₱X of ₱Y" label (TASK-034) and payPrefill() are untouched.
Acceptance:
- Edit Payment, bill balance −500: option "Bal: ₱500.00 credit" (builder test); info box "Balance: ₱500.00 credit" on
  initial render (plain, not red) and after updatePaymentInfo() (green); no "₱-" in the modal; amount 5660 unchanged. PASS.
- Bill that owes 160: "Bal: ₱160.00", Balance ₱160.00 red after updatePaymentInfo(). PASS.
- Bill Sheet June (0 + −500): summary "Balance: ₱500.00 credit" green; TOTAL "₱500.00 credit" green (inline style beats
  the #bs-table tfoot balance CSS rule). July (4,660 owed): both ₱4,660.00 red. Summary and TOTAL use the same number
  (totals.balance = totalBal) and the same threshold (> 0 red), so they cannot disagree. PASS.
- 360 px: scrollWidth = viewport on Edit Payment and the Bill Sheet. Reviewer check: in-memory bills and payments are
  byte-identical before and after opening the modal and updatePaymentInfo(). PASS.
Symmetric paths: Record Payment lists only bills with balance > 0, so a credit appears only on Edit (the same template
line); initial render vs updatePaymentInfo() both use fmtBal(); Bill Sheet row, summary and TOTAL all fmtBal() with
green for ≤ 0; printed Bill Sheet hides the summary and keeps the TOTAL green under print media (rgb(22,163,74)), no
"₱-" in #bs-printable. No other "₱-" path for a balance remains on these two screens (partCarriedNote() and "Owed
here" only show positive amounts).
Must-fix: none.
Should-fix (not blocking):
- Initial render of the payment info box shows Balance uncoloured, while updatePaymentInfo() colours it red/green.
  Pre-existing asymmetry (not red, so the criterion holds); make the initial render use the same span when next touched.
- Still outside this contract (carried): Billing TOTAL DUE rare "₱-"; Dashboard Outstanding Balance summed with fmt().
UI verification (rendered and viewed, session scratchpad review035/): edit-pay-360.png (initial),
edit-pay-360-after-update.png (green credit), billsheet-jun-1280.png, billsheet-jun-360.png (stacked cards, summary and
TOTAL green credit), billsheet-jun-print.png. Not verified: real device, 200% text (builder checked), printer output.
Tests: dashboard-sort-credit 15/15; full suite on port 4175 292/293, the one failure the known bill-sheet "another
fresh browser…" port-4173 test. Reviewer spec deleted before commit.
Verdict: **APPROVED** → status: done. Gate: **done** — display only (formatting and colour of already-computed
balances), reversible, touches no Hard Rule 3-7 surface; the stored numbers and all arithmetic are unchanged.

## 2026-12-25 — TASK-036 review (c3bb463) — REWORK
Reviewer: independent, fresh context (claude1). Branch t3/maintenance-inventory-features @ c3bb463 against main 5641819.
The design is sound and no billing, payment, handover or report arithmetic changed. Five small must-fixes remain.

Must-fix (new in this change unless noted):
1. A maintenance, reminder or inventory save that hangs (weak signal, no reply) blocks every later one and shows nothing.
   persistOrdered() waits on _flushing without a limit and never calls updateSyncStatus(). Repro: make one maintenance
   upsert never settle, then save a second record: 2 rows queued, badge hidden, the second never sent. On main the
   second one is saved. Counts behaved the same after 3 s. A reload does recover both. Expected: the pending badge
   appears after a short delay, and one stuck request cannot hold the others for ever.
2. Restore re-sends the whole queue for every maintenance, reminder and inventory row once writes fail, because
   persistOrdered() runs a full flushOutbox() per row. Repro: 284 rows with writes failing as offline: 10,744 requests
   (main: 284). 60 refused maintenance rows alone: 2,491. It grows with rows x queue. Expected: about one try per row.
3. "Check again" reports a failed read as "Still not set up": checkSetup() overwrites refreshFromCloud()'s error toast.
   It also says so when nothing was checked, because any unsent change makes refreshFromCloud() return early. Repro:
   tables missing, then rooms read fails, tap Check again; or tables present with one refused expense queued. No data
   is written, but Hard Rule 4 and this contract require the two states to be told apart.
4. Reopening a done entry and tapping Done keeps the OLD date, so the reminder is wrong. Repro: Roof check history
   2025-12-20, Edit, Status Open, Save, then Done today (2026-12-25): toast "Marked as resolved", but last done stays
   2025-12-20 and it is still "Overdue by 5 days". Cause: quickResolveMaintenance() keeps an existing resolvedDate. That
   line is older, but this change makes the date drive reminders.
5. The SQL verify query can pass when it should fail. has_table_privilege(role, table, 'select, insert, update, delete')
   is true if ANY one is held. Proven: with only SELECT left on inventory_counts, signed_in_can_write was still true.
   Test each privilege separately with AND; also check anon for writes, not only select. The grants themselves are right.

Should-fix, new:
- Marking a to-do done moves focus to the cost box, which is expected to open the phone keyboard on every tap.
- The Edit form offers "Date Reported" and "Date Resolved"; only the second moves a reminder. Say so for linked entries.
- Restoring an old file while a linked done entry is still queued: it reaches the server, but the screen says
  "No date yet" until the next load.
- uploadLegacyBackup() rows now replace a newer queued edit of the same maintenance row (read, not run; very rare).
- Changing a room's number leaves its items under the old number with no message (recorded in D-058).

Should-fix, already on main (same result reproduced on 5641819 with maintenance rows):
- Two tabs: flushOutbox() sends from its starting snapshot, so a tab can send an old copy after another tab saved a
  newer one (wanted 9, server 4, queue empty). Re-check that the op is still queued before each send. More relevant now
  because every count uses the queue.
- Full localStorage: the older queued copy replays over the newer save, and an offline save says "Saved offline" while
  nothing is stored and the badge says all saved.
- openModal() does not move focus into the dialog and Escape does not close it; the new sheets inherit this.
- 200% text at 360 px: page 624 px wide, section overflow 273 (Dashboard) and 186 (Maintenance), identical on main.

Checked and sound:
- Save order: ten fast taps on a slow server with a bill saved meanwhile; reload mid-save (one row, no duplicate); a
  refused payment does not block counts; sign-out and account switch with queued rows (nothing sent or shown to the
  other account, then delivered to the owner).
- Read path: PGRST205/42P01 only; a partial inventory set is "not set up"; other errors refuse the load.
- Maintenance writes before the SQL never carry reminderId; after it, reminderId survives an edit in either version (read).
- Backup and Restore scope; user_id on reads and writes; escaping in HTML, attributes and handlers; move limits; Manila
  dates and month ends; Buys left out of the repair counts, badges, report and costs.
- SQL executed on a throwaway local Postgres 17 (Supabase image, no network): current schema, then the task file twice,
  the full schema twice, the documented drop, and re-apply. The existing row was unchanged apart from the new empty
  column. Owner CRUD works; another user sees 0 rows and cannot insert, take over, change or delete; anon refused;
  negative count and 0 months refused. The Phase 1 guard is on rooms, bills, payments and settings only.
- Rendered at 360, 390 and 1280 px and 360 px with 200% text: no new overflow; measured controls in the new screens at
  least 44 px. Keyboard: quick add and the count buttons work and keep focus.

Tests: full suite 350/350 (117 + 117 + 116; own ports, one hard-coded port 4173 redirected locally, not committed).
Bill Sheet width test repeated 30 times: 8 failures on main, 0 on this branch, so flaky on main is confirmed.
Twelve deliberate breaks in the protected code were each caught by the new specs. No drift from Check-DocsConsistency.
Not verified: real Supabase/PostgREST, real phones, two real devices, screen readers; two tabs were simulated in one page.
Verdict: **REWORK** → status: codex. Gate after fixes: **approved** (red zone, held for the owner), never done.

## 2026-12-24 — TASK-036 recheck (dbe41da) — REWORK
Reviewer: independent, fresh context (claude1), not the builder or the first reviewer. Diff c3bb463..dbe41da read closely,
the full diff against main 5641819 for context. The five earlier must-fixes work in their reported cases. The new save
engine adds two small must-fixes.

Earlier must-fixes:
1. Stuck save: confirmed. Other records, bills and expenses save meanwhile, the badge shows, it is retried. See
   should-fix 1 and 2 for two gaps in the retry.
2. Restore flood: confirmed. One request per row with writes offline or refused; an online restore sends each row once.
3. Check again: confirmed. Missing, unreadable, blocked by an unsaved change and ready each say so.
4. Reopened entries: confirmed for linked and unlinked entries, through the to-do, the log and the Edit form.
5. SQL verify query: confirmed. Each of the four privileges removed from authenticated gives signed_in_can_write = false;
   each one granted to anon gives anon_has_access = true.

Must-fix (both new in dbe41da):
1. With browser storage blocked, maintenance, reminder and inventory saves are never sent and look saved. Repro: make
   window.localStorage throw SecurityError (what a browser does when site data is blocked), Log Repair, Save: toast "Repair
   logged", listed on screen, no badge, no request, nothing on the server; persistUpsert() resolves true. Bills still save.
   main and c3bb463 both send it. Cause: loadOutbox() returns [] from its catch, before adding _unstored, so sendOrdered()
   finds no op and persistOrdered() reads "not queued" as "saved". The first build returned null and sent directly.
   Expected: send it, and never treat a missing op as accepted (Hard Rule 6). Add a test.
2. An older save that lands late and whose reply is then lost silently wins. Repro: first count (8) gets no reply for 8 s;
   the second (9) is sent and accepted; the first then reaches the server and its reply is lost (TypeError). Server 8, screen
   9, queue empty, badge "All changes saved". The same sequence with a delete brings the deleted entry back. Cause:
   settleOrdered() re-sends the newest value only when the late answer is a success. Expected: also when a late answer is a
   connection failure, because then nobody knows whether it was applied. Rare, but silent. Add a test for each.

Should-fix, new:
1. Endless re-send on a very slow link. If every reply takes longer than 8 s, two quick taps on one record repeat for
   ever: each late success replaces the waiting copy of the SAME value with a new one (18 requests in 7 s of 20x compressed
   time, about one per 8 s real). The badge stays "pending" although the value is on the server. It stops when replies get
   faster than 8 s or after a reload; no data is lost. Do not re-send when the waiting copy was itself created as that
   re-send or is already on its way. Best fixed together with must-fix 2, which touches the same branch.
2. A change can be left without a retry. If its retry timer fires while a long flushOrdered() pass that started earlier is
   still running, that pass does not include it and no new timer is set. It stays pending, badge visible, until the next
   save, focus or reload.
3. No test covers reopening an UNLINKED entry: removing the clearing line in submitMaintenance() leaves the suite green.

Known limits, judged for one household: acceptable. Two tabs saving one count at the same instant: last one wins, needs two
open tabs in the same second, visible and easy to correct. Full storage while offline: the app says so plainly and keeps the
badge. Unlinked repairs reopened before this version keep their old date: they move no reminder, and the date can be edited.

Checked and sound (own probes, 8 s compressed to 0.4 s):
- Hung then late success, late failure, reply lost at once, reply very late, all hanging (retries back off, no storm), five
  taps on a slow link, edit + delete + undo with two hung, new entry deleted while its save hangs, move with one half hung
  followed by another move, offline/online flips beside a refused row, reload mid-save (one row, no duplicate).
- Sign-out and sign-in as another account with saves in flight: nothing written or shown under the second account; the
  held change is delivered when its owner signs in again. Expired session: red badge, saved after signing in.
- Full storage with a hung save, bill saved meanwhile. Two real tabs sharing one queue and one server.
- Bills, payments, expenses, rooms, mortgages, settings against main: 132 compared steps (accepted, offline, refused,
  outdated; save and delete; second save; recovery). Return value, message, badge, queue, requests and rows identical.
- The changed inventory test is not weaker: it now refuses the same half every time instead of only the second request,
  passes on c3bb463 too, and fails when a refused op is dropped.
- Twelve deliberate breaks on served copies: eleven caught by the specs, one not (should-fix 3).
- SQL on a throwaway local Postgres 17 without network: main schema, task file twice, both clean; existing row unchanged.
  Owner insert, update and read work; another user sees 0 rows, deletes 0, cannot take over; anon refused.
- Rendered at 360, 390 and 1280 px: no sideways scroll, new controls at least 44 px, no page errors.

Tests: 374/374 (125 + 125 + 124, three parallel shards). A first run gave 371/374: two ECONNREFUSED from Python's test
server and one closed browser while my probes ran beside it; no app assertion failed and all three passed in the clean run.
Not verified: real Supabase/PostgREST and the real supabase-js client, real phones and networks, screen readers. Blocked
storage was simulated by making the browser API throw.
Verdict: **REWORK** → status: codex. Gate after fixes: **approved** (red zone, held for the owner), never done.

## 2026-12-24 — TASK-036 second recheck (f2526bd) — APPROVED, held for the owner
Reviewer: independent, fresh context (claude1), not the builder or an earlier reviewer. Diff dbe41da..f2526bd read closely.
No must-fix. The new save engine follows its state table, and in every scenario compared it ends the same as main or better.

Claimed fixes:
1. Blocked storage: confirmed. Blocked for reading, writing, everything, or full: changes are sent, and called saved only
   when accepted (create, edit, delete, count). See should-fix 1 for one retry gap.
2. Late older save: confirmed. First count unanswered, second tapped, first lands late: server ends at the newer value. On
   main it ends at the older one. Same with delete then Undo: main loses the entry, this branch keeps it.
3. No endless re-sending: confirmed. 300 waiting records with a failing connection: 467 requests in what would be about ten
   minutes, slowing down each round; 300 at once online: 300 requests.
4. Every waiting change gets a retry: confirmed with working storage. Exception: should-fix 1.
5. Unlinked reopen test: confirmed. It fails when the clearing line in submitMaintenance() is removed.
Extra: "All changes saved" was never shown while screen and server differed or a save was open. Lost connection without a
code: retried by itself. Real refusals are not: a coded refusal, a 502 page, an expired session, an outdated version and a
coded error whose text says "Failed to fetch" each sent one request, then waited in red for the next save or focus.

Billing tables: rooms, bills, payments, expenses, mortgages, settings run on main and here with eight server answers each
(accepted, thrown, applied but reply lost, code-less, refused, outdated, 502, empty), save, delete, flush and recovery:
328 steps, return value, messages, badge, queue, requests and rows byte-identical.

Should-fix (none blocks):
1. Reading storage blocked, and the connection returns while a sheet is open: the change stays pending (amber, visible) until
   the sheet is closed and the app gets focus, or the next save. syncLocalBackup() reads apt_local_db outside a try, so the
   reconnect flush never runs, and refreshFromCloud() returns early for the open sheet. main loses this change silently.
2. Storage that stops accepting writes while an older copy is already in the queue: that copy cannot be removed, so it is
   sent after the newer one. Server ends at the older value, badge stays "pending". Same end result on main.
3. Restore while a change to a record that is not in the file waits: that record returns to the server after the Restore and
   shows at the next load. main also replays its queue after a Restore.
4. Safari's "The network connection was lost" is not in classifyReadError()'s list, so it shows as red "NOT saved" and waits
   for the next save or focus instead of retrying by itself. Same as main; nothing is lost.
5. Signing out and back in within seconds while a save is open can show the old count for a moment; it corrected itself.

Known limits, judged for one household: acceptable, and no worse than bills on main. A request cancelled at 60 s that still
lands later wins silently (reproduced: server 8, screen 9); on main ANY late older save does this, bills included. Waiting up
to 60 s behind an unanswered save is shown as pending. Two tabs: last one wins. Full or blocked storage and closing the app:
the app says to keep it open; main says "Saved offline" and loses it.

How it was tested (own probes, times compressed):
- Random order of counts, moves, edits, deletes, Undo, offline/online, focus, sign-out and account switch against a server
  that accepts, delays, refuses, drops, drops after applying, hangs or answers late: 40 runs of 12 rounds. No lost change, no
  false "saved", never two open requests for one record, never a write under another account. dbe41da fails the same probe.
  Repeated with storage blocked or full: only should-fix 1 appeared.
- The real supabase-js 2.108.2 file in the browser with every request answered locally: lost, applied but lost, 502, refused,
  hung then cancelled, account switch with one save open and one waiting, two real tabs.
- Reload with one save open and a newer one waiting: the newest reaches the server.
- Nine deliberate breaks of the engine and the reopen rule: each caught by the specs.

Tests: full suite alone 389/391; the two failures were a crashed browser, no app assertion. Second full run in two parallel
halves 388/391: two start-up timeouts and one refused connection to the Python server. The two crashed tests passed in the
second run; the two that timed out passed 25 repeats each and the third 12 of 12.
Flaky on main confirmed: "new optional fields reorder…" failed 8 of 37 and "width controls…" 1 of 12 on 5641819, at the same
page-width check (4 of 12 and 3 of 12 here).
Not verified: real Supabase, real phones and mobile networks, two real devices, screen readers. The SQL is unchanged since
dbe41da and was not run again.
Verdict: **APPROVED** → status: approved. Gate: red zone (persistence, reads, schema), held for the owner's merge, never done.
