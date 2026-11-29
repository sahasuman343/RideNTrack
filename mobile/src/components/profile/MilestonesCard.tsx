import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatMilestoneKm, kmMilestoneLadder } from '@ridentrack/shared';
import { radius, spacing, type RidePalette } from '../../theme';
import { MilestoneStone } from './MilestoneStone';

/** Lifetime distance as a row of highway milestones: stones reached, and the next ones ahead. */
export function MilestonesCard({ totalKm, theme }: { totalKm: number; theme: RidePalette }) {
  const ladder = useMemo(() => kmMilestoneLadder(totalKm), [totalKm]);
  const s = useMemo(() => makeStyles(theme), [theme]);
  return (
    <View style={s.card}>
      <View style={s.hero}>
        <MilestoneStone top="KM" value={formatMilestoneKm(totalKm)} sub="SO FAR" reached theme={theme} scale={1.35} sway />
        <View style={s.heroText}>
          <Text style={s.eyebrow}>LIFETIME MILESTONES</Text>
          {ladder.next ? (
            <>
              <Text style={s.headline}>{formatMilestoneKm(ladder.next.remainingKm)} km to your {formatMilestoneKm(ladder.next.km)} km stone</Text>
              <View style={s.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(ladder.next.progress * 100) }}>
                <View style={[s.fill, { width: `${Math.round(ladder.next.progress * 100)}%` }]} />
              </View>
            </>
          ) : (
            <Text style={s.headline}>Every stone on the road, passed.</Text>
          )}
        </View>
      </View>
      <View style={s.grid}>
        {ladder.stones.map(stone => (
          <View key={stone.km} style={s.cell}>
            <MilestoneStone top="KM" value={formatMilestoneKm(stone.km)} sub={stone.reached ? 'DONE' : undefined} reached={stone.reached} theme={theme} scale={0.9} />
          </View>
        ))}
      </View>
    </View>
  );
}

const makeStyles = (c: RidePalette) => StyleSheet.create({
  card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.lg, marginTop: spacing.md },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  heroText: { flex: 1, gap: 8 },
  eyebrow: { color: c.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  headline: { color: c.text, fontSize: 17, fontWeight: '800', lineHeight: 22 },
  track: { height: 8, borderRadius: 4, backgroundColor: c.surfaceHigh, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: c.accent },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
  cell: { width: '33.33%', alignItems: 'center' },
});
