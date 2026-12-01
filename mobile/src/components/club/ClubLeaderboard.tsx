import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  LEADERBOARD_PERIODS,
  leaderboardNudge,
  leaderboardRowDetail,
  type LeaderboardPeriod,
  type LeaderboardRow,
} from '@ridentrack/shared';
import { supabase } from '../../lib/supabase';
import { useRideTheme, radius, spacing, type RidePalette } from '../../theme';
import { SegmentedControl } from '../ui';

/** Crew leaderboard: members ranked by km on finished club rides. Members only. */
export function ClubLeaderboard({ clubId }: { clubId: string }) {
  const theme = useRideTheme();
  const s = useMemo(() => makeStyles(theme), [theme]);
  const [period, setPeriod] = useState<LeaderboardPeriod>('month');
  const [rows, setRows] = useState<LeaderboardRow[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(false);
    supabase.rpc('get_club_leaderboard', { p_club_id: clubId, p_period: period }).then(({ data, error: rpcError }) => {
      if (cancelled) return;
      if (rpcError) setError(true);
      else setRows((data as LeaderboardRow[] | null) ?? []);
    });
    return () => { cancelled = true; };
  }, [clubId, period]);

  const nudge = rows ? leaderboardNudge(rows, period) : null;
  const shown = rows?.filter(r => r.rides > 0).slice(0, 10) ?? [];
  const meBelow = rows?.find(r => r.is_me && r.rides > 0 && !shown.includes(r));

  return (
    <View style={s.card}>
      <Text style={s.kicker}>CREW LEADERBOARD</Text>
      <SegmentedControl<LeaderboardPeriod>
        options={LEADERBOARD_PERIODS}
        selectedKey={period}
        onSelect={setPeriod}
        accessibilityLabel="Leaderboard period"
      />
      {error ? <Text style={s.meta}>Could not load the leaderboard.</Text> : null}
      {nudge ? <Text style={s.nudge}>{nudge}</Text> : null}
      {[...shown, ...(meBelow ? [meBelow] : [])].map(r => (
        <View key={r.user_id} style={[s.row, r.is_me && s.rowMe]} accessibilityLabel={`${r.rank}. ${r.display_name}, ${leaderboardRowDetail(r)}`}>
          <Text style={[s.rank, r.rank <= 3 && { color: theme.accent }]}>{r.rank}</Text>
          <Text style={s.name} numberOfLines={1}>{r.display_name}{r.is_me ? ' (you)' : ''}</Text>
          <Text style={s.meta}>{leaderboardRowDetail(r)}</Text>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (c: RidePalette) => StyleSheet.create({
  card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  kicker: { color: c.subtle, fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  nudge: { color: c.text, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  meta: { color: c.textMuted, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 6, paddingHorizontal: spacing.sm, borderRadius: radius.sm },
  rowMe: { backgroundColor: c.accentSoft },
  rank: { width: 24, color: c.textMuted, fontSize: 15, fontWeight: '800', textAlign: 'center' },
  name: { flex: 1, color: c.text, fontSize: 14, fontWeight: '600' },
});
