-- ============================================================================
-- Task Force Bruno / Wildcat Welfare Portal — Reliability, Atomicity & Indexes
-- Run once in Supabase Dashboard -> SQL Editor (idempotent / safe to re-run)
-- ============================================================================

-- 1. Ensure consistent service_role RLS policy on volunteer_applications
ALTER TABLE public.volunteer_applications ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'volunteer_applications'
      AND policyname = 'Backend service role access'
  ) THEN
    CREATE POLICY "Backend service role access"
      ON public.volunteer_applications
      FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

-- 2. Persistent staff mutation audit log table
CREATE TABLE IF NOT EXISTS public.audit_logs (
  audit_id bigserial PRIMARY KEY,
  actor_email text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'audit_logs'
      AND policyname = 'Backend service role access'
  ) THEN
    CREATE POLICY "Backend service role access"
      ON public.audit_logs
      FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

-- 3. Composite & partial indexes on hot filter/sort columns
CREATE INDEX IF NOT EXISTS idx_pets_active_created
  ON public.pets (created_at DESC)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_pets_pet_id_lower
  ON public.pets (lower(pet_id));

CREATE INDEX IF NOT EXISTS idx_medical_records_pet_date
  ON public.medical_records (pet_id, log_date DESC);

CREATE INDEX IF NOT EXISTS idx_vaccination_logs_pet_date
  ON public.vaccination_logs (pet_id, administered_date DESC);

CREATE INDEX IF NOT EXISTS idx_adoption_apps_pet_status
  ON public.adoption_applications (pet_id, application_status);

CREATE INDEX IF NOT EXISTS idx_adoption_apps_email
  ON public.adoption_applications (email);

CREATE INDEX IF NOT EXISTS idx_animal_sightings_status_logged
  ON public.animal_sightings (status, logged_at DESC);

CREATE INDEX IF NOT EXISTS idx_animal_sightings_reporter
  ON public.animal_sightings (reporter_email, logged_at DESC);

CREATE INDEX IF NOT EXISTS idx_feed_likes_feed_user
  ON public.feed_likes (feed_id, user_email);

CREATE INDEX IF NOT EXISTS idx_feed_comments_feed_created
  ON public.feed_comments (feed_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_volunteer_apps_email_status
  ON public.volunteer_applications (email, status);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created
  ON public.audit_logs (created_at DESC);

-- 4. Atomic adoption approval RPC with row-level lock on pets (prevents race conditions)
CREATE OR REPLACE FUNCTION public.approve_adoption_application(
  p_application_id bigint,
  p_staff_email text DEFAULT 'mdc.operations@cit.edu'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
  v_app record;
  v_pet record;
  v_updated_app jsonb;
BEGIN
  SELECT * INTO v_app
  FROM public.adoption_applications
  WHERE application_id = p_application_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Adoption application not found';
  END IF;

  SELECT pet_id, name, primary_image, adoption_status
  INTO v_pet
  FROM public.pets
  WHERE pet_id = v_app.pet_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected animal record was not found';
  END IF;

  IF lower(coalesce(v_pet.adoption_status, '')) = 'adopted' THEN
    RAISE EXCEPTION 'This companion has already been placed with an approved applicant.';
  END IF;

  UPDATE public.adoption_applications
  SET application_status = 'Approved'
  WHERE application_id = p_application_id
  RETURNING to_jsonb(public.adoption_applications.*) INTO v_updated_app;

  UPDATE public.pets
  SET adoption_status = 'Adopted'
  WHERE pet_id = v_app.pet_id;

  -- Close competing pending applications for the same pet
  BEGIN
    UPDATE public.adoption_applications
    SET application_status = 'Closed - Pet Placed'
    WHERE pet_id = v_app.pet_id
      AND application_status = 'Pending'
      AND application_id <> p_application_id;
  EXCEPTION WHEN check_violation THEN
    UPDATE public.adoption_applications
    SET application_status = 'Denied'
    WHERE pet_id = v_app.pet_id
      AND application_status = 'Pending'
      AND application_id <> p_application_id;
  END;

  INSERT INTO public.campus_announcements (title, content, author_email, image_url)
  VALUES (
    format('Adoption Confirmed: %s Found a Forever Home!', coalesce(v_pet.name, 'A companion')),
    format('Great news! The adoption application for %s (%s) has been approved by MDC staff.', coalesce(v_pet.name, 'this companion'), v_app.pet_id),
    coalesce(nullif(trim(p_staff_email), ''), 'mdc.operations@cit.edu'),
    v_pet.primary_image
  );

  INSERT INTO public.audit_logs (actor_email, action, entity_type, entity_id, details)
  VALUES (
    coalesce(nullif(trim(p_staff_email), ''), 'mdc.operations@cit.edu'),
    'APPROVE_ADOPTION',
    'adoption_application',
    p_application_id::text,
    jsonb_build_object('pet_id', v_app.pet_id, 'applicant_email', v_app.email)
  );

  RETURN v_updated_app;
END;
$function$;

REVOKE ALL ON FUNCTION public.approve_adoption_application(bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_adoption_application(bigint, text) TO service_role;
