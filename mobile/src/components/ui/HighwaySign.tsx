import React from 'react';
import { View } from 'react-native';
import { ROAD_SIGN_COLOURS, waypointSignTone, type RouteWaypointType } from '@ridentrack/shared';
import { WAYPOINT_ICONS } from '../../icons';
import { Icon } from './Icon';

export interface HighwaySignProps {
  type: RouteWaypointType | string | null | undefined;
  size?: number;
}

/**
 * A stop drawn the way Indian roads sign it: a blue square with a white border
 * for facilities (fuel, food, stay, mechanic), green for the start and finish.
 * Decorative: the stop's name always sits next to it.
 */
export function HighwaySign({ type, size = 28 }: HighwaySignProps) {
  const tone = waypointSignTone(type);
  const icon = WAYPOINT_ICONS[(type ?? 'stop') as RouteWaypointType] ?? 'location-outline';
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: Math.max(3, Math.round(size / 8)),
        borderWidth: size >= 24 ? 2 : 1.5,
        borderColor: ROAD_SIGN_COLOURS.face,
        backgroundColor: tone === 'guide' ? ROAD_SIGN_COLOURS.guide : ROAD_SIGN_COLOURS.facility,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={icon} size={Math.round(size * 0.58)} color={ROAD_SIGN_COLOURS.face} />
    </View>
  );
}
