import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Icon } from '../ui';
import type { RidePalette } from '../../theme';
import type { RideStyles } from './rideStyles';

export interface MapFabStackProps {
  s: RideStyles;
  theme: RidePalette;
  /** Distance from the screen bottom, so both stacks ride just above the sheet. */
  bottom: number;
  /** Map camera is following the rider. */
  follow: boolean;
  /** No GPS fix yet, so there is nothing to recenter on. */
  canRecenter: boolean;
  onRecenter: () => void;
  onFitGroup: () => void;
  unreadChat: number;
  onChat: () => void;
  /** Null while the ride is not live. */
  onAlert: (() => void) | null;
  /** Null while the ride is not live. */
  navigate: { label: string; provider: string; onPress: () => void; onLongPress: () => void } | null;
}

/**
 * Everything the rider reaches for mid-ride floats on the map instead of taking
 * room in the header or the sheet. Left: camera (recenter, whole group).
 * Right, thumb side: alert, chat and navigate, with navigate largest and lowest.
 */
export function MapFabStack(props: MapFabStackProps) {
  const { s, theme, bottom, follow, canRecenter, onRecenter, onFitGroup, unreadChat, onChat, onAlert, navigate } = props;
  return (
    <>
      <View style={[s.mapFabStack, s.mapFabStackLeft, { bottom }]} pointerEvents="box-none">
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Show the whole group"
          style={s.mapFab}
          onPress={onFitGroup}
        >
          <Icon name="people-outline" size="md" color={theme.text} />
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Follow my location"
          accessibilityState={{ selected: follow, disabled: !canRecenter }}
          style={[s.mapFab, follow && s.mapFabSelected]}
          disabled={!canRecenter}
          onPress={onRecenter}
        >
          <Icon name={follow ? 'locate' : 'locate-outline'} size="md" color={follow ? theme.accent : theme.text} />
        </TouchableOpacity>
      </View>

      <View style={[s.mapFabStack, { bottom }]} pointerEvents="box-none">
        {onAlert && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Broadcast alert to group"
            style={s.mapFab}
            onPress={onAlert}
          >
            <Icon name="megaphone-outline" size="md" color={theme.warning} />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={unreadChat > 0 ? `Trip Chat, ${unreadChat} new` : 'Trip Chat'}
          style={s.mapFab}
          onPress={onChat}
        >
          <Icon name="chatbubbles-outline" size="md" color={theme.text} />
          {unreadChat > 0 && (
            <View style={s.mapFabBadge}>
              <Text style={s.mapFabBadgeText}>{unreadChat > 9 ? '9+' : unreadChat}</Text>
            </View>
          )}
        </TouchableOpacity>
        {navigate && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={navigate.label}
            accessibilityHint="Hold to switch navigation app"
            style={[s.mapFab, s.mapFabPrimary]}
            onPress={navigate.onPress}
            onLongPress={navigate.onLongPress}
          >
            <Icon name="navigate" size="lg" color={theme.onAccent} />
            <View style={s.mapFabCaption}>
              <Text style={s.mapFabCaptionText} numberOfLines={1}>{navigate.provider.split(' ')[0].toUpperCase()}</Text>
            </View>
          </TouchableOpacity>
        )}
      </View>
    </>
  );
}
