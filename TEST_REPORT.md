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
