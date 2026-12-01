-- "Ride now": one tap starts a live ride from where the rider is, with no
-- planning. The ride has no fixed destination (open_ended), so the app does
-- not fetch a route or stop sharing on "arrival" at the start point.
-- A solo rider gets SOS texts, crash detection and the family link this way;
-- friends can still join with the ride code.
BEGIN;

ALTER TABLE public.rides
  ADD COLUMN IF NOT EXISTS open_ended boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.start_ride_now(p_place text, p_lng double precision, p_lat double precision, p_name text DEFAULT NULL)
RETURNS public.rides
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ride public.rides;
  v_place text := left(coalesce(nullif(trim(p_place), ''), 'Current location'), 120);
  v_name text := left(coalesce(nullif(trim(p_name), ''), 'Ride now'), 80);
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
  IF p_lat IS NULL OR p_lng IS NULL OR p_lat NOT BETWEEN -90 AND 90 OR p_lng NOT BETWEEN -180 AND 180 THEN
    RAISE EXCEPTION 'A valid start location is required' USING ERRCODE = '22023';
  END IF;

  -- One Ride now at a time per rider, so two taps or two devices cannot both
  -- miss the check below and make two rides.
  PERFORM pg_advisory_xact_lock(hashtextextended('start_ride_now:' || auth.uid()::text, 0));
  -- A second tap (or a retry after a dropped reply) returns the ride already running.
  SELECT * INTO v_ride FROM public.rides
   WHERE admin_id = auth.uid() AND open_ended AND status = 'active'
   ORDER BY started_at DESC NULLS LAST LIMIT 1;
  IF FOUND THEN RETURN v_ride; END IF;

  INSERT INTO public.rides (name, trip_type, visibility, start_date, end_date, admin_id,
                            origin, destination, origin_coords, destination_coords, open_ended)
  VALUES (v_name, 'group', 'invite_only', (now() AT TIME ZONE 'Asia/Kolkata')::date, (now() AT TIME ZONE 'Asia/Kolkata')::date, auth.uid(),
          v_place, 'Open road', jsonb_build_array(p_lng, p_lat), jsonb_build_array(p_lng, p_lat), true)
  RETURNING * INTO v_ride;

  INSERT INTO public.trip_waypoints (ride_id, sequence, waypoint_type, name, address, latitude, longitude)
  VALUES (v_ride.id, 0, 'origin', v_place, v_place, p_lat, p_lng);

  -- Same change start_ride makes, so the family link and alerts fire as usual.
  UPDATE public.rides SET status = 'active', started_at = now(), started_by = auth.uid()
   WHERE id = v_ride.id RETURNING * INTO v_ride;
  RETURN v_ride;
END;
$$;

REVOKE ALL ON FUNCTION public.start_ride_now(text, double precision, double precision, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_ride_now(text, double precision, double precision, text) TO authenticated;

COMMIT;
