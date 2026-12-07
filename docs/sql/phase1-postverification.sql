-- Run immediately after the separately approved transaction, before clients/new metadata writes.
-- PRIVATE RESULTS: keep all outputs outside repository/vault/GitHub.
-- Run only with authorized read-only access; for whole-database checks use an authorized
-- privileged role. RLS-limited sessions cannot establish database-wide orphan/data totals.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '30s';

SELECT current_database(), current_user, version(), transaction_timestamp();
SELECT table_name,column_name,udt_name,is_nullable,column_default
FROM information_schema.columns WHERE table_schema='public'
 AND table_name IN ('rooms','bills','payments','expenses','maintenance','mortgages','settings')
ORDER BY table_name,ordinal_position;

-- Supply exact owner UUID privately; NULL deliberately returns no owner data. Do not guess email.
WITH params AS (SELECT NULL::uuid AS owner_id),
rows AS (
 SELECT 'rooms' AS table_name,to_jsonb(r) AS v FROM public.rooms r
 UNION ALL SELECT 'bills',to_jsonb(r) FROM public.bills r
 UNION ALL SELECT 'payments',to_jsonb(r) FROM public.payments r
 UNION ALL SELECT 'expenses',to_jsonb(r) FROM public.expenses r
 UNION ALL SELECT 'maintenance',to_jsonb(r) FROM public.maintenance r
 UNION ALL SELECT 'mortgages',to_jsonb(r) FROM public.mortgages r
 UNION ALL SELECT 'settings',to_jsonb(r) FROM public.settings r),
names AS (SELECT unnest(ARRAY['rooms','bills','payments','expenses','maintenance','mortgages','settings']) AS t)
SELECT n.t AS table_name,p.owner_id IS NOT NULL AS owner_parameter_supplied,
 count(r.v) AS owner_rows,
 CASE WHEN n.t='payments' THEN coalesce(sum((r.v->>'amount')::numeric),0) END AS payment_total
FROM params p CROSS JOIN names n LEFT JOIN rows r ON r.table_name=n.t
 AND (r.v->>'user_id')::uuid=p.owner_id GROUP BY n.t,p.owner_id ORDER BY n.t;

-- Global ID absence versus cross-owner ID match are intentionally separate.
SELECT 'bills_room' AS reference,
 count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM public.rooms r WHERE r.id=b."roomId")) AS missing_global,
 count(*) FILTER (WHERE EXISTS (SELECT 1 FROM public.rooms r WHERE r.id=b."roomId"
   AND r.user_id IS DISTINCT FROM b.user_id)) AS cross_owner
FROM public.bills b
UNION ALL SELECT 'payments_bill',
 count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM public.bills b WHERE b.id=p."billId")),
 count(*) FILTER (WHERE EXISTS (SELECT 1 FROM public.bills b WHERE b.id=p."billId"
   AND b.user_id IS DISTINCT FROM p.user_id)) FROM public.payments p
UNION ALL SELECT 'maintenance_room',
 count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM public.rooms r WHERE r.id=m."roomId")),
 count(*) FILTER (WHERE EXISTS (SELECT 1 FROM public.rooms r WHERE r.id=m."roomId"
   AND r.user_id IS DISTINCT FROM m.user_id)) FROM public.maintenance m;

SELECT count(*) AS all_rooms,
 count(*) FILTER (WHERE data IS NOT NULL AND data <> '{}'::jsonb) AS nonempty_data_rows,
 count(*) FILTER (WHERE data IS NULL) AS null_data_rows FROM public.rooms;
SELECT id,user_id,encode(sha256(convert_to(data::text,'UTF8')),'hex') AS data_sha256,
 data IS NULL AS data_is_sql_null FROM public.rooms ORDER BY user_id,id;

-- Existing-row fingerprints. Same query before/after; excludes only the two additive columns.
WITH rows AS (
 SELECT 'rooms' AS table_name,to_jsonb(r)-'management' AS v FROM public.rooms r
 UNION ALL SELECT 'bills',to_jsonb(r)-'arrangement' FROM public.bills r
 UNION ALL SELECT 'payments',to_jsonb(r) FROM public.payments r
 UNION ALL SELECT 'expenses',to_jsonb(r) FROM public.expenses r
 UNION ALL SELECT 'maintenance',to_jsonb(r) FROM public.maintenance r
 UNION ALL SELECT 'mortgages',to_jsonb(r) FROM public.mortgages r
 UNION ALL SELECT 'settings',to_jsonb(r) FROM public.settings r)
SELECT table_name,v->>'user_id' AS owner_id,v->>'id' AS row_id,
 encode(sha256(convert_to(v::text,'UTF8')),'hex') AS original_row_sha256
FROM rows ORDER BY table_name,owner_id,row_id;

SELECT c.relname,c.relowner::regrole AS owner,c.relrowsecurity,c.relforcerowsecurity,c.relacl
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'
 AND c.relname IN ('rooms','bills','payments','expenses','maintenance','mortgages','settings')
ORDER BY c.relname;
SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
FROM pg_policies WHERE schemaname='public'
 AND tablename IN ('rooms','bills','payments','expenses','maintenance','mortgages','settings')
ORDER BY tablename,policyname;
SELECT c.relname,a.attname,a.attacl
FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
WHERE c.relnamespace='public'::regnamespace AND a.attnum>0 AND NOT a.attisdropped
 AND c.relname IN ('rooms','bills','payments','expenses','maintenance','mortgages','settings')
ORDER BY c.relname,a.attnum;
SELECT table_name,grantor,grantee,privilege_type,is_grantable
FROM information_schema.table_privileges WHERE table_schema='public'
 AND table_name IN ('rooms','bills','payments','expenses','maintenance','mortgages','settings')
ORDER BY table_name,grantor,grantee,privilege_type;
SELECT c.conrelid::regclass AS relation,c.conname,c.contype,c.convalidated,
 pg_get_constraintdef(c.oid,true) AS definition FROM pg_constraint c
WHERE c.conrelid IN ('public.rooms'::regclass,'public.bills'::regclass,'public.payments'::regclass,
 'public.expenses'::regclass,'public.maintenance'::regclass,'public.mortgages'::regclass,'public.settings'::regclass)
ORDER BY c.conrelid::regclass::text,c.conname;

-- Both must be jsonb, nullable, no default; every existing value must still be SQL NULL.
SELECT count(*) FILTER (WHERE management IS NOT NULL) AS populated_management FROM public.rooms;
SELECT count(*) FILTER (WHERE arrangement IS NOT NULL) AS populated_arrangement FROM public.bills;
COMMIT;
