import * as Location from 'expo-location';
import { rideNowName, rideNowPlaceLabel, type Ride } from '@ridentrack/shared';
import { supabase } from './supabase';

/**
 * One tap from Home: find where the rider is and start an open-ended live ride
 * there (start_ride_now). Returns the ride; the caller opens the live map,
 * which starts location sharing, SOS and crash detection as for any ride.
 */
export async function startRideNow(): Promise<Ride> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== 'granted') throw new Error('Location permission is needed to start a ride.');

  let position = await Location.getLastKnownPositionAsync({ maxAge: 60000, requiredAccuracy: 500 });
  if (!position) position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  const { latitude, longitude } = position.coords;

  let place = 'Current location';
  try {
    const [address] = await Location.reverseGeocodeAsync({ latitude, longitude });
    place = rideNowPlaceLabel(address);
  } catch {
    // The coordinates are enough; the place name is a nicety.
  }

  const { data, error } = await supabase.rpc('start_ride_now', {
    p_place: place,
    p_lng: longitude,
    p_lat: latitude,
    p_name: rideNowName(new Date()),
  });
  if (error) throw error;
  if (!data?.id) throw new Error('Could not start the ride. Please try again.');
  return data as Ride;
}
