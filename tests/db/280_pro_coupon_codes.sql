\set ON_ERROR_STOP on
-- Pro coupon codes: riders redeem, never read codes; code Pro counts as Pro,
-- stacks, ends by itself and never touches the paid tier.
RESET ROLE;
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('f2800000-0000-4000-8000-000000000001', 'coupon1@example.test', '{"username":"coupon_one","display_name":"Coupon One"}'),
  ('f2800000-0000-4000-8000-000000000002', 'coupon2@example.test', '{"username":"coupon_two","display_name":"Coupon Two"}'),
  ('f2800000-0000-4000-8000-000000000003', 'coupon3@example.test', '{"username":"coupon_three","display_name":"Coupon Three"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.pro_coupon_codes (code, pro_days, max_redemptions, redeem_by, note) VALUES
  ('RIDE90', 90, 2, now() + interval '30 days', 'test'),
  ('ONEMORE', 30, NULL, NULL, NULL),
  ('OLDCODE', 30, NULL, now() - interval '1 day', NULL),
  ('OFFCODE', 30, NULL, NULL, NULL);
UPDATE public.pro_coupon_codes SET active = false WHERE code = 'OFFCODE';

DO $$ BEGIN
  IF has_function_privilege('anon', 'public.redeem_pro_coupon(text)', 'EXECUTE') THEN RAISE EXCEPTION 'anon can redeem'; END IF;
  IF NOT has_function_privilege('authenticated', 'public.redeem_pro_coupon(text)', 'EXECUTE') THEN RAISE EXCEPTION 'riders cannot redeem'; END IF;
  IF has_function_privilege('authenticated', 'public.profile_has_pro(uuid)', 'EXECUTE') THEN RAISE EXCEPTION 'riders can call profile_has_pro'; END IF;
END $$;

SET ROLE authenticated;
DO $$
DECLARE r jsonb; v_ride uuid; v_until timestamptz;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'f2800000-0000-4000-8000-000000000001', true);
  v_ride := public.create_trip_plan(
    '{"name":"Coupon fixture","trip_type":"group","visibility":"private","origin":"A","destination":"B","origin_coords":[77,12],"destination_coords":[78,13]}'::jsonb,
    '[{"sequence":0,"waypoint_type":"origin","name":"A","latitude":12,"longitude":77},{"sequence":1,"waypoint_type":"destination","name":"B","latitude":13,"longitude":78}]'::jsonb, '[]'::jsonb, NULL);
  PERFORM set_config('test.coupon_ride', v_ride::text, false);

  -- Riders can neither see codes nor give themselves code Pro directly.
  IF (SELECT count(*) FROM public.pro_coupon_codes) > 0 THEN RAISE EXCEPTION 'riders can read coupon codes'; END IF;
  BEGIN
    INSERT INTO public.pro_coupon_redemptions (code, user_id, pro_until) VALUES ('ONEMORE', auth.uid(), now() + interval '1 year');
    RAISE EXCEPTION 'rider wrote a redemption';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE public.profiles SET promo_pro_until = now() + interval '1 year' WHERE id = auth.uid();
    RAISE EXCEPTION 'rider set promo_pro_until directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  IF (public.redeem_pro_coupon('NOPE'))->>'error' <> 'invalid' THEN RAISE EXCEPTION 'unknown code accepted'; END IF;
  IF (public.redeem_pro_coupon('OFFCODE'))->>'error' <> 'invalid' THEN RAISE EXCEPTION 'switched-off code accepted'; END IF;
  IF (public.redeem_pro_coupon('OLDCODE'))->>'error' <> 'expired' THEN RAISE EXCEPTION 'expired code accepted'; END IF;

  -- Lower case and spaces are fine.
  r := public.redeem_pro_coupon(' ride 90 ');
  IF NOT (r->>'ok')::boolean THEN RAISE EXCEPTION 'valid code refused: %', r; END IF;
  v_until := (r->>'pro_until')::timestamptz;
  IF v_until < now() + interval '89 days' OR v_until > now() + interval '91 days' THEN RAISE EXCEPTION 'wrong Pro length: %', v_until; END IF;
  IF (public.redeem_pro_coupon('RIDE90'))->>'error' <> 'already_used' THEN RAISE EXCEPTION 'same code used twice'; END IF;

  -- A second code stacks on top.
  r := public.redeem_pro_coupon('onemore');
  IF (r->>'pro_until')::timestamptz < v_until + interval '29 days' THEN RAISE EXCEPTION 'second code did not stack: %', r; END IF;
END $$;
RESET ROLE;

DO $$ BEGIN
  IF NOT public.ride_has_pro_access(current_setting('test.coupon_ride')::uuid) THEN RAISE EXCEPTION 'code Pro did not unlock the ride'; END IF;
  IF (SELECT subscription_tier FROM public.profiles WHERE id = 'f2800000-0000-4000-8000-000000000001') = 'pro_tourer' THEN RAISE EXCEPTION 'code changed the paid tier'; END IF;
END $$;

-- Capped at two riders.
SET ROLE authenticated;
DO $$ BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'f2800000-0000-4000-8000-000000000002', true);
  IF NOT ((public.redeem_pro_coupon('RIDE90'))->>'ok')::boolean THEN RAISE EXCEPTION 'second rider refused'; END IF;
  PERFORM set_config('request.jwt.claim.sub', 'f2800000-0000-4000-8000-000000000003', true);
  IF (public.redeem_pro_coupon('RIDE90'))->>'error' <> 'used_up' THEN RAISE EXCEPTION 'cap not enforced'; END IF;
END $$;

-- Ten wrong guesses an hour, then it stops checking.
DO $$
DECLARE i int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'f2800000-0000-4000-8000-000000000003', true);
  FOR i IN 1..10 LOOP PERFORM public.redeem_pro_coupon('GUESS' || i); END LOOP;
  IF (public.redeem_pro_coupon('ONEMORE'))->>'error' <> 'too_many_attempts' THEN RAISE EXCEPTION 'guessing not limited'; END IF;
END $$;
RESET ROLE;

-- Once the date passes, Pro ends with no job running.
DO $$ BEGIN
  PERFORM set_config('ridentrack.promo_write', 'on', true);
  UPDATE public.profiles SET promo_pro_until = now() - interval '1 minute' WHERE id = 'f2800000-0000-4000-8000-000000000001';
  PERFORM set_config('ridentrack.promo_write', 'off', true);
  IF public.ride_has_pro_access(current_setting('test.coupon_ride')::uuid) THEN RAISE EXCEPTION 'Pro stayed after the code ran out'; END IF;
END $$;

-- Deleting an account keeps its used place on a capped code.
DELETE FROM auth.users WHERE id = 'f2800000-0000-4000-8000-000000000002';
DO $$ BEGIN
  IF (SELECT count(*) FROM public.pro_coupon_redemptions WHERE code = 'RIDE90') <> 2 THEN RAISE EXCEPTION 'account deletion freed a place on a capped code'; END IF;
END $$;
