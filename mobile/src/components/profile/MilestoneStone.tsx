import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { ROAD_SIGN_COLOURS } from '@ridentrack/shared';
import type { RidePalette } from '../../theme';

export interface MilestoneStoneProps {
  top: string;
  value: string;
  sub?: string;
  reached: boolean;
  theme: RidePalette;
  /** 1 is a grid stone (64 x 86); the profile's lifetime stone uses about 1.4. */
  scale?: number;
  /** Slowly rocks the stone, like turning it in your hand. Off when Reduce Motion is on. */
  sway?: boolean;
}

/**
 * A national-highway milestone: yellow cap, white stone, painted numbers. A
 * darker slab offset behind the face gives it thickness; reached stones cast a
 * shadow, stones still ahead are dark and flat.
 */
export function MilestoneStone({ top, value, sub, reached, theme, scale = 1, sway = false }: MilestoneStoneProps) {
  const w = Math.round(64 * scale);
  const h = Math.round(86 * scale);
  const cap = Math.round(h * 0.38);
  const depth = Math.max(3, Math.round(4 * scale));
  const shape = { width: w, height: h, borderTopLeftRadius: w / 2, borderTopRightRadius: w / 2, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 };
  const swing = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!sway) return;
    let loop: Animated.CompositeAnimation | null = null;
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(reduce => {
      if (!alive || reduce) return;
      loop = Animated.loop(Animated.sequence([
        Animated.timing(swing, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(swing, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]));
      loop.start();
    }).catch(() => {});
    return () => { alive = false; loop?.stop(); };
  }, [sway, swing]);

  const rotateY = swing.interpolate({ inputRange: [0, 1], outputRange: ['-16deg', '-2deg'] });
  const ink = reached ? ROAD_SIGN_COLOURS.ink : theme.textMuted;

  return (
    <Animated.View
      accessible
      accessibilityLabel={`${top} ${value}${sub ? ' ' + sub : ''}, ${reached ? 'reached' : 'not reached yet'}`}
      style={{ width: w + depth, height: h + depth, transform: [{ perspective: 600 }, { rotateY: sway ? rotateY : '-10deg' }] }}
    >
      {/* the stone's side, seen past its face */}
      <View style={[styles.abs, shape, { left: depth, top: depth * 0.6, overflow: 'hidden', backgroundColor: reached ? ROAD_SIGN_COLOURS.milestoneEdge : theme.background }]}>
        <View style={{ height: cap, backgroundColor: reached ? ROAD_SIGN_COLOURS.milestoneCapEdge : theme.background }} />
      </View>
      <View
        style={[
          styles.abs, shape,
          { left: 0, top: 0, overflow: 'hidden', backgroundColor: reached ? ROAD_SIGN_COLOURS.milestone : theme.surfaceRaised },
          reached ? styles.cast : { borderWidth: 1, borderColor: theme.border },
        ]}
      >
        <View style={[styles.cap, { height: cap, paddingBottom: Math.round(4 * scale), backgroundColor: reached ? ROAD_SIGN_COLOURS.milestoneCap : theme.surfaceHigh }]}>
          <Text style={[styles.top, { color: ink, fontSize: Math.round(10 * scale) }]}>{top}</Text>
        </View>
        <Text style={[styles.value, { color: ink, fontSize: Math.round(17 * scale), marginTop: Math.round(8 * scale) }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
        {sub ? <Text style={[styles.sub, { color: ink, fontSize: Math.round(9 * scale) }]}>{sub}</Text> : null}
        {reached ? <View pointerEvents="none" style={styles.sheen} /> : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  cast: { shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 2, height: 6 }, elevation: 6 },
  cap: { alignSelf: 'stretch', justifyContent: 'flex-end', alignItems: 'center' },
  top: { fontWeight: '900', letterSpacing: 0.4 },
  value: { fontWeight: '900', alignSelf: 'center', paddingHorizontal: 4, fontVariant: ['tabular-nums'] },
  sub: { fontWeight: '800', letterSpacing: 0.8, alignSelf: 'center', marginTop: 2 },
  sheen: { position: 'absolute', left: 0, top: 0, bottom: 0, width: '30%', backgroundColor: 'rgba(255,255,255,0.18)' },
});
