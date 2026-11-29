/**
 * 2-Tier Monetization & Host-Unlocks-Group Entitlements
 */

export type SubscriptionTier = 'free' | 'pro_tourer';

export interface TierLimits {
  tier: SubscriptionTier;
  maxActiveTrips: number;
  maxTripDays: number | null; // null = unlimited
  maxWaypointsPerTrip: number;
  maxParticipantsPerRide: number;
  locationRetentionDays: number | null; // null = unlimited
  supportsTopographicalMaps: boolean;
  supportsGpxExport: boolean;
  supportsGpxImport: boolean;
  supportsTouringIntelligence: boolean;
  supportsExpensesAndJournal: boolean;
  supportsSpectatorLink: boolean;
  supportsChatAttachments: boolean;
  supportsOfflineWeatherRadar: boolean;
}

export const TIER_LIMITS: Record<SubscriptionTier, TierLimits> = {
  free: {
    tier: 'free',
    maxActiveTrips: 5,
    maxTripDays: 2,
    maxWaypointsPerTrip: 5,
    maxParticipantsPerRide: 6,
    locationRetentionDays: 7,
    supportsTopographicalMaps: false,
    supportsGpxExport: false,
    supportsGpxImport: false,
    supportsTouringIntelligence: false,
    supportsExpensesAndJournal: false,
    supportsSpectatorLink: false,
    supportsChatAttachments: false,
    supportsOfflineWeatherRadar: false,
  },
  pro_tourer: {
    tier: 'pro_tourer',
    maxActiveTrips: 100,
    maxTripDays: null,
    maxWaypointsPerTrip: 50,
    maxParticipantsPerRide: 50,
    locationRetentionDays: null,
    supportsTopographicalMaps: true,
    supportsGpxExport: true,
    supportsGpxImport: true,
    supportsTouringIntelligence: true,
    supportsExpensesAndJournal: true,
    supportsSpectatorLink: true,
    supportsChatAttachments: true,
    supportsOfflineWeatherRadar: true,
  },
};

// Backward-compatible alias
export type PlanLimits = TierLimits;
export const PLAN_LIMITS = TIER_LIMITS;

export interface RideEntitlements {
  effectiveTier: SubscriptionTier;
  limits: TierLimits;
  isHostUnlocked: boolean;
  canJoinAnyRide: true;
  canUseSos: true;
  canUseTripChat: true;
}

export function resolveRideEntitlements(params: {
  hostTier?: SubscriptionTier | null;
  userTier?: SubscriptionTier | null;
  hasExpeditionPass?: boolean;
}): RideEntitlements {
  const isHostUnlocked = params.hostTier === 'pro_tourer' || Boolean(params.hasExpeditionPass);
  const effectiveTier: SubscriptionTier =
    isHostUnlocked || params.userTier === 'pro_tourer' ? 'pro_tourer' : 'free';

  return {
    effectiveTier,
    limits: TIER_LIMITS[effectiveTier],
    isHostUnlocked,
    canJoinAnyRide: true,
    canUseSos: true,
    canUseTripChat: true,
  };
}

// ----- Coupon codes ---------------------------------------------------------

/** True while Pro from a coupon code is still running. */
export function couponProActive(promoProUntil: string | null | undefined, now: Date = new Date()): boolean {
  if (!promoProUntil) return false;
  const until = Date.parse(promoProUntil);
  return Number.isFinite(until) && until > now.getTime();
}

/** The rider's own plan: paid Pro, or Pro from a code that has not run out. */
export function profileTier(
  profile: { subscription_tier?: SubscriptionTier | null; promo_pro_until?: string | null } | null | undefined,
  now: Date = new Date(),
): SubscriptionTier {
  if (profile?.subscription_tier === 'pro_tourer') return 'pro_tourer';
  return couponProActive(profile?.promo_pro_until, now) ? 'pro_tourer' : 'free';
}

/** Tidies what a rider typed: no spaces, upper case. */
export function normaliseCouponCode(input: string): string {
  return input.replace(/\s+/g, '').toUpperCase();
}

export type CouponRedeemResult =
  | { ok: true; pro_until: string; pro_days?: number }
  | { ok: false; error: string };

const COUPON_ERRORS: Record<string, string> = {
  not_signed_in: 'Sign in again, then enter the code.',
  too_many_attempts: 'Too many wrong codes. Try again in an hour.',
  invalid: "That code doesn't exist. Check the spelling and try again.",
  expired: 'That code has expired.',
  used_up: 'That code has been used the most times it can be.',
  already_used: "You've already used that code.",
};

/** Words for the rider after redeem_pro_coupon answers. */
export function couponMessage(result: CouponRedeemResult | null | undefined, locale = 'en-IN'): { ok: boolean; text: string } {
  if (!result) return { ok: false, text: 'Could not check the code. Check your connection and try again.' };
  if (result.ok) {
    const until = new Date(result.pro_until).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
    return { ok: true, text: `Pro is on until ${until}.` };
  }
  return { ok: false, text: COUPON_ERRORS[result.error] || 'That code could not be used. Try again.' };
}

/** "Pro from a code until 3 March 2027", or null when no code Pro is running. */
export function couponProLabel(promoProUntil: string | null | undefined, now: Date = new Date(), locale = 'en-IN'): string | null {
  if (!couponProActive(promoProUntil, now)) return null;
  const until = new Date(promoProUntil as string).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  return `Pro from a code, until ${until}`;
}

export interface PaymentArchitectureConfig {
  provider: 'razorpay' | 'stripe';
  currency: 'INR' | 'USD';
  monthlyPlanPriceInr: number;
  annualPlanPriceInr: number;
  expeditionPassPriceInr: number;
  merchantName: string;
}

/**
 * Reference prices for India only. Since F19 the stores set the real price per
 * country and the app shows the store's own localised string; these numbers
 * are a fallback for Indian riders before the store answers.
 */
export const PAYMENT_CONFIG: PaymentArchitectureConfig = {
  provider: 'razorpay',
  currency: 'INR',
  monthlyPlanPriceInr: 199,
  annualPlanPriceInr: 1799,
  expeditionPassPriceInr: 99,
  merchantName: 'RideNTrack Pro Tourer',
};

export function canCreateMoreTrips(currentActiveCount: number, tier: SubscriptionTier = 'free'): boolean {
  return currentActiveCount < TIER_LIMITS[tier].maxActiveTrips;
}

export function canAddMoreWaypoints(currentWaypointsCount: number, tier: SubscriptionTier = 'free'): boolean {
  return currentWaypointsCount < PLAN_LIMITS[tier].maxWaypointsPerTrip;
}

// ----- F19 localised pricing ------------------------------------------------

export type PricedProduct = 'pro_monthly' | 'pro_annual' | 'expedition_pass' | 'club_monthly' | 'club_annual';

const REFERENCE_INR: Partial<Record<PricedProduct, number>> = {
  pro_monthly: PAYMENT_CONFIG.monthlyPlanPriceInr,
  pro_annual: PAYMENT_CONFIG.annualPlanPriceInr,
  expedition_pass: PAYMENT_CONFIG.expeditionPassPriceInr,
};

/**
 * The price to show: the store's localised string when it has answered;
 * otherwise the Indian reference price, but only for riders in India (or
 * when the region is unknown). Elsewhere null: never show rupees to a rider
 * the store will charge in another currency.
 */
export function priceText(
  product: PricedProduct,
  storePrices: Partial<Record<PricedProduct, string>> | null | undefined,
  region: string | null | undefined,
  suffix = '',
): string | null {
  const store = storePrices?.[product];
  if (store) return `${store}${suffix}`;
  const inIndia = !region || region.toUpperCase() === 'IN';
  const ref = REFERENCE_INR[product];
  return inIndia && ref != null ? `₹${ref}${suffix}` : null;
}

/** One sentence for places that mention Pro in passing; avoids a currency when it is unknown. */
export function proPriceSentence(storePrices: Partial<Record<PricedProduct, string>> | null | undefined, region: string | null | undefined): string {
  const monthly = priceText('pro_monthly', storePrices, region, '/month');
  const pass = priceText('expedition_pass', storePrices, region, ' a trip');
  if (monthly && pass) return `Pro Tourer ${monthly}, or an Expedition Pass for ${pass}.`;
  return 'Pro Tourer or an Expedition Pass for one trip; prices are shown in your store.';
}

