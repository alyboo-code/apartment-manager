# ROADMAP

> Human-approved work only. Triage never writes here — `planning/PROPOSALS.md` does, and you
> promote from there.

## Current Objective

**Land the billing-correctness fixes (BQ-002…BQ-006) so what the landlord sees, saves and hands out matches what is owed**

Read by `tools/Generate-Digest.ps1` (which expects exactly this heading followed by a bold line)
and by triage, which scores every capture's `goal alignment` against it. Change it when the focus
changes — an objective left stale silently mis-ranks the whole backlog.

## Approved backlog

Updated 2026-12-21. The previous objective ("close the paths where a transient failure becomes
permanent data loss") was met by BQ-001 (TASK-001, merged) and the Phase 1 write-safety work
(TASK-014…TASK-017, merged).

- **BQ-001 — `loadDB()` must not render a failed read as an empty database.** Done (TASK-001).
- **BQ-002 — "Go to Billing" lands on the wrong month.** Done (TASK-002).
- **BQ-003 — Quick Entry total disagrees with the saved bill.** Done (TASK-003, released 2026-12-21).
- **BQ-004 — Bill Sheet omits moved-out tenants who still owe.** Done (TASK-004, released 2026-12-21).
- **BQ-005 — Background refresh discards typed meter readings.** Done (TASK-005, released 2026-12-21).
- **BQ-006 — Period selectors default to the current month.** Done (TASK-006, released 2026-12-21).
- **Deferred by the owner:** structured cash/electronic split fields on the Cash Ledger opening balance.

## Ideas

*Empty.*

## Research

*Empty.*

## Known issues

- ~~**`loadDB()` swallows read errors.**~~ **RESOLVED** by TASK-001 (merged, commit 3aa21db).
- **Production serves no CSP or frame protection.** GitHub Pages (the host) ignores the
  Netlify-format `_headers`, so its CSP, `X-Frame-Options` and related headers are not applied; only
  GitHub's HSTS is served (checked 2026-12-21). Not scheduled. A fix (a host that applies headers,
  or an in-page CSP) is a separate red-zone security decision for the owner.
- ~~**Saving one room re-renders the whole Billing grid.**~~ **RESOLVED by TASK-025** (released 2026-12-22,
  main ece2f58): `renderBilling()` keeps other rooms' unsaved input on a same-month re-render unless the
  stored bill changed underneath it. Found during TASK-005 review.
- **Quick Entry moves the cursor 100 ms after opening.** openQuickEntry() focuses the first empty reading box
  on a timer; if typing has already started (slow device, or tests under load) the digits can land in another
  room's box. Causes the quick-entry-total.spec.js flake (~2-3 in 40). Found 2026-12-22. Not scheduled.
- **At 200% text on a phone, pages are wider than the screen.** Measured 2026-12-22 at 360 px: Dashboard 511 px,
  Billing 476 px wide, so content needs sideways scrolling and toasts are clipped (the error banner pins itself to
  the visible width). WCAG reflow. Not scheduled.
- **A few UI tests can fail under parallel load.** Seen during the 2026-12-21 reviews with three
  workers: two bill-sheet layout tests (a different one each run) and once `phase1.spec.js` "billing
  preview and quick entry use the same snapshot arithmetic". Each passes alone and on reruns (the
  phase1 test 30/30 with six workers; the integrated suite 210/210 on three further runs). Not scheduled.
- **`rooms` has two overlapping status fields** — `active` (bool) and `status` (text). `status` is
  the newer one. Not yet reconciled; unclear which the UI reads in every path. Not scheduled.
- ~~**No test infrastructure exists.**~~ **RESOLVED 2026-07-19.** Playwright suite added: 32 tests
  across smoke, read failures, write path, billing math, and account scoping. `npm test` now
  satisfies AGENTS.md's Definition of Done. See `tests/README.md` and D-005.
- ~~**`refreshFromCloud()` wipes on-screen data on a failed background refresh.**~~ **RESOLVED** by
  TASK-001. (A *successful* refresh discarding typed Billing readings is BQ-005 / TASK-005.)
- ~~**Dead check in `loadDB()`**~~ **RESOLVED** — the `typeof mortgages` check no longer exists.

### Automation limitations — recorded only, not scheduled (TASK-007 integration)

- Automated builder guards prohibit test, documentation and automation edits even when task prose
  permits them. Use authorized interactive work with review for those surfaces; guards stay intact.
- Supplied session project context can still embed the pre-TASK-007 fixed-role AGENTS block even
  though the repository instructions are reconciled. Observed with the v1.2 instruction refresh;
  recorded only, without editing generated/global instructions or starting another task.
- Provider CLIs inherit account selection. The household account exclusion remains an instruction
  boundary; no new technical account guard was added. Do not switch to Claude account 2.
- Live provider/scheduler/Telegram/deployment integrations were not exercised during reconciliation.
- Windows python3 may resolve to a Store alias; local tests used available python on loopback.
  Windows PowerShell 5.1 script execution was policy-blocked in review; policy was not changed.
- Run-Merge.ps1 redirects test output but waits before draining it, which can stall the child.
  TASK-007 integration used a temporary output-capture wrapper around the real npm command, preserving
  its exit code and all merge gates. No repository automation change is scheduled by this note.

## Do not work on

*Empty. Add things here when you decide NOT to do them — it stops agents re-proposing them
every triage run.*
