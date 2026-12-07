# Development workflow — risk and task roles

This is the current path-selection and lifecycle contract (TASK-007). CLAUDE.md contains the
application hard rules and release gates; AGENTS.md contains execution steps. Either authorized
provider may take any role. One writer per file at a time; independent review uses a fresh context.

## Select the path

For each explicit request, assess scope, reversibility and the behavior touched before coding.

| Path | Eligibility | Required steps |
|---|---|---|
| Lightweight interactive | Explicit human authorization, bounded scope, clear acceptance, reversible change, no protected surface or substantial ambiguity | State scope/risk and checks; isolated branch; implement; self-check; relevant tests; record evidence |
| Formal | Complex or ambiguous work, architecture changes, or any protected surface | Plan and TASKS.md contract; implement; SELF_REVIEW.md and QA.md; npm test; independent review; existing release gate |

Protected surfaces: persistence, reads, offline outbox, user scoping, authentication, security,
schema, Restore, billing/payment arithmetic, financial record selection/totals, and engineering
instructions or automation. Mixed scope takes the higher risk. High-risk work is always solo.
Stop lightweight expansion and create the formal contract if those conditions emerge.

The explicit request is authorization for bounded development, not blanket approval to deploy,
read credentials, modify live records, expand a backlog or use another household account.
Claude account 2 is excluded. All global privacy and production-data restrictions remain binding.

## Interactive development

The receiving agent can plan and implement authorized work; another provider need not create a task.
Lightweight work needs no PRD, PLAN.md or TASKS.md entry. Keep acceptance and test evidence in the
request and existing CHANGELOG.md / TEST_REPORT.md. Documentation changes only where affected.
Formal work records objective, files, acceptance, constraints, verification, owner role and risk
before building. Either provider may create it. Resume existing work instead of duplicating it.

Self-review is a builder quality check. Independent review is a separate context reading the
requirements, diff and evidence without inheriting the builder conversation. Either provider may
review, including the builder's provider. Reviewers record security and acceptance findings and
cannot approve changes they built in the same context. Fixes return to the builder and are rechecked.

Production release remains separately gated. For taskless work, register a task before using the
existing release runners; the agent does this bookkeeping. Only independent approval may assign
done (reversible, eligible for existing auto-merge) or approved (held for human merge). High-risk
work, including this reconciliation, always lands approved, never auto-merges. Build completion
alone is never done. Relevant failed or missing verification blocks release.

## Existing automation — unchanged protocol

- Filenames, commands, task headings, status tokens and phase-result messages remain compatible.
  status: codex is the legacy machine token for ready-to-build, not a provider restriction.
- PROPOSALS.md → existing approval/auto-promotion policy → BUILD_QUEUE.md → planner → TASKS.md.
  Capture intake alone never authorizes a builder to implement a proposal directly.
- run-claude.ps1 remains a planning-only Claude adapter. Its narrower role is specific to that
  invocation, not a limitation on interactive Claude or Codex. It retains its tool and file guards.
- Run-Codex-Build.ps1 supports both engines, executes existing task contracts and invokes
  Run-Claude-Review.ps1 in a fresh process. The latter verifies tests before honoring approval.
- /go already coordinates phases. Use it for an eligible queued mission; do not run it blindly for
  an interactive request because it can select unrelated work or trigger an audit.
- Guards remain authoritative: automated builders cannot modify tests, planning, docs or automation;
  reviewers can modify only REVIEW.md and task status. Task prose cannot override executable guards.
  Use an authorized interactive branch and fresh review for work outside a runner's allowed surface.
- Keep locks, clean-tree checks, timeouts, failure handling, test gates, branch conventions,
  force-with-lease protection on existing task-branch rebases, and fast-forward merge checks.
- approved means held for the existing two-step human /merge confirmation. Never convert a held
  approval into done to keep an automatic mission moving.

If a handoff is permitted, initiate it. Ask the human only for unresolved scope, authorization or
held release decisions. Provider availability failure is reported, not permission to switch accounts
or bypass independent review. Do not launch competing writers or change an active checkout beneath them.

## Completion and checkpoints

Build → self-review → applicable QA and tests → evidence → independent review where required →
release gate. Record counts and gaps honestly. Update affected docs with code; append decisions only
for changed policy/design. Formal builders set review, reviewers own the verdict.
When paused, record branch, progress, remaining checks and next action in existing task/status or
handoff records. Session handoffs follow the global save-progress rules; no new tracking system.

## Legacy material

planning/TASK.md and older PRD/Guardian material describe a legacy workflow, not a second active
execution queue. They cannot authorize work or override TASKS.md runner contracts. Guardian specialist
passes are not mandatory merely because a document names them; required security and acceptance
checks still run in the independent review. Existing historical records remain historical.
QA.md and SELF_REVIEW.md are checklists, not competing lifecycle definitions. Apply checks to the
current request/contract; disclose inapplicable placeholders and unperformed device checks.
