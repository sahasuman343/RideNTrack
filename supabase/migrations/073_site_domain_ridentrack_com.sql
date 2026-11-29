-- The website moved to www.ridentrack.com; family tracking links follow it.
CREATE OR REPLACE FUNCTION public.public_track_url(p_token text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT 'https://www.ridentrack.com/track/' || p_token; $$;
