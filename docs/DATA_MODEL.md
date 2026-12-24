# Data Model

## TASK-012 — opt-in Phase 1 metadata (local, proposed schema)

New nullable columns, not applied: rooms.management jsonb and bills.arrangement jsonb. See
docs/PHASE1_COMPATIBILITY.md for deployed-schema unknowns and a narrowly additive SQL proposal.
rooms.data is opaque and preserved exactly as loaded; no inferred mapping/backfill is permitted.

management version1: occupancy (occupied/vacant/reserved), stay (regular/transient/caretaker),
history boolean, away boolean, depositDeadline (empty or calendar date), terms array. Each terms
entry has from YYYY-MM, rentMode fixed/per-person/free and optional frozen stay classification; nonnegative numeric rent/water/wifi/
electricity; rentalDay null (Not configured) or1..31; readingDay1..31; electricityDay null or1..31.
TASK-014 (D-049): rent-bearing terms with a null rentalDay (rentHeldTerms()) bill utilities with rent
held out: arrangement rentHeld true, rentalDue null, bills.rent 0 excluded from totalDue, displayed
"Not configured (held)". A managed room with empty terms is held by billingHeld(): no new bill. Never
legacy rent or the legacy 5th for either. Free rent/caretaker (noRentDue()) need no rental day; their
rentalDue is null with no rentHeld. Months before the first term keep legacy billing. Electricity day is the
following month's payment deadline; rental/reading day are in the billing month. Month-end clamps.
Unsupported/malformed metadata uses legacy behavior, with no persistence at read time.

arrangement version1 freezes terms, stay, explicit away, rentalDue, readingDate, optional
electricityDue and carryBlocked. Saved legacy bills never acquire metadata automatically.
Saved snapshots protect rates/dates during subsequent arrangement/global-rate edits; explicit
meter entry uses snapshot rates and preserves included/free water0 rather than inferring away.
Global rate recompute excludes opted-in saved bills. Prospective stay changes preserve the older
financial stay classification on earlier term versions. No automatic financial recalculation on setup.

settings.config.phase1Baseline version1: confirmedFrom YYYY-MM and unreconciledPeriods array; optional
rentalDueCorrections object, bill id to YYYY-MM-DD or null (Not confirmed), for legacy bills only (D-053).
Cash handovers are not in settings: see the cash_handovers table below (D-054, D-055).
settings.config.reportedCashHandovers: imported report, read-only.
Only explicit confirmation saves it. New arrangements skip previous carry when missing or before
confirmation, or explicitly unreconciled. No hardcoded account/date rules. Existing legacy bills
and carryIn remain intact. Baseline uses existing Notes/preferences serial settings lane, merges
the current settings after waiting, and checks account/modal identity. Shared settings-row last-write-
wins across devices and legacy rate editors remains; no conflict-resolution redesign.

Management writes preserve full existing row fields and route through persistUpsert with user_id.
The UI updates only after acceptance; queued/rejected changes retain the form and visible unsaved
status. Pending outbox must be resolved before configuration writes. Missing columns stay loud.

> State shapes, storage keys, and persistence paths.
>
> **Derived from `index.html` (`newDB()`, `loadDB()`, `rowPayload()`) and `supabase-schema.sql`.**
> Code and schema are the source of truth; if this file disagrees, fix this file.

## In-memory state — `db`

One global, created by `newDB()` and populated by `loadDB()`:

```js
db = {
  rooms:       [],   // Room[]
  bills:       [],   // Bill[]
  payments:    [],   // Payment[]
  expenses:    [],   // Expense[]
  maintenance: [],   // Maintenance[]
  mortgages:   [],   // Mortgage[]
  settings:    {},   // Settings (single object, not an array)
  // TASK-036, null until their tables exist: maintenance_reminders, inventory_items, inventory_counts, room_checks
}
```

The arrays map 1:1 to Supabase tables of the same name. `settings` is the exception: it is a
single object stored in the `config` jsonb column of one `settings` row keyed by `user_id`.

**Settings defaults** (from `newDB()`) — these are also the fallback `loadDB()` uses when no
settings row exists:

```js
{ electricity: 17, wifi: 300, water: 150, name: 'My Apartment',
  wifiSubscription: 0, mortgageTotal: 0 }
```

`electricity` is the per-kWh rate; `wifi` and `water` are per-period charges.

> ⚠ Because `loadDB()` does not check `.error`, a failed settings read is indistinguishable from
> "no settings row yet" and silently resets rates to these defaults. See Hard Rule 4.

## Identity and scoping

- **Primary key:** every table uses `id text primary key`. Ids are generated client-side by
  `uid()` — `crypto.randomUUID()` where available, otherwise a timestamp+random fallback.
- **Ownership:** every row carries `user_id uuid references auth.users(id) on delete cascade`.
  `rowPayload()` stamps it on write; every read filters `.eq('user_id', …)`. See Hard Rule 5.
- **Deleting an auth user cascades** and removes all their rows.

Because ids are client-generated UUIDs, re-entering data that already exists does **not** collide —
it duplicates. This is the mechanism behind the Hard Rule 4 failure mode.

## Table shapes

Columns are quoted camelCase in Postgres where the JS object uses camelCase (e.g. `"roomId"`), so
the client object and the row are the same shape with no mapping layer.

### `rooms`
`id`, `user_id`, `number`, `tenant`, `type` (default `'regular'`), `persons` (default 1), `rent`,
`wifi` (bool), `active` (bool), `status` (default `'active'`), `phone`, `email`, `"moveIn"`,
`"moveOut"`, `"idType"`, `deposit`, `advance`, `"depositDate"`, `"depositNotes"`, `"ecName"`,
`"ecRel"`, `"ecPhone"`, `notes`.

`"ec*"` fields are emergency contact. Note both `active` (bool) and `status` (text) exist — `status`
is the newer field.

### `bills`
`id`, `user_id`, `"roomId"`, `period`, `rent`, `"prevReading"`, `"currReading"`, `"kWh"`,
`electricity`, `persons`, `water`, `wifi`, `"prevBalance"`, `"carryIn"`, `extras` (jsonb, default
`[]`), `"totalDue"`, `"paidAmount"`, `balance`, `status` (default `'unpaid'`), `"tenantName"`,
`"roomNumber"`, `"createdAt"` (bigint epoch ms).

- `period` is the canonical `"YYYY-MM"` key produced by `per(y, m)`.
- `"kWh"` is the meter delta: `"currReading" - "prevReading"`.
- `extras` holds ad-hoc per-room charges for the period.
- `"tenantName"` / `"roomNumber"` are **denormalized snapshots**, written by
  `migrateBillSnapshots()`, so payment history stays readable after a room is deleted. Do not
  "normalize" them away.

Everything on this table is billing math and therefore red-zone (Hard Rule 7).

### `payments`
`id`, `user_id`, `"billId"`, `date`, `amount`, `mode`, `notes`, `"createdAt"`.

Payments reference a bill; a bill's `"paidAmount"` and `balance` are the running rollup.

### `expenses`
`id`, `user_id`, `date`, `description`, `category`, `amount`, `"createdAt"`.

### `maintenance`
`id`, `user_id`, `date`, `"roomId"`, `category`, `description`, `"reportedBy"`, `"assignedTo"`,
`status` (default `'open'`), `"resolvedDate"`, `cost`, `notes`, `"createdAt"`, `"reminderId"` (nullable, TASK-036).

A row that is not done is a to-do. `category` `'Buy'` marks a thing to buy: not a repair, left out of repair counts
and repair cost. `"reminderId"` links a done row to the reminder it completed; it is sent only when set.

### Reminders and inventory (TASK-036, D-058)
Created by docs/sql/task-036-reminders-inventory.sql (also in supabase-schema.sql). All have `id`, `user_id` and
owner-only RLS. In `db` each is an array, or `null` when its tables do not exist yet ("not set up", never empty).

- `maintenance_reminders`: `job`, `"roomNumber"` (`''` = Building / Common Area), `"everyMonths"` (1 to 240),
  `"createdAt"`. Last done and next due are derived (`reminderHistory()`, `reminderState()`), never stored.
- `inventory_items`: `name`, `"createdAt"`.
- `inventory_counts`: `"itemId"`, `place` (`storage`, `damaged` or `room:<number>`), `count` (0 or more). Id is
  `<itemId>|<place>`, so two devices share one row. No row means not counted there.
- `room_checks`: `"roomNumber"`, `"checkedOn"`. Id is `<user_id>|<number>`: only the last check is kept.

Rooms are referenced by number because a rooms row is one tenancy. Backups contain these tables. Restoring a file
without them keeps the current reminders, their linked done rows and the inventory.

### `mortgages`
`id`, `user_id`, `date`, `amount`, `type`, `notes`, `"createdAt"`.

Payment entries against the property mortgage; `settings.mortgageTotal` is the target that
`renderMortgageProgress()` measures against.

### `settings`
`user_id` (conflict target), `config` jsonb. One row per user. `_conflictCol()` returns `user_id`
for this table specifically because there is no per-row `id` to upsert against.

Optional settings config field billSheetNotes (TASK-009): array of { roomNumber, period, text }.
roomNumber is the physical room number string, period is YYYY-MM, and text is the monthly summary note.
Absent field means no notes. Add/Edit replaces only the matching room/month entry; empty text removes it.
Saved through the existing settings per-row upsert and outbox; newer note writes wait for this account's queued settings to drain, retaining unsaved text if sync is unresolved; no bill/room/payment record is created or
changed. persistUpsert returns a server-acceptance boolean; Notes distinguishes confirmed acceptance
from a queued change or failed local storage. Notes share the account's existing settings last-write-wins behavior (concurrent/offline devices
can overwrite the settings row); this feature does not introduce conflict resolution or change rates.

### `cash_handovers` (TASK-019, D-055; outside `db`)
Created by docs/sql/task-019-cash-handovers.sql, not supabase-schema.sql. `id` text, `user_id` uuid,
`supersedes` text (id of the handover this corrects, or null), `entry` jsonb {id, version 1|2, createdAt,
supersedes, date, from, to, payments [{id, by caretaker|owner, kind bill|rent|electricity, amount}],
expenses [{id, amount, category}], prior, cash, transfer, note}, `created_at`. Version 2 (TASK-020, D-056)
adds collections [{kind electricity|rent, room (room number or ''), cycle (YYYY-MM or ''), amount}] for
reported collections with no payment record, deductions [{label, amount}] for reported deductions with no
expense record, and optional source (e.g. reportedCashHandovers:2026-12-07 for an imported report).
Version 1 entries are read with empty collections and deductions. Insert-only for API roles
(SELECT, INSERT), owner-only RLS; a BEFORE INSERT trigger refuses duplicate allocation and repeat
corrections. Held in memory as `_hoState`, read by `loadHandovers()`, never written by Restore or the outbox.

## localStorage keys

| Key | Constant | Contents | Owner |
|---|---|---|---|
| `apt_outbox` | `OUTBOX_KEY` | JSON array of queued write ops; TASK-015 ops carry `gen` (client generation). Ops without `gen` were queued by an older app and replay with the legacy X-Client-Info | `loadOutbox()` / `writeOutbox()` |
| `apt_sort_prefs` | `SORT_KEY` | Per-table sort preferences | `loadSortPrefs()` / `saveSortPrefs()` |
| `apt_bs_density` | `BS_DENSITY_KEY` | `'comfortable'` when this device turned Compact rows off; absent means compact | `setBillSheetDensity()` / `renderBillSheet()` |
| `apt_local_db` | — | **Legacy.** Whole-db backup from the old scheme | `syncLocalBackup()`, delete-on-migrate |
| `apt_unsynced_at` | — | **Legacy.** Companion timestamp | `syncLocalBackup()`, delete-on-migrate |
| `sb-*-auth-token` | — | Supabase session, managed by the client library | Supabase SDK |

`apt_local_db` and `apt_unsynced_at` are read once by `syncLocalBackup()` and removed. New code must
never write them — that scheme is what Hard Rule 3 exists to prevent.

TASK-011 settings config field billSheetPreferences is {version:1, selected:{columnKey:boolean},
order:[columnKey], widths:{columnKey:number}, includeVacant:boolean, showDetails:boolean}. Cloud settings
is the source of truth; obsolete apt_bill_sheet_preferences:<user id> browser values are ignored and
never migrated/uploaded automatically. Keys come from BILL_SHEET_COLUMNS; Room/Tenant stay mandatory.
Only finite numeric widths64..600 restore; unknown/duplicate order keys are removed, new columns append
with defaults and invalid/unsupported config safely defaults. No month/year, bills, payments or note text
inside this object. billSheetNotes remains its separate config field. No schema/table/API-read change.
Preference saves use persistUpsert('settings', db.settings) and its existing server acknowledgement/outbox.
A scoped queueBillSheetSettingsWrite lane serializes preference/Notes writes and merges current settings
after waits. Older queued account settings drain first so success cannot replay an older snapshot over
newer report settings. Latest preference drafts coalesce in memory; retain page and Retry if unsynced.
Acknowledged sync differs from offline pending, rejected and outbox-storage failure. Account checks
before/after awaits prevent an old save updating new-account UI/state; report calls refuse to trigger
writes/flushes with foreign-account pending upserts. Generic outbox/auth behavior remains unchanged.
Cloud settings apply on report load/normal refresh only when no dirty draft is active. No real-time
subscription, field merge or cross-device conflict resolution: existing whole-settings-row last-write-wins
still applies to concurrent devices/rate editors. No live/production synchronization test was performed.

### Outbox op shape

```js
{ type: 'upsert', table: 'rooms', payload: {…row, user_id}, opId, gen?, queuedAt?, hardError?: 'message', outdated?: true }
{ type: 'delete', table: 'rooms', id: '…', owner?,          opId, gen?, queuedAt?, hardError?: 'message', outdated?: true }
```

Presence of `hardError` means the server *rejected* the write — this is what turns `#sync-status`
red. Its absence means offline-and-will-retry. See Hard Rule 6. `opId` is a local id (assigned on
first load for ops queued by older versions) used to review or discard one op. `gen` is the client
generation that queued it (absent = legacy identity). `outdated` marks a refusal by the stale-client
guard: that op is never retried and stays until the owner discards it (TASK-016). The queue survives
sign-out, so ops owned by another account (upsert `payload.user_id`, delete `owner`) are never shown,
copied, discarded or re-applied by the review panel; it only counts them, and `flushOutbox()` never
replays them under another account (TASK-017). Ownerless deletes from older versions are done only when
they remove a row of the signed-in account.

## Persistence paths

| Operation | Path |
|---|---|
| Read all | `loadDB()` → 7 parallel `.select().eq('user_id')` |
| Write one row | mutator → `persistUpsert(table, row)` → `.upsert(payload, {onConflict})` |
| Delete one row | mutator → `persistDelete(table, id)` → `.delete().eq('id').eq('user_id')` |
| Write while offline | → `enqueue()` → `apt_outbox` → `flushOutbox()` on reconnect |
| Restore from backup | `replaceCloudWithDb()` → delete-not-in-keep-set, then `bulkReplaceCloud()` |
| Legacy migration | `syncLocalBackup()` → owner confirms in `openLegacyBackupPrompt()` → `uploadLegacyBackup()` → `bulkReplaceCloud({gen: 0})` (legacy identity) → remove `apt_local_db` |
| Save a cash handover | `saveHandover()` → one `.insert()` into cash_handovers, no outbox (D-055) |
| Discard one rejected op | `discardOutboxOp()` → local queue only, then `reloadRecordFromServer()` (no server write) |

There is no other sanctioned write path. Adding one is a Hard Rule 3 violation.

## Data health check

tools/health-check.sql (run by tools/Check-DataHealth.ps1) checks the stored data against the rules in
this file, read-only, in a rolled-back READ ONLY transaction: rows with no or unknown owner; bills whose
total, paid amount, balance or status disagree; unknown status values; duplicate bills; bills whose
previous balance no longer matches last month's balance (and whether that can charge a tenant twice);
the same room number billed twice in a month under two room records; payments with no bill, a
non-positive amount, a bad date or a likely double entry; and row counts per table. A payment with no
bill that the Cash Ledger currently marks as a refundable deposit (cash_ledger_events annotation,
classification deposit) is INFO when exactly one room records that deposit amount on that date, the
same match the Cash Ledger uses, and WARN otherwise. Money compares to
the centavo. Output labels accounts "account 1, 2…" (most rooms first) and locates findings by room
number and month only.

## Row-level security

`supabase-schema.sql` enables RLS on all seven tables and creates an `owner_all_<table>` policy per
table with `using (user_id = auth.uid())` **and** a matching `with check` — so a client cannot read
another user's rows, nor write a row stamped with someone else's `user_id`. The client-side
`.eq('user_id', …)` filter is still required (Hard Rule 5); RLS is the backstop, not the plan.

## TASK-021 cash_ledger_events (proposed migration, not production)
Owner-only SELECT/INSERT table: id text primary key, user_id uuid, supersedes text unique when nonnull,
entry jsonb, created_at timestamptz. entry version1 kind opening/remittance/reimbursement/annotation/cancel.
Manual cash facts have date/amount/note; reimbursement references exact expense ID. Annotation has
sourceType payment/expense/mortgage/reported, sourceId, dateStatus source/confirmed/unknown, optional
confirmed date, payer apartment/personal/unknown, classification ordinary/deposit/depositRefund, source
amountSnapshot and optional exact linkType/linkId. A reported source key is handoverID:collection:index
or handoverID:deduction:index (zero-based). No copies of canonical transactions or settings writes.
Current versions exclude superseded facts and cancellation markers. Database checks source ownership,
correction identity, same-day openings, annotations, links and serialized reimbursement caps. No UPDATE/
DELETE grant. Separate lazy cashState load, owner/session/sequence guarded, errors never empty balances.
Projection uses integer cents; inputs remain currency numbers. Unknown dates remain undated, reported
ranges remain separate; explicit review can date reported lines or link them to canonical sources.
Cash history is outside db, shared settings, generic outbox and Restore. See SQL proposal and test script.

Release procedure (not authorized yet): inspect actual source column types, owner RLS, handover entry
versions and grants against the proposal first. Take and verify an owner-preserving database backup
including cash_handovers and cash_ledger_events (after creation), not just app JSON Restore. Rehearse
restore into an isolated database and compare row counts/fingerprints before requesting deployment.
Apply additive SQL transaction only after fresh independent review and explicit migration approval.
Old clients do not query the new table; new Billing works without it and Cash shows a missing-schema
error. Roll back the application first; retain event rows/history and deny further inserts if needed.
Do not drop the event table or revert source records as a routine rollback. Production backup,
restore verification and live API persistence evidence remain pending separate release work.

Annotations also retain sourceSnapshot (stable serialized source fields). Source edits including date,
mode and bill reference invalidate verification without overwriting the explicit annotation. Suspected
same-date/amount canonical and reported overlaps warn; they are never automatically merged. An
explicit separate-transaction acknowledgement stores separateSources snapshots of the candidates;
new or edited candidates require fresh review. Exact source count mismatch blocks the Cash UI/copy;
large legacy source arrays require refreshing/loading completely before Cash can be certified.

Candidate acknowledgement keys include canonical type, complete raw source fingerprint and effective
actual date. Duplicate detection and form candidate gathering use the same cashRecordDate rule;
recorded dates overridden by confirmed dates cannot evade suspected-overlap warnings.
