/*
 * Live rerouting on the ride screen.
 *
 * The orange line is the captain's plan and never changes, so the whole pack
 * shares one route. A rider who leaves it gets their own "way back" line to
 * the next stop, refreshed as they ride. Stops a rider has clearly ridden past
 * are skipped, and the distance to the next stop is measured along the road.
 */

import { calculateDistanceAlongPolyline, distanceToRouteMeters } from './route';

type LatLng = { lat: number; lng: number };

/** How long a rider must stay off route before a way-back route is fetched. */
export const REROUTE_AFTER_OFF_ROUTE_MS = 30_000;
/** A way-back route is refreshed at most this often... */
export const REROUTE_MIN_INTERVAL_MS = 60_000;
/** ...or sooner once the rider has moved this far from where it was fetched. */
export const REROUTE_MOVED_METERS = 400;
/** A stop counts as passed once the rider is this far beyond it along the route. */
export const STOP_PASSED_MARGIN_METERS = 300;

function metersBetween(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Should the app fetch (or refresh) a way-back route now?
 * Back on the route clears it; a rider must be off route for a while first so a
 * fuel stop beside the highway does not trigger it.
 */
export function shouldFetchWayBack(input: {
  nowMs: number;
  offRouteSinceMs: number | null;
  position: LatLng | null;
  lastFetch: { atMs: number; from: LatLng } | null;
}): boolean {
  const { nowMs, offRouteSinceMs, position, lastFetch } = input;
  if (!position || offRouteSinceMs == null) return false;
  if (nowMs - offRouteSinceMs < REROUTE_AFTER_OFF_ROUTE_MS) return false;
  if (!lastFetch) return true;
  if (nowMs - lastFetch.atMs >= REROUTE_MIN_INTERVAL_MS) return true;
  return metersBetween(lastFetch.from, position) >= REROUTE_MOVED_METERS;
}

/** Back on the route once within half the off-route limit, so the state does not flicker at the edge. */
export function isBackOnRoute(deviationMeters: number | null, limitMeters: number): boolean {
  return deviationMeters != null && deviationMeters <= limitMeters / 2;
}

/**
 * Index of the stop the rider is heading for. Moves forward past any stop the
 * rider is clearly beyond along the route (they took another road, or the
 * 250 m arrival circle was missed), never backwards. The last stop is never skipped.
 */
export function nextStopIndexByProgress(
  position: LatLng | null,
  stops: LatLng[],
  currentIndex: number,
  routeCoordinates: number[][] | null | undefined,
  offRouteLimitMeters = 500,
): number {
  if (!position || !Array.isArray(routeCoordinates) || routeCoordinates.length < 2 || stops.length === 0) return currentIndex;
  const rider = calculateDistanceAlongPolyline(position, routeCoordinates);
  // Progress along the route only means something while the rider is near it.
  if (!(rider.distanceToRouteMeters <= offRouteLimitMeters)) return currentIndex;
  let index = Math.max(0, Math.min(currentIndex, stops.length - 1));
  while (index < stops.length - 1) {
    const stop = calculateDistanceAlongPolyline(stops[index], routeCoordinates);
    if (rider.distanceAlongRouteMeters > stop.distanceAlongRouteMeters + STOP_PASSED_MARGIN_METERS) index++;
    else break;
  }
  return index;
}

/**
 * Distance to the next stop by road. Uses the way-back route when the rider is
 * off route, the planned route while on it, and a straight line as the last resort.
 */
export function roadDistanceToStopMeters(input: {
  position: LatLng | null;
  stop: LatLng | null;
  routeCoordinates: number[][] | null | undefined;
  offRouteLimitMeters: number;
  wayBackMeters?: number | null;
}): { meters: number; byRoad: boolean } | null {
  const { position, stop, routeCoordinates, offRouteLimitMeters, wayBackMeters } = input;
  if (!position || !stop) return null;
  if (wayBackMeters != null && Number.isFinite(wayBackMeters)) return { meters: Math.round(wayBackMeters), byRoad: true };
  if (Array.isArray(routeCoordinates) && routeCoordinates.length >= 2 && distanceToRouteMeters(position, routeCoordinates) <= offRouteLimitMeters) {
    const rider = calculateDistanceAlongPolyline(position, routeCoordinates);
    const target = calculateDistanceAlongPolyline(stop, routeCoordinates);
    if (target.distanceAlongRouteMeters >= rider.distanceAlongRouteMeters) {
      return { meters: Math.round(target.distanceAlongRouteMeters - rider.distanceAlongRouteMeters), byRoad: true };
    }
  }
  return { meters: Math.round(metersBetween(position, stop)), byRoad: false };
}

export type RiderGapTone = 'near' | 'far';

/**
 * Pulse colour for a rider's marker: red ("far") when they have dropped out of
 * the pack (gap to the rider ahead over the ride's threshold) or left the
 * route; green ("near") otherwise.
 */
export function riderGapTone(input: {
  isSeparated?: boolean | null;
  distanceToRouteMeters?: number | null;
  offRouteLimitMeters: number;
  /** Without a route: straight-line distance to the nearest other rider. */
  nearestRiderMeters?: number | null;
  separationThresholdMeters: number;
}): RiderGapTone {
  if (input.isSeparated) return 'far';
  if (input.distanceToRouteMeters != null && Number.isFinite(input.distanceToRouteMeters) && input.distanceToRouteMeters > input.offRouteLimitMeters) return 'far';
  if (input.nearestRiderMeters != null && Number.isFinite(input.nearestRiderMeters) && input.nearestRiderMeters > input.separationThresholdMeters) return 'far';
  return 'near';
}

/** Straight-line distance from each rider to the nearest other rider (Infinity when alone). */
export function nearestRiderMeters(riders: Array<LatLng & { user_id: string }>): Map<string, number> {
  const out = new Map<string, number>();
  for (const a of riders) {
    let best = Number.POSITIVE_INFINITY;
    for (const b of riders) if (a !== b) best = Math.min(best, metersBetween(a, b));
    out.set(a.user_id, best);
  }
  return out;
}
