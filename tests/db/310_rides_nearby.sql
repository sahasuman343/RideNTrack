\set ON_ERROR_STOP on
-- Rides nearby: only upcoming public rides within reach, nearest first;
-- joining from the list respects capacity, fees and visibility.
RESET ROLE;
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('f3100000-0000-4000-8000-000000000001', 'near1@example.test', '{"username":"near_captain","display_name":"Near Captain"}'),
  ('f3100000-0000-4000-8000-000000000002', 'near2@example.test', '{"username":"near_rider","display_name":"Near Rider"}'),
  ('f3100000-0000-4000-8000-000000000003', 'near3@example.test', '{"username":"near_third","display_name":"Near Third"}')
ON CONFLICT (id) DO NOTHING;

DO $$ BEGIN
  IF has_function_privilege('anon', 'public.get_rides_nearby(double precision, double precision, integer, integer)', 'EXECUTE') THEN RAISE EXCEPTION 'anon can list rides'; END IF;
  IF has_function_privilege('anon', 'public.join_public_ride(uuid)', 'EXECUTE') THEN RAISE EXCEPTION 'anon can join'; END IF;
END $$;

SET ROLE authenticated;
DO $$
DECLARE v_broken uuid; v_near uuid; v_far uuid; v_private uuid; v_past uuid; v_paid uuid; v_meet uuid; v_list jsonb; v_ids text[];
  wp jsonb := '[{"sequence":0,"waypoint_type":"origin","name":"A","latitude":12.97,"longitude":77.59},{"sequence":1,"waypoint_type":"destination","name":"B","latitude":13.37,"longitude":77.68}]';
BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'f3100000-0000-4000-8000-000000000001', true);
  -- Bengaluru start, tomorrow, public, capacity 2.
  v_near := public.create_trip_plan(jsonb_build_object('name','Near ride','trip_type','group','visibility','public','origin','MG Road','destination','Nandi',
    'origin_coords', '[77.59,12.97]'::jsonb, 'destination_coords', '[77.68,13.37]'::jsonb, 'start_date', current_date + 1), wp, '[]', NULL);
  UPDATE public.rides SET max_participants = 2 WHERE id = v_near;
  -- Mysuru start (~125 km): in a 150 km search, after the near one.
  v_far := public.create_trip_plan(jsonb_build_object('name','Far ride','trip_type','group','visibility','public','origin','Mysuru','destination','Ooty',
    'origin_coords', '[76.64,12.30]'::jsonb, 'destination_coords', '[76.70,11.41]'::jsonb), wp, '[]', NULL);
  -- Starts in Chennai but meets up in Bengaluru: counts as near.
  v_meet := public.create_trip_plan(jsonb_build_object('name','Meetup ride','trip_type','group','visibility','public','origin','Chennai','destination','Coorg',
    'origin_coords', '[80.27,13.08]'::jsonb, 'destination_coords', '[75.80,12.42]'::jsonb),
    '[{"sequence":0,"waypoint_type":"origin","name":"C","latitude":13.08,"longitude":80.27},{"sequence":1,"waypoint_type":"meetup","name":"Hebbal","latitude":13.03,"longitude":77.60},{"sequence":2,"waypoint_type":"destination","name":"Coorg","latitude":12.42,"longitude":75.8}]', '[]', NULL);
  -- A second captain, so nobody hits the free active-trip limit.
  PERFORM set_config('request.jwt.claim.sub', 'f3100000-0000-4000-8000-000000000003', true);
  v_private := public.create_trip_plan(jsonb_build_object('name','Private ride','trip_type','group','visibility','invite_only','origin','MG Road','destination','Nandi',
    'origin_coords', '[77.59,12.97]'::jsonb, 'destination_coords', '[77.68,13.37]'::jsonb), wp, '[]', NULL);
  v_past := public.create_trip_plan(jsonb_build_object('name','Past ride','trip_type','group','visibility','public','origin','MG Road','destination','Nandi',
    'origin_coords', '[77.59,12.97]'::jsonb, 'destination_coords', '[77.68,13.37]'::jsonb, 'start_date', current_date - 3, 'end_date', current_date - 3), wp, '[]', NULL);
  PERFORM set_config('request.jwt.claim.sub', 'f3100000-0000-4000-8000-000000000001', true);
  v_paid := public.create_trip_plan(jsonb_build_object('name','Paid ride','trip_type','group','visibility','public','origin','MG Road','destination','Nandi',
    'origin_coords', '[77.58,12.96]'::jsonb, 'destination_coords', '[77.68,13.37]'::jsonb), wp, '[]', NULL);
  v_broken := public.create_trip_plan(jsonb_build_object('name','Broken ride','trip_type','group','visibility','public','origin','MG Road','destination','Nandi',
    'origin_coords', '[77.6,12.98]'::jsonb, 'destination_coords', '[77.68,13.37]'::jsonb), wp, '[]', NULL);
  RESET ROLE;
  UPDATE public.rides SET registration_fee_paise = 150000, registration_capacity = 12 WHERE id = v_paid;
  -- A malformed start must not break the search for everyone.
  UPDATE public.rides SET origin_coords = '["x", 12.9]' WHERE id = v_broken;
  SET ROLE authenticated;

  PERFORM set_config('request.jwt.claim.sub', 'f3100000-0000-4000-8000-000000000002', true);
  -- Other test files leave public rides around; look only at this file's.
  SELECT coalesce(jsonb_agg(e ORDER BY ord), '[]') INTO v_list
    FROM jsonb_array_elements(public.get_rides_nearby(12.98, 77.60, 150, 50)) WITH ORDINALITY AS t(e, ord)
   WHERE (e->>'id')::uuid IN (v_near, v_far, v_meet, v_private, v_past, v_paid, v_broken);
  SELECT array_agg(e->>'name' ORDER BY ord) INTO v_ids FROM jsonb_array_elements(v_list) WITH ORDINALITY AS t(e, ord);
  IF v_ids IS DISTINCT FROM ARRAY['Near ride','Paid ride','Meetup ride','Far ride'] THEN RAISE EXCEPTION 'unexpected list %', v_ids; END IF;
  IF NOT (v_list->2->>'from_meetup')::boolean THEN RAISE EXCEPTION 'meetup distance not flagged'; END IF;
  IF (v_list->0->>'from_meetup')::boolean THEN RAISE EXCEPTION 'start distance flagged as meetup'; END IF;
  IF (v_list->1->>'max_participants')::int IS DISTINCT FROM 12 THEN RAISE EXCEPTION 'paid capacity missing'; END IF;
  IF NOT (v_list->1->>'paid')::boolean OR (v_list->0->>'joined')::boolean THEN RAISE EXCEPTION 'flags wrong'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(public.get_rides_nearby(12.98, 77.60, 50, 50)) e WHERE (e->>'id')::uuid = v_far) THEN RAISE EXCEPTION 'radius ignored'; END IF;

  -- Join from the list; a second join is a no-op; the ride shows as joined.
  PERFORM public.join_public_ride(v_near);
  PERFORM public.join_public_ride(v_near);
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.get_rides_nearby(12.98, 77.60, 50, 50)) e WHERE (e->>'id')::uuid = v_near AND (e->>'joined')::boolean) THEN RAISE EXCEPTION 'not marked joined'; END IF;
  BEGIN PERFORM public.join_public_ride(v_private); RAISE EXCEPTION 'joined a private ride';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.join_public_ride(v_paid); RAISE EXCEPTION 'joined a paid ride without paying';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;

  -- Captain + rider fill the 2 places.
  PERFORM set_config('request.jwt.claim.sub', 'f3100000-0000-4000-8000-000000000003', true);
  BEGIN PERFORM public.join_public_ride(v_near); RAISE EXCEPTION 'joined a full ride';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
RESET ROLE;
