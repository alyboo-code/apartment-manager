# PLAN

## TASK-012 — Local Phase 1 property management (High / Solo)

Explicit human authorization covers local implementation only. Revised architecture and deployed
compatibility map are in docs/PHASE1_COMPATIBILITY.md. Phase2 receipt allocation and atomic writes,
Phase3 unit/tenancy identities and transfer ledger are future independently reviewed releases.
No production schema/data access, migration application, deploy, push or commit in this task.

Design brief (UI tier2): reuse existing cards, modal, frow/fgrp, buttons, badges and CSS variables.
Tenants separates current occupancy from retained history. Primary action is Manage arrangement;
existing Edit remains for legacy profile. Explicit status labels never imply financial transactions.
Manage modal labels occupancy, history, stay, away, effective month, rates, rental due day, independent
reading/payment days and deposit reminder. Save is dominant; Cancel preserves draft-free state.
Empty legacy metadata shows legacy fallback; malformed/unsupported metadata shows safe fallback;
failed save stays open with not-saved feedback, pending writes remain unsaved, double submit disabled.
Mobile single-column reflow uses existing controls, 44px targets, keyboard labels/focus and no motion.
No new colors; new controls min16px. Render320/360/390/768/1366/1600, print and200% text; review
current/history, reservation, absent/zero rates, rejected/pending write states. Real devices/printer pending.

Acceptance/verification contract: TASK-012 in TASKS.md. New metadata never auto-populates existing
accounts. Existing saved bills remain unchanged on setup. Apply prospective terms only to new bills;
recalculation uses the original bill snapshot. Electricity unallocated balance gets Needs review,
not an overdue component claim. Baseline guard prevents unreconciled carry for explicit arrangements.

> The current milestone: why this sprint of Codex tasks exists.

**Milestone:** Fix the billing-correctness defects the code audit surfaced (BQ-002…BQ-006)
**Status:** in-progress — 2026-12-21: BQ-001/BQ-002 done; TASK-003…TASK-006 built, independently
reviewed and approved, held for the owner's merge (STATUS.md → Awaiting owner merge).
**Source:** `planning/BUILD_QUEUE.md` → BQ-002, BQ-003, BQ-004, BQ-005, BQ-006

## Goal

BQ-001 shipped (TASK-001 — a failed read can no longer masquerade as an empty database). The same
Current Objective — *close the paths where a transient failure or a wrong default becomes permanent
data loss or a mis-collected bill* — now covers five defects a direct code audit surfaced, all
approved 2026-07-24. Each is a place where what the landlord sees, saves, or hands to the caretaker
diverges from what is true:

- **BQ-002** — the dashboard names the month missing a bill, then drops the landlord on a Billing
  screen showing a *different* month, with the wrong nav tab highlighted. A bill gets entered
  against the wrong `period`, corrupting the carried-balance chain.
- **BQ-003** — Quick Entry's live "Total Due" omits `carryIn` and `extras` and mishandles the away
  flag, so the preview disagrees with the bill it actually writes.
- **BQ-004** — the printed Bill Sheet drops moved-out tenants who still owe for the month, so real
  balances are never put in front of the person collecting.
- **BQ-005** — a *successful* background refresh rebuilds the Billing grid and silently wipes
  meter readings typed but not yet saved.
- **BQ-006** — every period selector defaults to the current month, but the billing work is always
  last month, taxing every session and compounding BQ-002.

## Scope

Five tasks, TASK-002…TASK-006, each atomic and independently testable. Ordered by priority
(BQ-002/003/004/005 are P1; BQ-006 is P2) so `/go` builds them in that order. Dependencies:
TASK-005 sequences after TASK-001 (done); TASK-006 sequences after TASK-002.

**Explicitly out of scope** — do not fold these in:
- any change to `computeBill()`'s arithmetic itself (align previews *to* it, never the reverse)
- offline-first read caching or retry/backoff policy
- Quick Entry gaining new away / carry-in controls (it must only stop *misreporting* them)
- reconciling the `rooms.active` vs `rooms.status` overlap (ROADMAP → Known issues)

## Risk

**High across the group.** BQ-003 is bill arithmetic (Hard Rule 7); BQ-004 decides which bills reach
a printed collection artifact (Hard Rule 7 by consequence); BQ-005 touches the read path
(`refreshFromCloud`, Hard Rules 3-4); BQ-002 and BQ-006 steer which `period` a bill is written
against. Per Hard Rule 10 the group is **never chained** — every task runs solo and is reviewed
solo. Per D-032 each lands **`approved`** (held for human merge), **not** `done`; none auto-deploys.
Stated in advance so each review verdict checks a prior commitment rather than a fresh judgment call.

## Definition of done for the milestone

For each task: every acceptance criterion passes, `npm test` is green (32+), and — for the
arithmetic tasks (TASK-003, TASK-004) — `TEST_REPORT.md` carries worked numeric examples, not just
"tests pass". Verified by simulating the real behavior through the Playwright suite, not by reasoning
about the diff.

## TASK-021 — Unified monthly Cash Ledger (High/Solo, local only)
Preimplementation design: derive cash from canonical sources once; add no duplicate financial table.
A proposed owner-scoped insert-only cash_ledger_events holds only missing facts and annotations.
Opening is start-of-date combined apartment custody; internal handovers change no combined balance.
Personal expense creates reimbursement owed, not an apartment cash outflow; reimbursement is cash only.
Reported historical extras remain separate until explicit source/date reconciliation. Never certify a
closing balance from uncertain data. Contract and tier2 design/verification brief are in TASKS.md.
Release is held for independent review, SQL security/concurrency evidence and human authorization.
