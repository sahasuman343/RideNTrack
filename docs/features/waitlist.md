# Website waitlist

The form on the home page and `/waitlist` lets anyone join the launch waitlist.
Everyone who **confirms their email** gets early access to the app before it launches,
and **3 months of Pro free** (the launch offer, below).
(An earlier offer of free Pro for the first 10 was dropped; the database still
returns `early` for the first 10 confirmations, but no page or email uses it.)

## Launch offer: 3 months of Pro

`079_waitlist_launch_offer.sql` adds `claim_waitlist_offer()`. The app (on the
tab screens) and the website (on any signed-in page) call it once after
sign-in. When the account's **verified** email matches a **confirmed**
waitlist signup, the rider gets 90 days of code Pro (`promo_pro_until`, the
same as coupon codes), starting from that first sign-in. The app shows a
"3 months of Pro, on us" note.

- Each waitlist email can claim it once (`waitlist_signups.offer_claimed_at`),
  so deleting the account and signing up again doesn't give it twice.
- Riders who already have code Pro get the 90 days added on top.
- Paid Pro is never touched, and the offer ends by itself.
- Who qualifies is fixed when someone joins the waitlist. To end the offer,
  first ship a release that removes the "3 months of Pro" copy (homepage,
  waitlist page, confirm page, confirmation email), then turn off the
  `waitlist_launch_offer` app flag. People who joined before that keep the
  offer and can still claim it; people who join after get `not_eligible`.
- If the claim can't reach the server, the apps try again after 15 s, 1 min
  and 5 min. A grant on the web refreshes the planner's plan limits at once.

```sql
-- Who has claimed the launch offer.
SELECT email, confirmed_at, offer_claimed_at FROM public.waitlist_signups
 WHERE offer_claimed_at IS NOT NULL ORDER BY offer_claimed_at;
```

## How it works

1. The form shows a Cloudflare Turnstile check. With a passing token it posts
   `{ email, name, turnstile_token }` to the `waitlist-join` Edge Function.
2. The function checks the token with Cloudflare. It then calls
   `join_waitlist(email, name, ip_hash)` with the service role. The database
   allows 5 tries per network per hour and 300 signups per hour overall. It
   stores a salted hash of the IP, never the IP itself.
3. The function emails a confirmation link through Resend:
   `https://www.ridentrack.com/waitlist/confirm?token=…`. The link works for 7 days.
   Asking again after 10 minutes sends a fresh link, and the old one stops working.
4. `/waitlist/confirm` shows a **Confirm my email** button and calls
   `confirm_waitlist(token)` only when it is pressed, because email scanners
   open links on their own. Places go in the order people confirm.
   `waitlist_places_left()` counts only confirmed emails.
5. If Resend rejects the email, the function calls `waitlist_send_failed(email)`
   so the next try sends a fresh link straight away.

The form always answers "Check your email". It never says whether an address
is already on the list. Signups can't be made straight through the API.

## Setup

1. **Cloudflare Turnstile.** In the Cloudflare dashboard, go to Turnstile and
   add a widget for `ridentrack.com` (add the Vercel preview host if you want
   previews to work). Copy the site key and the secret key.
2. **Vercel.** Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` to the site key and
   redeploy. Without it, the form says the waitlist isn't open yet.
3. **Resend.** Verify the sending domain, then create an API key.
4. **Supabase Edge Function secrets** (live and dev):

   | Secret | Value |
   | --- | --- |
   | `TURNSTILE_SECRET_KEY` | Turnstile secret key |
   | `RESEND_API_KEY` | Resend API key |
   | `WAITLIST_FROM_EMAIL` | e.g. `rideNtrack <hello@ridentrack.com>` |
   | `WAITLIST_SITE_URL` | `https://www.ridentrack.com` (dev: the dev site URL) |
   | `WAITLIST_ALLOWED_ORIGINS` | optional, comma-separated, defaults to `https://www.ridentrack.com,https://ridentrack.com` |
   | `WAITLIST_IP_SALT` | optional random string, defaults to the service key |

   The function fails closed: until the first three secrets are set, it answers
   503 and nobody can join.
5. Deploy it: `supabase functions deploy waitlist-join`. It runs with
   `verify_jwt = false` (see `supabase/config.toml`), because the site calls it
   with the publishable key.

For local testing, Cloudflare's test keys always pass: site key
`1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`.

## Reading the list

In the SQL editor, with the service role:

```sql
SELECT position, email, name, created_at, confirmed_at
  FROM public.waitlist_signups
 WHERE confirmed_at IS NOT NULL
 ORDER BY confirmed_at, position;
```

Send early-access invites in this order.
