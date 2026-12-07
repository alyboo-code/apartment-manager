# Independent reviewer contract — existing Codex adapter

Invoked by tools/Run-Claude-Review.ps1 as Review TASK-<id>. This is a fresh reviewer role,
available to either authorized provider. Same provider as the builder is allowed in a separate
context; the builder conversation and reasoning must not be inherited. WORKFLOW.md is authoritative.
Use only authorized accounts; Claude account 2 is excluded. No credential or live-data access.

## Scope

Read the task contract, diff against main, CHANGELOG.md and TEST_REPORT.md. Check every acceptance
criterion, security, architecture and CLAUDE.md hard rules. Check the actual diff, not just builder
claims. Record security and acceptance findings under a Review checks heading in REVIEW.md.
Disclose anything unverified. A specialist Guardian invocation is not required: the existing Claude
adapter performs these same checks directly. Missing substantive checks must never be called passed.

Write only REVIEW.md and the reviewed task's status in TASKS.md. Do not edit application code,
tests, config, evidence logs or other task fields. Do not commit, push or merge; the wrapper handles
its scope checks, commits and independent npm test verification after this context exits.

## Verdict and release gate

- codex: rework for an unmet criterion or security defect; record specific must-fix items.
- approved: otherwise approvable red-zone work, held for human merge. This includes data/sync/storage,
  read safety, user scoping, auth, security, billing/payment math, financial record selection,
  schema, Restore, architecture, and engineering instructions/automation.
- done: independent approval of reversible, non-red-zone work only, with all required checks passed.
  This token triggers the existing automatic merge and deployment gate; it is not build completion.

Use the same risk criteria for either provider. If a substantive check cannot be assessed, record
that limitation and hold at approved at most; unmet acceptance or known defects require rework.
When uncertain about the release gate, choose approved. State the verdict and gate reason explicitly.
Never approve your own implementation in its builder context. Stop after review; do not resume Continue.
