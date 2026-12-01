\set ON_ERROR_STOP on
-- Crew leaderboard: members only, km from finished club rides, month vs all
-- time, absent riders not credited.
RESET ROLE;
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('f3200000-0000-4000-8000-000000000001', 'board1@example.test', '{"username":"board_owner","display_name":"Board Owner"}'),
  ('f3200000-0000-4000-8000-000000000002', 'board2@example.test', '{"username":"board_member","display_name":"Board Member"}'),
  ('f3200000-0000-4000-8000-000000000003', 'board3@example.test', '{"username":"board_absent","display_name":"Board Absent"}'),
  ('f3200000-0000-4000-8000-000000000004', 'board4@example.test', '{"username":"board_outsider","display_name":"Board Outsider"}')
ON CONFLICT (id) DO NOTHING;
DO $$ BEGIN
  IF has_function_privilege('anon', 'public.get_club_leaderboard(uuid, text)', 'EXECUTE') THEN RAISE EXCEPTION 'anon can read the leaderboard'; END IF;
END $$;

SET ROLE authenticated;
DO $$
DECLARE v_club uuid; v_old uuid; v_new uuid; v_code text; v_slug text := 'board-crew';
  wp jsonb := '[{"sequence":0,"waypoint_type":"origin","name":"A","latitude":18.52,"longitude":73.85},{"sequence":1,"waypoint_type":"destination","name":"B","latitude":18.36,"longitude":73.75}]';
BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'f3200000-0000-4000-8000-000000000001', true);
  v_club := public.create_club('Board Crew', v_slug, 'Pune', NULL, 'open');
  v_old := public.create_trip_plan('{"name":"Old ride","trip_type":"group","visibility":"invite_only","origin":"A","destination":"B","origin_coords":[73.85,18.52],"destination_coords":[73.75,18.36],"estimated_distance_meters":300000}'::jsonb, wp, '[]', NULL);
  v_new := public.create_trip_plan('{"name":"New ride","trip_type":"group","visibility":"invite_only","origin":"A","destination":"B","origin_coords":[73.85,18.52],"destination_coords":[73.75,18.36],"estimated_distance_meters":120000}'::jsonb, wp, '[]', NULL);
  PERFORM public.set_ride_club(v_old, v_club);
  PERFORM public.set_ride_club(v_new, v_club);
  PERFORM set_config('test.board_club', v_club::text, false);
  PERFORM set_config('test.board_old', v_old::text, false);
  PERFORM set_config('test.board_new', v_new::text, false);
  PERFORM set_config('test.board_old_code', (SELECT ride_code FROM public.rides WHERE id = v_old), false);
  PERFORM set_config('test.board_new_code', (SELECT ride_code FROM public.rides WHERE id = v_new), false);

  PERFORM set_config('request.jwt.claim.sub', 'f3200000-0000-4000-8000-000000000002', true);
  PERFORM public.join_club(v_slug, NULL);
  PERFORM public.join_ride_by_code(current_setting('test.board_new_code'));
  PERFORM set_config('request.jwt.claim.sub', 'f3200000-0000-4000-8000-000000000003', true);
  PERFORM public.join_club(v_slug, NULL);
  PERFORM public.join_ride_by_code(current_setting('test.board_old_code'));
  PERFORM public.join_ride_by_code(current_setting('test.board_new_code'));
END $$;

RESET ROLE;
-- Old ride finished two months ago; Board Absent missed the new one.
UPDATE public.rides SET status = 'completed', ended_at = now() - interval '62 days' WHERE id = current_setting('test.board_old')::uuid;
UPDATE public.rides SET status = 'completed', ended_at = now() WHERE id = current_setting('test.board_new')::uuid;
UPDATE public.ride_participants SET attendance_status = 'absent'
 WHERE ride_id = current_setting('test.board_new')::uuid AND user_id = 'f3200000-0000-4000-8000-000000000003';

SET ROLE authenticated;
DO $$
DECLARE v_club uuid := current_setting('test.board_club')::uuid; r record; v_n integer;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'f3200000-0000-4000-8000-000000000003', true);
  -- This month: owner and member 120 km each, tied at rank 1; absent rider shows only as "me" with 0.
  SELECT count(*) INTO v_n FROM public.get_club_leaderboard(v_club, 'month');
  IF v_n <> 3 THEN RAISE EXCEPTION 'month rows %', v_n; END IF;
  SELECT * INTO r FROM public.get_club_leaderboard(v_club, 'month') WHERE is_me;
  IF r.km <> 0 OR r.rides <> 0 OR r.rank <> 3 THEN RAISE EXCEPTION 'absent rider credited: %', r; END IF;
  IF (SELECT count(*) FROM public.get_club_leaderboard(v_club, 'month') WHERE rank = 1 AND km = 120) <> 2 THEN RAISE EXCEPTION 'tie not shared'; END IF;
  -- All time: owner 420 km, absent rider 300 km (old ride), member 120 km.
  IF (SELECT string_agg(display_name || ':' || km, ',' ORDER BY rank) FROM public.get_club_leaderboard(v_club, 'all')) <> 'Board Owner:420,Board Absent:300,Board Member:120' THEN
    RAISE EXCEPTION 'all-time order wrong: %', (SELECT string_agg(display_name || ':' || km, ',' ORDER BY rank) FROM public.get_club_leaderboard(v_club, 'all'));
  END IF;
  BEGIN PERFORM * FROM public.get_club_leaderboard(v_club, 'week'); RAISE EXCEPTION 'bad period accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;

  PERFORM set_config('request.jwt.claim.sub', 'f3200000-0000-4000-8000-000000000004', true);
  BEGIN PERFORM * FROM public.get_club_leaderboard(v_club, 'all'); RAISE EXCEPTION 'outsider saw the leaderboard';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;

-- The leader marked absent on their own ride gets no credit for it.
UPDATE public.ride_participants SET attendance_status = 'absent'
 WHERE ride_id = current_setting('test.board_old')::uuid AND user_id = 'f3200000-0000-4000-8000-000000000001';
SET ROLE authenticated;
DO $$
DECLARE v_club uuid := current_setting('test.board_club')::uuid; v_km integer;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'f3200000-0000-4000-8000-000000000001', true);
  SELECT km INTO v_km FROM public.get_club_leaderboard(v_club, 'all') WHERE is_me;
  IF v_km <> 120 THEN RAISE EXCEPTION 'absent leader credited: % km', v_km; END IF;
END $$;
RESET ROLE;

-- 60 more riders on the old ride push Board Member below the top 50; their row still comes back.
INSERT INTO auth.users (id, email, raw_user_meta_data)
SELECT ('f3201000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, 'boardx' || g || '@example.test',
       jsonb_build_object('username', 'board_x' || g, 'display_name', 'Board X' || g)
  FROM generate_series(1, 60) g
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.club_members (club_id, user_id)
SELECT current_setting('test.board_club')::uuid, ('f3201000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
  FROM generate_series(1, 60) g ON CONFLICT DO NOTHING;
-- Fixture only: skip the pack-size trigger, which is not under test here.
SET session_replication_role = replica;
INSERT INTO public.ride_participants (ride_id, user_id, is_active)
SELECT current_setting('test.board_old')::uuid, ('f3201000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, true
  FROM generate_series(1, 60) g ON CONFLICT DO NOTHING;
SET session_replication_role = origin;
SET ROLE authenticated;
DO $$
DECLARE v_club uuid := current_setting('test.board_club')::uuid; v_n integer; r record;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'f3200000-0000-4000-8000-000000000002', true);
  SELECT count(*) INTO v_n FROM public.get_club_leaderboard(v_club, 'all');
  IF v_n <> 51 THEN RAISE EXCEPTION 'expected top 50 plus me, got % rows', v_n; END IF;
  SELECT * INTO r FROM public.get_club_leaderboard(v_club, 'all') WHERE is_me;
  IF r.user_id IS NULL OR r.km <> 120 OR r.rank <= 50 THEN RAISE EXCEPTION 'viewer row missing past the cap: %', r; END IF;
END $$;
RESET ROLE;
