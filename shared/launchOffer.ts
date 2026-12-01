/**
 * Launch offer: everyone who confirms their waitlist place gets 3 months of
 * Pro free, starting the first time they sign in with that email
 * (claim_waitlist_offer).
 */

export const LAUNCH_OFFER_PRO_MONTHS = 3;

export interface WaitlistOfferResult { ok: boolean; pro_until?: string; pro_days?: number; error?: string }

/** The welcome line after a successful claim, or null when there is nothing to say. */
export function launchOfferWelcome(result: WaitlistOfferResult | null | undefined): string | null {
  if (!result?.ok || !result.pro_until) return null;
  const until = new Date(result.pro_until);
  if (Number.isNaN(until.getTime())) return null;
  const date = until.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  return `Thanks for joining the waitlist. Pro is on us until ${date}.`;
}
