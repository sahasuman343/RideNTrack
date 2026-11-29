# Pro coupon codes

A code gives a rider Pro for a set number of days. Riders type it on the
Profile screen (app and website) under **Plan → Have a Pro code?**.

- Each rider can use a given code once.
- A second, different code adds its days on top of time already left.
- Code Pro ends by itself when the days run out. Nothing needs to run.
- Code Pro is separate from paid Pro. A store purchase or cancellation never
  changes it, and it never cancels a paid plan.
- Ten wrong codes in an hour locks that account out of trying for the hour.

## Making codes

Open the Supabase dashboard → **SQL Editor** and run one of these.
Codes are 4 to 32 characters: capital letters, numbers and `-`.

```sql
-- 3 months of Pro, up to 50 riders, must be used by 31 January 2027.
INSERT INTO public.pro_coupon_codes (code, pro_days, max_redemptions, redeem_by, note)
VALUES ('MONSOON3M', 90, 50, '2027-01-31 23:59+05:30', 'Monsoon promo');

-- 1 year of Pro for a single person, no end date for using it.
INSERT INTO public.pro_coupon_codes (code, pro_days, max_redemptions, note)
VALUES ('RAHUL-FRIEND', 365, 1, 'For Rahul');
```

Leave `max_redemptions` out for no limit, and `redeem_by` out for a code that
never stops working.

## Checking and stopping codes

```sql
-- How many times each code has been used.
SELECT c.code, c.pro_days, c.max_redemptions, c.redeem_by, c.active,
       count(r.user_id) AS used
FROM public.pro_coupon_codes c
LEFT JOIN public.pro_coupon_redemptions r ON r.code = c.code
GROUP BY c.code ORDER BY c.created_at DESC;

-- Stop a code early. Riders who already used it keep their Pro.
UPDATE public.pro_coupon_codes SET active = false WHERE code = 'MONSOON3M';
```

## How it works

`supabase/migrations/074_pro_coupon_codes.sql` adds the code tables,
`profiles.promo_pro_until` and `redeem_pro_coupon(code)`. Every Pro check
(`profile_has_pro`, `ride_has_pro_access`, the active-trip limit, and
`profileTier()` in the apps) treats a rider as Pro while
`promo_pro_until` is in the future.
