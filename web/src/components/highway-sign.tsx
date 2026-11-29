import { waypointSignTone, type RouteWaypointType } from '@ridentrack/shared';

/** 24px stroke glyphs for each stop type, drawn white on the sign. */
const GLYPHS: Record<RouteWaypointType, string> = {
  fuel: 'M6 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M4 20h13M8 8h5M15 9l3 2v6a1.5 1.5 0 0 0 3 0V9l-2-3',
  rest: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3M4 21h14',
  food: 'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 21V3c-2 1.5-3 4-3 7v3h3',
  accommodation: 'M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6M7 12.5a1.5 1.5 0 1 0 0-.01',
  repair: 'M14.5 5.5a4 4 0 0 0-5 5L4 16l4 4 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z',
  sightseeing: 'M3 19l6-9 4 5 3-4 5 8zM15 6.5a1.5 1.5 0 1 0 0-.01',
  meetup: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M16 5.5a3 3 0 0 1 0 5.5M18 15c2 .5 3 2 3 5',
  stop: 'M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  origin: 'M12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 12m-7 0a7 7 0 1 0 14 0 7 7 0 1 0-14 0',
  destination: 'M5 21V4M5 4h11l-2 4 2 4H5',
};

export function signGlyph(type: string | null | undefined): string {
  return GLYPHS[(type ?? 'stop') as RouteWaypointType] ?? GLYPHS.stop;
}

/** Markup for a map marker element. Only fixed glyph paths go in, never user text. */
export function highwaySignMarkup(type: string | null | undefined): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${signGlyph(type)}"/></svg>`;
}

/**
 * A stop drawn the way Indian roads sign it: a blue square with a white border
 * for facilities, green for the start and finish. Decorative; the stop's name
 * is always written beside it.
 */
export default function HighwaySign({ type, size = 28, className = '' }: { type: string | null | undefined; size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`hw-sign hw-sign-${waypointSignTone(type)} ${className}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 24 24" width={Math.round(size * 0.66)} height={Math.round(size * 0.66)} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d={signGlyph(type)} />
      </svg>
    </span>
  );
}
