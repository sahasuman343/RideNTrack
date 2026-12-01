-- Crew leaderboard: club members ranked by kilometres ridden on finished club
-- rides, this month or all time. Members only; nothing on the public page.
-- A rider counts for a ride they led or were on, unless marked absent or
-- declined. Kilometres are the ride's planned route length, the same figure
-- the roster already shows.
BEGIN;

CREATE OR REPLACE FUNCTION public.get_club_leaderboard(p_club_id uuid, p_period text DEFAULT 'month')
RETURNS TABLE (rank integer, user_id uuid, display_name text, km integer, rides integer, is_me boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_from timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
  IF public.club_role(p_club_id, auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Only club members can see the leaderboard' USING ERRCODE = '42501';
  END IF;
  IF p_period NOT IN ('month', 'all') THEN RAISE EXCEPTION 'Period must be month or all' USING ERRCODE = '22023'; END IF;
  v_from := CASE WHEN p_period = 'month'
                 THEN date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'
                 ELSE '-infinity'::timestamptz END;
  RETURN QUERY
  WITH done AS (
    SELECT r.id, r.admin_id, coalesce(r.estimated_distance_meters, 0) AS meters
      FROM public.rides r
     WHERE r.club_id = p_club_id AND r.status = 'completed'
       AND coalesce(r.ended_at, r.start_date::timestamptz, r.created_at) >= v_from
  ), credit AS (
    SELECT d.id, d.meters, d.admin_id AS uid FROM done d
     WHERE NOT EXISTS (
       SELECT 1 FROM public.ride_participants ap
        WHERE ap.ride_id = d.id AND ap.user_id = d.admin_id
          AND ap.attendance_status IN ('absent', 'declined'))
    UNION
    SELECT d.id, d.meters, rp.user_id FROM done d
      JOIN public.ride_participants rp ON rp.ride_id = d.id
     WHERE rp.is_active AND coalesce(rp.attendance_status, '') NOT IN ('absent', 'declined')
  ), totals AS (
    SELECT m.user_id AS uid, coalesce(p.display_name, p.username, 'Rider') AS name,
           round(coalesce(sum(c.meters), 0) / 1000.0)::integer AS km, count(c.id)::integer AS rides
      FROM public.club_members m
      JOIN public.profiles p ON p.id = m.user_id
      LEFT JOIN credit c ON c.uid = m.user_id
     WHERE m.club_id = p_club_id
     GROUP BY m.user_id, p.display_name, p.username
  ), ranked AS (
    SELECT (rank() OVER (ORDER BY t.km DESC, t.rides DESC))::integer AS rnk,
           (row_number() OVER (ORDER BY t.km DESC, t.rides DESC, t.name, t.uid))::integer AS pos,
           t.uid, t.name, t.km, t.rides, t.uid = auth.uid() AS me
      FROM totals t
     WHERE t.rides > 0 OR t.uid = auth.uid()
  )
  -- Top 50, plus the viewer's own row wherever they rank.
  SELECT x.rnk, x.uid, x.name, x.km, x.rides, x.me
    FROM ranked x
   WHERE x.pos <= 50 OR x.me
   ORDER BY x.pos;
END;
$$;

REVOKE ALL ON FUNCTION public.get_club_leaderboard(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_club_leaderboard(uuid, text) TO authenticated;

COMMIT;
