\set ON_ERROR_STOP on
-- Fair meeting point: start points are private to the trip, rounded for
-- others, gone when the ride ends; only the captain sets the meetup.
RESET ROLE;
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('f3000000-0000-4000-8000-000000000001', 'meet1@example.test', '{"username":"meet_captain","display_name":"Meet Captain"}'),
  ('f3000000-0000-4000-8000-000000000002', 'meet2@example.test', '{"username":"meet_rider","display_name":"Meet Rider"}'),
  ('f3000000-0000-4000-8000-000000000003', 'meet3@example.test', '{"username":"meet_outsider","display_name":"Meet Outsider"}')
ON CONFLICT (id) DO NOTHING;

DO $$ BEGIN
  IF has_function_privilege('anon', 'public.get_ride_start_points(uuid)', 'EXECUTE') THEN RAISE EXCEPTION 'anon can read start points'; END IF;
END $$;

SET ROLE authenticated;
DO $$
DECLARE v_ride uuid; v_code text; v_meet uuid; v_meet2 uuid; r record;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'f3000000-0000-4000-8000-000000000001', true);
  v_ride := public.create_trip_plan(
    '{"name":"Meet fixture","trip_type":"group","visibility":"invite_only","origin":"A","destination":"B","origin_coords":[77.6,12.97],"destination_coords":[77.68,13.37]}'::jsonb,
    '[{"sequence":0,"waypoint_type":"origin","name":"A","latitude":12.97,"longitude":77.6},{"sequence":1,"waypoint_type":"fuel","name":"F","latitude":13.1,"longitude":77.6},{"sequence":2,"waypoint_type":"destination","name":"B","latitude":13.37,"longitude":77.68}]'::jsonb,
    '[]'::jsonb, NULL);
  SELECT ride_code INTO v_code FROM public.rides WHERE id = v_ride;
  PERFORM set_config('test.meet_ride', v_ride::text, false);
  PERFORM public.set_my_start_point(v_ride, 'Whitefield', 12.969812, 77.750034);

  PERFORM set_config('request.jwt.claim.sub', 'f3000000-0000-4000-8000-000000000002', true);
  PERFORM public.join_ride_by_code(v_code);
  PERFORM public.set_my_start_point(v_ride, 'Yelahanka', 13.100712, 77.596345);
  PERFORM public.set_my_start_point(v_ride, 'Yelahanka New Town', 13.100712, 77.596345);

  -- Row security: no direct reads or writes, even of my own row.
  IF (SELECT count(*) FROM public.ride_start_points) > 0 THEN RAISE EXCEPTION 'riders can read start points directly'; END IF;
  BEGIN
    INSERT INTO public.ride_start_points (ride_id, user_id, lat, lng) VALUES (v_ride, auth.uid(), 1, 1);
    RAISE EXCEPTION 'rider wrote a start point directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- The rider sees their own start exactly and the captain's rounded.
  SELECT * INTO r FROM public.get_ride_start_points(v_ride) WHERE is_me;
  IF r.lat <> 13.100712 OR r.label <> 'Yelahanka New Town' THEN RAISE EXCEPTION 'own start wrong: %', r; END IF;
  SELECT * INTO r FROM public.get_ride_start_points(v_ride) WHERE NOT is_me;
  IF r.lat <> 12.97 OR r.lng <> 77.75 THEN RAISE EXCEPTION 'others not rounded: %', r; END IF;

  -- Riders cannot set the meetup.
  BEGIN
    PERFORM public.set_trip_meeting_point(v_ride, 'Pump', 'Addr', 13.0, 77.65);
    RAISE EXCEPTION 'rider set the meetup';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- Outsiders see nothing and cannot add a start.
  PERFORM set_config('request.jwt.claim.sub', 'f3000000-0000-4000-8000-000000000003', true);
  BEGIN
    PERFORM * FROM public.get_ride_start_points(v_ride);
    RAISE EXCEPTION 'outsider read start points';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.set_my_start_point(v_ride, 'x', 13, 77);
    RAISE EXCEPTION 'outsider set a start point';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- Captain sets the meetup: inserted right after the start, order kept.
  PERFORM set_config('request.jwt.claim.sub', 'f3000000-0000-4000-8000-000000000001', true);
  v_meet := public.set_trip_meeting_point(v_ride, 'Indian Oil, Hebbal', 'Hebbal, Bengaluru', 13.03, 77.65, 'mbx.1');
  IF (SELECT string_agg(waypoint_type, ',' ORDER BY sequence) FROM public.trip_waypoints WHERE ride_id = v_ride) <> 'origin,meetup,fuel,destination' THEN
    RAISE EXCEPTION 'bad order: %', (SELECT string_agg(waypoint_type || sequence, ',' ORDER BY sequence) FROM public.trip_waypoints WHERE ride_id = v_ride);
  END IF;
  IF (SELECT string_agg(sequence::text, ',' ORDER BY sequence) FROM public.trip_waypoints WHERE ride_id = v_ride) <> '0,1,2,3' THEN RAISE EXCEPTION 'sequences not contiguous'; END IF;
  -- A meetup that drifted later in the route moves back to right after the start.
  RESET ROLE;
  UPDATE public.trip_waypoints SET sequence = 10 WHERE id = v_meet;
  UPDATE public.trip_waypoints SET sequence = sequence - 1 WHERE ride_id = v_ride AND sequence IN (2, 3);
  SET ROLE authenticated;
  IF (SELECT string_agg(waypoint_type, ',' ORDER BY sequence) FROM public.trip_waypoints WHERE ride_id = v_ride) <> 'origin,fuel,destination,meetup' THEN RAISE EXCEPTION 'fixture'; END IF;
  -- Moving it updates the same stop.
  v_meet2 := public.set_trip_meeting_point(v_ride, 'HP, Yelahanka', NULL, 13.09, 77.6);
  IF v_meet2 <> v_meet OR (SELECT count(*) FROM public.trip_waypoints WHERE ride_id = v_ride AND waypoint_type = 'meetup') <> 1 THEN RAISE EXCEPTION 'meetup duplicated'; END IF;
  IF (SELECT address FROM public.trip_waypoints WHERE id = v_meet) <> 'HP, Yelahanka' THEN RAISE EXCEPTION 'address fallback'; END IF;
  IF (SELECT string_agg(waypoint_type || sequence, ',' ORDER BY sequence) FROM public.trip_waypoints WHERE ride_id = v_ride) <> 'origin0,meetup1,fuel2,destination3' THEN
    RAISE EXCEPTION 'meetup not moved back: %', (SELECT string_agg(waypoint_type || sequence, ',' ORDER BY sequence) FROM public.trip_waypoints WHERE ride_id = v_ride);
  END IF;
  IF (SELECT count(*) FROM public.alerts WHERE ride_id = v_ride AND type = 'announcement' AND message LIKE 'Meeting point:%') <> 2 THEN RAISE EXCEPTION 'riders not told'; END IF;

  -- Once the ride starts the meetup is fixed and no new starts are taken.
  PERFORM public.start_ride(v_ride, 'test');
  BEGIN
    PERFORM public.set_trip_meeting_point(v_ride, 'Late', NULL, 13.0, 77.6);
    RAISE EXCEPTION 'meetup moved mid-ride';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  PERFORM public.end_ride(v_ride);
END $$;

RESET ROLE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.ride_start_points WHERE ride_id = current_setting('test.meet_ride')::uuid) THEN
    RAISE EXCEPTION 'start points kept after the ride ended';
  END IF;
END $$;
