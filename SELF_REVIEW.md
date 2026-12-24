# Self Review — Code Health Gate

> Runs at the **Self Review** event in `WORKFLOW.md` — **after Execution, before QA**.
> Two different questions, in order:
> - **Self Review (this file):** *"Is this **good code**?"* — simple, maintainable, no debt.
> - **QA (`QA.md`):** *"Does it **work**?"* — correct, no regressions, data-safe.
>
> Review your own diff **as if reviewing someone's PR.** This is **AI-verifiable** — every item below
> is assessable by reading the diff / grepping the codebase. No device or human judgment required.
> If Self Review finds a problem, **fix it now and re-review — before QA** (so QA verifies the clean
> version, not a draft you're about to rewrite).

## The reviewer's mindset
Read the diff and ask: *"If I were reviewing this PR, what would I flag?"*
- Did I **overengineer**? Is this the **smallest** implementation that satisfies the task?
- Did I touch **unrelated** code? (Every changed line should trace to the task.)
- Did I follow the **existing patterns** (one file, global functions, imperative `render*()`)?
- Did I introduce **technical debt** or a shortcut I'd regret in a month?

## Code Health checklist (AI-verifiable — read the diff)
- [ ] **No duplicated logic** — reuse an existing function/util instead of re-implementing (grep first).
- [ ] **No magic numbers** — use a named const/token, or add an explaining comment.
- [ ] **No unnecessary complexity** — no abstraction, config, or "flexibility" the task didn't ask for.
- [ ] **No dead code** — no unused vars/functions/branches introduced; orphans removed.
- [ ] **No TODO / commented-out code** left behind (unless it's a tracked ROADMAP item).
- [ ] **Reuse checked** — is there an existing helper that already does this? (grep before adding one.)
- [ ] **Consistent naming** — matches the surrounding code's conventions.
- [ ] **No unnecessary state** — no `AppState` field/flag a local or derived value would cover.
- [ ] **No unnecessary DOM queries** — cache `getElementById` results; don't re-query inside loops.
- [ ] **Could this be a helper?** — repeated inline blocks extracted to a small named function.

## The ship question — one question, every commit
> ### "Would I ship this?"
> *If I were downloading this update from the App Store, would I be happy to receive it?*

Answer **honestly**, from what you can actually assess (complete · correct-by-trace · simple · debt-free):
- **Yes** → proceed to QA.
- **"Almost…"** → **the task is not done.** Fix whatever made you hesitate, then re-review. "Almost" is a no.
- If the *only* hesitation is a **human-verified** aspect (feel, polish, animation, real-device render),
  do **not** claim it's verified — mark it **`ship-pending-human-review`** and log it to `STATUS.md`
  (see the honesty rule in `QA.md`). The agent ships code it can vouch for and flags what it can't.

---

**Exit:** code health clean **and** "Would I ship this?" = yes → continue to **QA** (`QA.md`).

## TASK-021 foundation self-check — 2026-12-15
Checked source-date selection, no fallback to billing period or createdAt, integer-cent addition,
canonical ID-only identity, cancellation/supersession preserving independent sources, uncertain extras
outside cash totals, personal expense vs reimbursement and Deposit Applied exclusion from new cash.
Projection is unused; no claim of feature completeness, persistence security or rendered UI QA.
Must finish: input/fact validation, imported-date certainty, explicit reconciliation/source links,
server ownership and concurrent reimbursement/correction controls, lifecycle guards, UI and copy.

## TASK-021 connected implementation self-check — 2026-12-15
Reviewed scoped diff against contract and applicable QA: no source bill/payment/expense/mortgage writes,
no generic auth/Restore/outbox change, owner filter and user_id on every new query/insert, failed reads
visible, acknowledged writes only. Reuses currentHandovers/handoverTotals, existing tokens/forms and
single-file architecture. Canonical identity by exact ID; explicit links only; Deposit Applied zero
cash, personal reimbursement cash once, correction history retained. Integer cents and worked examples
recorded. Stable modal/session identity guards before/after asynchronous boundaries; lost-response
retry retains submitted ID. New handlers/DOM IDs have matching definitions/markup; no debug leftovers,
new dependencies or secret material introduced. New schema outside canonical migration pending approval.
Full/focused tests and independent PostgreSQL checks recorded in TEST_REPORT. Rendered views inspected.
Would ship through the held process after independent review and explicit migration/release approval;
would not deploy now. Physical devices and live API persistence remain unverified, recorded in STATUS.

## TASK-021 rework self-check — 2026-12-15
Addressed independent Standards P1/P3 and Spec S1/S2/S3. Ordered exact-count event pagination discards
partial reads; account/sequence checks guard every page and source-count await. Cash-only count guards
prevent capped legacy arrays from yielding a report; legacy core read behavior unchanged. Full source
snapshots detect date/nonamount edits. Suspected canonical/reported overlaps require explicit links
or exact candidate-specific separate confirmation; neither automatic matching nor source deletion.
Scoped history/error button sizing44px; enlarged annotation form inspected. D-057 registers rationale.
Fresh recheck required; prior REWORK findings retained verbatim in REVIEW.md, not self-approved.

## TASK-021 effective-date rework self-check
Date selection is shared by projection and acknowledgement gathering. Duplicate matching uses
canonical effective dates, and separate confirmation keys include type plus full raw fingerprint and
effective date. Historical overrides remain intact; no automatic source matching/deletion. Existing
completeness/account/SQL safeguards unchanged.25 focused regressions pass; independent recheck pending.

## TASK-036 self-check — 2026-12-25
Diff read against the contract. Handlers, element ids and new functions all resolve and are used; no debug output,
secrets or new dependencies. No billing or payment code changed. Every new read filters user_id and checks .error;
every write uses persistUpsert()/persistDelete(). User text is escaped and reaches handlers through data attributes.
Reviewer should look hardest at: persistOrdered()/flushOutbox() (also changes how existing maintenance writes travel),
the Restore skip rules, and the SQL, which has only been parsed. Would ship after independent review, a backup and the
approved SQL run; ship-pending-human-review for real-phone feel.

## TASK-036 rework self-check — 2026-12-25
Each fix checked on its symmetric paths: create/edit/delete, done/reopen/undo, online/offline/refused/no reply, first
save/reload, old/new backup, bulk/single. Bill, payment and expense writes keep their request code, order and queue
rules; only the function around them was split. Reviewer should look hardest at sendOrdered(), settleOrdered() (late
replies) and writeOutbox() when storage is full. Known limits are in D-058. Ship-pending-human-review for real phones.

## TASK-036 second rework self-check — 2026-12-24
Wrote the state table first and rebuilt the engine to it: fewer states, no sequence numbers, no accepted map, no re-sent
copies. The combination test found one more fault, fixed here: the green badge could stay up while a new save was on its
way. Cost of the simpler rule: a newer change to a record waits for the older answer, at most 60 s, shown as pending.
Reviewer should look hardest at sendRecord(), requestOp() and the limits in D-058. Real phones still pending.
