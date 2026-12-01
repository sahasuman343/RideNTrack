/**
 * Rides nearby: upcoming public rides that start, or meet up, close to the
 * rider (get_rides_nearby), joinable straight from the list (join_public_ride).
 */

export interface NearbyRide {
  id: string;
  name: string;
  origin: string;
  destination: string;
  start_date: string | null;
  distance_km: number;
  from_meetup: boolean | null;
  route_km: number;
  organizer_name: string;
  club_name: string | null;
  rider_count: number;
  max_participants: number | null;
  paid: boolean;
  joined: boolean;
}

export const NEARBY_RADIUS_KM = 150;

function dayLabel(iso: string | null, today: Date): string {
  if (!iso) return 'Date to be set';
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((date.getTime() - start.getTime()) / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "4.2 km away · Tomorrow · 6 riders" */
export function nearbyRideLine(ride: Pick<NearbyRide, 'distance_km' | 'from_meetup' | 'start_date' | 'rider_count' | 'max_participants'>, today: Date = new Date()): string {
  const km = ride.distance_km < 10 ? Number(ride.distance_km).toFixed(1) : String(Math.round(ride.distance_km));
  const where = `${km} km away${ride.from_meetup ? ' (meetup)' : ''}`;
  const riders = ride.max_participants
    ? `${ride.rider_count}/${ride.max_participants} riders`
    : `${ride.rider_count} rider${ride.rider_count === 1 ? '' : 's'}`;
  return [where, dayLabel(ride.start_date, today), riders].join(' · ');
}

export type NearbyAction = 'open' | 'join' | 'register' | 'full';

/** What the button on a nearby ride does. */
export function nearbyRideAction(ride: Pick<NearbyRide, 'joined' | 'paid' | 'rider_count' | 'max_participants'>): NearbyAction {
  if (ride.joined) return 'open';
  if (ride.paid) return 'register';
  if (ride.max_participants != null && ride.rider_count >= ride.max_participants) return 'full';
  return 'join';
}
