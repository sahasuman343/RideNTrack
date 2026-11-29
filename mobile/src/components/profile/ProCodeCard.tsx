import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  couponMessage, couponProLabel, normaliseCouponCode, profileTier, type CouponRedeemResult,
} from '@ridentrack/shared';
import { useAuth } from '../../hooks/useAuth';
import { supabase } from '../../lib/supabase';
import { useRideTheme, radius, spacing, type RidePalette } from '../../theme';

/** Plan status and a box to redeem a Pro code. */
export function ProCodeCard() {
  const theme = useRideTheme();
  const s = useMemo(() => makeStyles(theme), [theme]);
  const { profile, reloadProfile } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  if (!profile) return null;

  const paid = profile.subscription_tier === 'pro_tourer';
  const status = paid ? 'Pro Tourer' : couponProLabel(profile.promo_pro_until) ?? (profileTier(profile) === 'pro_tourer' ? 'Pro Tourer' : 'Free');
  const cleaned = normaliseCouponCode(code);

  async function redeem() {
    if (!cleaned || busy) return;
    setBusy(true); setNotice(null);
    const { data, error } = await supabase.rpc('redeem_pro_coupon', { p_code: cleaned });
    const result = error ? null : (data as CouponRedeemResult | null);
    setNotice(couponMessage(result));
    if (result?.ok) {
      setCode('');
      await reloadProfile().catch(() => {});
    }
    setBusy(false);
  }

  return (
    <View style={s.card}>
      <View style={s.headRow}>
        <Text style={s.title}>Plan</Text>
        <Text style={s.status}>{status}</Text>
      </View>
      <Text style={s.label}>Have a Pro code?</Text>
      <View style={s.row}>
        <TextInput
          style={s.input}
          value={code}
          onChangeText={setCode}
          placeholder="MONSOON3M"
          placeholderTextColor={theme.textMuted}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={40}
          returnKeyType="done"
          onSubmitEditing={() => void redeem()}
          accessibilityLabel="Pro code"
        />
        <TouchableOpacity
          style={[s.button, (!cleaned || busy) && s.buttonOff]}
          disabled={!cleaned || busy}
          onPress={() => void redeem()}
          accessibilityRole="button"
          accessibilityLabel="Redeem Pro code"
        >
          <Text style={s.buttonText}>{busy ? 'Checking…' : 'Redeem'}</Text>
        </TouchableOpacity>
      </View>
      {notice && (
        <Text style={[s.notice, { color: notice.ok ? theme.green : theme.danger }]} accessibilityLiveRegion="polite">
          {notice.text}
        </Text>
      )}
    </View>
  );
}

const makeStyles = (c: RidePalette) => StyleSheet.create({
  card: { backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: spacing.lg, gap: spacing.sm },
  headRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md },
  title: { color: c.text, fontSize: 14, fontWeight: '900', letterSpacing: 0.5 },
  status: { color: c.textMuted, fontSize: 12, fontWeight: '700', flexShrink: 1, textAlign: 'right' },
  label: { color: c.textMuted, fontSize: 12, fontWeight: '700', marginTop: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.sm },
  input: { flex: 1, minHeight: 44, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border, backgroundColor: c.input, color: c.text, paddingHorizontal: spacing.md, fontSize: 15, fontWeight: '700', letterSpacing: 1 },
  button: { minHeight: 44, paddingHorizontal: spacing.lg, borderRadius: radius.sm, backgroundColor: c.accent, justifyContent: 'center' },
  buttonOff: { opacity: 0.5 },
  buttonText: { color: c.onAccent, fontSize: 14, fontWeight: '800' },
  notice: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
});
