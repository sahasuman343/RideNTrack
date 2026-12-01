/**
 * "Ride now": one tap starts a live ride from where the rider stands, with no
 * planning. The server (start_ride_now) makes an open-ended ride: no fixed
 * destination, so nothing auto-stops at the start point. Solo riders get SOS
 * texts, crash detection and the family link; friends join with the code.
 */

export interface RideNowAddress {
  name?: string | null;
  street?: string | null;
  district?: string | null;
  city?: string | null;
  subregion?: string | null;
}

/** A short start label from a reverse-geocoded address: "Indiranagar, Bengaluru". */
export function rideNowPlaceLabel(address: RideNowAddress | null | undefined): string {
  if (!address) return 'Current location';
  const local = [address.district, address.street, address.name].map(s => s?.trim()).find(s => s && !/^\d+$/.test(s));
  const town = (address.city || address.subregion)?.trim();
  const parts = [...new Set([local, town].filter((s): s is string => Boolean(s)))];
  return parts.length ? parts.join(', ').slice(0, 120) : 'Current location';
}

/** "Ride now · Tue 1 Dec" in the rider's own clock. */
export function rideNowName(date: Date): string {
  const day = date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  return `Ride now · ${day}`;
}

/** Words for the rider when Ride now cannot start. */
export function rideNowErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : '';
  if (/active trip limit/i.test(message)) return 'You have too many trips running. Finish or archive one, then tap Ride now again.';
  if (/location/i.test(message)) return 'Could not find where you are. Turn on location and try again.';
  if (/network|fetch|offline/i.test(message)) return 'No signal to start the ride. Try again when you have data.';
  return message || 'Could not start the ride. Please try again.';
}

/** The safety line under the button: what SOS will do on this ride. */
export function rideNowSafetyHint(emergencyContact: string | null | undefined): string {
  return emergencyContact?.trim()
    ? 'SOS and crash detection are on. SOS texts your emergency contact.'
    : 'Add an emergency contact in your profile so SOS can text them.';
}
