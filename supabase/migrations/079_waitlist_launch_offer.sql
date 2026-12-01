-- Launch offer: everyone who confirmed their place on the waitlist gets
-- 3 months of Pro free. It starts the first time they sign in to the app
-- with that same, verified email, and each waitlist email can claim it once
-- (deleting the account and signing up again does not give it twice).
-- It uses the same code-Pro date as coupon codes, so it ends by itself and
-- never touches paid Pro. Switch it off with the app flag below.
BEGIN;

ALTER TABLE public.waitlist_signups
  ADD COLUMN IF NOT EXISTS offer_claimed_at timestamptz,
  ADD COLUMN IF NOT EXISTS offer_claimed_by uuid;

INSERT INTO public.app_flags (key, description, enabled) VALUES
  ('waitlist_launch_offer', 'Launch offer: confirmed waitlist emails get 3 months Pro on first sign-in', true)
ON CONFLICT (key) DO NOTHING;

-- Returns {"ok":true,"pro_until":...,"pro_days":90} or {"ok":false,"error":<reason>}.
-- Reasons: not_signed_in, off, email_not_verified, not_on_waitlist, already_claimed.
-- The apps call it once after sign-in; it is safe to call any number of times.
CREATE OR REPLACE FUNCTION public.claim_waitlist_offer()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_email text;
  v_verified boolean;
  v_row public.waitlist_signups%ROWTYPE;
  v_current timestamptz;
  v_until timestamptz;
  v_days constant integer := 90;
BEGIN
  IF v_user IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'not_signed_in'); END IF;
  IF NOT public.flag_enabled('waitlist_launch_offer') THEN RETURN jsonb_build_object('ok', false, 'error', 'off'); END IF;

  SELECT lower(u.email), u.email_confirmed_at IS NOT NULL INTO v_email, v_verified FROM auth.users u WHERE u.id = v_user;
  IF v_email IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'not_on_waitlist'); END IF;
  IF NOT v_verified THEN RETURN jsonb_build_object('ok', false, 'error', 'email_not_verified'); END IF;

  SELECT * INTO v_row FROM public.waitlist_signups WHERE email = v_email AND confirmed_at IS NOT NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'not_on_waitlist'); END IF;
  IF v_row.offer_claimed_at IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'already_claimed'); END IF;

  SELECT promo_pro_until INTO v_current FROM public.profiles WHERE id = v_user FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'not_signed_in'); END IF;
  v_until := greatest(now(), coalesce(v_current, now())) + make_interval(days => v_days);

  UPDATE public.waitlist_signups SET offer_claimed_at = now(), offer_claimed_by = v_user WHERE position = v_row.position;
  PERFORM set_config('ridentrack.promo_write', 'on', true);
  UPDATE public.profiles SET promo_pro_until = v_until WHERE id = v_user;
  PERFORM set_config('ridentrack.promo_write', 'off', true);

  RETURN jsonb_build_object('ok', true, 'pro_until', v_until, 'pro_days', v_days);
END;
$$;
REVOKE ALL ON FUNCTION public.claim_waitlist_offer() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_waitlist_offer() TO authenticated;

COMMIT;
