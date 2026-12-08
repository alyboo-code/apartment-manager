-- REVIEW ARTIFACT ONLY (TASK-015). Not executed, registered or authorized for production.
-- Run after docs/sql/phase1-migration.sql has committed, and BEFORE any account configuration,
-- in one privileged session, as a separately approved change.
--
-- Purpose: an outdated app (for example the current production client 8dec264, an app left open,
-- or an old queued offline write) must not overwrite Phase 1 arrangements, arrangement bills,
-- their payments, or the Phase 1 starting-balance baseline. Clients from TASK-015 onward extend the
-- X-Client-Info header (already sent and CORS-allowed by supabase-js) with apt-manager-phase1/<n>.
-- API writes that touch protected rows without generation >= 1 are rejected; the app shows its
-- red "NOT saved" warning and keeps the write queued. Unmanaged legacy rows are not affected.
-- Privileged SQL sessions (no request.jwt.claims) are not gated. The marker is a version signal
-- against stale clients, not an authentication control: RLS still enforces ownership.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $guard$
BEGIN
  IF (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public'
      AND ((table_name = 'rooms' AND column_name = 'management')
        OR (table_name = 'bills' AND column_name = 'arrangement'))) <> 2 THEN
    RAISE EXCEPTION 'Run phase1-migration.sql first: Phase 1 columns are missing';
  END IF;
  IF to_regproc('public.apt_phase1_stale_client_guard') IS NOT NULL
     OR EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'apt_phase1_stale_client_guard') THEN
    RAISE EXCEPTION 'Stale-client guard already exists: inspect; do not rerun or replace blindly';
  END IF;
END $guard$;

CREATE FUNCTION public.apt_phase1_stale_client_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $fn$
DECLARE
  info text;
  generation int;
  protected boolean := false;
  room_id text;
  bill_id text;
  owner uuid;
BEGIN
  -- Only API requests are gated; privileged/maintenance SQL sessions carry no JWT claims.
  IF coalesce(current_setting('request.jwt.claims', true), '') = '' THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  info := coalesce(current_setting('request.headers', true), '{}')::jsonb ->> 'x-client-info';
  generation := coalesce(substring(coalesce(info, '') FROM 'apt-manager-phase1/([0-9]+)')::int, 0);
  IF generation >= 1 THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  IF TG_TABLE_NAME = 'rooms' THEN
    IF TG_OP <> 'INSERT' AND OLD.management IS NOT NULL THEN protected := true; END IF;
    IF TG_OP <> 'DELETE' AND NEW.management IS NOT NULL THEN protected := true; END IF;
  ELSIF TG_TABLE_NAME = 'bills' THEN
    IF TG_OP <> 'INSERT' THEN
      IF OLD.arrangement IS NOT NULL THEN protected := true; END IF;
      room_id := OLD."roomId"; owner := OLD.user_id;
      IF EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_id AND r.user_id = owner
                 AND r.management IS NOT NULL) THEN protected := true; END IF;
    END IF;
    IF TG_OP <> 'DELETE' THEN
      IF NEW.arrangement IS NOT NULL THEN protected := true; END IF;
      room_id := NEW."roomId"; owner := NEW.user_id;
      IF EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_id AND r.user_id = owner
                 AND r.management IS NOT NULL) THEN protected := true; END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'payments' THEN
    IF TG_OP <> 'INSERT' THEN
      bill_id := OLD."billId"; owner := OLD.user_id;
      IF EXISTS (SELECT 1 FROM public.bills b LEFT JOIN public.rooms r ON r.id = b."roomId" AND r.user_id = b.user_id
                 WHERE b.id = bill_id AND b.user_id = owner
                   AND (b.arrangement IS NOT NULL OR r.management IS NOT NULL)) THEN protected := true; END IF;
    END IF;
    IF TG_OP <> 'DELETE' THEN
      bill_id := NEW."billId"; owner := NEW.user_id;
      IF EXISTS (SELECT 1 FROM public.bills b LEFT JOIN public.rooms r ON r.id = b."roomId" AND r.user_id = b.user_id
                 WHERE b.id = bill_id AND b.user_id = owner
                   AND (b.arrangement IS NOT NULL OR r.management IS NOT NULL)) THEN protected := true; END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'settings' THEN
    -- An upsert fires BEFORE INSERT first; an existing row is judged by the UPDATE branch below.
    IF TG_OP = 'INSERT' AND NEW.config ? 'phase1Baseline' THEN
      owner := NEW.user_id;
      IF NOT EXISTS (SELECT 1 FROM public.settings s WHERE s.user_id = owner) THEN protected := true; END IF;
    END IF;
    IF TG_OP = 'DELETE' AND OLD.config ? 'phase1Baseline' THEN protected := true; END IF;
    IF TG_OP = 'UPDATE' AND (OLD.config -> 'phase1Baseline') IS DISTINCT FROM (NEW.config -> 'phase1Baseline') THEN
      protected := true;
    END IF;
  END IF;

  IF protected THEN
    RAISE EXCEPTION 'Outdated Apartment Manager version: reload the app to update. Nothing was saved.'
      USING ERRCODE = 'P0001',
            HINT = 'Phase 1 arrangements can only be changed from the current app version.';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $fn$;

REVOKE ALL ON FUNCTION public.apt_phase1_stale_client_guard() FROM PUBLIC;

CREATE TRIGGER apt_phase1_stale_client_guard BEFORE INSERT OR UPDATE OR DELETE ON public.rooms
  FOR EACH ROW EXECUTE FUNCTION public.apt_phase1_stale_client_guard();
CREATE TRIGGER apt_phase1_stale_client_guard BEFORE INSERT OR UPDATE OR DELETE ON public.bills
  FOR EACH ROW EXECUTE FUNCTION public.apt_phase1_stale_client_guard();
CREATE TRIGGER apt_phase1_stale_client_guard BEFORE INSERT OR UPDATE OR DELETE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.apt_phase1_stale_client_guard();
CREATE TRIGGER apt_phase1_stale_client_guard BEFORE INSERT OR UPDATE OR DELETE ON public.settings
  FOR EACH ROW EXECUTE FUNCTION public.apt_phase1_stale_client_guard();

DO $verify$
BEGIN
  IF (SELECT count(*) FROM pg_trigger WHERE tgname = 'apt_phase1_stale_client_guard' AND NOT tgisinternal) <> 4 THEN
    RAISE EXCEPTION 'Expected exactly four guard triggers; rollback required';
  END IF;
END $verify$;
COMMIT;

-- Schema-only rollback (no data change), only with separate approval:
--   DROP TRIGGER apt_phase1_stale_client_guard ON public.rooms;    (and bills, payments, settings)
--   DROP FUNCTION public.apt_phase1_stale_client_guard();
-- Future minimum-version bump: replace the generation threshold together with APT_CLIENT_GENERATION.
