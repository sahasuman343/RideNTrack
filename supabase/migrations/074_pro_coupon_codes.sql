-- Coupon codes that give Pro for a fixed number of days.
--
-- Code Pro is kept apart from paid Pro: it lives in profiles.promo_pro_until,
-- so a store purchase or cancellation never touches it and it never cancels a
-- paid plan. It ends by itself: every Pro check compares the date with now(),
-- so no scheduled job is needed.
--
-- Codes are made by the owner from the Supabase SQL editor (see
-- docs/features/pro-coupon-codes.md). Riders can only redeem them, through
-- redeem_pro_coupon(); they can never read the code list.
BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS promo_pro_until timestamptz;

-- Only the database (redeem_pro_coupon) may change promo_pro_until.
CREATE OR REPLACE FUNCTION public.protect_promo_pro_until() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role'
     AND current_setting('ridentrack.promo_write', true) IS DISTINCT FROM 'on'
     AND ((TG_OP = 'INSERT' AND NEW.promo_pro_until IS NOT NULL)
       OR (TG_OP = 'UPDATE' AND NEW.promo_pro_until IS DISTINCT FROM OLD.promo_pro_until)) THEN
    RAISE EXCEPTION 'Pro from a code is managed by the database' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.protect_promo_pro_until() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS protect_promo_pro_until ON public.profiles;
CREATE TRIGGER protect_promo_pro_until BEFORE INSERT OR UPDATE OF promo_pro_until ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_promo_pro_until();

CREATE TABLE IF NOT EXISTS public.pro_coupon_codes (
  code text PRIMARY KEY,
  pro_days integer NOT NULL,
  max_redemptions integer,               -- NULL = no limit
  redeem_by timestamptz,                 -- NULL = never stops working
  active boolean NOT NULL DEFAULT true,  -- set false to switch a code off early
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pro_coupon_code_shape CHECK (code ~ '^[A-Z0-9-]{4,32}$'),
  CONSTRAINT pro_coupon_days_range CHECK (pro_days BETWEEN 1 AND 3650),
  CONSTRAINT pro_coupon_max_positive CHECK (max_redemptions IS NULL OR max_redemptions > 0),
  CONSTRAINT pro_coupon_note_length CHECK (note IS NULL OR length(note) <= 200)
);

-- user_id goes NULL when a rider deletes their account: the personal link is
-- gone but the used place still counts against the code's cap.
CREATE TABLE IF NOT EXISTS public.pro_coupon_redemptions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code text NOT NULL REFERENCES public.pro_coupon_codes(code) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  redeemed_at timestamptz NOT NULL DEFAULT now(),
  pro_until timestamptz NOT NULL,
  CONSTRAINT pro_coupon_redemptions_once UNIQUE (code, user_id)
);

-- Wrong guesses, so one account cannot try codes endlessly.
CREATE TABLE IF NOT EXISTS public.pro_coupon_failed_attempts (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attempted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pro_coupon_failed_attempts_user ON public.pro_coupon_failed_attempts (user_id, attempted_at);

ALTER TABLE public.pro_coupon_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pro_coupon_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pro_coupon_failed_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pro_coupon_codes, public.pro_coupon_redemptions, public.pro_coupon_failed_attempts FROM PUBLIC, anon, authenticated;

-- Returns {"ok":true,"pro_until":...} or {"ok":false,"error":<reason>}.
-- Reasons: not_signed_in, too_many_attempts, invalid, expired, used_up, already_used.
-- It returns rather than raises so wrong guesses are still recorded.
CREATE OR REPLACE FUNCTION public.redeem_pro_coupon(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_code public.pro_coupon_codes%ROWTYPE;
  v_used integer;
  v_current timestamptz;
  v_until timestamptz;
  v_normalised text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
BEGIN
  IF v_user IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'not_signed_in'); END IF;

  -- One redeem at a time per rider, so parallel guesses cannot all slip under the limit.
  PERFORM pg_advisory_xact_lock(hashtextextended('redeem_pro_coupon:' || v_user::text, 0));

  IF (SELECT count(*) FROM public.pro_coupon_failed_attempts
       WHERE user_id = v_user AND attempted_at > now() - interval '1 hour') >= 10 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  END IF;

  -- Locked so two riders cannot both take the last place on a capped code.
  SELECT * INTO v_code FROM public.pro_coupon_codes WHERE code = v_normalised FOR UPDATE;
  IF NOT FOUND OR NOT v_code.active THEN
    INSERT INTO public.pro_coupon_failed_attempts (user_id) VALUES (v_user);
    RETURN jsonb_build_object('ok', false, 'error', 'invalid');
  END IF;
  IF v_code.redeem_by IS NOT NULL AND v_code.redeem_by < now() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'expired');
  END IF;
  IF EXISTS (SELECT 1 FROM public.pro_coupon_redemptions WHERE code = v_code.code AND user_id = v_user) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'already_used');
  END IF;
  IF v_code.max_redemptions IS NOT NULL THEN
    SELECT count(*) INTO v_used FROM public.pro_coupon_redemptions WHERE code = v_code.code;
    IF v_used >= v_code.max_redemptions THEN
      RETURN jsonb_build_object('ok', false, 'error', 'used_up');
    END IF;
  END IF;

  -- A second code adds its days on top of time still left.
  SELECT promo_pro_until INTO v_current FROM public.profiles WHERE id = v_user FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'not_signed_in'); END IF;
  v_until := greatest(now(), coalesce(v_current, now())) + make_interval(days => v_code.pro_days);

  INSERT INTO public.pro_coupon_redemptions (code, user_id, pro_until) VALUES (v_code.code, v_user, v_until);
  PERFORM set_config('ridentrack.promo_write', 'on', true);
  UPDATE public.profiles SET promo_pro_until = v_until WHERE id = v_user;
  PERFORM set_config('ridentrack.promo_write', 'off', true);

  RETURN jsonb_build_object('ok', true, 'pro_until', v_until, 'pro_days', v_code.pro_days);
END;
$$;
REVOKE ALL ON FUNCTION public.redeem_pro_coupon(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_pro_coupon(text) TO authenticated;

-- One place that says whether a rider has Pro: paid, or from a code still running.
CREATE OR REPLACE FUNCTION public.profile_has_pro(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_user_id
      AND (p.subscription_tier = 'pro_tourer' OR p.promo_pro_until > now())
  );
$$;
REVOKE ALL ON FUNCTION public.profile_has_pro(uuid) FROM PUBLIC, anon, authenticated;

-- Same as 058, with code Pro counted for the ride's host.
CREATE OR REPLACE FUNCTION public.ride_has_pro_access(p_ride_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.flag_enabled('beta_free_pro')
  OR EXISTS (
    SELECT 1
    FROM public.rides r
    WHERE r.id = p_ride_id
      AND public.profile_has_pro(r.admin_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.trip_passes tp
    WHERE tp.ride_id = p_ride_id
      AND tp.status = 'active'
  )
  OR EXISTS (
    SELECT 1
    FROM public.rides r
    WHERE r.id = p_ride_id AND r.club_id IS NOT NULL AND public.club_plan_active(r.club_id)
  );
$$;

-- Same as 058, with code Pro counted.
CREATE OR REPLACE FUNCTION public.enforce_active_trip_limit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_limit integer;
BEGIN
  IF NEW.status IN ('completed', 'archived') THEN RETURN NEW; END IF;
  SELECT CASE WHEN public.profile_has_pro(p.id) OR public.flag_enabled('beta_free_pro') THEN 100 ELSE 5 END
    INTO v_limit FROM public.profiles p WHERE p.id = NEW.admin_id;
  IF v_limit IS NOT NULL AND (
    SELECT count(*) FROM public.rides r
    WHERE r.admin_id = NEW.admin_id AND r.id <> NEW.id
      AND r.status NOT IN ('completed', 'archived')
  ) >= v_limit THEN
    RAISE EXCEPTION 'Active trip limit reached for your plan' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enforce_active_trip_limit() FROM PUBLIC, anon, authenticated;

COMMIT;
