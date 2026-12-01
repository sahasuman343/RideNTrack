\set ON_ERROR_STOP on
-- Ride now: one call starts a live, open-ended ride; a retry returns the same
-- ride; a solo rider's SOS still reaches their emergency contact.
RESET ROLE;
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('f2900000-0000-4000-8000-000000000001', 'ridenow1@example.test', '{"username":"ride_now_one","display_name":"Ride Now One"}'),
  ('f2900000-0000-4000-8000-000000000002', 'ridenow2@example.test', '{"username":"ride_now_two","display_name":"Ride Now Two"}')
ON CONFLICT (id) DO NOTHING;

DO $$ BEGIN
  IF has_function_privilege('anon', 'public.start_ride_now(text, double precision, double precision, text)', 'EXECUTE') THEN RAISE EXCEPTION 'anon can start a ride'; END IF;
END $$;

SET ROLE authenticated;
DO $$
DECLARE r public.rides; r2 public.rides;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'f2900000-0000-4000-8000-000000000001', true);
  BEGIN
    PERFORM public.start_ride_now('Nowhere', 200, 12);
    RAISE EXCEPTION 'bad coordinates accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  UPDATE public.profiles SET emergency_contact = '+91 90000 22222' WHERE id = auth.uid();
  r := public.start_ride_now('Nandi Hills gate', 77.68, 13.37, NULL);
  IF r.status <> 'active' OR NOT r.open_ended OR r.started_at IS NULL THEN RAISE EXCEPTION 'ride not live: %', r.status; END IF;
  IF r.name <> 'Ride now' OR r.origin <> 'Nandi Hills gate' THEN RAISE EXCEPTION 'bad defaults'; END IF;
  IF r.origin_coords <> '[77.68, 13.37]'::jsonb THEN RAISE EXCEPTION 'bad coords %', r.origin_coords; END IF;
  IF NOT public.is_ride_participant(r.id, auth.uid()) THEN RAISE EXCEPTION 'rider not in own ride'; END IF;
  IF (SELECT count(*) FROM public.trip_waypoints WHERE ride_id = r.id AND waypoint_type = 'origin') <> 1 THEN RAISE EXCEPTION 'no start waypoint'; END IF;

  r2 := public.start_ride_now('Somewhere else', 77.1, 13.1, 'Second');
  IF r2.id <> r.id THEN RAISE EXCEPTION 'retry made a second ride'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.get_ride_sos_recipients(r.id) WHERE role = 'emergency_contact') THEN
    RAISE EXCEPTION 'solo SOS misses the emergency contact';
  END IF;

  -- A friend joins with the code like any other ride.
  PERFORM set_config('request.jwt.claim.sub', 'f2900000-0000-4000-8000-000000000002', true);
  PERFORM public.join_ride_by_code(r.ride_code);
  IF NOT public.is_ride_participant(r.id, auth.uid()) THEN RAISE EXCEPTION 'friend could not join'; END IF;

  -- After the ride ends, Ride now starts a fresh one.
  PERFORM set_config('request.jwt.claim.sub', 'f2900000-0000-4000-8000-000000000001', true);
  PERFORM public.end_ride(r.id);
  r2 := public.start_ride_now('Home', 77.6, 12.9, NULL);
  IF r2.id = r.id OR r2.status <> 'active' THEN RAISE EXCEPTION 'no fresh ride after ending'; END IF;
END $$;
RESET ROLE;
