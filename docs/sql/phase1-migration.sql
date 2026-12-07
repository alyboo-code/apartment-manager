-- REVIEW ARTIFACT ONLY. Not executed, registered or authorized for production.
-- Run the WHOLE file in one privileged session only after the packet's separate approval.
-- Temporary snapshots can contain private data; do not export their contents or query logs.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- Freeze all seven tables during exact comparison; stop on contention, never kill clients.
LOCK TABLE public.rooms, public.bills IN ACCESS EXCLUSIVE MODE;
LOCK TABLE public.payments, public.expenses, public.maintenance, public.mortgages,
  public.settings IN SHARE MODE;

DO $guard$
DECLARE t text; c record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user
                 AND (rolsuper OR rolbypassrls)) THEN
    RAISE EXCEPTION 'Full-database snapshot requires an explicitly authorized bypass-RLS role';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
     AND ((table_name = 'rooms' AND column_name = 'management')
       OR (table_name = 'bills' AND column_name = 'arrangement'))) THEN
    RAISE EXCEPTION 'New column already exists: inspect drift; do not rerun or coerce';
  END IF;
  SELECT a.atttypid, a.attnotnull, pg_get_expr(d.adbin,d.adrelid) AS def
    INTO c FROM pg_attribute a LEFT JOIN pg_attrdef d
      ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE a.attrelid = 'public.rooms'::regclass AND a.attname = 'data' AND NOT a.attisdropped;
  IF NOT FOUND OR c.atttypid <> 'jsonb'::regtype OR c.attnotnull
     OR c.def IS DISTINCT FROM '''{}''::jsonb' THEN
    RAISE EXCEPTION 'rooms.data must remain nullable jsonb with literal {} default; inspect drift';
  END IF;
  FOREACH t IN ARRAY ARRAY['rooms','bills','payments','expenses','maintenance','mortgages','settings'] LOOP
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = format('public.%I',t)::regclass)
       OR (SELECT count(*) FROM pg_policy WHERE polrelid = format('public.%I',t)::regclass) <> 1
       OR NOT EXISTS (SELECT 1 FROM pg_policy p
         WHERE p.polrelid = format('public.%I',t)::regclass AND p.polcmd = '*'
           AND p.polpermissive AND p.polroles = ARRAY['authenticated'::regrole::oid]
           AND regexp_replace(pg_get_expr(p.polqual,p.polrelid),'[[:space:]()]','','g') = 'user_id=auth.uid'
           AND regexp_replace(pg_get_expr(p.polwithcheck,p.polrelid),'[[:space:]()]','','g') = 'user_id=auth.uid') THEN
      RAISE EXCEPTION 'Owner-only RLS contract differs on %; inspect without changing policies',t;
    END IF;
  END LOOP;
END $guard$;

CREATE TEMP TABLE phase1_before_rows (table_name text, row_value jsonb) ON COMMIT DROP;
CREATE TEMP TABLE phase1_before_schema (kind text, value jsonb) ON COMMIT DROP;

-- Full row values, not counts/hashes alone: includes all owners, rooms.data, orphan receipts.
DO $capture$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['rooms','bills','payments','expenses','maintenance','mortgages','settings'] LOOP
    EXECUTE format('INSERT INTO pg_temp.phase1_before_rows SELECT %L,to_jsonb(r) FROM public.%I r',t,t);
  END LOOP;
END $capture$;

-- Catalog values include owner/RLS/table ACLs, original column ACLs/defaults, policy roles and
-- expressions, constraints and index definitions. New-column-only attributes are excluded after.
INSERT INTO phase1_before_schema
SELECT 'table', jsonb_build_object('oid',c.oid,'owner',c.relowner,'rls',c.relrowsecurity,
  'force_rls',c.relforcerowsecurity,'acl',c.relacl)
FROM pg_class c WHERE c.oid IN ('public.rooms'::regclass,'public.bills'::regclass,
 'public.payments'::regclass,'public.expenses'::regclass,'public.maintenance'::regclass,
 'public.mortgages'::regclass,'public.settings'::regclass);
INSERT INTO phase1_before_schema
SELECT 'column', to_jsonb(a) || jsonb_build_object('default',pg_get_expr(d.adbin,d.adrelid))
FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
WHERE a.attrelid IN (SELECT (value->>'oid')::oid FROM phase1_before_schema WHERE kind='table')
 AND a.attnum>0 AND NOT a.attisdropped;

-- A separate INSERT is intentional: table snapshots must exist before these catalog queries.
INSERT INTO phase1_before_schema
SELECT 'policy',to_jsonb(p) FROM pg_policy p
 WHERE p.polrelid IN (SELECT (value->>'oid')::oid FROM phase1_before_schema WHERE kind='table')
UNION ALL SELECT 'constraint',to_jsonb(c) FROM pg_constraint c
 WHERE c.conrelid IN (SELECT (value->>'oid')::oid FROM phase1_before_schema WHERE kind='table')
UNION ALL SELECT 'index',to_jsonb(i) FROM pg_indexes i WHERE i.schemaname='public'
 AND i.tablename IN ('rooms','bills','payments','expenses','maintenance','mortgages','settings');

ALTER TABLE public.rooms ADD COLUMN management jsonb;
ALTER TABLE public.bills ADD COLUMN arrangement jsonb;

DO $verify$
DECLARE t text; col text; changed boolean; after_schema jsonb; before_schema jsonb;
BEGIN
  FOREACH t IN ARRAY ARRAY['rooms','bills','payments','expenses','maintenance','mortgages','settings'] LOOP
    col := CASE t WHEN 'rooms' THEN 'management' WHEN 'bills' THEN 'arrangement' ELSE NULL END;
    EXECUTE format($q$
      SELECT EXISTS (
        (SELECT row_value FROM pg_temp.phase1_before_rows WHERE table_name=%L
         EXCEPT ALL SELECT to_jsonb(r) - coalesce(string_to_array(%L, ','), ARRAY[]::text[]) FROM public.%I r)
        UNION ALL
        (SELECT to_jsonb(r) - coalesce(string_to_array(%L, ','), ARRAY[]::text[]) FROM public.%I r
         EXCEPT ALL SELECT row_value FROM pg_temp.phase1_before_rows WHERE table_name=%L))
      $q$,t,col,t,col,t,t) INTO changed;
    IF changed THEN RAISE EXCEPTION 'Original rows changed on %; rollback required',t; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM public.rooms WHERE management IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.bills WHERE arrangement IS NOT NULL)
     OR (SELECT count(*) FROM information_schema.columns WHERE table_schema='public'
       AND ((table_name='rooms' AND column_name='management') OR
            (table_name='bills' AND column_name='arrangement'))
       AND udt_name='jsonb' AND is_nullable='YES' AND column_default IS NULL) <> 2 THEN
    RAISE EXCEPTION 'New columns are not empty nullable jsonb without defaults';
  END IF;
  SELECT jsonb_agg(jsonb_build_array(kind,value) ORDER BY kind,value)
    INTO before_schema FROM phase1_before_schema;
  WITH table_oids AS (SELECT (value->>'oid')::oid AS id FROM phase1_before_schema WHERE kind='table'),
  schema_after AS (
    SELECT 'table' AS kind,jsonb_build_object('oid',c.oid,'owner',c.relowner,'rls',c.relrowsecurity,
     'force_rls',c.relforcerowsecurity,'acl',c.relacl) AS value FROM pg_class c WHERE c.oid IN (SELECT id FROM table_oids)
    UNION ALL SELECT 'column',to_jsonb(a) || jsonb_build_object('default',pg_get_expr(d.adbin,d.adrelid))
     FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
     WHERE a.attrelid IN (SELECT id FROM table_oids) AND a.attnum>0 AND NOT a.attisdropped
       AND NOT (a.attrelid='public.rooms'::regclass AND a.attname='management')
       AND NOT (a.attrelid='public.bills'::regclass AND a.attname='arrangement')
    UNION ALL SELECT 'policy',to_jsonb(p) FROM pg_policy p WHERE p.polrelid IN (SELECT id FROM table_oids)
    UNION ALL SELECT 'constraint',to_jsonb(c) FROM pg_constraint c WHERE c.conrelid IN (SELECT id FROM table_oids)
    UNION ALL SELECT 'index',to_jsonb(i) FROM pg_indexes i WHERE i.schemaname='public'
     AND i.tablename IN ('rooms','bills','payments','expenses','maintenance','mortgages','settings'))
  SELECT jsonb_agg(jsonb_build_array(kind,value) ORDER BY kind,value) INTO after_schema FROM schema_after;
  IF before_schema IS DISTINCT FROM after_schema THEN
    RAISE EXCEPTION 'Original column/security/constraint/index metadata changed; rollback required';
  END IF;
END $verify$;
COMMIT;
