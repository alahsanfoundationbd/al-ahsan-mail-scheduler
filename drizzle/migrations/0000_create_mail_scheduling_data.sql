CREATE TABLE public.app_user_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  connector_id text NOT NULL,
  connection_key_ciphertext text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, connector_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_user_connections TO service_role;
ALTER TABLE public.app_user_connections ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.email_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  recipients text[] NOT NULL,
  subject text NOT NULL,
  message_body text NOT NULL,
  frequency text NOT NULL CHECK (frequency IN ('once', 'daily', 'weekly', 'monthly')),
  scheduled_at timestamptz NOT NULL,
  next_send_at timestamptz,
  end_at timestamptz,
  max_occurrences integer,
  completed_occurrences integer NOT NULL DEFAULT 0,
  schedule_version integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT email_plans_recipients_nonempty CHECK (cardinality(recipients) > 0),
  CONSTRAINT email_plans_name_nonempty CHECK (length(trim(name)) > 0),
  CONSTRAINT email_plans_subject_nonempty CHECK (length(trim(subject)) > 0),
  CONSTRAINT email_plans_body_nonempty CHECK (length(trim(message_body)) > 0),
  CONSTRAINT email_plans_positive_max_occurrences CHECK (max_occurrences IS NULL OR max_occurrences > 0),
  CONSTRAINT email_plans_schedule_version_positive CHECK (schedule_version > 0),
  CONSTRAINT email_plans_completed_nonnegative CHECK (completed_occurrences >= 0)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_plans TO authenticated;
GRANT ALL ON public.email_plans TO service_role;
ALTER TABLE public.email_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY email_plans_select_own ON public.email_plans FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY email_plans_insert_own ON public.email_plans FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY email_plans_update_own ON public.email_plans FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY email_plans_delete_own ON public.email_plans FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);
CREATE INDEX email_plans_due_idx ON public.email_plans (next_send_at) WHERE status = 'active';
CREATE INDEX email_plans_user_updated_idx ON public.email_plans (user_id, updated_at DESC);

CREATE TABLE public.email_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  plan_id uuid NOT NULL REFERENCES public.email_plans(id) ON DELETE CASCADE,
  schedule_version integer NOT NULL,
  occurrence_number integer NOT NULL,
  recipient_email text NOT NULL,
  subject text NOT NULL,
  message_body text NOT NULL,
  message_id text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  sending_started_at timestamptz,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT email_deliveries_positive_occurrence CHECK (occurrence_number > 0),
  CONSTRAINT email_deliveries_nonnegative_attempts CHECK (attempts >= 0),
  CONSTRAINT email_deliveries_once_per_recipient UNIQUE (plan_id, schedule_version, occurrence_number, recipient_email)
);
GRANT SELECT ON public.email_deliveries TO authenticated;
GRANT ALL ON public.email_deliveries TO service_role;
ALTER TABLE public.email_deliveries ENABLE ROW LEVEL SECURITY;
CREATE POLICY email_deliveries_select_own ON public.email_deliveries FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE INDEX email_deliveries_due_idx ON public.email_deliveries (next_attempt_at, created_at) WHERE status IN ('pending', 'failed');
CREATE INDEX email_deliveries_user_created_idx ON public.email_deliveries (user_id, created_at DESC);
CREATE INDEX email_deliveries_plan_idx ON public.email_deliveries (plan_id, created_at DESC);

CREATE TABLE public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  event_type text NOT NULL,
  message text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.activity_logs TO authenticated;
GRANT ALL ON public.activity_logs TO service_role;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY activity_logs_select_own ON public.activity_logs FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY activity_logs_insert_own ON public.activity_logs FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE INDEX activity_logs_user_created_idx ON public.activity_logs (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.claim_due_email_plans(p_limit integer DEFAULT 25)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  plan_row public.email_plans%ROWTYPE;
  occurrence integer;
  next_due timestamptz;
  local_due timestamp;
  local_month_start timestamp;
  next_month_day integer;
  processed integer := 0;
BEGIN
  FOR plan_row IN
    SELECT * FROM public.email_plans
    WHERE status = 'active' AND next_send_at IS NOT NULL AND next_send_at <= now()
    ORDER BY next_send_at, id
    FOR UPDATE SKIP LOCKED
    LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 25), 100))
  LOOP
    IF plan_row.end_at IS NOT NULL AND plan_row.next_send_at > plan_row.end_at THEN
      UPDATE public.email_plans SET status = 'completed', next_send_at = NULL, updated_at = now() WHERE id = plan_row.id;
      CONTINUE;
    END IF;

    occurrence := plan_row.completed_occurrences + 1;
    INSERT INTO public.email_deliveries (
      user_id, plan_id, schedule_version, occurrence_number, recipient_email,
      subject, message_body, message_id, status, attempts, next_attempt_at
    )
    SELECT
      plan_row.user_id, plan_row.id, plan_row.schedule_version, occurrence,
      lower(trim(recipient)), plan_row.subject, plan_row.message_body,
      '<' || replace(gen_random_uuid()::text, '-', '') || '@mail.al-ahsan.local>',
      'pending', 0, plan_row.next_send_at
    FROM unnest(plan_row.recipients) AS recipient
    ON CONFLICT (plan_id, schedule_version, occurrence_number, recipient_email) DO NOTHING;

    next_due := NULL;
    IF plan_row.frequency = 'daily' THEN
      next_due := plan_row.next_send_at + interval '1 day';
    ELSIF plan_row.frequency = 'weekly' THEN
      next_due := plan_row.next_send_at + interval '7 days';
    ELSIF plan_row.frequency = 'monthly' THEN
      local_due := plan_row.next_send_at AT TIME ZONE 'Asia/Dhaka';
      local_month_start := date_trunc('month', local_due) + interval '1 month';
      next_month_day := LEAST(
        EXTRACT(day FROM local_due)::integer,
        EXTRACT(day FROM (local_month_start + interval '2 months - 1 day'))::integer
      );
      next_due := ((local_month_start::date + (next_month_day - 1) + local_due::time) AT TIME ZONE 'Asia/Dhaka');
    END IF;

    UPDATE public.email_plans
    SET
      completed_occurrences = occurrence,
      next_send_at = CASE
        WHEN next_due IS NULL THEN NULL
        WHEN plan_row.max_occurrences IS NOT NULL AND occurrence >= plan_row.max_occurrences THEN NULL
        WHEN plan_row.end_at IS NOT NULL AND next_due > plan_row.end_at THEN NULL
        ELSE next_due
      END,
      status = CASE
        WHEN next_due IS NULL THEN 'completed'
        WHEN plan_row.max_occurrences IS NOT NULL AND occurrence >= plan_row.max_occurrences THEN 'completed'
        WHEN plan_row.end_at IS NOT NULL AND next_due > plan_row.end_at THEN 'completed'
        ELSE 'active'
      END,
      updated_at = now()
    WHERE id = plan_row.id;

    INSERT INTO public.activity_logs (user_id, event_type, message, details)
    VALUES (
      plan_row.user_id,
      'queued',
      'নির্ধারিত ইমেইল পাঠানোর সারিতে যোগ হয়েছে',
      jsonb_build_object('plan_id', plan_row.id, 'occurrence', occurrence, 'recipient_count', cardinality(plan_row.recipients))
    );
    processed := processed + 1;
  END LOOP;
  RETURN processed;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_due_email_plans(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_email_plans(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.retry_failed_email_deliveries(p_plan_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  affected integer;
  current_user_id uuid := auth.uid();
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.email_deliveries
  SET status = 'pending', attempts = 0, next_attempt_at = now(), last_error = NULL,
      sending_started_at = NULL, updated_at = now()
  WHERE user_id = current_user_id AND plan_id = p_plan_id AND status = 'failed';
  GET DIAGNOSTICS affected = ROW_COUNT;

  IF affected > 0 THEN
    INSERT INTO public.activity_logs (user_id, event_type, message, details)
    VALUES (current_user_id, 'retry', 'ব্যর্থ ইমেইলগুলো আবার পাঠানোর সারিতে দেওয়া হয়েছে', jsonb_build_object('plan_id', p_plan_id, 'count', affected));
  END IF;
  RETURN affected;
END;
$$;
REVOKE ALL ON FUNCTION public.retry_failed_email_deliveries(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.retry_failed_email_deliveries(uuid) TO authenticated, service_role;