# Architecture

## Phase 1 architecture — TASK-012 (local, unreleased)
The complete staged compatibility/release map is docs/PHASE1_COMPATIBILITY.md. Existing room IDs
remain tenancy record identities; number groups physical rooms for display/conflict checks only.
rooms.management version1 contains explicit occupancy, stay, away, history and prospective terms
versions. bills.arrangement version1 is an immutable source of billing terms/dates for recalculation.
No read-time defaults are persisted, no rooms.data ownership is assumed, and no financial rows are
created by arranging occupancy. settings.phase1Baseline scopes confirmed/unreconciled periods to
the authenticated account. Missing proposed columns produce visible rejected writes, not data loss.
Phase2 allocation/atomic finance and Phase3 unit/tenancy/transfer identities remain plans only.

> Subsystems by **named entry point**, data flow, and where things live.
> Never reference line numbers — they rot. Name functions, DOM ids, storage keys, DB paths.
>
> **Derived by reading `index.html`.** Code is the source of truth for behavior; if this file
> disagrees with the code, fix this file.

## Shape

One file. `index.html` contains the markup, a `<style>` block, and ~169 vanilla JS functions in a
single `<script>`. No framework, no bundler, no module system, no build step — the file is served
as-is and runs. The only external runtime dependency is the Supabase JS client, loaded from
jsDelivr under an SRI `integrity` hash.

This is deliberate (D-001, Hard Rule 9). Do not introduce a build step.

## Subsystems

### Auth — `doLogin()`, `doLogout()`, `showLoginScreen()`, `hideLoginScreen()`

Supabase email/password. A single role: the landlord. No tenant login, no in-app signup flow.

`doLogin()` calls `_sb.auth.signInWithPassword()`, then on success runs `hideLoginScreen()` →
`loadDB()` → `renderAll()` → `init()`. The session lives in `_session`; `_session.user.id` is the
`user_id` stamped on every written row and filtered on in every read.

DOM: `#login-screen` and `#app-root` are toggled via `style.display`; `#login-err` carries the
error text.

### Read path — `loadDB()`

On login, fires seven parallel selects (`Promise.all`) — one per table — each filtered
`.eq('user_id', uid_user)`, and populates the in-memory `db` object. `settings` uses
`.maybeSingle()` and is unwrapped from its `config` column. Finishes by calling
`migrateBillSnapshots()`.

> ⚠ **Known defect.** `loadDB()` checks `.error` on none of the seven results. Supabase resolves a
> failed query as `{ data: null, error }` rather than throwing, so `rooms.data || []` yields an
> empty array on failure and the app renders as a real-looking empty database. See Hard Rule 4 and
> `planning/ROADMAP.md` → Known issues.

The four TASK-036 tables are read in the same call. A table that does not exist yet (`isMissingTable()`) loads as
null and its feature says "not set up yet"; any other error refuses the load. `withQueuedOps()` lays this account's
unsent changes over the loaded rows, and a background refresh gives way when something was changed while it read.

### Write path — `persistUpsert()`, `persistDelete()`

The only sanctioned way to write. Per-row, never whole-db (Hard Rule 3) — this is what stops a
stale device from clobbering newer data or resurrecting a row another device just deleted.

`rowPayload()` stamps `user_id` and, for `settings`, wraps the object in a `config` column.
`_conflictCol()` picks the upsert conflict target: `user_id` for `settings`, `id` for everything
else.

On failure, `classifyWriteError()` separates two very different situations:

- **Offline** (`!navigator.onLine`, or a `TypeError` from a failed fetch) → queue to the outbox,
  quiet toast, retry later.
- **Rejected** (online, plus a structured PostgREST/Postgres error) → queue *with* a `hardError`,
  and call `reportWriteRejection()` to raise the red `⚠ NOT saved` badge.

Collapsing these two is a Hard Rule 6 violation. The code comment records why: a missing-column bug
once stayed invisible behind a cheerful "Saved offline".

Maintenance, reminders and inventory (`ORDERED_TABLES`, D-058) go through `persistOrdered()` inside those two
functions. Two rules: a record has at most one unanswered request, and the newest change waits in the queue until that
request settles in any way; a change leaves the queue only when the server accepted it or a newer change replaced it.
So an older save can never land on top of a newer one while the app says "saved". Other records never wait.

State of one record (`sendRecord()`, `requestOp()`, `settleOrdered()`):

| Event | Saved: nothing queued, nothing open | Sending: its request is open | Sending an older change, newest waits | Waiting: queued, nothing open | Refused: queued, nothing open |
|---|---|---|---|---|---|
| Tap (save or delete) | queue it, send → Sending | queue it → newest waits | replaces the waiting one | replaces it, send → Sending | replaces it, send → Sending |
| Accepted | – | leave the queue → Saved | send the newest → Sending | – | – |
| Refused | – | → Refused, red badge | send the newest → Sending | – | – |
| Connection failure | – | → Waiting, retry timer | send the newest → Sending | – | – |
| No reply for 2 s / 8 s | – | badge "pending" / caller stops waiting; the request goes on | same | – | – |
| Late settle (8 to 60 s) | – | same as the three rows above | same | – | – |
| No settle for 60 s | – | request cancelled → Waiting, retry timer | request cancelled, send the newest | – | – |
| Retry timer (15 s, doubling to 5 min) | – | nothing | nothing | send → Sending | nothing |
| Another save, focus, reconnect | – | nothing | nothing | send → Sending | send → Sending |
| Reload | – | still queued: sent at start | only the newest is queued: sent at start | sent at start | sent at start |
| Sign-out | – | the open request ends by itself; if not accepted it stays queued for its owner | same; the newest is not sent until its owner signs in | kept for its owner | kept for its owner |

A change refused as coming from an outdated app version stays Refused and is never retried. A lost connection that
supabase-js reports as an error without a code counts as a connection failure. Remaining limits: D-058.

Storage: `writeOutbox()` reads the queue back. Ordered changes the device cannot store (full or blocked) stay in memory
(`_unstored`), are sent, counted and retried the same way, and are lost only if the app is closed first. Restore writes
with `bulk`, so failed ordered rows are tried once, not once per following row.

### Offline queue — `apt_outbox`

`loadOutbox()` / `writeOutbox()` / `enqueue()` read and write a JSON array in localStorage under
`OUTBOX_KEY = 'apt_outbox'`. Each op is `{type: 'upsert'|'delete', table, payload|id, opId, gen?,
queuedAt?, hardError?, outdated?}` (see docs/DATA_MODEL.md).

`flushOutbox()` runs `flushOrdered()` for the ordered tables and `flushDirect()` for the rest. `flushDirect()`
replays ops in order, keeps failures for next time, and is guarded by a `_flushing` re-entrancy flag. Each op replays under its own client generation (`tagForGen()`). Ops marked
`outdated` (refused by the stale-client guard) are skipped, never retried. The final write merges by
`opId` into the queue as it is then, so ops queued or discarded during a flush are respected. It is
called opportunistically after every successful write, and by `syncLocalBackup()` at startup.

`updateSyncStatus()` renders `#sync-status` (a button): red "⚠ N changes NOT saved" when any op
carries a `hardError`, amber "N changes pending sync" when only offline ops are queued, green
"✓ All changes saved" for a few seconds after a flush drains the queue, otherwise hidden. Tapping it
opens `openOutboxReview()` (TASK-016): one card per op naming the room, bill or payment
(`describeOutboxOp()`), its reason, reviewable details and Copy. Only rejected ops offer Discard:
`discardOutboxOp()` confirms, removes that one local op (never a server delete), then
`reloadRecordFromServer()` re-reads the record (user_id + id) and re-applies this device's other
still-valid queued edits to it. A failed re-read leaves the local copy in place (Hard Rule 4).
Another account's queued ops (`isOwnOutboxOp()`) are only counted, never shown, re-applied or replayed:
`flushOutbox()` skips them until their account signs in, and the badge counts only this account's ops
(TASK-017).

### Restore — `replaceCloudWithDb()`, `bulkReplaceCloud()`

The most destructive code in the app. `replaceCloudWithDb()` builds a `keep` set of ids per table,
deletes every cloud row *not* in that set, then upserts everything via `bulkReplaceCloud()`. A
restore genuinely replaces rather than merges.

A backup file without the TASK-036 tables leaves those tables, and the done history linked to reminders, untouched.

Reached only from an explicit user-initiated Restore. It is the sanctioned exception to Hard Rule 3.

### Legacy migration — `syncLocalBackup()`

One-time migration off the old whole-db-in-localStorage scheme. If `apt_local_db` exists, prompts to
upload it via `bulkReplaceCloud({gen: 0})` only after the signed-in owner confirms it belongs to
their account (`openLegacyBackupPrompt()` / `uploadLegacyBackup()`, TASK-017), under the legacy client identity, so the server's
stale-client guard judges old data as old (TASK-016); refused rows stay queued for review. Then it
removes `apt_local_db` and `apt_unsynced_at`. Runs before
the normal outbox flush. `saveWithFallback()` is a legacy alias kept so any un-migrated caller
degrades to a cheap flush instead of throwing.

### Rendering — `renderAll()` and the `render*` family

`renderAll()` fans out to per-view renderers, each owning one region of the DOM:

| Function | Region |
|---|---|
| `renderDashboard()` | `#dash-stats`, `#dash-rooms`, `#dash-notices`, `#dash-overdue` |
| `renderRooms()`, `renderTenants()` | room and tenant lists |
| `renderBilling()` | `#billing-content`, `#charge-list` |
| `renderBillSheet()` | `#billsheet-content`, `#bs-table`, `#bs-printable` |
| `renderPayments()` | payment history |
| `renderExpenses()` | `#exp-body`, `#exp-total` |
| `renderMaintenance()` | `#maint-body`, `#maint-stats`, `#maint-total`; calls `renderTodos()` and `renderReminders()` |
| `renderInventory()` | `#inv-body` |
| `renderMortgage()`, `renderMortgageProgress()` | `#mort-body` |
| `renderReports()`, `renderYearReport()` | reports |
| `renderNotices()`, `renderOverdueAlerts()` | dashboard alerting |

No virtual DOM, no reactivity. Mutators change `db`, call `persistUpsert()`, then call the relevant
renderer. Period selectors (`#dash-m`/`#dash-y`, `#bill-m`/`#bill-y`, `#bs-m`/`#bs-y`,
`#exp-m`/`#exp-y`) drive which period each view shows.

### Period and formatting helpers

`per(y, m)` produces the canonical `"YYYY-MM"` period key used throughout `db.bills`. `perLabel()`,
`perParts()`, and `prevPer()` convert and step; `prevPer()` handles the year boundary. `fmt()`
formats currency as `₱` with `en-PH` grouping and two decimals. `fmtKwh()` caps meter readings at
one decimal so float tails do not leak into the UI.

## Data flow

```
login  →  doLogin()  →  loadDB()  ──7 parallel selects──▶  Supabase
                            │
                            ▼
                        db (in memory)  ──▶  render*()  ──▶  DOM
                            ▲                    │
                            │              user edits
                            │                    ▼
                            └────────────  mutator (saveRoom, saveBill, …)
                                                 │
                                                 ▼
                                          persistUpsert()
                                            │        │
                                       success    failure
                                            │        │
                                            ▼        ▼
                                       Supabase   classifyWriteError()
                                                     │        │
                                                 offline   rejected
                                                     │        │
                                                     ▼        ▼
                                              apt_outbox  + red badge
                                                     │
                                              flushOutbox() on reconnect
```

## Sync model

Last-write-wins per row. No vector clocks, no tombstones. The protection against lost updates is
*granularity*: because every write is a single row, two devices editing different rooms never
conflict, and a stale device can only clobber the specific row it actually touched. This is exactly
why Hard Rule 3 exists — a whole-db write throws that protection away.

Deletes are hard deletes (`persistDelete()`), scoped by both `id` and `user_id`.

## Security boundaries

- **Client-side scoping:** every query carries `.eq('user_id', _session.user.id)`.
- **Server-side RLS:** `supabase-schema.sql` enables row-level security on all seven tables and
  installs an `owner_all_<table>` policy with both `using (user_id = auth.uid())` and a matching
  `with check`. Second layer — Hard Rule 5 requires the client filter regardless.
- **CSP:** `_headers` defines a Netlify-format CSP — **not applied by GitHub Pages, the current host**,
  so production has no CSP today (ROADMAP known issue) — with an explicit `connect-src` allowlist (`self`,
  `*.supabase.co`, `wss://*.supabase.co`, `cdn.jsdelivr.net`), plus `frame-ancestors 'none'` and
  `X-Frame-Options: DENY`. A new external origin must be added there or it is blocked in production
  while working fine locally.
- **SRI:** the Supabase CDN `<script>` carries an `integrity` hash. Version bumps must update it or
  the app silently fails to load.
- The Supabase **anon key** is embedded in `index.html`. This is by design — anon keys are public
  and RLS is what enforces access. Not a leaked secret.

## Offline / PWA

`sw.js` and `manifest.webmanifest` make the app installable on a phone. Combined with the outbox,
the app stays usable without a connection — with the significant caveat that `loadDB()` currently
mishandles a failed *read*, so offline-at-startup is not yet safe.

## TASK-021 Cash Ledger — local implementation, release held
`deriveCashLedger(source, handovers, facts, month)` derives integer-cent cash movements from existing
sources without changing bills, payments, expenses or mortgages. `renderCashReport()` is a separate
Reports mode; monthly/yearly Billing keeps its existing behavior. `currentHandovers()` supplies only
current versions and cancelled entries are excluded; custody transfers never add combined cash.
`loadCashFacts()` lazily loads owner-filtered append-only facts outside db/Restore/outbox. Session
identity, request epochs and modal identity guard asynchronous reads and writes. `saveCashFact()`
inserts one stable-ID fact and confirms uncertain responses by reading that ID before retrying.
The proposed `cash_ledger_events` table stores only openings, owner remittances, reimbursements and
explicit source annotations; the migration has not been applied to production. Missing schema and
failed/malformed reads display an error instead of an empty ledger. Remaining is unknown unless
opening, dates, funding and reconciliation evidence are complete. `cashMonthText()` shares the same
projection with the screen. No automatic historical correction or source transaction creation occurs.

Cash event history uses stable ordered pages with exact total counts; failed pages, overlapping pages
and changing counts discard the read. Cash-only exact source counts guard against capped legacy
payment/expense/mortgage/bill/handover arrays; incomplete data gives an error, never verified remaining
or a copied report. This is a fail-closed guard, not a rewrite of generic loadDB or handover loading.
