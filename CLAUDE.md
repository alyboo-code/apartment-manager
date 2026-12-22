# AI Dev OS

Version: 2.0

Roles are assigned per task: planner, builder, tester, and independent reviewer.
Any authorized Claude or Codex provider may fill any role; independent review uses a fresh context.

Compatible AGENTS.md:
v2.0

# apartment-manager - Agent Router v2

<!-- ══════════════════════════════════════════════════════════════════════════
     FILL ME IN. Everything below this marker is APP-SPECIFIC. The rest of this
     file is the generic OS and should be left alone.

     Write this in one paragraph: the stack, whether there is a build step, how
     it persists data, and where it deploys. Agents read this first and route
     off it -- vagueness here produces vague work everywhere downstream.
     ══════════════════════════════════════════════════════════════════════════ -->

A point-of-sale for rooms for rent: the landlord enters each month's meter readings and charges,
the app produces per-room bill sheets, and tracks payments, expenses, maintenance, and mortgage
progress. It is **one file** — `index.html` holds the markup, CSS, and all ~169 functions of
vanilla JS. **There is no build step, no framework, and no module system**; the file runs as-is in
a browser. Persistence is Supabase (Postgres + Auth) over seven tables — `rooms`, `bills`,
`payments`, `expenses`, `maintenance`, `mortgages`, `settings` — every row scoped by `user_id`,
with the Supabase JS client loaded from CDN under an SRI hash. Writes are per-row upserts; a write
that fails goes to a localStorage outbox (`apt_outbox`) and replays on reconnect. A service worker
makes it installable on a phone. Deploys by pushing `main` to GitHub, from which GitHub Pages serves
the repository root. `_headers` holds the intended CSP and security headers in Netlify format, but
GitHub Pages does not apply it (see Deploy).

Core files:
- `index.html` - the entire application. Markup, CSS, and all JS. Everything below lives inside it.
- `index.html` → `loadDB()` - reads all seven tables into the in-memory `db` object on login.
- `index.html` → `persistUpsert()` / `persistDelete()` - the ONLY sanctioned write path. Per-row,
  never whole-db. Handles the offline outbox and surfaces server rejections loudly.
- `index.html` → `flushOutbox()` / `loadOutbox()` / `enqueue()` - the `apt_outbox` offline queue.
- `index.html` → `replaceCloudWithDb()` - Restore. Deletes every cloud row absent from the
  in-memory db. The single most destructive function in the app.
- `index.html` → `doLogin()` / `doLogout()` - the whole auth surface.
- `supabase-schema.sql` - table definitions and row-level security policies.
- `_headers` - intended CSP and security headers (Netlify format). Not applied by GitHub Pages, the current host.
- `sw.js`, `manifest.webmanifest` - service worker and PWA install manifest.

This file is the router. Read it first, then load only the docs needed for the current work.
Code is the source of truth for how things behave. Docs are the source of truth for why and where.
If docs disagree with code about behavior, fix the docs.

## Startup Procedure

1. Read `CLAUDE.md` only once at session start.
   Do not repeatedly reload `CLAUDE.md` unless it changes.
   Treat it as persistent operating instructions for the session.
2. Read `STATUS.md` for current state, blockers, and last shipped work.
3. Read `TASKS.md` to understand active formal task contracts.
4. If acting as planner, read `PLAN.md` and the relevant approved inputs from `planning/BUILD_QUEUE.md`.
5. If acting as independent reviewer, read the branch diff, `CHANGELOG.md`, `TEST_REPORT.md`, and `REVIEW.md`.
6. Pull only the task-specific docs listed in "What to read".

Do not load every doc by default. Keep context focused.

## Default Entry Point

Default command: **Next**.

Use `Next` when context is unclear, after an interruption, or at the start of a work session — it
is the safest thing to run when you don't know what to do. If the human's message is just "Next",
run the Next Command (see `## Next Command` below) before anything else.

`Next` is read-only — it never modifies files. For an explicit new request, select the risk path
in WORKFLOW.md rather than treating another queued task as a provider-based stop condition.

## Session Recovery

If conversation context is lost or a new session begins:

1. Read `STATUS.md`.
2. Read `PLAN.md`.
3. Read `TASKS.md`.
4. Read `REVIEW.md`.
5. Determine:
   - current milestone
   - active task
   - current owner
   - blockers
6. Resume from the existing project state.
7. Never restart planning or duplicate work unless explicitly instructed.

## Roles and authorization

WORKFLOW.md defines the lightweight and formal paths. An explicit bounded human request can
start eligible lightweight development directly; TASKS.md is not a prerequisite. Complex or
high-risk work requires a plan, task contract, independent review, and the existing release gate.
Either authorized provider may prepare the plan and contract without waiting for another provider.

- Planner: scope, acceptance criteria, architecture decisions, PLAN.md, TASKS.md and relevant docs.
- Builder/tester: scoped implementation, self-check, QA, CHANGELOG.md and TEST_REPORT.md evidence.
- Independent reviewer: requirements, diff, security and acceptance checks; REVIEW.md and verdict.
  The reviewer uses a fresh context, even if it uses the same provider as the builder. Builder
  self-review is useful but does not satisfy this gate. Reviewers do not fix code during review.

One writer per file at a time. Ownership follows the assigned role, not provider identity.
The builder cannot approve its own implementation. Automate permitted handoffs using existing
runners or a fresh authorized review context; ask the human only for unresolved decisions,
missing authorization, or the held production merge. Do not switch household accounts.

The legacy token `status: codex` means ready for a builder of either authorized provider.
Automated builders still execute TASKS.md contracts only; PROPOSALS.md and BUILD_QUEUE.md are
planning inputs, never direct implementation authorization. Runner-specific tool and file guards
remain binding even when an interactive task permits a wider surface.

## Escalation Policy

If blocked, follow this order:

1. Attempt to resolve using project documentation.
2. Read the relevant architecture and decision documents.
3. If still blocked, record the blocker in `TASKS.md`.
4. Do not invent requirements.
5. Do not silently change architecture.
6. Ask the human only when the blocker cannot be resolved from project documentation.

When in doubt: prefer stopping over guessing.

## Documentation Map

| File | What's in it | Source of truth for |
|---|---|---|
| `STATUS.md` | Current state, last shipped, blockers | Where we are right now |
| `TASKS.md` | Formal contracts: atomic tasks with status and acceptance criteria | The automated build queue |
| `PLAN.md` | Current milestone: goal, approach, scope, BUILD_QUEUE source items | Why the active formal work exists |
| `REVIEW.md` | Independent review verdicts: approved or rework, with must-fix list | What the builder must fix before approval |
| `CHANGELOG.md` | Builder append-only log of task changes | Evidence of what the builder built |
| `TEST_REPORT.md` | Builder append-only test results per task | Test evidence for completed tasks |
| `planning/PROPOSALS.md` | Triage output pending human approval | Ideas awaiting product judgment |
| `planning/ROADMAP.md` | Approved backlog, Ideas, Research, Known Issues, Do Not Work On | Approved long-term work |
| `planning/BUILD_QUEUE.md` | Approved input for the planner | What the planner may convert into `TASKS.md` |
| `planning/TASK.md` | Legacy tactical task record | Historical workflow reference |
| `planning/DONE.md` | Completed-work log, append-only | What shipped and when |
| `captures/` | `inbox/` mobile captures; `processed/` triaged archive | Inbound idea pipeline |
| `WORKFLOW.md` | Task-driven lifecycle and event protocol | When docs are read or updated |
| `SELF_REVIEW.md` | Code-health gate before QA | Maintainability and ship-readiness |
| `QA.md` | Pre-commit quality gate | Correctness before production commit |
| `PROMPTS.md` | Engineering prompts P1-P10 and Product prompts PP1-PP7 | How to frame recurring work |
| `GUIDE.md` | Tiny phone capture card | Muscle-memory capture reference |
| `OPERATOR.md` | Human playbook and daily/weekly rhythm | How the human runs the system |
| `AI-DEV-OS.md` | Generic OS vs app-specific manifest and new-app bootstrap | Reusing this OS for a new app |
| `SYSTEM-OVERVIEW.md` | Plain-language system explainer | Onboarding and full-pipeline understanding |
| `METRICS.md` | Weekly engineering metrics | Evidence over intuition |
| `docs/PROJECT.md` | What, why, who, non-goals, north-star goals | Product intent and scope |
| `docs/ARCHITECTURE.md` | Subsystems by named entry point, data flow, sync | System design and where things live |
| `docs/DATA_MODEL.md` | The `db` object, the seven Supabase tables, localStorage keys, outbox op shape | Data shapes and storage keys |
| `docs/FEATURES.md` | Feature catalog by tab and status | Feature existence and status |
| `docs/DECISIONS.md` | ADR-lite rationale | Why key choices were made |
| `docs/AI_OS_NOTES.md` | Append-only friction log — one line per workflow awkwardness noticed | Candidate improvements to the OS itself, pending promotion |
| `docs/MAC_RUNTIME.md` | What the automation actually runs on this Mac — stack, launchd jobs, n8n bridge, gotchas | This machine's deployed runtime (macOS, not the Windows origin) |
| `library/requirements/features/` | Immutable PRDs, one folder per feature | What to build for approved feature scope |
| `AGENTS.md` | Builder and reviewer execution instructions | How builders operate |

## Lifecycle

Follow WORKFLOW.md for risk selection and the interactive/automation distinction. Formal work
uses TASKS.md, SELF_REVIEW.md, QA.md, independent review, then the existing risk-gated merge.
Explicit lightweight work uses a branch, bounded acceptance criteria and build/test evidence.
Update affected reference docs with the change; preserve append-only evidence and prior decisions.
Scheduled triage and planning stay planning-only. Existing capture approval and queue policy stay
unchanged; an interactive request does not authorize autonomous backlog expansion.

## What to Read

Pull only the docs the active task needs.

| Task type | Read |
|---|---|
| New feature or change | Relevant `docs/FEATURES.md` section and `docs/ARCHITECTURE.md` |
| Bug fix | `planning/ROADMAP.md` Known Issues and relevant `docs/ARCHITECTURE.md` section |
| Data, schema, or storage | `docs/DATA_MODEL.md` |
| Refactor or rationale question | `docs/DECISIONS.md` and `docs/ARCHITECTURE.md` |
| PRD or IRD-driven work | Applicable file in `library/requirements/...` before implementation |
| OS-level change | `AI-DEV-OS.md` and `SYSTEM-OVERVIEW.md`; update both in the same commit |
| Triage captures | `captures/README.md`, `docs/PROJECT.md`, and `planning/ROADMAP.md` |
| Formal implementation | `TASKS.md`, `AGENTS.md`, acceptance checklist, listed files, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md` |

## Formal workflow

The planner records objective, owner role, status, files, acceptance criteria, constraints and
verification steps before implementation. New ready tasks retain `status: codex` for compatibility.
Use approved planning inputs or an explicit human request; do not schedule unrelated ideas.
Read AGENTS.md for builder execution and WORKFLOW.md for risk selection.

The independent reviewer reads the branch diff, requirements, CHANGELOG.md and TEST_REPORT.md,
checks security and every acceptance criterion, and records REVIEW.md. Rework returns to
`status: codex`; blocked work has a specific blocker. Both providers apply the same verdict rules.
Missing verification is disclosed and held, never presented as passed.



#### Risk-gated merge — choose the approved status by what the task TOUCHES (D-032)

An approved review has **two** landing states. Pick by blast radius, not by confidence:

| Status | Meaning | Effect |
|---|---|---|
| `done` | Approved **and reversible** — UI, CSS, copy, additive non-data features. | **Auto-merges** to `main` and deploys (D-027). No human step. |
| `approved` | Approved **but red-zone** — anything under Hard Rules 3-7: `loadDB()` and the read path, `persistUpsert()` / `persistDelete()`, the `apt_outbox` queue and `classifyWriteError()`, `replaceCloudWithDb()` / `bulkReplaceCloud()`, `user_id` scoping on any query, bill/payment arithmetic, `doLogin()` / auth, `supabase-schema.sql`, `_headers`, or the AI Dev OS / automation itself. | **Held.** `main` is NOT merged; the human eyeballs the branch and merges. |

Why: a broken UI change is reverted in a minute; **lost user data cannot be reverted at all** (north-star
goal #2). Red-zone work therefore never auto-ships. When torn between `done` and `approved`, choose
`approved`. State which gate you picked, and why, at the end of the `REVIEW.md` entry.

### Definition of Done

For formal work, a task is considered complete only if:

- Every acceptance criterion passes.
- No hard rules were violated.
- Tests pass.
- Documentation has been updated when required.
- `REVIEW.md` contains an approval.
- `TASKS.md` status is `done`.

If any item is missing, the task is not complete.

## Builder workflow

Follow AGENTS.md for either authorized provider. Automated Continue builds the first eligible
TASKS.md contract. An explicit interactive request first selects a path under WORKFLOW.md.
Formal builders finish at `status: review`; the independent reviewer owns approval.

## Decision Priority

When multiple instructions conflict, follow this priority:

1. Human instructions
2. Hard Rules
3. Approved Architecture
4. `TASKS.md` acceptance criteria
5. Existing code style
6. General best practices

Do not violate a higher-priority rule to satisfy a lower-priority one.

## Hard Rules

0. **Keep OS docs in sync.** Update `AI-DEV-OS.md` and `SYSTEM-OVERVIEW.md` in the same commit whenever
   OS-level infrastructure changes: agents, workflow events, pipeline changes, or new hard rules.
1. **Build only authorized scope.** Explicit human requests authorize their bounded scope. Existing
   capture/queue approval policy remains unchanged. Triage and scheduled planning remain planning-only.
2. **Choose the path by risk.** Explicit human requests may use the lightweight path in WORKFLOW.md.
   Formal and automated builds require TASKS.md; either authorized provider may create the contract.
<!-- ══════════════════════════════════════════════════════════════════════════
     RULES 3-7 ARE YOURS. FILL THEM IN.

     A hard rule is not a style preference. It is a rule that, when broken, has
     ALREADY caused a bug in THIS app. Write them only from real scars -- one
     rule per bug you have actually been bitten by, naming the function, the DOM
     id, or the storage key involved, and the failure it causes.

     Invented rules are worse than no rules: they teach agents to treat the list
     as advisory. Ship with fewer, true rules. Delete the unused slots.

     Rules 0-2 and 8-10 above and below are the OS's -- leave them alone. The
     numbering is load-bearing: Sprint Execution Mode cites "Hard Rule 10".
     ══════════════════════════════════════════════════════════════════════════ -->

3. **Never write the whole `db` to the cloud.** Writes go through `persistUpsert()` /
   `persistDelete()`, one row at a time. Dumping the full in-memory db lets a stale device clobber
   newer data and resurrect rows another device just deleted — silently, with no error. The only
   sanctioned exceptions are `bulkReplaceCloud()` and `replaceCloudWithDb()`, both reached solely
   from an explicit user-initiated Restore. Violating this loses billing history (north-star #1).

4. **A failed read must never look like an empty database.** Supabase resolves failed queries as
   `{ data: null, error }` — it does not throw. Any code doing `result.data || []` without first
   checking `result.error` will render an app with zero rooms and zero bills that looks like real,
   empty data. The landlord then re-enters everything, and because each new row gets a fresh
   `crypto.randomUUID()`, nothing collides — the result is a silently duplicated database. Check
   `.error` on every query and refuse to swap in a partial `db`.

5. **Every query filters on `user_id`; every written row carries it.** No exceptions, on either
   reads or writes, including any new table. Row-level security in `supabase-schema.sql` is the
   second layer, not the first — do not lean on it in place of the client-side filter. One landlord
   seeing another's tenants ends the product (north-star #2).

6. **Never report a write as saved unless the server accepted it.** `classifyWriteError()` exists
   to tell a transient offline failure apart from a permanent server rejection, because a missing
   column once hid for weeks behind a cheerful "Saved offline". Offline → queue quietly and retry.
   Rejected → queue AND show the red `⚠ NOT saved` badge. Never collapse the two.

7. **Bill and payment arithmetic changes are red-zone.** Rates, meter-reading deltas, charge
   totals, balance-due, and overdue calculation decide what a real person is asked to pay. A
   rendering bug is embarrassing; a wrong total is a real dispute with a tenant. Any change here
   needs worked examples in `TEST_REPORT.md`, not just "tests pass".

   *Red zone for D-032 (merge gate) = rules 3-7: persistence, reads, `user_id` scoping, write
   status reporting, and billing math. Work touching any of them lands `approved` (held for human
   merge), never `done` (auto-merge).*

8. **Reference stable anchors in docs:** function/object names, DOM ids, storage keys, and DB paths.
   Never line numbers — they rot on the next edit and silently mislead. See DECISIONS D-008.
9. **Match existing style.** Do not introduce a framework, build step, or module system unless a
   recorded decision changes the architecture. See DECISIONS D-001.
10. **High-risk sprints are never chained.** `Risk: High` forces solo execution regardless of what
    `Execution:` says in a `TASKS.md` group header — the builder re-verifies both fields fresh at every
    task boundary. See DECISIONS D-023.

## Data edits outside the app

The owner's data is often entered or corrected by AI agents directly in the database (SQL, scripts),
not through the app. Those edits skip the app's own arithmetic and checks, so after **any** such edit:

1. Run `tools/Check-DataHealth.ps1` (read-only; get the database password only through the secure
   input with file delivery, pass the file path, delete the file afterwards).
2. Report the verdict line (HEALTHY / WARNINGS ONLY / ERRORS FOUND) and every new ERROR or WARN.
3. Never "fix" a finding in production data without the owner's approval, a backup, and a rollback path.

Edits must follow the app's own rules: `totalDue` = rent + electricity + water + wifi + prevBalance +
carryIn + extras; `paidAmount` = sum of the bill's payments; `balance` = totalDue − paidAmount; status is
only paid / partial / unpaid; one bill per room per month; every row carries `user_id`. The check's
output names no tenants and no ids, so it is safe to paste in chat (never commit it: the repo is public).

## Tooling Gotchas

- PowerShell `Add-Content` can mangle Unicode. Use reliable edit/write tools for files with emoji or
  special characters.
- Autonomous Claude sessions run via `run-claude.ps1`; it reads `CLAUDE.md`, `STATUS.md`,
  `TASKS.md`, then runs triage on `captures/inbox/`.
- **The planning files have a STRICT machine-readable format, and it differs per file.** Seven
  scripts in `tools/` parse them with regexes. Get the shape wrong and nothing errors — the
  generators just silently report zero items, so the Telegram digest cheerfully says "no tasks"
  forever. Verified 2026-07-19 by breaking it and fixing it:

  | File | Heading (exact) | Status line (exact) |
  |---|---|---|
  | `TASKS.md` | `### TASK-001 — title` | bare `status: codex` at line start |
  | `planning/PROPOSALS.md` | `### PROP-001 — title` | **bolded** `- **status:** pending` |
  | `planning/BUILD_QUEUE.md` | `### BQ-001 — title` | n/a |
  | `docs/DECISIONS.md` | `## D-001 — title` | bare `Verify: <file> contains "..."` at line start |

  Always `###` (not `##`) for tasks/proposals/BQ. Always `TASK-NNN`, never `T-NNN`. The bolding
  is inconsistent between tasks and proposals — that is the tooling's contract, not a typo to fix.
  After editing any of these, run `tools/Generate-Codex-Notice.ps1` and `tools/Generate-Digest.ps1`
  and confirm your item actually appears.
- **`planning/ROADMAP.md` must keep its `## Current Objective` heading followed by a bold line.**
  `Generate-Digest.ps1` regexes for exactly that; without it the digest reports `Objective: unset`
  and triage has nothing to score `goal alignment` against.
- **Run `tools/Check-DocsConsistency.ps1` and `tools/Verify-Decisions.ps1` after doc edits.** They
  catch identifiers referenced in docs that no longer exist in `index.html`. They also flag
  backticked prose as if it were a code anchor, so keep incidental technical words out of
  backticks in `docs/DECISIONS.md`.
- **Supabase queries do not throw.** `select()` / `upsert()` / `delete()` resolve with
  `{ data, error }`. `try/catch` alone catches nothing — you must check `.error` explicitly. This
  is the root of Hard Rule 4.
- **`index.html` is ~220KB.** Do not read it whole. Grep for the function name or DOM id and read
  the surrounding range.
- **The CDN `<script>` tag carries an SRI `integrity` hash.** Bumping the Supabase client version
  without updating the hash silently breaks the entire app — the script fails to load and nothing
  renders. Update both together.
- **`_headers` CSP has an explicit `connect-src` allowlist.** Adding any new external origin
  requires editing it, or the request is blocked in production but works fine locally.

## Deploy

`main` is production. There is no staging branch and no CI — pushing `main` ships to real users.

```bash
git add <files>
git commit -m "..."
git push origin main
```

Remote is `https://github.com/alyboo-code/apartment-manager.git`. **GitHub Pages** serves `main`
(legacy build from the repository root) at https://alyboo-code.github.io/apartment-manager/ —
verified at the Phase 1 release (2026-12-09) and at every release since. A push is usually live in
one to two minutes. To verify a release:

- `gh run list -R alyboo-code/apartment-manager -L 3` — the "pages build and deployment" run for the
  pushed commit must be `completed success`. (`gh api repos/alyboo-code/apartment-manager/pages/builds/latest`
  also reports `built`, but its `commit` field can lag one push behind.)
- The live `index.html`, `sw.js` and `manifest.webmanifest` must be byte-identical (SHA-256) to the
  commit, then load the live page and check for script errors.

> ⚠ **`_headers` is not applied.** GitHub Pages ignores Netlify-format `_headers`, so production has
> no CSP, `X-Frame-Options` or other headers from it — only GitHub's own HSTS. Recorded as a known
> issue in `planning/ROADMAP.md`; fixing it (a host that applies headers, or an in-page CSP) is a
> separate, reviewed red-zone change.

Because `main` is production and there is no rollback automation, a red-zone change (Hard Rules
3-7) landing here is unrecoverable by pushing again — the data damage is already done. That is the
whole reason the D-032 gate holds those changes for human merge.

## Common Commands

- Next: Read-only. Determines the active milestone, current task, and current owner, then
  recommends the exact next command (`Continue`, `Plan`, `Review`, or `Status`). Never modifies files.
- Plan: The planner reads `PLAN.md`, approved planning inputs, and `TASKS.md`, then creates ready implementation
  tasks — and, for a task group, may classify `Risk` and set `Execution: Chained` with semantic
  `checkpoint:` labels (Sprint Execution Mode).
- Review: An independent reviewer in a fresh context reviews the task branch, `CHANGELOG.md`, `TEST_REPORT.md`, and acceptance criteria,
  then writes `REVIEW.md` — for a chained group, one entry per checkpoint, bucketed into
  approved/blocked/rework/skipped.
- Continue: The builder resumes from the first `TASKS.md` item with `status: codex` — chaining through a
  group only when its header says `Risk: Low` or `Medium` and `Execution: Chained`.
- Status: Read `TASKS.md` and report counts, active task, blockers, and current owner.

## Next Command

`Next` answers "who acts, and with what command?" — read-only, no file writes.

Reads: `STATUS.md`, `PLAN.md`, `TASKS.md`, `REVIEW.md`, `planning/BUILD_QUEUE.md`.

Priority order for the current task in `TASKS.md` (first match wins; ties broken by file order):

1. `blocked` → Planner → Review
2. `review` → Independent reviewer → Review
3. `approved` → Human → Review (held merge)
4. `codex` → Builder → Continue
5. `in-progress` → Builder → Continue
6. `todo` → Planner → Plan

If every task is `done`, or `TASKS.md` has no entries: check `planning/BUILD_QUEUE.md`.
- An approved item not yet reflected in `TASKS.md` → Planner → Plan.
- Nothing approved (queue empty, or everything left is `Deferred`) → Status.

This also covers a milestone whose tasks are all `done` but whose `PLAN.md` `Status` still says
`in-progress`: `Next` reports the milestone as complete but does not edit `PLAN.md` — that update
happens when the planner runs `Plan`.

Output is exactly:
```
NEXT
milestone : <goal> [<status>]
task      : <id — title> [<status>]
owner     : Planner | Builder | Independent reviewer | Human
why       : <one sentence>
run       : <Continue | Plan | Review | Status>
```

`Next` never edits `TASKS.md`, `PLAN.md`, `REVIEW.md`, or any other file — it only reports. See
DECISIONS D-021 for why it stays read-only.

## Sprint Execution Mode

Default formal behavior: the builder implements one `TASKS.md` task per `Continue`, then a fresh
independent context reviews it. Sprint Execution Mode is a planner-granted opt-in for a group of
already-Ready tasks sharing one `source:` — it changes *when* the builder hands off for review, never
what evidence each task produces. Every task still gets its own acceptance criteria, its own
`CHANGELOG.md`/`TEST_REPORT.md` entry, and its own verdict.

### Risk (no task-count cap, at any tier)

The planner classifies the whole task group by its single highest-risk member:

- **Low** — mechanical, repetitive, single-concern edits (the same proven pattern applied across
  multiple files/elements), test-fixture-only fixes, docs-only edits. May contain many tasks.
- **Medium** — real logic changes (new function, new state, non-trivial conditionals), but nothing
  touching a Hard Rule surface. Keep the group to one coherent, dependency-chained slice.
- **High** — any task touches a Hard Rule surface: `loadDB()` or the read path, `persistUpsert()` /
  `persistDelete()`, the `apt_outbox` queue, `classifyWriteError()`, `replaceCloudWithDb()` /
  `bulkReplaceCloud()`, `user_id` scoping on any query, bill or payment arithmetic, `doLogin()` /
  auth, `supabase-schema.sql`, or `_headers`. Also architecture, security, database/schema, or the
  AI Dev OS / workflow files themselves. **Never chained** — see Hard Rule 10.

A mixed-risk group is classified at its highest risk. Split a High-risk task into its own group
rather than carving out an exception for it inside a Low/Medium one.

### Marking a group for chained execution

One extended header on the existing `TASKS.md` section-divider comment. No new file, no new
per-task field beyond an optional `checkpoint:` label:

```
<!-- ═══════════════════════════════════════════════════════
     BQ-016 · Modal mobile-footer-stacking fix
     Risk: Low · Execution: Chained
     ═══════════════════════════════════════════════════════ -->
```

Each task may carry:

```
checkpoint: Modal CSS migration complete
```

A checkpoint is a **semantic** label the planner writes after a real engineering boundary — "Modal CSS
migration complete", "Playwright stabilization complete", "Authentication UI complete" — never a
count or a duration. The builder chains through same-`source:`, same-`checkpoint:` tasks; once the next
ready task's `checkpoint:` differs (or there is no next ready task sharing it), that checkpoint is
complete — the builder stops and hands off for Review there, even if later checkpoints in the same group
still have `status: codex` tasks waiting. If no task in the group carries a `checkpoint:`, the
whole group is one implicit checkpoint (stop only once it runs out of ready tasks — today's
end-of-run behavior).

Absent `Risk`/`Execution` entirely = today's behavior exactly: one task per `Continue`.

### When a task inside a chained group fails

The builder does not stop the whole group just because one task is blocked:

1. Mark that task `status: blocked`; record the blocker under it, same as always.
2. If verification was attempted, append the `TEST_REPORT.md` entry regardless of outcome.
3. For each remaining `status: codex` task in the current checkpoint:
   - Depends (directly or transitively) on the blocked task → leave it `status: codex` untouched;
     note the skip in `CHANGELOG.md`; move to the next candidate.
   - Independent of the blocked task → implement it normally, continuing the chain.

The builder must stop the **entire group** — not just skip one task — if:
- the blocked task is a dependency for most/all of what's left (nothing genuinely independent
  remains),
- the blocker looks like an architecture/scope issue affecting the whole group, not just one task,
- a test failure could invalidate assumptions a later task in the group relies on, or
- the next task touches the same file/region the blocked task's fix was going to touch.

### How independent reviewers review a chained group

One `REVIEW.md` entry per checkpoint, bucketed — never a single bulk stamp:

- **Approved** — acceptance criteria and evidence hold up → `status: done`.
- **Blocked** — still needs planner resolution → stays `blocked`.
- **Rework** — fully attempted but doesn't pass review → `status: codex`, and permanently exits
  chained execution (no re-entry — handled solo from here).
- **Skipped (dependency)** — untouched because it depends on a blocked task → stays `status:
  codex`, reconsidered once that dependency clears.

A group is a scheduling optimization, not a package deal: one task failing review never
invalidates its already-correct siblings. See DECISIONS D-023.

## Extensibility

Additional AI agents may be added.

Each new agent must:

- have one primary responsibility
- have clearly owned files
- communicate through repository documents
- never duplicate another agent's ownership

The AI team should remain modular.
