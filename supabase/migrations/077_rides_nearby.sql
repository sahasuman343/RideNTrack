-- Rides nearby: upcoming public rides that start (or meet up) close to the
-- rider, and a way to join one without asking for the code. The rider's
-- location is only used for this query and never stored.
BEGIN;

CREATE OR REPLACE FUNCTION public.get_rides_nearby(p_lat double precision, p_lng double precision, p_radius_km integer DEFAULT 150, p_limit integer DEFAULT 20)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_radius integer := greatest(5, least(500, coalesce(p_radius_km, 150)));
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
  IF p_lat IS NULL OR p_lng IS NULL OR p_lat NOT BETWEEN -90 AND 90 OR p_lng NOT BETWEEN -180 AND 180 THEN
    RAISE EXCEPTION 'Invalid location' USING ERRCODE = '22023';
  END IF;
  RETURN (
    SELECT coalesce(jsonb_agg(to_jsonb(x) - 'sort_date' ORDER BY x.distance_km, x.sort_date), '[]'::jsonb)
    FROM (
      SELECT r.id, r.name, r.origin, r.destination, r.start_date,
             coalesce(r.start_date, '9999-12-31'::date) AS sort_date,
             round(d.km::numeric, 1) AS distance_km,
             d.from_meetup,
             round(coalesce(r.estimated_distance_meters, 0) / 1000.0) AS route_km,
             coalesce(p.display_name, 'Captain') AS organizer_name,
             c.name AS club_name,
             (SELECT count(*) FROM public.ride_participants rp WHERE rp.ride_id = r.id AND rp.is_active) AS rider_count,
             -- Paid rides may cap places through registration instead.
             CASE WHEN coalesce(r.registration_fee_paise, 0) > 0 THEN coalesce(r.max_participants, r.registration_capacity) ELSE r.max_participants END AS max_participants,
             coalesce(r.registration_fee_paise, 0) > 0 AS paid,
             EXISTS (SELECT 1 FROM public.ride_participants rp WHERE rp.ride_id = r.id AND rp.user_id = auth.uid() AND rp.is_active) AS joined
        FROM public.rides r
        JOIN LATERAL (
          -- Distance to the nearer of the start and any meetup stop, and which one it was.
          SELECT pt.km, pt.is_meetup AS from_meetup
            FROM (
              SELECT 6371 * 2 * asin(sqrt(
                       power(sin(radians(q.lat - p_lat) / 2), 2) +
                       cos(radians(p_lat)) * cos(radians(q.lat)) * power(sin(radians(q.lng - p_lng) / 2), 2))) AS km,
                     q.is_meetup
                FROM (
                  -- A malformed start (not two numbers) is skipped, never an error for everyone.
                  SELECT (r.origin_coords->>1)::double precision AS lat, (r.origin_coords->>0)::double precision AS lng, false AS is_meetup
                   WHERE jsonb_typeof(r.origin_coords) = 'array' AND jsonb_array_length(r.origin_coords) = 2
                     AND jsonb_typeof(r.origin_coords->0) = 'number' AND jsonb_typeof(r.origin_coords->1) = 'number'
                  UNION ALL
                  SELECT w.latitude, w.longitude, true FROM public.trip_waypoints w WHERE w.ride_id = r.id AND w.waypoint_type = 'meetup'
                ) q
               WHERE q.lat BETWEEN -90 AND 90 AND q.lng BETWEEN -180 AND 180
            ) pt
           ORDER BY pt.km
           LIMIT 1
        ) d ON true
        LEFT JOIN public.profiles p ON p.id = r.admin_id
        LEFT JOIN public.clubs c ON c.id = r.club_id
       WHERE r.visibility = 'public'
         AND r.status = 'planned'
         AND NOT coalesce(r.open_ended, false)
         AND (r.start_date IS NULL OR r.start_date >= v_today)
         AND d.km <= v_radius
       ORDER BY d.km, coalesce(r.start_date, '9999-12-31'::date)
       LIMIT greatest(1, least(50, coalesce(p_limit, 20)))
    ) x
  );
END;
$$;

-- Join an upcoming public ride straight from the list. Paid rides go through
-- registration on the trip page instead.
CREATE OR REPLACE FUNCTION public.join_public_ride(p_ride_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ride public.rides%ROWTYPE; v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
  SELECT * INTO v_ride FROM public.rides WHERE id = p_ride_id FOR UPDATE;
  IF v_ride.id IS NULL OR v_ride.visibility <> 'public' THEN
    RAISE EXCEPTION 'This ride is not open to join' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.ride_participants WHERE ride_id = p_ride_id AND user_id = auth.uid() AND is_active) THEN
    RETURN p_ride_id;
  END IF;
  IF v_ride.status <> 'planned' THEN RAISE EXCEPTION 'This ride has already started' USING ERRCODE = '22023'; END IF;
  IF coalesce(v_ride.registration_fee_paise, 0) > 0 THEN
    RAISE EXCEPTION 'This ride has a registration fee. Register on the trip page.' USING ERRCODE = '22023';
  END IF;
  SELECT count(*) INTO v_count FROM public.ride_participants WHERE ride_id = p_ride_id AND is_active;
  IF v_ride.max_participants IS NOT NULL AND v_count >= v_ride.max_participants THEN
    RAISE EXCEPTION 'This ride is full (% riders)', v_ride.max_participants USING ERRCODE = '23514';
  END IF;
  INSERT INTO public.ride_participants (ride_id, user_id, role, is_active, joined_at)
  VALUES (p_ride_id, auth.uid(), 'member', true, now())
  ON CONFLICT (ride_id, user_id) DO UPDATE SET is_active = true;
  RETURN p_ride_id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_rides_nearby(double precision, double precision, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_rides_nearby(double precision, double precision, integer, integer) TO authenticated;
REVOKE ALL ON FUNCTION public.join_public_ride(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_public_ride(uuid) TO authenticated;

COMMIT;
