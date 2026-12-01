import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import {
  fairMeetingPoint,
  fairMeetingSummary,
  rideNowPlaceLabel,
  searchMeetingSpots,
  type MeetingSpot,
} from '@ridentrack/shared';
import { supabase } from '../../lib/supabase';
import { useRideTheme, radius, spacing, type RidePalette } from '../../theme';
import { Button } from '../ui';

const TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN || '';

type StartRow = { user_id: string; display_name: string; label: string | null; lat: number; lng: number; is_me: boolean };

/**
 * Fair meeting point on a planned trip. Each rider shares where they start
 * from; the captain gets a suggested meetup that keeps the longest ride to it
 * short, with real fuel stops nearby to pick from.
 */
export function MeetingPointCard({ rideId, isCaptain, riderCount, meetupName, destination, onChanged }: {
  rideId: string;
  isCaptain: boolean;
  riderCount: number;
  meetupName?: string | null;
  /** [lng, lat] */
  destination?: [number, number] | null;
  onChanged: () => void;
}) {
  const theme = useRideTheme();
  const s = useMemo(() => makeStyles(theme), [theme]);
  const [starts, setStarts] = useState<StartRow[] | null>(null);
  const [spots, setSpots] = useState<MeetingSpot[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const { data, error: rpcError } = await supabase.rpc('get_ride_start_points', { p_ride_id: rideId });
    if (!rpcError) setStarts((data as StartRow[] | null) ?? []);
  }, [rideId]);
  useEffect(() => { void refresh(); }, [refresh]);
  // Other riders share their starts while this screen is open: check again on
  // coming back to the app, and every minute while it is on screen.
  useEffect(() => {
    const sub = AppState.addEventListener('change', st => { if (st === 'active') void refresh(); });
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refresh(); }, 60000);
    return () => { sub.remove(); clearInterval(timer); };
  }, [refresh]);

  const destLng = Array.isArray(destination) ? destination[0] : null;
  const destLat = Array.isArray(destination) ? destination[1] : null;
  const fair = useMemo(() => {
    if (!starts) return null;
    const dest = destLat != null && destLng != null ? { lat: destLat, lng: destLng } : null;
    return fairMeetingPoint(starts.map(r => ({ name: r.display_name, label: r.label, lat: r.lat, lng: r.lng })), dest);
  }, [starts, destLat, destLng]);

  useEffect(() => {
    if (!isCaptain || !fair || !TOKEN) { setSpots([]); return; }
    let cancelled = false;
    searchMeetingSpots(fair, TOKEN).then(found => { if (!cancelled) setSpots(found); }, () => { if (!cancelled) setSpots([]); });
    return () => { cancelled = true; };
  }, [isCaptain, fair?.lat, fair?.lng]);

  if (!starts) return null;
  const mine = starts.find(r => r.is_me);

  const shareMyStart = async () => {
    setBusy('start');
    setError(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') throw new Error('Location permission is needed to share where you start.');
      const position = await Location.getLastKnownPositionAsync({ maxAge: 300000, requiredAccuracy: 1000 })
        ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      let label = 'My start';
      try {
        const [address] = await Location.reverseGeocodeAsync(position.coords);
        label = rideNowPlaceLabel(address);
      } catch { /* the point is enough */ }
      const { error: rpcError } = await supabase.rpc('set_my_start_point', { p_ride_id: rideId, p_label: label, p_lat: position.coords.latitude, p_lng: position.coords.longitude });
      if (rpcError) throw new Error(rpcError.message);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your start point.');
    } finally {
      setBusy(null);
    }
  };

  const clearMyStart = async () => {
    setBusy('start');
    setError(null);
    const { error: rpcError } = await supabase.rpc('set_my_start_point', { p_ride_id: rideId, p_label: null, p_lat: null, p_lng: null });
    if (rpcError) setError(rpcError.message);
    await refresh();
    setBusy(null);
  };

  const setMeetup = async (key: string, place: { name: string; address: string; lat: number; lng: number; id?: string | null }) => {
    setBusy(key);
    setError(null);
    try {
      const { error: rpcError } = await supabase.rpc('set_trip_meeting_point', {
        p_ride_id: rideId, p_name: place.name, p_address: place.address, p_lat: place.lat, p_lng: place.lng, p_place_id: place.id ?? null,
      });
      if (rpcError) throw new Error(rpcError.message);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not set the meeting point.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={s.card}>
      <Text style={s.kicker}>MEETING POINT</Text>
      <Text style={s.title}>{meetupName || 'Not set yet'}</Text>
      <Text style={s.meta}>
        {starts.length} of {riderCount} rider{riderCount === 1 ? '' : 's'} shared where they start from.
        {mine ? ` You: ${mine.label || 'shared'}.` : ''}
      </Text>
      <View style={s.row}>
        <Button
          title={mine ? 'Update my start' : 'I start from here'}
          variant="secondary"
          size="sm"
          loading={busy === 'start'}
          onPress={() => void shareMyStart()}
          accessibilityLabel="Share your current location as where you start from. Other riders see it rounded to about a kilometre."
        />
        {mine && <Button title="Remove" variant="ghost" size="sm" disabled={!!busy} onPress={() => void clearMyStart()} />}
      </View>
      <Text style={s.fine}>Other riders see your start rounded to about 1 km. It is deleted when the ride ends.</Text>

      {isCaptain && fair && (
        <View style={s.suggest}>
          <Text style={s.subTitle}>Fair spot for everyone</Text>
          <Text style={s.meta}>{fairMeetingSummary(fair)}</Text>
          <Text style={s.fine}>{fair.legs.map(l => `${l.name} ${l.km} km`).join(' · ')}</Text>
          {spots.map(spot => (
            <View key={spot.id} style={s.spotRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.spotName} numberOfLines={1}>{spot.name}</Text>
                <Text style={s.fine} numberOfLines={1}>{(spot.distanceM / 1000).toFixed(1)} km from the fair spot · {spot.address}</Text>
              </View>
              <Button title="Meet here" size="sm" loading={busy === spot.id} disabled={!!busy && busy !== spot.id}
                onPress={() => void setMeetup(spot.id, { ...spot })} />
            </View>
          ))}
          <Button
            title={spots.length ? 'Use the exact fair spot' : 'Meet at the fair spot'}
            variant={spots.length ? 'ghost' : 'primary'}
            size="sm"
            loading={busy === 'exact'}
            disabled={!!busy && busy !== 'exact'}
            onPress={() => void setMeetup('exact', { name: 'Fair meeting point', address: `${fair.lat.toFixed(5)}, ${fair.lng.toFixed(5)}`, lat: fair.lat, lng: fair.lng })}
          />
        </View>
      )}
      {isCaptain && !fair && (
        <View style={s.row}>
          <Text style={[s.fine, { flex: 1 }]}>Once two riders share their start, you get a fair meeting spot here.</Text>
          <Button title="Check again" variant="ghost" size="sm" onPress={() => void refresh()} />
        </View>
      )}
      {error ? <Text style={[s.meta, { color: theme.danger }]}>{error}</Text> : null}
    </View>
  );
}

const makeStyles = (c: RidePalette) => StyleSheet.create({
  card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  kicker: { color: c.subtle, fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  title: { color: c.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  subTitle: { color: c.text, fontSize: 15, fontWeight: '700' },
  meta: { color: c.textMuted, fontSize: 13, lineHeight: 19 },
  fine: { color: c.subtle, fontSize: 12, lineHeight: 17 },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  suggest: { gap: spacing.sm, marginTop: spacing.sm, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: c.border },
  spotRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  spotName: { color: c.text, fontSize: 14, fontWeight: '700' },
});
