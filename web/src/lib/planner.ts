'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Session } from '@supabase/supabase-js';
import { LAUNCH_OFFER_RETRY_SECONDS, PLAN_LIMITS, launchOfferShouldRetry, profileTier, type SubscriptionTier, type WaitlistOfferResult } from '@ridentrack/shared';
import { supabase } from '@/lib/supabase';

// Launch offer: a confirmed waitlist email gets 3 months of Pro on first
// sign-in. Asked once per page load, with a few retries if the server can't
// be reached; the server grants it once ever. A grant tells useEffectiveTier
// to read the plan again.
const PLAN_CHANGED = 'ridentrack:plan-changed';
const offerAsked = new Set<string>();
function claimLaunchOffer(userId: string, attempt = 0) {
  if (attempt === 0 && offerAsked.has(userId)) return;
  offerAsked.add(userId);
  const retry = () => {
    const wait = LAUNCH_OFFER_RETRY_SECONDS[attempt];
    if (wait !== undefined) window.setTimeout(() => claimLaunchOffer(userId, attempt + 1), wait * 1000);
  };
  void supabase.rpc('claim_waitlist_offer').then(({ data, error }) => {
    const result = data as WaitlistOfferResult | null;
    if (launchOfferShouldRetry(result, error)) return retry();
    if (result?.ok) window.dispatchEvent(new Event(PLAN_CHANGED));
  }, retry);
}

/** Returns the signed-in session, sending signed-out visitors to /login. */
export function useRequiredSession(): Session | null {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      if (!data.session) router.replace('/login?next=' + encodeURIComponent(window.location.pathname));
      else { setSession(data.session); claimLaunchOffer(data.session.user.id); }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!next) router.replace('/login');
    });
    return () => { cancelled = true; subscription.unsubscribe(); };
  }, [router]);
  return session;
}

/**
 * The plan whose limits apply, matching the mobile app: paid Pro, Pro from a
 * code, or Pro for everyone while `beta_free_pro` is on. Limits are also enforced by the database, so this only
 * shapes what the form offers.
 */
export function useEffectiveTier(userId: string | undefined): SubscriptionTier {
  const [tier, setTier] = useState<SubscriptionTier>('free');
  // Bumped when the window regains focus, a launch offer is granted, or code Pro runs out, so the form never offers limits the database refuses.
  const [check, setCheck] = useState(0);
  const [promoUntil, setPromoUntil] = useState<string | null>(null);
  useEffect(() => {
    const onFocus = () => setCheck(c => c + 1);
    window.addEventListener('focus', onFocus);
    window.addEventListener(PLAN_CHANGED, onFocus);
    return () => { window.removeEventListener('focus', onFocus); window.removeEventListener(PLAN_CHANGED, onFocus); };
  }, []);
  useEffect(() => {
    if (!promoUntil) return;
    const ms = Date.parse(promoUntil) - Date.now();
    if (!Number.isFinite(ms) || ms <= 0 || ms > 2 ** 31 - 1) return;
    const t = window.setTimeout(() => setCheck(c => c + 1), ms + 1000);
    return () => window.clearTimeout(t);
  }, [promoUntil]);
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void Promise.all([
      supabase.from('profiles').select('subscription_tier, promo_pro_until').eq('id', userId).single(),
      supabase.rpc('get_my_flags'),
    ]).then(([profile, flags]) => {
      if (cancelled) return;
      const beta = Array.isArray(flags.data) && flags.data.some((f: { key?: string; enabled?: boolean }) => f.key === 'beta_free_pro' && f.enabled);
      const own = profile.data as { subscription_tier?: SubscriptionTier; promo_pro_until?: string | null } | null;
      setPromoUntil(own?.promo_pro_until ?? null);
      setTier(beta ? 'pro_tourer' : profileTier(own));
    }, () => {});
    return () => { cancelled = true; };
  }, [userId, check]);
  return tier;
}

export function routePointLimit(tier: SubscriptionTier) {
  return PLAN_LIMITS[tier].maxWaypointsPerTrip;
}

export const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '';

/** Server errors in words a rider understands. */
export function friendlyTripError(error: unknown, fallback: string): string {
  const message = (error as { message?: string } | null)?.message || '';
  if (/active trip limit/i.test(message)) return 'You have reached the active trip limit for your plan. Complete or archive a trip first.';
  if (/waypoint|route point/i.test(message) && /limit/i.test(message)) return 'This trip has more route points than your plan allows.';
  if (/not its leader|permission|42501/i.test(message)) return 'Only the trip leader can do that.';
  return message || fallback;
}

export function formatTripDates(start?: string | null, end?: string | null): string {
  const fmt = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  if (start && end) return start === end ? fmt(start) : `${fmt(start)} – ${fmt(end)}`;
  if (start) return fmt(start);
  return 'Dates not set';
}
