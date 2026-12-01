import React, { memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Icon } from '../ui';
import { NhBoard } from './NhBoard';
import type { RoadClass } from '@ridentrack/shared';
import type { RidePalette } from '../../theme';
import type { RideStyles } from './rideStyles';

function formatDistance(meters: number | null): string {
  if (meters == null) return '—';
  return meters >= 1000 ? (meters / 1000).toFixed(1) + ' km' : meters + ' m';
}

export interface RideHudProps {
  s: RideStyles;
  theme: RidePalette;
  targetName: string;
  /** Waypoint type of the next stop, for its highway sign. Null when heading for the destination. */
  targetType?: string | null;
  /** Road leading to the target: sets the board's colour and shields. */
  road?: RoadClass;
  distanceToNextStopMeters: number | null;
  distanceCoveredMeters: number;
  currentSpeedKmh: number | string;
  onOpenStats: () => void;
  /** Sheet is hidden: one glanceable line instead of the board and the stats row. */
  compact?: boolean;
}

/**
 * Hero target, speed, trail and next stop. Memoised and fed throttled values,
 * so it repaints at most once a second however fast GPS fixes arrive.
 */
export const RideHud = memo(function RideHud({ s, theme, targetName, targetType, road, distanceToNextStopMeters, distanceCoveredMeters, currentSpeedKmh, onOpenStats, compact = false }: RideHudProps) {
  if (compact) {
    return (
      <View style={s.hudPeek}>
        <Icon name="flag-outline" size="sm" color={theme.accent} />
        <Text style={s.hudPeekTarget} numberOfLines={1}>{targetName}</Text>
        <Text style={s.hudPeekValue}>{formatDistance(distanceToNextStopMeters)}</Text>
        <View style={s.hudDivider} />
        <Text style={s.hudPeekValue}>{currentSpeedKmh} km/h</Text>
      </View>
    );
  }
  return (
    <>
      <View style={s.nhBoardRow}>
        <NhBoard
          label={targetType ? 'NEXT STOP' : 'DESTINATION'}
          destination={targetName}
          distance={formatDistance(distanceToNextStopMeters)}
          type={targetType ?? 'destination'}
          tone={road?.tone}
          shields={road?.shields}
        />
      </View>

      <TouchableOpacity activeOpacity={0.88} onPress={onOpenStats} style={s.hudContainer}>
        <View style={s.hudItem}>
          <Text style={s.hudValue}>{currentSpeedKmh}</Text>
          <Text style={s.hudLabel}>KM/H</Text>
        </View>
        <View style={s.hudDivider} />
        <View style={s.hudItem}>
          <Text style={s.hudValue}>{formatDistance(distanceCoveredMeters)}</Text>
          <Text style={s.hudLabel}>TRAIL</Text>
        </View>
        <View style={s.hudDivider} />
        <View style={s.hudItem}>
          <Text style={s.hudValue}>{formatDistance(distanceToNextStopMeters)}</Text>
          <Text style={s.hudLabel}>NEXT STOP</Text>
        </View>
        <View style={s.hudDivider} />
        <View style={s.hudItem}>
          <Icon name="stats-chart-outline" size="lg" color={theme.accent} />
          <Text style={s.hudLabel}>STATS</Text>
        </View>
      </TouchableOpacity>
    </>
  );
});
