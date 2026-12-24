# Features

## TASK-012 — local Phase 1 (awaiting independent review and schema release)

Manage arrangement controls explicit occupancy/stay/away/current/history and future monthly terms;
Confirm starting balances records reconciled/unreconciled periods for this account. Current tenants
and retained history are separate. Reservations are not available and never generate bills by status.
Deposit deadlines are reminders requiring payment confirmation, never inferred receipts/charges.
New bill snapshots freeze rates, zero/included water, zero WiFi and independent rental/reading/
electricity schedules in Asia/Manila. Combined payments require review before asserting component
status; no component overdue claim is made. New report schedule cells and printed bills identify
rental due, reading and electricity payment dates separately. Legacy accounts stay opt-out.
Fixtures demonstrate the explicitly supplied property examples, never install them into an account.
Phase2 allocation/atomic writes and Phase3 stable unit/tenancy/transfer identities are plans only;
see docs/PHASE1_COMPATIBILITY.md. Production schema drift/migration approval remain release gates.
Legacy balance transfer and financial settlement refuse opted-in arrangements and unavailable
source/destination records. Manage arrangement → History retains tenancy records without allocating
money. Legacy moved-out profiles default to History when opting in, preventing accidental reactivation.

> Catalog by area, with status. The source of truth for whether a feature EXISTS —
> not whether it is good.
>
> **Derived by reading `index.html`.** Status reflects presence in code, not quality.
> `shipped` = present and reachable in the UI. `partial` = present with a known gap.

## Auth

| Feature | Entry point | Status |
|---|---|---|
| Email/password login | `doLogin()`, `#login-screen` | shipped |
| Logout | `doLogout()` | shipped |
| Session restore on reload | `_session`, Supabase SDK | shipped |
| In-app signup | — | not built (accounts created in Supabase directly) |
| Password reset | — | not built |
| Tenant-facing login | — | **non-goal** (see `docs/PROJECT.md`) |

## Rooms and tenants

| Feature | Entry point | Status |
|---|---|---|
| Add / edit room | `saveRoom()` | shipped |
| Room list | `renderRooms()` | shipped |
| Tenant directory | `renderTenants()` | shipped |
| Tenant contact details (phone, email, ID type) | `rooms` columns | shipped |
| Emergency contact | `"ecName"`, `"ecRel"`, `"ecPhone"` | shipped |
| Deposit / advance tracking | `deposit`, `advance`, `"depositDate"`, `"depositNotes"` | shipped |
| Move-in / move-out dates | `"moveIn"`, `"moveOut"` | shipped |
| Room status (active / inactive) | `status`, `active` | partial — two overlapping fields, `status` is newer |

## Billing — the core loop

| Feature | Entry point | Status |
|---|---|---|
| Per-period bill generation | `saveBill()`, `renderBilling()` | shipped |
| Single-room bill save | `saveSingleBill()` | shipped |
| Electric meter readings → kWh | `"prevReading"`, `"currReading"`, `"kWh"` | shipped |
| Configurable electric rate | `settings.electricity`, `#elec-rate-list` | shipped |
| Water and wifi charges | `settings.water`, `settings.wifi` | shipped |
| Per-person water split | `persons` on room and bill | shipped |
| Ad-hoc extra charges | `extras` (jsonb), `saveCharges()`, `#charge-list` | shipped |
| Balance carry-forward | `"prevBalance"`, `"carryIn"` | shipped |
| Printable bill sheet | `renderBillSheet()`, `#bs-printable` | shipped |
| Bill sheet vacancy and column controls | `#bs-include-vacant`, `#bs-column-options`, `BILL_SHEET_COLUMNS` | implemented on task-008; held for independent review/release |
| Tenant/room name snapshot on bill | `migrateBillSnapshots()` | shipped |
| Correct an existing bill's rental due date (no recalculation) | `openDueCorrection()`, `saveDueCorrection()`, `rentalDueCorrection()` | task-018; held for human merge |
| Quick entry | `saveQuickEntry()` | shipped |
| Emailing bills to tenants | — | not built (sent manually) |

## Payments

| Feature | Entry point | Status |
|---|---|---|
| Record a payment against a bill | `payments` table, `renderPayments()` | shipped |
| Payment mode and notes | `mode`, `notes` | shipped |
| Partial payments / running balance | `"paidAmount"`, `balance`, `status` | shipped |
| Overdue alerts | `renderOverdueAlerts()`, `#dash-overdue` | shipped |
| Weekly caretaker cash handover (reference-only) | `openHandoverModal()`, `saveHandover()`, `loadHandovers()`, `renderHandovers()`, `#handover-card` | task-019; insert-only cash_handovers table (D-055) |
| Owner cash receipts on the Dashboard, handover details, historical collections by room and reading cycle | `renderDashReceipts()`, `#dash-receipts`, `openHandoverDetails()`, `handoverBreakdown()`, `renderHandoverExtras()` | task-020 (D-056) |
| Online payment collection | — | **non-goal** (see `docs/PROJECT.md`) |

## Expenses

| Feature | Entry point | Status |
|---|---|---|
| Add expense (date, description, category, amount) | `renderExpenses()`, `#exp-*` | shipped |
| Per-period expense totals | `#exp-total`, `#exp-m` / `#exp-y` | shipped |
| CSV import with preview | `#exp-import-btn`, `#exp-import-preview`, `#import-confirm-btn` | shipped |
| Duplicate skip on import | `#import-skip-dup` | shipped |

## Maintenance

| Feature | Entry point | Status |
|---|---|---|
| Log a maintenance request | `saveMaintenance()` | shipped |
| Assign / report attribution | `"assignedTo"`, `"reportedBy"` | shipped |
| Status tracking + resolution date | `status`, `"resolvedDate"` | shipped |
| Cost tracking | `cost`, `#maint-total` | shipped |
| Filter by room / category / status | `#maint-room-filter`, `#maint-cat-filter`, `#maint-status-filter` | shipped |
| Search | `#maint-search` | shipped |
| To-do list: quick add Fix or Buy, one-tap done, optional cost, Undo | `renderTodos()`, `addTodo()`, `finishTodo()`, `#todo-card` | task-036; held for review |
| Reminders every N months, last done and history, common jobs | `renderReminders()`, `addReminderDone()`, `openStarterList()`, `#reminders-card` | task-036; held for review and SQL |
| Needs attention card on the Dashboard | `attentionHTML()`, `#dash-attention` | task-036; held for review |

## Inventory

| Feature | Entry point | Status |
|---|---|---|
| Counts per room, storage and damaged, with a calculated total | `renderInventory()`, `openItemSheet()`, `#tab-inventory` | task-036; held for review and SQL |
| By room, vacant rooms included, and Checked today | `openRoomSheet()`, `checkRoom()` | task-036; held for review and SQL |
| Move between any two places | `openMove()`, `moveCount()` | task-036; held for review and SQL |
| Starter items with no counts | `openStarterList()` | task-036; held for review and SQL |

## Mortgage

| Feature | Entry point | Status |
|---|---|---|
| Log mortgage payments | `renderMortgage()`, `#mort-*` | shipped |
| Progress against target | `renderMortgageProgress()`, `settings.mortgageTotal` | shipped |
| Set mortgage goal | `saveMortgageGoal()` | shipped |

## Dashboard and reports

| Feature | Entry point | Status |
|---|---|---|
| Period stats | `renderDashboard()`, `#dash-stats` | shipped |
| Room occupancy overview | `#dash-rooms` | shipped |
| Notices | `renderNotices()`, `#dash-notices` | shipped |
| Monthly reports | `renderReports()` | shipped |
| Year report | `renderYearReport()` | shipped |

## Data and sync

| Feature | Entry point | Status |
|---|---|---|
| Per-row cloud writes | `persistUpsert()`, `persistDelete()` | shipped |
| Offline write queue | `apt_outbox`, `flushOutbox()` | shipped |
| Offline-vs-rejected distinction | `classifyWriteError()` | shipped |
| Sync status badge | `updateSyncStatus()`, `#sync-status` | shipped |
| Unsaved-change review and discard | `openOutboxReview()`, `discardOutboxOp()` | branch task-016 (held) |
| Backup / restore | `replaceCloudWithDb()`, `bulkReplaceCloud()` | shipped |
| Legacy `apt_local_db` migration | `syncLocalBackup()` | shipped |
| **Failed-read handling** | `loadDB()` | **partial — see Known issues.** A failed read renders as an empty database rather than an error |

## Platform

| Feature | Entry point | Status |
|---|---|---|
| Installable PWA | `sw.js`, `manifest.webmanifest` | shipped |
| Mobile layout | CSS in `index.html` | shipped |
| Print styling for bill sheets | `#bs-printable` | shipped |
| Security headers / CSP | `_headers` | shipped |
| Sort preferences persisted | `apt_sort_prefs` | shipped |
| Multi-landlord accounts | `user_id` scoping + RLS | shipped at the data layer; **no onboarding flow yet** |

### Bill sheet report options (TASK-008)

Include vacant rooms adds one unbilled row per physical vacancy using getOccupancy for the selected
month. Saved bills on retained moved-out/inactive room records remain visible with their historical
snapshots regardless of that toggle. Vacancy rows contribute no hypothetical rent or charges.
Columns selects report fields; Room and Tenant remain visible. Previous/current readings display only
the selected bill's saved values, including zero and fractional precision; missing values are absent.
Options apply across rerenders/month changes and print. TASK-011 saves display choices across devices
for the authenticated account in the existing cloud settings config. Amounts and totals use the existing saved bills/payments;
columns and unbilled vacancy rows never recalculate or change financial records.

### Monthly summary enhancements (TASK-009)

Bill Sheet uses available desktop width with tighter table spacing; other tabs retain their layout.
Show room details also enables vacant rows and appends Room rent (reference) and Last reading (month).
Configured rent and latest recorded current reading at/before the month can span tenancy records for
the same physical number, including vacancies. Missing values are dashes; references are never totaled
or substituted for billed amounts. Dates prevent an old meter reading from appearing to be current.
Notes is selected by default in Columns. Add/Edit note opens a per-room/month editor with Save/Cancel;
blank text clears that note. Notes are account-scoped in existing settings storage, not bill or tenant
notes, and display on print with editing controls/toasts hidden. Explicit save reports confirmed success,
pending sync or rejection. TASK-011 saves normal report choices and monthly notes as separate fields in
the existing account cloud settings row.

### Bill sheet layout controls (TASK-010)

Auto-fit uses a compact content-fit table instead of stretching columns across unused space. Drag
headers or the Columns panel grips to reorder fields; left/right buttons and Alt+Left/Right on a focused
header offer alternatives. Room and Tenant remain visible but can move. Column width inputs set screen
widths by stable field key; numeric text minimums prevent clipping. Auto-fit clears custom widths; Reset
layout also restores default order while preserving field visibility. Changes survive month/tab/rerenders
and hidden/reference-column toggles. TASK-011 also saves these choices across devices in account cloud
settings, without writing financial records.
Print keeps field order and automatically fits widths to paper. Small-screen cards retain the existing
responsive layout; tables with many or manually widened fields scroll inside the report container.

### Compact bill sheet density (2026-12-10)

On screens wider than 640px the sheet opens in Compact rows (`#bs-compact`, default on): rows of about
29px, tighter cell padding, and an icon note button (+ to add, ✎ to edit; its accessible name stays
Add note / Edit note). Long notes show on one line with an ellipsis; the full note is in the tooltip,
and clicking or pressing Enter/Space on it expands or collapses it (`toggleBillSheetNote()`, kept open
across re-renders). Unticking Compact rows restores the previous spacing; the choice is per device
(`apt_bs_density`). Desktop headers and the TOTAL row stay pinned to the window while scrolling; a sheet
wider than the window becomes its own scroll box (`fitBillSheetScroll()`) and they pin inside it.
Body rows have subtle alternating shading. On touch-screen desktops and tablets the note button keeps a
44px target, so compact rows there are about 44px tall; the 28–32px target applies with a mouse. Columns, totals, print and the phone card layout are
unchanged.

### Optional bill references and dates (TASK-011)

Columns now offers Due date and Security deposit (reference), both off by default. Due date uses
existing dueDateInfo for each saved bill (fifth of the following month); unbilled rows have no due date.
Security deposit is the row's exact tenancy rooms.deposit, excluding advance, and is never a monthly
charge or summed total. Missing/invalid values stay absent, zero stays zero, and physical vacancy rows
have no current tenancy deposit. Historical bills never borrow a replacement tenancy's deposit; this
is a configured tenancy reference, not a historical deposit snapshot.
Room rent (reference) and Last reading (month) have independent checked-by-default column controls.
Show room details still gates these two fields and enables vacancies; turning it off preserves their
individual selections. Selections can be edited while the master is off. All four fields share existing
stable-key order/width/print/mobile behavior. No financial or cloud record writes added.

Display choices save automatically across devices through saveBillSheetPreferences/syncBillSheetPreferences
and the existing settings writer/outbox. restoreBillSheetPreferences reads settings.billSheetPreferences
on report/account load and after normal cloud refresh while no unsaved draft is active. Saved fields are
selections, order, widths and Include vacant rooms/Show room details; month/year and note content are
excluded from the preferences object. Old browser-only preference keys are ignored, never uploaded.
Confirmed writes show synced; offline/rejected/storage-failure messages distinguish unsynced changes.
Keep the page open for the newest unsaved draft and use Retry settings sync; ordinary reconnect retries.
Rapid edits coalesce behind one settings write; Notes shares a scoped write lane, merging latest settings
after waiting and draining older account settings snapshots before newer writes. Pending changes for a
different account block these report writes until handled in that account. No generic auth/outbox change.
Settings retain existing whole-row last-write-wins across devices and other settings editors. This is
reload/normal-refresh sync, not real-time collaboration or field-level conflict resolution. Concurrent
devices or rate editors can overwrite one another's settings row. No production validation performed.

## Cash Ledger — TASK-021, local implementation awaiting review
Reports offers Billing (unchanged monthly/yearly) and Cash Ledger (actual transaction dates). Cash derives
canonical payments/expenses/mortgages once, with current noncancelled handover evidence and separate
reported extras. Imported dates, unknown payer/opening, source mismatch and unreconciled lines prevent
verified remaining. Funds cover caretaker plus manager; handovers are transfers, Mom remittances outflows.
Opening, Given to Mom, expense payer/date/classification review, personal reimbursements and explicit
reported-line links append facts in proposed cash_ledger_events. Corrections/cancellations retain history.
Messenger copy includes itemized movements/expenses, reimbursement owed and all unresolved evidence.
Schema proposal and separate migration/deployment approval required; no production records changed.
