# Phase 1 compatibility and release proposal — TASK-012

Local implementation only. Compatibility inspection was authorized, but no connected metadata tool
or separately authorized credentials were available. No production connection/schema inspection
was performed here. Migration application/deployment were not authorized. User-reported facts below
are **not independently verified**. No live notes were read. Repository SQL is a historical reference,
not a migration for the deployed database.

| Surface | Repository / local contract | Reported deployment | Required before release |
|---|---|---|---|
| Seven public tables | rooms, bills, payments, expenses, maintenance, mortgages, settings | Same seven tables | Verify columns, types, defaults, constraints and policies from authorized schema-only evidence |
| Room application fields | Top-level fields read by loadDB | rooms.data also exists; type, structure and ownership unknown | Preserve its exact JSON value on roundtrip; never infer or move fields into it |
| Ownership | user_id client filter and stamp; owner RLS USING and WITH CHECK | Owner RLS reported on all seven | Verify each policy and grants; no RLS changes proposed |
| Relationships | Existing roomId / billId text references | No cross-owner relational constraints; no cross-owner references detected | Schema/data audit under separate authorization; never relink by room number or name |
| Orphan receipts | Retain payments without a matching bill | Eight across the database | Preserve every record; no delete/relink/automatic allocation |
| Phase 1 metadata | New nullable rooms.management and bills.arrangement jsonb | Absent; due/category/allocation fields absent | Approve and apply only narrow additive migration after drift/type inspection |
| Account settings | Existing settings.config JSON | Exact deployed shape unverified | Merge only phase1Baseline; retain unknown keys |
| Account baseline | Fixture assertions only | 21 units, 18 bills, 7 payments totaling 28,250 reported for one account | Separately verify before/after counts and totals; local setup never inserts these records |

## Narrow additive SQL proposal (NOT executed; not a migration artifact)

After inspecting whether these names already exist and their actual types, separately approve:

```sql
ALTER TABLE public.rooms ADD COLUMN management jsonb;
ALTER TABLE public.bills ADD COLUMN arrangement jsonb;
```

No DEFAULT, backfill, data rewrite, DROP, canonical schema rerun, FK repair or new policies.
An existing column with a different type is a release blocker, not permission to cast it.
Missing-column rejection must remain visible and queued by the existing writer. Never silently
strip metadata and claim success. A schema-only rollback can leave nullable columns unused;
do not drop user-entered data. Formal migration generation/application is future authorized work.

## Staged architecture

Phase 1: explicit current/history designation on existing room IDs; occupancy occupied/vacant/
reserved separate from regular/transient/caretaker stay and explicit away. Physical room grouping
is number-based only for display/conflict checks, never person identification or financial relinking.
Versioned prospective terms and per-bill snapshots preserve historical labels and financial values.
Account baseline explicitly marks confirmed-from and unreconciled periods; new arrangements skip
unverified previous carry and disclose Needs review. Legacy account arrangements retain their behavior.

Phase 2 (plan only): receipt categories, allocation ledger, splits and atomic financial mutations.
Combined payments cannot establish which component was paid. Reported downpayments remain notes
until explicitly entered through the future receipt workflow. Electricity payment deadline/split
is unconfirmed; reading day 25 is independently configurable and is never a payment deadline.

Phase 3 (plan only): separate physical units and stable tenancies plus transfer ledger, after a
reviewed identity map. Preserve all existing room IDs, bill/payment references and snapshots.
No guessed identity matching, historical rewrite or automatic tenant setup at login.

### Future boundaries and rollback (design only; not approved implementation)

Phase2 preserves payments as the original receipt register. Proposed additive category and
receipt-state metadata cannot change existing rows without reconciliation. A proposed
payment_allocations ledger relates the exact payment ID to exact bill/component and owner,
with positive amount, currency and immutable reversal references. Unreferenced receipts remain
visible for manual resolution; no inferred bill or allocation is inserted. Bill component schedules
must be frozen independently (rental vs electricity), with unconfirmed deadlines supported.
An authenticated transaction function would lock receipt and affected bills, assert user ownership
of every referenced row, validate available receipt/bill amounts, then write allocations and rollups
atomically. The client must display acceptance only for the whole acknowledged transaction.
Client orchestration of multiple upserts is not an atomic substitute. Exact table/function names,
constraints and rollout require fresh schema compatibility review and a separate contract.

Phase3 proposes units (one stable physical ID per owner), tenancies (stable person/stay record ID,
unit ID, start/end and versioned arrangements) and tenancy_events (explicit move/reservation/history
events). Existing room IDs map through an explicitly reviewed mapping table, never name-based
matching. A transfer transaction closes the former occupancy, opens the new one and appends the
event while preserving all bill/payment references and historical labels. Financial transfers use
the Phase2 ledger and are separately reconciled. Owner composite uniqueness/referential constraints
must be designed only after orphan and cross-owner audits, with no cascade deletion of receipts.

Each phase gets fixture tests, staged schema-only verification, reconciliation of per-account counts/
totals, independent review and held human release. Rollback disables new writes/UI for that phase,
retains additive columns/ledger rows and serves old snapshots read-only. It must never erase new
receipts, reverse allocations silently, rerun canonical schema or overwrite historical bills.
Compatibility and rollback for an older client must be verified before enabling any migration.

## Explicit configuration examples (fixtures only)

Asia/Manila calendar; prospective electricity 22/kWh, reading day25; residential water included (0),
WiFi0. Rates remain explicitly configurable. R01/R09 per-person1875; R16 free caretaker; R17 fixed10000 rent due19,
water included. R08 move-in2026-11-30/deposit reminder2026-12-15. R03/R14 vacant; R06/R13 reserved;
R15 current Reymart with old R13 history retained; C03 vacant Salon configured15000.
R04 transient reported2500 and R06 reported1000 are context notes only, never generated receipts.

Sources verified for API conventions: [Supabase upsert](https://supabase.com/docs/reference/javascript/upsert),
[RLS](https://supabase.com/docs/guides/database/postgres/row-level-security),
[changelog](https://supabase.com/changelog.md) checked 2026-12-07; no relevant client API change adopted.
