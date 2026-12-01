/**
 * Fair meeting point. Riders on the same trip often start from different
 * parts of a city. Each rider tells the trip where they start from; the
 * captain gets a suggested meetup that keeps the longest ride-to-meet as
 * short as possible, leaning towards the destination when that costs
 * almost nothing, and then picks a real fuel stop near it.
 */
import { distanceMeters } from './route';

export interface LatLng { lat: number; lng: number }
export interface StartPoint extends LatLng { name: string; label?: string | null }

export interface FairMeetingPoint extends LatLng {
  /** Longest ride any one rider has to reach the meeting point, in km. */
  maxKm: number;
  /** Each rider's straight-line distance to the meeting point, longest first. */
  legs: Array<{ name: string; km: number }>;
  /** True when the point was moved towards the destination. */
  leansToDestination: boolean;
}

/** Riders may ride this much further (15%, at least 1 km) so the meetup sits on the way out. */
const LEAN_SLACK = 0.15;
const LEAN_MIN_KM = 1;

function valid(p: LatLng | null | undefined): p is LatLng {
  return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
}

const km = (a: LatLng, b: LatLng) => distanceMeters(a, b) / 1000;
const farthestKm = (p: LatLng, points: LatLng[]) => points.reduce((m, q) => Math.max(m, km(p, q)), 0);

/**
 * Centre of the smallest circle around all starts (Badoiu-Clarkson): the point
 * where the rider who lives furthest away rides as little as possible.
 * Works on a flat local projection, which is exact enough within a region.
 */
export function minimaxCentre(points: LatLng[]): LatLng | null {
  const pts = points.filter(valid);
  if (!pts.length) return null;
  const lat0 = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
  const kx = Math.cos((lat0 * Math.PI) / 180);
  const xy = pts.map(p => ({ x: p.lng * kx, y: p.lat }));
  let c = { x: xy.reduce((s, p) => s + p.x, 0) / xy.length, y: xy.reduce((s, p) => s + p.y, 0) / xy.length };
  for (let i = 1; i <= 2000; i++) {
    let far = xy[0], best = -1;
    for (const p of xy) {
      const d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2;
      if (d > best) { best = d; far = p; }
    }
    c = { x: c.x + (far.x - c.x) / (i + 1), y: c.y + (far.y - c.y) / (i + 1) };
  }
  return { lat: c.y, lng: c.x / kx };
}

export function fairMeetingPoint(starts: StartPoint[], destination?: LatLng | null): FairMeetingPoint | null {
  const pts = starts.filter(valid);
  if (pts.length < 2) return null;
  const centre = minimaxCentre(pts)!;
  const radius = farthestKm(centre, pts);
  let point = centre;
  let leans = false;
  if (valid(destination)) {
    const budget = Math.max(radius * (1 + LEAN_SLACK), radius + LEAN_MIN_KM);
    // Walk from the centre towards the destination while nobody's ride grows past the budget.
    const steps = Math.min(400, Math.max(1, Math.ceil(km(centre, destination) / 0.25)));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const candidate = { lat: centre.lat + (destination.lat - centre.lat) * t, lng: centre.lng + (destination.lng - centre.lng) * t };
      if (farthestKm(candidate, pts) > budget) break;
      point = candidate;
      leans = true;
    }
  }
  const legs = pts
    .map(p => ({ name: p.name, km: Math.round(km(point, p) * 10) / 10 }))
    .sort((a, b) => b.km - a.km);
  return { lat: point.lat, lng: point.lng, maxKm: legs[0].km, legs, leansToDestination: leans };
}

/** "Everyone rides 14 km or less to get there." */
export function fairMeetingSummary(point: FairMeetingPoint): string {
  const maxKm = point.maxKm < 10 ? point.maxKm.toFixed(1) : String(Math.round(point.maxKm));
  return `Everyone rides ${maxKm} km or less to get there${point.leansToDestination ? ', and it is on the way out' : ''}.`;
}

export interface MeetingSpot { id: string; name: string; address: string; lat: number; lng: number; distanceM: number }

/** Fuel stops near the suggested point: easy to find, a place to wait, a top-up before the ride. */
export async function searchMeetingSpots(
  near: LatLng,
  token: string,
  fetchImpl: typeof fetch = fetch,
  limit = 3,
): Promise<MeetingSpot[]> {
  if (!token || !valid(near)) return [];
  const params = new URLSearchParams({
    proximity: `${near.lng},${near.lat}`,
    limit: String(limit * 3),
    language: 'en',
    access_token: token,
  });
  const res = await fetchImpl(`https://api.mapbox.com/search/searchbox/v1/category/gas_station?${params}`);
  if (!res.ok) throw new Error('Could not look up places near the meeting point.');
  const json = await res.json() as { features?: Array<{ geometry?: { coordinates?: number[] }; properties?: { mapbox_id?: string; name?: string; full_address?: string; address?: string } }> };
  const spots: MeetingSpot[] = [];
  for (const f of json.features ?? []) {
    const [lng, lat] = f.geometry?.coordinates ?? [];
    const p = { lat: Number(lat), lng: Number(lng) };
    if (!valid(p) || !f.properties?.name) continue;
    // The same pump is often listed several times under different names.
    if (spots.some(s => distanceMeters(s, p) < 60)) continue;
    spots.push({
      id: f.properties.mapbox_id ?? `${lat},${lng}`,
      name: f.properties.name,
      address: f.properties.full_address ?? f.properties.address ?? f.properties.name,
      ...p,
      distanceM: Math.round(distanceMeters(near, p)),
    });
  }
  return spots.sort((a, b) => a.distanceM - b.distanceM).slice(0, limit);
}
