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
