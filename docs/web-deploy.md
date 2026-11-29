# Deploying the web app

The Next.js app in `web/` (ride map, family spectator links, trip planner) is
hosted on Vercel at `https://www.ridentrack.com`. The phone app shares family
links as `https://www.ridentrack.com/track/<token>`, so `www` is the canonical
address and the apex `ridentrack.com` redirects to it.

Vercel is the simplest host for this monorepo. Repo-side config is already in place:

- `web/vercel.json` pins the framework to Next.js and skips a build when a commit
  touches nothing under `web/`, `shared/` or the root `package.json` /
  `package-lock.json` (mobile-only commits don't spend build minutes). To force a
  build anyway, use **Redeploy** in the Vercel dashboard.
- `web/.env.example` lists the three variables the site reads. All are public
  (`NEXT_PUBLIC_*`, shipped to the browser). The Supabase `service_role` key and any
  Mapbox `sk.` token must never be added to Vercel for this app.

One-time setup in the Vercel dashboard (about 10 minutes):

1. vercel.com > **Add New... > Project** > **Continue with GitHub** > import
   `sahasuman343/RideNTrack` (grant the Vercel GitHub app access to that repo if asked).
2. **Root Directory:** click **Edit**, pick `web`. Framework shows **Next.js**.
   Leave **Include files outside the root directory** on (default) so the
   `@ridentrack/shared` workspace resolves.
3. **Build / install / output:** leave all defaults (`npm run build` runs
   `next build --webpack`; install runs from the repo root workspace).
4. **Environment Variables** (expand on the import screen, or later under
   Settings > Environment Variables). Add each name twice, once per environment:
   | Name | Production (main) | Preview (every other branch, incl. `dev`) |
   | --- | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | live project URL | dev project URL (see `dev/dev-environment.md` in project files) |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | live publishable key | dev publishable key |
   | `NEXT_PUBLIC_MAPBOX_TOKEN` | `pk.` token restricted to ridentrack.com | `pk.` token `ridentrack` |
   `NEXT_PUBLIC_*` values are baked in at build time, so after changing one,
   redeploy.
5. Click **Deploy**. Then Settings > **Git** > **Production Branch** = `main`
   (the default). Every other branch and PR gets a preview URL that talks to the
   dev Supabase project; pushes to `dev` give a stable
   `ridentrack-git-dev-<team>.vercel.app` URL.
6. **Domain:** Settings > **Domains** > add `www.ridentrack.com` and `ridentrack.com`,
   with the apex redirecting to `www`. At your registrar set the records Vercel shows,
   normally `A @ 76.76.21.21` and `CNAME www cname.vercel-dns.com`.
7. Supabase (live and dev) > **Authentication > URL Configuration**: on live set
   Site URL `https://www.ridentrack.com` and add `https://www.ridentrack.com/**`
   and `https://ridentrack.com/**`; on dev add
   `https://*-<team>.vercel.app/**` to the redirect URLs.
   Password reset emails send riders to `/reset-password`, which those patterns
   cover. The link only works in the browser that asked for it (PKCE), so the
   app opens the website's `/forgot-password` page in the phone's browser.
8. Mapbox: create a public token restricted to `https://www.ridentrack.com`
   (account.mapbox.com > Tokens > **Create a token** > URL restrictions) and use it
   for Production. Preview can keep the unrestricted `ridentrack` token, since
   preview hostnames change per branch.

Optional marketing-page variables (Production only, add when you have the real value):

| Name | Used for | While unset |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Support page and policy contact lines | dev.sahasuman343@gmail.com |
| `NEXT_PUBLIC_PLAY_STORE_URL` | Download page (must start `https://play.google.com/`) | "Coming soon" |
| `NEXT_PUBLIC_APP_STORE_URL` | Download page (must start `https://apps.apple.com/`) | "Coming soon" |
| `NEXT_PUBLIC_OPERATOR_NAME` | Legal name in the privacy policy and terms | Policies say they are a draft |
| `NEXT_PUBLIC_POLICY_DATE` | "Last updated" date, `YYYY-MM-DD` | Policies say they are a draft |
| `NEXT_PUBLIC_LOCATION_PURGE_SCHEDULED` | Set to `true` only once the `purge-location-history` function is scheduled in production; then the pages state that Free trip history is deleted after 7 days | Pages say history is kept until the trip or account is deleted |

`next.config.ts` already sends a strict Content-Security-Policy that allows only
Supabase and Mapbox, so nothing else needs opening.

## Waitlist

The form on the home page and `/waitlist` calls two public database functions
from `supabase/migrations/061_waitlist.sql`: `join_waitlist` and
`waitlist_places_left`. Apply that migration before deploying the site; until
then the form shows "Couldn't join the waitlist just now" and no places count.
The table `waitlist_signups` can't be read through the API. Read it in the
Supabase SQL editor:

```sql
SELECT position, email, name, created_at FROM public.waitlist_signups ORDER BY position LIMIT 10;
```

Before granting the offer, check the first 10 for fake or duplicate addresses
(anyone can submit the form). When one of them signs up, grant Pro by hand.
Nothing downgrades the account when `subscription_expires_at` passes, so set a
reminder to switch it back to `free` after 3 months.

```sql
SELECT set_config('request.jwt.claim.role', 'service_role', false);
UPDATE public.profiles p SET subscription_tier = 'pro_tourer', subscription_expires_at = now() + interval '3 months'
FROM auth.users u WHERE u.id = p.id AND lower(u.email) = 'rider@example.com';
```

To remove someone from the list: `DELETE FROM public.waitlist_signups WHERE email = 'rider@example.com';`

## Checks

CI (`verify.yml`) builds the site and runs `tests/browser.cjs` (live ride map),
`tests/browser-trips.cjs` (trip planner), `tests/browser-people.cjs` (riders,
joining, tabs, checklist), `tests/browser-money.cjs` (shared expenses and the
journal), `tests/browser-share.cjs` (sharing your location from the browser), `tests/browser-profile-clubs.cjs` (profile, saved places and clubs), `tests/browser-marketing.cjs` (marketing pages, route line, axe-core WCAG AA checks), `tests/browser-password-reset.cjs` (forgot and reset password), `tests/browser-waitlist.cjs` (waitlist form and compact header) and `tests/browser-foundation.cjs` (sign-in gate, old-URL redirects,
layouts at 360, 768 and 1440 px) on every push,
so a broken build is caught before Vercel deploys it.

## Routes

- Public: `/` (home), `/download`, `/login`, `/register`, `/track/<token>`, `/club/<slug>`.
- Signed in: everything under `/app`. `src/proxy.ts` sends visitors without a
  session cookie to `/login?next=…`; the database still enforces access with RLS.
- Old links (`/dashboard`, `/trips`, `/trip?id=`, `/ride?id=`) redirect to their `/app` pages.
