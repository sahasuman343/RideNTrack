import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { NEARBY_RADIUS_KM, nearbyRideAction, nearbyRideLine, type NearbyRide } from '@ridentrack/shared';
import { supabase } from '../../lib/supabase';
import { useRideTheme, radius, spacing, type RidePalette } from '../../theme';
import { Button, Icon } from '../ui';

const ACTION_LABEL = { open: 'Open', join: 'Join', register: 'Register', full: 'Full' } as const;

/**
 * Upcoming public rides near the rider, on the Join screen. Location is asked
 * for only when the rider taps, and is used for this one search.
 */
export function RidesNearby() {
  const theme = useRideTheme();
  const s = useMemo(() => makeStyles(theme), [theme]);
  const router = useRouter();
  const [rides, setRides] = useState<NearbyRide[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [joining, setJoining] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const search = async () => {
    setSearching(true);
    setError(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') throw new Error('Allow location to see rides near you.');
      const position = await Location.getLastKnownPositionAsync({ maxAge: 600000, requiredAccuracy: 5000 })
        ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      const { data, error: rpcError } = await supabase.rpc('get_rides_nearby', {
        p_lat: position.coords.latitude, p_lng: position.coords.longitude, p_radius_km: NEARBY_RADIUS_KM, p_limit: 20,
      });
      if (rpcError) throw new Error(rpcError.message);
      setRides((data as NearbyRide[] | null) ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not search for rides.');
    } finally {
      setSearching(false);
    }
  };

  const act = async (ride: NearbyRide) => {
    const action = nearbyRideAction(ride);
    if (action === 'full') return;
    if (action !== 'join') { router.push(`/trip/${ride.id}`); return; }
    setJoining(ride.id);
    setError(null);
    try {
      const { error: rpcError } = await supabase.rpc('join_public_ride', { p_ride_id: ride.id });
      if (rpcError) throw new Error(rpcError.message);
      setRides(current => current?.map(r => (r.id === ride.id ? { ...r, joined: true, rider_count: r.rider_count + 1 } : r)) ?? null);
      router.push(`/trip/${ride.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not join the ride.');
    } finally {
      setJoining(null);
    }
  };

  return (
    <View style={s.card}>
      <View style={s.headRow}>
        <Icon name="compass-outline" size="md" color={theme.accent} />
        <Text style={s.title}>Rides near you</Text>
      </View>
      <Text style={s.meta}>Upcoming public rides starting within {NEARBY_RADIUS_KM} km. Join without a code.</Text>
      {rides === null ? (
        <Button title="Find rides near me" variant="secondary" loading={searching} onPress={() => void search()} />
      ) : rides.length === 0 ? (
        <>
          <Text style={s.meta}>No public rides near you yet. Start one with Ride now, or make your next trip public.</Text>
          <Button title="Search again" variant="ghost" size="sm" loading={searching} onPress={() => void search()} />
        </>
      ) : (
        rides.map(ride => {
          const action = nearbyRideAction(ride);
          return (
            <View key={ride.id} style={s.rideRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.rideName} numberOfLines={1}>{ride.name}</Text>
                <Text style={s.fine} numberOfLines={1}>{ride.origin} → {ride.destination}{ride.route_km ? ` · ${ride.route_km} km` : ''}</Text>
                <Text style={s.fine} numberOfLines={1}>{nearbyRideLine(ride)}</Text>
                <Text style={s.fine} numberOfLines={1}>By {ride.club_name || ride.organizer_name}{ride.paid ? ' · Paid ride' : ''}</Text>
              </View>
              <Button
                title={ACTION_LABEL[action]}
                size="sm"
                variant={action === 'join' ? 'primary' : 'secondary'}
                disabled={action === 'full' || (!!joining && joining !== ride.id)}
                loading={joining === ride.id}
                onPress={() => void act(ride)}
                accessibilityLabel={`${ACTION_LABEL[action]} ${ride.name}`}
              />
            </View>
          );
        })
      )}
      {error ? <Text style={[s.meta, { color: theme.danger }]}>{error}</Text> : null}
    </View>
  );
}

const makeStyles = (c: RidePalette) => StyleSheet.create({
  card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, marginTop: spacing.lg },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { color: c.text, fontSize: 17, fontWeight: '800' },
  meta: { color: c.textMuted, fontSize: 13, lineHeight: 19 },
  fine: { color: c.subtle, fontSize: 12, lineHeight: 17 },
  rideRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: c.border },
  rideName: { color: c.text, fontSize: 15, fontWeight: '700' },
});
