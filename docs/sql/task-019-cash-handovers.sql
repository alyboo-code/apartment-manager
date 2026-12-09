-- TASK-019 / D-055: append-only cash handover records, isolated from the settings row.
-- Run once as postgres (or another privileged role) in one transaction. Rerun is refused.
-- Server-enforced rules:
--   * rows are owner-only (RLS) and insert-only: no UPDATE or DELETE grant to API roles, so a stale
--     phone or tab can never overwrite or remove a saved handover;
--   * saves of one account are serialized (transaction advisory lock), then the insert is refused if
--     any of its payments/expenses is already in another current handover of that account;
--   * a handover can be corrected once (unique supersedes); the corrected version stays stored.
-- Rollback (separate approval, only before any real handover is saved):
--   DROP TABLE public.cash_handovers; DROP FUNCTION public.cash_handover_check();
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF to_regclass('public.cash_handovers') IS NOT NULL THEN
    RAISE EXCEPTION 'public.cash_handovers already exists: inspect, do not rerun';
  END IF;
END $$;

CREATE TABLE public.cash_handovers (
  id         text PRIMARY KEY,
  user_id    uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  supersedes text REFERENCES public.cash_handovers(id),
  entry      jsonb NOT NULL CHECK (jsonb_typeof(entry) = 'object'
               AND jsonb_typeof(entry -> 'payments') = 'array' AND jsonb_typeof(entry -> 'expenses') = 'array'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX cash_handovers_one_correction ON public.cash_handovers (supersedes) WHERE supersedes IS NOT NULL;
CREATE INDEX cash_handovers_user_idx ON public.cash_handovers (user_id);

ALTER TABLE public.cash_handovers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner reads own handovers" ON public.cash_handovers
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "owner inserts own handovers" ON public.cash_handovers
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
REVOKE ALL ON public.cash_handovers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.cash_handovers TO authenticated;

CREATE FUNCTION public.cash_handover_check() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $fn$
DECLARE clash integer;
BEGIN
  -- One save at a time per account, so two devices cannot both pass the allocation check.
  PERFORM pg_advisory_xact_lock(hashtextextended('apt_cash_handovers:' || NEW.user_id::text, 0));
  IF NEW.supersedes IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.cash_handovers h WHERE h.id = NEW.supersedes AND h.user_id = NEW.user_id) THEN
      RAISE EXCEPTION 'Handover to correct was not found' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (SELECT 1 FROM public.cash_handovers h WHERE h.supersedes = NEW.supersedes) THEN
      RAISE EXCEPTION 'This handover was already corrected' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  SELECT count(*) INTO clash
  FROM public.cash_handovers h
  CROSS JOIN LATERAL (
    SELECT 'p:' || (x ->> 'id') AS k FROM jsonb_array_elements(h.entry -> 'payments') x
    UNION ALL SELECT 'e:' || (x ->> 'id') FROM jsonb_array_elements(h.entry -> 'expenses') x) taken
  WHERE h.user_id = NEW.user_id
    AND h.id IS DISTINCT FROM NEW.supersedes
    AND NOT EXISTS (SELECT 1 FROM public.cash_handovers s WHERE s.supersedes = h.id)
    AND taken.k IN (
      SELECT 'p:' || (x ->> 'id') FROM jsonb_array_elements(NEW.entry -> 'payments') x
      UNION ALL SELECT 'e:' || (x ->> 'id') FROM jsonb_array_elements(NEW.entry -> 'expenses') x);
  IF clash > 0 THEN
    RAISE EXCEPTION 'Already in another handover: % item(s)', clash USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.cash_handover_check() FROM PUBLIC;
CREATE TRIGGER cash_handover_check BEFORE INSERT ON public.cash_handovers
  FOR EACH ROW EXECUTE FUNCTION public.cash_handover_check();

NOTIFY pgrst, 'reload schema';
COMMIT;
