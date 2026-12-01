import { useEffect, useRef, useState } from 'react';
import { isBackOnRoute, shouldFetchWayBack } from '@ridentrack/shared';

type Point = { lat: number; lng: number };

export interface WayBackRoute {
  /** Dashed line from the rider back to the next stop. */
  geometry: GeoJSON.Feature<GeoJSON.LineString>;
  meters: number;
  seconds: number;
}

/**
 * The rider's own way back when they leave the planned route. After 30 s off
 * route it asks Mapbox Directions for a road route from here to the next stop,
 * refreshes it every minute or after 400 m of riding, and drops it once the
 * rider is back on the route. The group's orange line is never changed.
 * Offline it keeps the last route it had; with none, the off-route warning still shows.
 */
export function useWayBackRoute(params: {
  active: boolean;
  position: Point | null;
  /** Metres from the planned route; null when unknown. */
  deviationMeters: number | null;
  limitMeters: number;
  stop: { latitude: number; longitude: number } | null;
  online: boolean;
  token: string;
  nowMs: number;
}): WayBackRoute | null {
  const { active, position, deviationMeters, limitMeters, stop, online, token, nowMs } = params;
  const [wayBack, setWayBack] = useState<WayBackRoute | null>(null);
  const offRouteSince = useRef<number | null>(null);
  const lastFetch = useRef<{ atMs: number; from: Point } | null>(null);
  const inFlight = useRef<AbortController | null>(null);
  const latest = useRef(position);
  latest.current = position;
  const stopKey = stop ? `${stop.latitude.toFixed(5)},${stop.longitude.toFixed(5)}` : null;

  // A new target stop invalidates the old line, and any request still out for the old stop.
  useEffect(() => {
    inFlight.current?.abort();
    inFlight.current = null;
    lastFetch.current = null;
    setWayBack(null);
  }, [stopKey]);

  useEffect(() => {
    const offRoute = active && deviationMeters != null && deviationMeters > limitMeters;
    if (!active || isBackOnRoute(deviationMeters, limitMeters)) {
      offRouteSince.current = null;
      lastFetch.current = null;
      inFlight.current?.abort();
      if (wayBack) setWayBack(null);
      return;
    }
    if (offRoute && offRouteSince.current == null) offRouteSince.current = nowMs;
    const position = latest.current;
    if (!position || !stop || !online || !token || inFlight.current) return;
    if (!shouldFetchWayBack({ nowMs, offRouteSinceMs: offRouteSince.current, position, lastFetch: lastFetch.current })) return;

    const controller = new AbortController();
    inFlight.current = controller;
    lastFetch.current = { atMs: nowMs, from: { lat: position.lat, lng: position.lng } };
    const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${position.lng},${position.lat};${stop.longitude},${stop.latitude}?geometries=geojson&overview=full&access_token=${encodeURIComponent(token)}`;
    fetch(url, { signal: controller.signal })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        const route = data?.routes?.[0];
        if (controller.signal.aborted || !route?.geometry?.coordinates?.length) return;
        setWayBack({
          geometry: { type: 'Feature', geometry: route.geometry, properties: {} },
          meters: Number(route.distance) || 0,
          seconds: Number(route.duration) || 0,
        });
      })
      .catch(() => {})
      .finally(() => { if (inFlight.current === controller) inFlight.current = null; });
    // Clock ticks drive the 30 s wait and the refresh; position is read when they fire.
  }, [active, deviationMeters, limitMeters, stopKey, online, token, nowMs]);

  useEffect(() => () => inFlight.current?.abort(), []);

  return wayBack;
}
