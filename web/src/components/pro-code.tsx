'use client';
import { useState } from 'react';
import {
  couponMessage, couponProLabel, normaliseCouponCode, profileTier,
  type CouponRedeemResult, type Profile,
} from '@ridentrack/shared';
import { supabase } from '@/lib/supabase';

/** Plan status and a box to redeem a Pro code. */
export default function ProCode({ profile, onRedeemed }: { profile: Profile; onRedeemed: (promoProUntil: string) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const paid = profile.subscription_tier === 'pro_tourer';
  const codeLabel = couponProLabel(profile.promo_pro_until);
  const status = paid ? 'Pro Tourer' : codeLabel ?? (profileTier(profile) === 'pro_tourer' ? 'Pro Tourer' : 'Free');

  async function redeem(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = normaliseCouponCode(code);
    if (!cleaned || busy) return;
    setBusy(true); setNotice(null);
    const { data, error } = await supabase.rpc('redeem_pro_coupon', { p_code: cleaned });
    setBusy(false);
    const result = error ? null : (data as CouponRedeemResult | null);
    setNotice(couponMessage(result));
    if (result?.ok) { setCode(''); onRedeemed(result.pro_until); }
  }

  return (
    <section aria-labelledby="plan-heading" className="panel mt-6 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="plan-heading" className="font-display text-xl font-semibold">Plan</h2>
        <p className="text-sm text-muted">{status}</p>
      </div>
      <form onSubmit={redeem} className="mt-4 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <label htmlFor="pro-code" className="field-label">Have a Pro code?</label>
          <input
            id="pro-code" className="field uppercase" value={code} maxLength={40}
            autoComplete="off" autoCapitalize="characters" spellCheck={false}
            onChange={e => setCode(e.target.value)} placeholder="MONSOON3M"
          />
        </div>
        <button type="submit" disabled={busy || !normaliseCouponCode(code)} className="btn btn-primary disabled:opacity-50">{busy ? 'Checking…' : 'Redeem'}</button>
      </form>
      {notice && <p role={notice.ok ? 'status' : 'alert'} className={'notice mt-4 ' + (notice.ok ? '' : 'notice-error')}>{notice.text}</p>}
    </section>
  );
}
