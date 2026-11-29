import type { RouteWaypointType } from './route';

/**
 * Indian highway signage, reused as UI. Guide boards (where a road goes) are
 * green on highways and blue on city roads, facility signs (fuel, food, stay, mechanic) are blue squares with a
 * white border, and distance is counted on yellow-capped white milestones.
 */
export const ROAD_SIGN_COLOURS = {
  guide: '#1d6b3c',
  guideEdge: '#124227',
  facility: '#1f4fa8',
  facilityEdge: '#132f66',
  face: '#f4f3ef',
  milestone: '#f4f3ef',
  milestoneCap: '#f2c230',
  milestoneEdge: '#a9a69e',
  milestoneCapEdge: '#b8901a',
  ink: '#121214',
  post: '#9aa0a6',
} as const;

export type RoadSignTone = 'guide' | 'facility';

/** Start and finish read as guide boards; every stop along the way is a facility sign. */
export function waypointSignTone(type: RouteWaypointType | string | null | undefined): RoadSignTone {
  return type === 'origin' || type === 'destination' ? 'guide' : 'facility';
}

/** Lifetime distances that earn a milestone stone, in km. */
export const KM_MILESTONES = [100, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000] as const;

export interface MilestoneStone { km: number; reached: boolean }
export interface MilestoneLadder {
  stones: MilestoneStone[];
  reachedCount: number;
  next: { km: number; remainingKm: number; progress: number } | null;
}

/**
 * The stones to show for a rider's lifetime distance: every stone reached
 * (newest last) plus the next few to aim for, capped at `visible`.
 */
export function kmMilestoneLadder(totalKm: number | null | undefined, visible = 6, ahead = 2): MilestoneLadder {
  const km = Number.isFinite(totalKm) && (totalKm as number) > 0 ? (totalKm as number) : 0;
  const all = KM_MILESTONES.map(m => ({ km: m, reached: km >= m }));
  const reachedCount = all.filter(s => s.reached).length;
  const end = Math.min(all.length, reachedCount + ahead);
  const start = Math.max(0, end - visible);
  const nextStone = all.find(s => !s.reached) ?? null;
  const previous = reachedCount > 0 ? all[reachedCount - 1].km : 0;
  const next = nextStone
    ? {
        km: nextStone.km,
        remainingKm: Math.max(0, Math.ceil(nextStone.km - km)),
        progress: Math.min(1, Math.max(0, (km - previous) / (nextStone.km - previous))),
      }
    : null;
  return { stones: all.slice(start, end), reachedCount, next };
}

/** Indian digit grouping, as painted on the stones: 1,000 / 25,000 / 1,00,000. */
export function formatMilestoneKm(km: number): string {
  return Math.round(km).toLocaleString('en-IN');
}

export type GuideBoardTone = 'highway' | 'city';
export interface RoadClass { tone: GuideBoardTone; shields: string[] }

const ROAD_REF = /\b(NH|SH|AH|NE|MDR)[\s-]?(\d{1,4}[A-Z]?)\b/gi;

/**
 * Reads a route leg's road names (Mapbox's leg summary, such as "NH3, Khardung La Road")
 * and decides the guide board's colour the way Indian roads paint them: green on
 * national and state highways, Asian highways and expressways, blue on city and
 * other roads. Shields are the highway numbers worth printing on the board.
 */
export function classifyRoad(summary: string | null | undefined): RoadClass {
  const text = typeof summary === 'string' ? summary : '';
  const shields: string[] = [];
  for (const m of text.matchAll(ROAD_REF)) {
    const prefix = m[1].toUpperCase();
    if (prefix === 'MDR') continue;
    const ref = `${prefix} ${m[2].toUpperCase()}`;
    if (!shields.includes(ref)) shields.push(ref);
  }
  const highway = shields.length > 0 || /\b(expressway|highway)\b/i.test(text);
  return { tone: highway ? 'highway' : 'city', shields: shields.slice(0, 2) };
}

export function guideBoardColours(tone: GuideBoardTone): { face: string; edge: string } {
  return tone === 'highway'
    ? { face: ROAD_SIGN_COLOURS.guide, edge: ROAD_SIGN_COLOURS.guideEdge }
    : { face: ROAD_SIGN_COLOURS.facility, edge: ROAD_SIGN_COLOURS.facilityEdge };
}
