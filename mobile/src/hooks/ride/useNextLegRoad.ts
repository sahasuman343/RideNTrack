import { useEffect, useRef, useState } from 'react';
import { classifyRoad, type RoadClass } from '@ridentrack/shared';

type Point = { lat: number; lng: number };

/**
 * Which kind of road leads to the next stop, for the guide board's colour:
 * green on highways, blue in the city. One small Directions request (no
 * geometry) each time the next stop changes, cached per stop; offline or on
 * any failure the board keeps the highway green it starts with.
 */
export function useNextLegRoad(params: { position: Point | null; stop: { latitude: number; longitude: number } | null; online: boolean; token: string }): RoadClass {
  const { position, stop, online, token } = params;
  const [road, setRoad] = useState<RoadClass>({ tone: 'highway', shields: [] });
  const cache = useRef(new Map<string, RoadClass>());
  const latest = useRef(position);
  latest.current = position;
  const key = stop ? `${stop.latitude.toFixed(5)},${stop.longitude.toFixed(5)}` : null;
  const hasPosition = !!position;

  useEffect(() => {
    if (!key || !stop) return;
    const known = cache.current.get(key);
    if (known) { setRoad(known); return; }
    const from = latest.current;
    if (!from || !online || !token) return;
    const controller = new AbortController();
    const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${from.lng},${from.lat};${stop.longitude},${stop.latitude}?overview=false&steps=false&access_token=${encodeURIComponent(token)}`;
    fetch(url, { signal: controller.signal })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        const summary = data?.routes?.[0]?.legs?.[0]?.summary;
        if (typeof summary !== 'string' || controller.signal.aborted) return;
        const result = classifyRoad(summary);
        cache.current.set(key, result);
        setRoad(result);
      })
      .catch(() => {});
    return () => controller.abort();
    // Re-run only when the stop changes or a first fix arrives, not on every GPS update.
  }, [key, online, token, hasPosition]);

  return road;
}
