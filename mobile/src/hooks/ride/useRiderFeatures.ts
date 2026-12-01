import { useMemo } from 'react';
import { calculatePackFormation, getRiderLiveStatus, nearestRiderMeters, riderGapTone, riderPresence } from '@ridentrack/shared';
import type { RiderFeatureCollection } from '../../components/ride/RideMap';

type RiderPoint = { user_id: string; display_name?: string; lat: number; lng: number; timestamp: string; speed?: number | null; is_active?: boolean };

/**
 * Rider dots for the map. Each one carries a gap tone for its pulse: "far"
 * (red) when the rider has dropped out of the pack or left the route, "near"
 * (green) otherwise. Without a planned route, "far" means no other rider is
 * within the ride's separation distance.
 */
export function useRiderFeatures(params: {
  points: RiderPoint[];
  userId: string | null | undefined;
  now: number;
  rideStatus: string | undefined;
  /** Planned route as [lng, lat] pairs, for pack order and gaps. */
  routeCoordinates: number[][] | null | undefined;
  offRouteLimitMeters: number;
  separationThresholdMeters: number;
}): RiderFeatureCollection {
  const { points, userId, now, rideStatus, routeCoordinates, offRouteLimitMeters, separationThresholdMeters } = params;
  return useMemo<RiderFeatureCollection>(() => {
    const valid = points.filter(p => typeof p?.lng === 'number' && typeof p?.lat === 'number' && Number.isFinite(p.lng) && Number.isFinite(p.lat));
    // Gaps are measured between live riders only: a stale last fix between two
    // live riders must not make the one behind look close to the pack.
    const live = valid.filter(p => {
      const status = getRiderLiveStatus(p, rideStatus, now).status;
      return status !== 'disconnected' && status !== 'completed';
    });
    const hasRoute = Array.isArray(routeCoordinates) && routeCoordinates.length >= 2;
    const pack = new Map(hasRoute ? calculatePackFormation(live, routeCoordinates, separationThresholdMeters).map(p => [p.userId, p]) : []);
    const nearest = hasRoute ? null : nearestRiderMeters(live);
    return {
      type: 'FeatureCollection',
      features: valid.map(p => {
        const liveStatus = getRiderLiveStatus(p, rideStatus, now);
        const progress = pack.get(p.user_id);
        // Only riders we are hearing from pulse; a stale dot just fades.
        const tone = liveStatus.status === 'disconnected' || liveStatus.status === 'completed'
          ? 'none'
          : riderGapTone({
            isSeparated: progress?.isSeparated,
            distanceToRouteMeters: progress?.distanceToRouteMeters,
            offRouteLimitMeters,
            nearestRiderMeters: nearest?.get(p.user_id),
            separationThresholdMeters,
          });
        return {
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] },
          properties: {
            name: p.display_name || 'Rider',
            mine: p.user_id === userId,
            stale: liveStatus.status === 'disconnected',
            status: liveStatus.status,
            age: p.user_id === userId ? '' : (() => { const presence = riderPresence(p.timestamp, now); return presence.state === 'live' ? '' : presence.label; })(),
            tone,
          },
        };
      }),
    };
  }, [points, userId, now, rideStatus, routeCoordinates, offRouteLimitMeters, separationThresholdMeters]);
}
