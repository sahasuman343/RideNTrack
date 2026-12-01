\set ON_ERROR_STOP on
-- Launch offer: a confirmed waitlist email gets 90 days of code Pro once, on
-- a verified account; unconfirmed, unverified and unknown emails get nothing.
RESET ROLE;
-- Supabase's auth.users has this column; the test stand-in may not.
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS email_confirmed_at timestamptz;
INSERT INTO auth.users (id, email, raw_user_meta_data, email_confirmed_at) VALUES
  ('f3300000-0000-4000-8000-000000000001', 'Offer.One@example.test', '{"username":"offer_one","display_name":"Offer One"}', now()),
  ('f3300000-0000-4000-8000-000000000002', 'offer2@example.test', '{"username":"offer_two","display_name":"Offer Two"}', now()),
  ('f3300000-0000-4000-8000-000000000003', 'offer3@example.test', '{"username":"offer_three","display_name":"Offer Three"}', NULL),
  ('f3300000-0000-4000-8000-000000000004', 'offer4@example.test', '{"username":"offer_four","display_name":"Offer Four"}', now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.waitlist_signups (email, name, confirmed_at) VALUES
  ('offer.one@example.test', 'One', now()),
  ('offer2@example.test', 'Two', NULL),
  ('offer3@example.test', 'Three', now());

DO $$ BEGIN
  IF has_function_privilege('anon', 'public.claim_waitlist_offer()', 'EXECUTE') THEN RAISE EXCEPTION 'anon can claim'; END IF;
END $$;

SET ROLE authenticated;
DO $$
DECLARE r jsonb; v_until timestamptz;
BEGIN
  -- Confirmed and verified (email case does not matter): 90 days, once.
  PERFORM set_config('request.jwt.claim.sub', 'f3300000-0000-4000-8000-000000000001', true);
  r := public.claim_waitlist_offer();
  IF NOT (r->>'ok')::boolean OR (r->>'pro_days')::int <> 90 THEN RAISE EXCEPTION 'confirmed rider got %', r; END IF;
  SELECT promo_pro_until INTO v_until FROM public.profiles WHERE id = auth.uid();
  IF v_until < now() + interval '89 days' OR v_until > now() + interval '91 days' THEN RAISE EXCEPTION 'wrong length %', v_until; END IF;
  IF public.claim_waitlist_offer()->>'error' <> 'already_claimed' THEN RAISE EXCEPTION 'claimed twice'; END IF;

  -- Signed up but never confirmed the waitlist email.
  PERFORM set_config('request.jwt.claim.sub', 'f3300000-0000-4000-8000-000000000002', true);
  IF public.claim_waitlist_offer()->>'error' <> 'not_on_waitlist' THEN RAISE EXCEPTION 'unconfirmed got the offer'; END IF;
  -- Account email not verified: someone could have typed another person's address.
  PERFORM set_config('request.jwt.claim.sub', 'f3300000-0000-4000-8000-000000000003', true);
  IF public.claim_waitlist_offer()->>'error' <> 'email_not_verified' THEN RAISE EXCEPTION 'unverified got the offer'; END IF;
  -- Not on the list at all.
  PERFORM set_config('request.jwt.claim.sub', 'f3300000-0000-4000-8000-000000000004', true);
  IF public.claim_waitlist_offer()->>'error' <> 'not_on_waitlist' THEN RAISE EXCEPTION 'stranger got the offer'; END IF;
  IF (SELECT promo_pro_until FROM public.profiles WHERE id = auth.uid()) IS NOT NULL THEN RAISE EXCEPTION 'stranger has code Pro'; END IF;
END $$;

-- Flag off: someone who joined while it was on still gets it; someone who joins after does not.
RESET ROLE;
UPDATE auth.users SET email_confirmed_at = now() WHERE id = 'f3300000-0000-4000-8000-000000000003';
UPDATE public.app_flags SET enabled = false WHERE key = 'waitlist_launch_offer';
INSERT INTO public.waitlist_signups (email, name, confirmed_at) VALUES ('offer4@example.test', 'Four', now());
SET ROLE authenticated;
DO $$ DECLARE r jsonb; BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'f3300000-0000-4000-8000-000000000003', true);
  r := public.claim_waitlist_offer();
  IF NOT (r->>'ok')::boolean THEN RAISE EXCEPTION 'earlier signup lost the offer when it was switched off: %', r; END IF;
  PERFORM set_config('request.jwt.claim.sub', 'f3300000-0000-4000-8000-000000000004', true);
  IF public.claim_waitlist_offer()->>'error' <> 'not_eligible' THEN RAISE EXCEPTION 'signup after switch-off got the offer'; END IF;
END $$;
RESET ROLE;
UPDATE public.app_flags SET enabled = true WHERE key = 'waitlist_launch_offer';
