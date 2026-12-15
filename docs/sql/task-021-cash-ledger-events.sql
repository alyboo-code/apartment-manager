-- TASK-021: proposal only. No production execution authorized.
-- Append-only facts, not copies of source transactions. Register/apply only after independent review.
BEGIN;
SET LOCAL lock_timeout='5s';
CREATE TABLE public.cash_ledger_events (
 id text PRIMARY KEY,
 user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
 supersedes text REFERENCES public.cash_ledger_events(id),
 entry jsonb NOT NULL CHECK (jsonb_typeof(entry)='object'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX cash_ledger_one_correction ON public.cash_ledger_events(supersedes) WHERE supersedes IS NOT NULL;
CREATE INDEX cash_ledger_owner ON public.cash_ledger_events(user_id);
ALTER TABLE public.cash_ledger_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY ledger_owner_read ON public.cash_ledger_events FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));
CREATE POLICY ledger_owner_insert ON public.cash_ledger_events FOR INSERT TO authenticated WITH CHECK(user_id=(SELECT auth.uid()));
REVOKE ALL ON public.cash_ledger_events FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.cash_ledger_events TO authenticated;
CREATE FUNCTION public.cash_ledger_check() RETURNS trigger LANGUAGE plpgsql
SET search_path=public,pg_temp AS $fn$
DECLARE e jsonb:=NEW.entry; k text:=e->>'kind'; old jsonb; target numeric; spent numeric; payer text; source_table text; linked numeric;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('apt_cash_ledger:'||NEW.user_id::text,0));
 IF jsonb_typeof(e->'version') IS DISTINCT FROM 'number' OR e->>'version' IS DISTINCT FROM '1' OR k IS NULL OR k NOT IN ('opening','remittance','reimbursement','annotation','cancel') THEN RAISE EXCEPTION 'Invalid cash fact'; END IF;
 IF NEW.supersedes IS NOT NULL THEN
  SELECT entry INTO old FROM public.cash_ledger_events WHERE id=NEW.supersedes AND user_id=NEW.user_id;
  IF NOT FOUND OR EXISTS(SELECT 1 FROM public.cash_ledger_events WHERE supersedes=NEW.supersedes) THEN RAISE EXCEPTION 'Correction target unavailable'; END IF;
  IF coalesce(btrim(e->>'note'),'')='' THEN RAISE EXCEPTION 'Correction reason required'; END IF;
  IF k<>'cancel' AND (k IS DISTINCT FROM old->>'kind' OR e->>'sourceType' IS DISTINCT FROM old->>'sourceType' OR e->>'sourceId' IS DISTINCT FROM old->>'sourceId') THEN RAISE EXCEPTION 'Correction must retain purpose and source'; END IF;
 ELSIF k='cancel' THEN RAISE EXCEPTION 'Cancellation needs original'; END IF;
 IF k IN ('opening','remittance','reimbursement') THEN
  IF jsonb_typeof(e->'amount') IS DISTINCT FROM 'number' OR (e->>'amount')::numeric<0 OR (e->>'amount')::numeric<>round((e->>'amount')::numeric,2) OR (e->>'amount')::numeric>90071992547409.90 OR (k<>'opening' AND (e->>'amount')::numeric=0) THEN RAISE EXCEPTION 'Invalid cash amount'; END IF;
  IF e->>'date' IS NULL OR e->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR to_char((e->>'date')::date,'YYYY-MM-DD')<>e->>'date' THEN RAISE EXCEPTION 'Invalid actual date'; END IF;
 END IF;
 IF k IN ('opening','annotation') AND EXISTS(
  SELECT 1 FROM public.cash_ledger_events f WHERE f.user_id=NEW.user_id AND f.id IS DISTINCT FROM NEW.supersedes
   AND NOT EXISTS(SELECT 1 FROM public.cash_ledger_events n WHERE n.supersedes=f.id)
   AND f.entry->>'kind'=k AND CASE WHEN k='opening' THEN f.entry->>'date'=e->>'date'
     ELSE f.entry->>'sourceType'=e->>'sourceType' AND f.entry->>'sourceId'=e->>'sourceId' END
 ) THEN RAISE EXCEPTION 'Existing fact must be corrected, not duplicated'; END IF;
 IF k='annotation' THEN
  source_table:=CASE e->>'sourceType' WHEN 'payment' THEN 'payments' WHEN 'expense' THEN 'expenses' WHEN 'mortgage' THEN 'mortgages' END;
  IF source_table IS NOT NULL THEN
   EXECUTE format('SELECT amount FROM public.%I WHERE id=$1 AND user_id=$2',source_table) INTO target USING e->>'sourceId',NEW.user_id;
   IF target IS NULL THEN RAISE EXCEPTION 'Source not owned or missing'; END IF;
  ELSIF e->>'sourceType'='reported' THEN
   IF NOT EXISTS(SELECT 1 FROM public.cash_handovers h CROSS JOIN LATERAL (
    SELECT h.id||':collection:'||(i-1)::text AS key FROM jsonb_array_elements(coalesce(h.entry->'collections','[]')) WITH ORDINALITY c(v,i)
    UNION ALL SELECT h.id||':deduction:'||(i-1)::text FROM jsonb_array_elements(coalesce(h.entry->'deductions','[]')) WITH ORDINALITY d(v,i)
   ) l WHERE h.user_id=NEW.user_id AND l.key=e->>'sourceId'
     AND NOT EXISTS(SELECT 1 FROM public.cash_handovers newer WHERE newer.supersedes=h.id)) THEN RAISE EXCEPTION 'Reported line missing or superseded'; END IF;
  ELSE RAISE EXCEPTION 'Unknown source type'; END IF;
  IF e->>'dateStatus' IS NULL OR e->>'dateStatus' NOT IN ('source','confirmed','unknown') OR e->>'classification' IS NULL OR e->>'classification' NOT IN ('ordinary','deposit','depositRefund') OR (e?'payer' AND (e->>'payer' IS NULL OR e->>'payer' NOT IN ('unknown','apartment','personal'))) THEN RAISE EXCEPTION 'Invalid annotation'; END IF;
  IF (e?'sourceSnapshot' AND jsonb_typeof(e->'sourceSnapshot') IS DISTINCT FROM 'string') OR (e?'separateConfirmed' AND jsonb_typeof(e->'separateConfirmed') IS DISTINCT FROM 'boolean') OR (e?'separateSources' AND (jsonb_typeof(e->'separateSources') IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM jsonb_array_elements(e->'separateSources') v WHERE jsonb_typeof(v) IS DISTINCT FROM 'string'))) THEN RAISE EXCEPTION 'Invalid source confirmation'; END IF;
  IF (e->>'classification'='deposit' AND e->>'sourceType'<>'payment') OR (e->>'classification'='depositRefund' AND e->>'sourceType'<>'expense') THEN RAISE EXCEPTION 'Classification does not match source'; END IF;
  IF e->>'dateStatus'='confirmed' AND (e->>'date' IS NULL OR e->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR to_char((e->>'date')::date,'YYYY-MM-DD')<>e->>'date') THEN RAISE EXCEPTION 'Actual date required'; END IF;
  IF e?'linkId' THEN
   source_table:=CASE e->>'linkType' WHEN 'payment' THEN 'payments' WHEN 'expense' THEN 'expenses' WHEN 'mortgage' THEN 'mortgages' END;
   IF source_table IS NULL OR (e->>'sourceType'=e->>'linkType' AND e->>'sourceId'=e->>'linkId') THEN RAISE EXCEPTION 'Invalid linked source'; END IF;
   EXECUTE format('SELECT amount FROM public.%I WHERE id=$1 AND user_id=$2',source_table) INTO linked USING e->>'linkId',NEW.user_id;
   IF linked IS NULL THEN RAISE EXCEPTION 'Linked source not owned'; END IF;
   -- Links are reference deduplication only: expense -> mortgage or reported -> matching canonical type.
   IF NOT ((e->>'sourceType'='expense' AND e->>'linkType'='mortgage') OR (e->>'sourceType'='reported' AND ((e->>'sourceId' LIKE '%:collection:%' AND e->>'linkType'='payment') OR (e->>'sourceId' LIKE '%:deduction:%' AND e->>'linkType'='expense')))) THEN RAISE EXCEPTION 'Unsupported link direction'; END IF;
   IF EXISTS(SELECT 1 FROM public.cash_ledger_events f WHERE f.user_id=NEW.user_id AND f.entry->>'kind'='annotation' AND f.entry->>'linkType'=e->>'linkType' AND f.entry->>'linkId'=e->>'linkId' AND f.id IS DISTINCT FROM NEW.supersedes AND NOT EXISTS(SELECT 1 FROM public.cash_ledger_events n WHERE n.supersedes=f.id)) THEN RAISE EXCEPTION 'Canonical source already reconciled'; END IF;
  END IF;
  IF e->>'sourceType'='expense' AND e->>'payer' IS DISTINCT FROM 'personal' AND EXISTS(SELECT 1 FROM public.cash_ledger_events f WHERE f.user_id=NEW.user_id AND f.entry->>'kind'='reimbursement' AND f.entry->>'sourceId'=e->>'sourceId' AND NOT EXISTS(SELECT 1 FROM public.cash_ledger_events n WHERE n.supersedes=f.id)) THEN RAISE EXCEPTION 'Personal expense has reimbursements; correct them first'; END IF;
 END IF;
 IF k='reimbursement' THEN
  SELECT amount INTO target FROM public.expenses WHERE id=e->>'sourceId' AND user_id=NEW.user_id;
  SELECT f.entry->>'payer' INTO payer FROM public.cash_ledger_events f WHERE f.user_id=NEW.user_id AND f.entry->>'kind'='annotation' AND f.entry->>'sourceType'='expense' AND f.entry->>'sourceId'=e->>'sourceId' AND NOT EXISTS(SELECT 1 FROM public.cash_ledger_events n WHERE n.supersedes=f.id);
  IF target IS NULL OR payer IS DISTINCT FROM 'personal' THEN RAISE EXCEPTION 'Confirm personally funded expense first'; END IF;
  SELECT coalesce(sum((f.entry->>'amount')::numeric),0) INTO spent FROM public.cash_ledger_events f WHERE f.user_id=NEW.user_id AND f.id IS DISTINCT FROM NEW.supersedes AND f.entry->>'kind'='reimbursement' AND f.entry->>'sourceId'=e->>'sourceId' AND NOT EXISTS(SELECT 1 FROM public.cash_ledger_events n WHERE n.supersedes=f.id);
  IF spent+(e->>'amount')::numeric>target THEN RAISE EXCEPTION 'Reimbursement exceeds expense'; END IF;
 END IF;
 IF k='cancel' AND old->>'kind'='annotation' AND old->>'sourceType'='expense' AND EXISTS(SELECT 1 FROM public.cash_ledger_events f WHERE f.user_id=NEW.user_id AND f.entry->>'kind'='reimbursement' AND f.entry->>'sourceId'=old->>'sourceId' AND NOT EXISTS(SELECT 1 FROM public.cash_ledger_events n WHERE n.supersedes=f.id)) THEN RAISE EXCEPTION 'Correct reimbursements first'; END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.cash_ledger_check() FROM PUBLIC;
CREATE TRIGGER cash_ledger_check BEFORE INSERT ON public.cash_ledger_events FOR EACH ROW EXECUTE FUNCTION public.cash_ledger_check();
NOTIFY pgrst,'reload schema';
COMMIT;
