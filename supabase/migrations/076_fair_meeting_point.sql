-- Fair meeting point. Each rider on a planned trip can say where they start
-- from; the captain's app suggests a meetup that keeps everyone's ride to it
-- short and sets it as the trip's meetup stop.
--
-- Start points are home-ish locations, so: other riders only ever see them
-- rounded to about 1 km, only fellow riders of that trip see them at all,
-- and they are deleted when the ride ends.
BEGIN;

CREATE TABLE IF NOT EXISTS public.ride_start_points (
  ride_id uuid NOT NULL REFERENCES public.rides(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label text CHECK (label IS NULL OR length(label) <= 80),
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ride_id, user_id)
);
ALTER TABLE public.ride_start_points ENABLE ROW LEVEL SECURITY;
-- No policies: riders read and write only through the functions below.
REVOKE ALL ON public.ride_start_points FROM PUBLIC, anon, authenticated;

-- Set (or clear, with a null lat/lng) where I start from for this trip.
CREATE OR REPLACE FUNCTION public.set_my_start_point(p_ride_id uuid, p_label text, p_lat double precision, p_lng double precision)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
  IF NOT public.is_ride_participant(p_ride_id, auth.uid()) THEN
    RAISE EXCEPTION 'Only riders on this trip can share a start point' USING ERRCODE = '42501';
  END IF;
  IF p_lat IS NULL OR p_lng IS NULL THEN
    DELETE FROM public.ride_start_points WHERE ride_id = p_ride_id AND user_id = auth.uid();
    RETURN;
  END IF;
  -- Locked, so ending the ride (which deletes start points) cannot slip in between.
  IF NOT EXISTS (SELECT 1 FROM public.rides WHERE id = p_ride_id AND status = 'planned' FOR SHARE) THEN
    RAISE EXCEPTION 'Start points can only be set before the ride starts' USING ERRCODE = '22023';
  END IF;
  IF p_lat NOT BETWEEN -90 AND 90 OR p_lng NOT BETWEEN -180 AND 180 THEN
    RAISE EXCEPTION 'Invalid location' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.ride_start_points (ride_id, user_id, label, lat, lng)
  VALUES (p_ride_id, auth.uid(), nullif(left(trim(p_label), 80), ''), p_lat, p_lng)
  ON CONFLICT (ride_id, user_id) DO UPDATE SET label = EXCLUDED.label, lat = EXCLUDED.lat, lng = EXCLUDED.lng, updated_at = now();
END;
$$;

-- Everyone's start for this trip. Mine is exact; others are rounded to ~1 km.
CREATE OR REPLACE FUNCTION public.get_ride_start_points(p_ride_id uuid)
RETURNS TABLE (user_id uuid, display_name text, label text, lat double precision, lng double precision, is_me boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
  IF NOT public.is_ride_participant(p_ride_id, auth.uid()) THEN
    RAISE EXCEPTION 'Only riders on this trip can see start points' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT s.user_id, coalesce(p.display_name, p.username, 'Rider'), s.label,
         CASE WHEN s.user_id = auth.uid() THEN s.lat ELSE round(s.lat::numeric, 2)::double precision END,
         CASE WHEN s.user_id = auth.uid() THEN s.lng ELSE round(s.lng::numeric, 2)::double precision END,
         s.user_id = auth.uid()
    FROM public.ride_start_points s
    JOIN public.profiles p ON p.id = s.user_id
    JOIN public.ride_participants rp ON rp.ride_id = s.ride_id AND rp.user_id = s.user_id AND rp.is_active
   WHERE s.ride_id = p_ride_id
   ORDER BY p.display_name;
END;
$$;

-- Captain sets (or moves) the trip's single meetup stop, right after the start.
CREATE OR REPLACE FUNCTION public.set_trip_meeting_point(p_ride_id uuid, p_name text, p_address text, p_lat double precision, p_lng double precision, p_place_id text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; v_origin_seq integer; v_meet_seq integer; v_name text := left(coalesce(nullif(trim(p_name), ''), 'Meeting point'), 120);
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.rides WHERE id = p_ride_id AND admin_id = auth.uid())
     AND NOT public.is_ride_leadership(p_ride_id, auth.uid()) THEN
    RAISE EXCEPTION 'Only the captain can set the meeting point' USING ERRCODE = '42501';
  END IF;
  IF p_lat IS NULL OR p_lng IS NULL OR p_lat NOT BETWEEN -90 AND 90 OR p_lng NOT BETWEEN -180 AND 180 THEN
    RAISE EXCEPTION 'Invalid location' USING ERRCODE = '22023';
  END IF;
  -- Lock first, then check, so a ride starting at the same moment cannot be missed.
  IF NOT EXISTS (SELECT 1 FROM public.rides WHERE id = p_ride_id AND status = 'planned' FOR UPDATE) THEN
    RAISE EXCEPTION 'The meeting point can only change before the ride starts' USING ERRCODE = '22023';
  END IF;

  SELECT coalesce(min(sequence) FILTER (WHERE waypoint_type = 'origin'), -1) INTO v_origin_seq
    FROM public.trip_waypoints WHERE ride_id = p_ride_id;
  SELECT id, sequence INTO v_id, v_meet_seq FROM public.trip_waypoints WHERE ride_id = p_ride_id AND waypoint_type = 'meetup' ORDER BY sequence LIMIT 1;
  IF v_id IS NOT NULL THEN
    IF v_meet_seq <> v_origin_seq + 1 THEN
      -- Move the meetup back to right after the start, shifting the stops in between
      -- one place later. Via negative numbers, because (ride_id, sequence) is unique.
      UPDATE public.trip_waypoints SET sequence = -1000000 WHERE id = v_id;
      UPDATE public.trip_waypoints SET sequence = -sequence - 2
       WHERE ride_id = p_ride_id AND sequence > v_origin_seq AND sequence < v_meet_seq;
      UPDATE public.trip_waypoints SET sequence = -sequence - 1
       WHERE ride_id = p_ride_id AND sequence < -1 AND sequence > -1000000;
      UPDATE public.trip_waypoints SET sequence = v_origin_seq + 1 WHERE id = v_id;
    END IF;
    UPDATE public.trip_waypoints SET name = v_name, address = left(coalesce(nullif(trim(p_address), ''), v_name), 300),
           latitude = p_lat, longitude = p_lng, provider_place_id = left(p_place_id, 200)
     WHERE id = v_id;
  ELSE
    -- Make room after the start. Two steps, because (ride_id, sequence) is unique.
    UPDATE public.trip_waypoints SET sequence = -sequence - 2 WHERE ride_id = p_ride_id AND sequence > v_origin_seq;
    UPDATE public.trip_waypoints SET sequence = -sequence - 1 WHERE ride_id = p_ride_id AND sequence < -1;
    INSERT INTO public.trip_waypoints (ride_id, sequence, waypoint_type, name, address, latitude, longitude, provider_place_id, trip_day_id)
    VALUES (p_ride_id, v_origin_seq + 1, 'meetup', v_name, left(coalesce(nullif(trim(p_address), ''), v_name), 300), p_lat, p_lng, left(p_place_id, 200),
            (SELECT trip_day_id FROM public.trip_waypoints WHERE ride_id = p_ride_id AND waypoint_type = 'origin' LIMIT 1))
    RETURNING id INTO v_id;
  END IF;

  INSERT INTO public.alerts (ride_id, user_id, type, message)
  VALUES (p_ride_id, auth.uid(), 'announcement', 'Meeting point: ' || v_name);
  RETURN v_id;
END;
$$;

-- Start points are only useful before the ride; drop them once it ends.
CREATE OR REPLACE FUNCTION public.clear_ride_start_points() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IN ('completed', 'archived') AND OLD.status IS DISTINCT FROM NEW.status THEN
    DELETE FROM public.ride_start_points WHERE ride_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.clear_ride_start_points() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS clear_ride_start_points ON public.rides;
CREATE TRIGGER clear_ride_start_points AFTER UPDATE OF status ON public.rides
  FOR EACH ROW EXECUTE FUNCTION public.clear_ride_start_points();

-- A rider who leaves the trip takes their start point with them.
CREATE OR REPLACE FUNCTION public.clear_start_point_on_leave() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'DELETE') OR (NEW.is_active IS FALSE AND OLD.is_active IS DISTINCT FROM false) THEN
    DELETE FROM public.ride_start_points WHERE ride_id = OLD.ride_id AND user_id = OLD.user_id;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.clear_start_point_on_leave() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS clear_start_point_on_leave ON public.ride_participants;
CREATE TRIGGER clear_start_point_on_leave AFTER UPDATE OF is_active OR DELETE ON public.ride_participants
  FOR EACH ROW EXECUTE FUNCTION public.clear_start_point_on_leave();

REVOKE ALL ON FUNCTION public.set_my_start_point(uuid, text, double precision, double precision) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_start_point(uuid, text, double precision, double precision) TO authenticated;
REVOKE ALL ON FUNCTION public.get_ride_start_points(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_ride_start_points(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.set_trip_meeting_point(uuid, text, text, double precision, double precision, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_trip_meeting_point(uuid, text, text, double precision, double precision, text) TO authenticated;

COMMIT;
