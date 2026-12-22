# Apartment Manager — builder and reviewer entry point

Compatible with CLAUDE.md and WORKFLOW.md; provider-agnostic reconciliation (TASK-007).
Any authorized Claude or Codex provider may plan, build, test or review. Read CLAUDE.md for the
application hard rules, architecture pointers and release gates; they apply to every role.
Read WORKFLOW.md to choose the lightweight or formal path before changing files.

## Start and recover

1. Read CLAUDE.md once, STATUS.md and the relevant task or explicit human request.
2. An explicit request selects the risk path in WORKFLOW.md. Otherwise use Next: inspect TASKS.md,
   report the next responsibility and perform permitted work or initiate its permitted handoff.
3. Resume existing branches and evidence rather than restarting work. Read REVIEW.md for rework.
4. Read the relevant docs/ARCHITECTURE.md and docs/DECISIONS.md before implementation.

Next is a read-only report. Its recommendation is not permission to approve your own work or merge.
A held approved task requires human merge approval. Another provider's name is never itself a blocker.

## Lightweight interactive requests

An explicit human request may be implemented directly when WORKFLOW.md's eligibility checks pass.
State bounded scope, acceptance checks and risk; use an isolated branch, self-check and relevant
verification, and record results. A second planner and a TASKS.md entry are not prerequisites.
If protected behavior or complexity emerges, switch to the formal path before extending the change.
Production release gates still apply; self-check is not independent review.

## Formal implementation / automated Continue

TASKS.md is the execution contract. The legacy status token codex means ready for either provider.
A planner of either provider may create the contract from explicit authorization or approved inputs.
Automated Continue implements the first eligible ready task; never implement directly from
planning/BUILD_QUEUE.md or unapproved proposals. Preserve existing priority and dependency ordering.

Definition of Ready: objective, owner, status: codex, files, acceptance criteria, constraints and
verification steps. Missing requirements are a blocker, not permission to invent scope.

The builder edits scoped files, appends CHANGELOG.md and TEST_REPORT.md, and updates its task status
and specific blocker note. Wider documentation or task planning belongs to the planner role; the
same provider can perform that role before building. Runner-specific guards take precedence over
these general file permissions: the existing automated builder cannot edit docs, automation or tests.
Use an explicitly authorized interactive path when a task needs that surface; do not relax guards.

Implement → SELF_REVIEW.md → applicable QA.md checks → npm test with recorded counts → status: review.
Every acceptance criterion must pass. Failed verification means blocked with evidence, not review.
Use stable anchors in evidence, never code line numbers. Preserve existing append-only logs.

Rework: address every must-fix, repeat affected verification, append evidence, return to review.
The builder never assigns done or approved to its own implementation.

## Independent review and handoff

Initiate a fresh authorized review context with the contract, diff and test evidence, not the
builder conversation or private reasoning. Same-provider review is valid in a separate context.
The reviewer checks acceptance, security and hard rules, writes REVIEW.md, and applies CLAUDE.md's
risk gate. Reviewer edits are confined to REVIEW.md and the reviewed task's status; fixes return to
implementation. Do not merge or push production as part of a review.

`Review TASK-<id>` is a supported role invocation. Follow tools/CODEX_REVIEW_INSTRUCTIONS.md when
invoked by the existing review runner; that wrapper commits and verifies its result. Ordinary
interactive review follows the same checks and release gate in a fresh context.
Automate permitted handoffs; if a runner cannot handle the file scope, use an authorized fresh review
context directly. Do not require the human to relay routine build/review messages.

## Sprint execution compatibility

Default: one formal task per Continue. Chain only when the group header freshly says Execution:
Chained and Risk: Low or Medium. Risk: High always forces solo. Candidates must share source and,
when present, checkpoint. Stop at a checkpoint boundary. Rework stays solo.
For blocked tasks, record verification attempts; skip dependent tasks untouched and note the skip
in CHANGELOG.md. Continue only genuinely independent tasks in the same checkpoint. Stop the group
for a shared architecture/scope blocker, invalidated assumptions or overlapping affected regions.
Builders cannot grant themselves chained execution or change group risk to bypass a gate.

## Safety and Git

- Preserve CLAUDE.md hard rules, including per-row writes, read-error safety, user scoping, truthful
  write status, worked billing examples, vanilla JS architecture and stable anchors.
- Use only authorized accounts. Claude account 2 belongs to another household member and is excluded.
  Provider fallback never authorizes switching accounts, reading credentials or touching production data.
- Check for existing changes; preserve other work. Use task-<id> for formal work, a descriptive isolated
  branch for taskless work, based on main unless an authorized dependency requires another base.
- Keep commits scoped. Main is production; retain clean-tree, tests, fast-forward and human-held gates.
  Never force-push main. Existing runner safeguards remain binding.
- After any data edit made outside the app, run tools/Check-DataHealth.ps1 (read-only) and report its
  verdict; never fix production data without owner approval and a backup (CLAUDE.md, Data edits outside the app).
- An unresolved requirement/security/authorization question is a specific blocker. Escalate only the
  necessary decision; provider role assignment is not a reason to stop.

## Evidence templates

CHANGELOG.md: task/request, branch, changed files and stable anchors, tests, blockers, deviations,
and review state. TEST_REPORT.md: task/request, date, commands, actual pass/fail counts and gaps.
Do not invent coverage percentages or claim unperformed human/device checks.
