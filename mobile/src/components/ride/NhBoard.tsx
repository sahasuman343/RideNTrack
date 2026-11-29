import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ROAD_SIGN_COLOURS, guideBoardColours, type GuideBoardTone, type RouteWaypointType } from '@ridentrack/shared';
import { HighwaySign } from '../ui/HighwaySign';

export interface NhBoardProps {
  label: string;
  destination: string;
  distance: string;
  type?: RouteWaypointType | string | null;
  /** Green on highways, blue on city roads, as Indian guide boards are painted. */
  tone?: GuideBoardTone;
  /** Highway numbers to print as shields, such as NH 3. */
  shields?: string[];
}

/**
 * The next stop as a guide board: green on highways (with the road's NH or SH
 * shield), blue on city roads, white border and letters, and the stop's
 * facility sign on the right. A darker slab behind the face
 * gives it the thickness of a real metal board without any 3D rendering.
 */
export const NhBoard = memo(function NhBoard({ label, destination, distance, type, tone = 'highway', shields = [] }: NhBoardProps) {
  const colours = guideBoardColours(tone);
  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityLabel={`${label}: ${destination}, ${distance}${shields.length ? ', on ' + shields.join(' and ') : ''}`}
    >
      <View style={[styles.edge, { backgroundColor: colours.edge }]} />
      <View style={[styles.face, { backgroundColor: colours.face }]}>
        <View style={styles.inner}>
          <View style={styles.text}>
            <View style={styles.chips}>
              <View style={styles.chip}><Text style={styles.chipText}>{label}</Text></View>
              {shields.map(ref => (
                <View key={ref} style={styles.shield}><Text style={styles.shieldText}>{ref}</Text></View>
              ))}
            </View>
            <View style={styles.row}>
              <Text style={styles.destination} numberOfLines={1}>↑ {destination}</Text>
              <Text style={styles.distance}>{distance}</Text>
            </View>
          </View>
          {type ? <HighwaySign type={type} size={38} /> : null}
        </View>
        <View pointerEvents="none" style={styles.sheen} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { paddingRight: 4, paddingBottom: 5 },
  edge: {
    position: 'absolute', left: 4, top: 5, right: 0, bottom: 0,
    borderRadius: 8,
  },
  face: {
    borderRadius: 8, padding: 4, overflow: 'hidden',
    shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 10, shadowOffset: { width: 0, height: 8 }, elevation: 8,
  },
  inner: {
    borderWidth: 2, borderColor: ROAD_SIGN_COLOURS.face, borderRadius: 5,
    paddingVertical: 8, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  text: { flex: 1, minWidth: 0, gap: 5 },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shield: { borderWidth: 1, borderColor: ROAD_SIGN_COLOURS.ink, backgroundColor: ROAD_SIGN_COLOURS.face, borderRadius: 3, paddingHorizontal: 6, paddingVertical: 1 },
  shieldText: { color: ROAD_SIGN_COLOURS.ink, fontSize: 11, fontWeight: '900' },
  chip: { alignSelf: 'flex-start', backgroundColor: ROAD_SIGN_COLOURS.face, borderRadius: 3, paddingHorizontal: 6, paddingVertical: 1 },
  chipText: { color: ROAD_SIGN_COLOURS.ink, fontSize: 11, fontWeight: '900', letterSpacing: 0.6 },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  destination: { flex: 1, color: ROAD_SIGN_COLOURS.face, fontSize: 20, fontWeight: '800' },
  distance: { color: ROAD_SIGN_COLOURS.face, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  // Top-light on the metal; flat colour, no gradient dependency.
  sheen: { position: 'absolute', left: 0, right: 0, top: 0, height: '38%', backgroundColor: 'rgba(255,255,255,0.07)' },
});
