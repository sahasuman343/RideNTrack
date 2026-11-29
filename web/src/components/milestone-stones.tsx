import { formatMilestoneKm, kmMilestoneLadder } from '@ridentrack/shared';

/**
 * One national-highway milestone, solid: the painted face sits in front of a
 * few 1px slices pushed back in CSS 3D, so it reads as a stone with depth.
 * No WebGL, no images; with reduced motion it simply stands still.
 */
export function MilestoneStone({ top, value, sub, reached, size = 'md', sway = false }: { top: string; value: string; sub?: string; reached: boolean; size?: 'md' | 'lg'; sway?: boolean }) {
  return (
    <span className={`stone3d stone3d-${size} ${reached ? 'is-reached' : ''}`} role="img" aria-label={`${top} ${value}${sub ? ' ' + sub : ''}, ${reached ? 'reached' : 'not reached yet'}`}>
      <span className={'stone3d-body' + (sway ? ' stone3d-sway' : '')} aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => <span key={i} className="stone3d-slice" style={{ transform: `translateZ(${-(i + 1)}px)` }} />)}
        <span className="stone3d-face">
          <span className="stone3d-cap">{top}</span>
          <span className="stone3d-value">{value}</span>
          {sub && <span className="stone3d-sub">{sub}</span>}
        </span>
      </span>
    </span>
  );
}

/** Lifetime distance as milestone stones: the rider's own stone, progress to the next, and the ladder. */
export default function MilestoneStones({ totalKm }: { totalKm: number }) {
  const ladder = kmMilestoneLadder(totalKm);
  return (
    <section aria-labelledby="milestones-heading" className="panel mt-4 flex flex-col gap-6 p-5 sm:flex-row sm:items-center sm:gap-8">
      <div className="flex items-center gap-5 sm:w-[46%]">
        <MilestoneStone top="KM" value={formatMilestoneKm(totalKm)} sub="SO FAR" reached size="lg" sway />
        <div className="min-w-0 flex-1">
          <h2 id="milestones-heading" className="eyebrow-label">Lifetime milestones</h2>
          {ladder.next ? (
            <>
              <p className="mt-2 font-display text-xl font-semibold leading-snug">{formatMilestoneKm(ladder.next.remainingKm)} km to your <em style={{ color: "var(--sign-milestone-cap)" }}>{formatMilestoneKm(ladder.next.km)}</em> km stone</p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-raise" role="progressbar" aria-label={`Progress to the ${formatMilestoneKm(ladder.next.km)} km stone`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ladder.next.progress * 100)}>
                <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(ladder.next.progress * 100)}%` }} />
              </div>
            </>
          ) : <p className="mt-2 font-display text-xl font-semibold">Every stone on the road, passed.</p>}
        </div>
      </div>
      <ul className="grid flex-1 grid-cols-3 gap-y-5 sm:grid-cols-6" aria-label="Distance milestones">
        {ladder.stones.map(s => (
          <li key={s.km} className="flex justify-center">
            <MilestoneStone top="KM" value={formatMilestoneKm(s.km)} sub={s.reached ? 'DONE' : undefined} reached={s.reached} />
          </li>
        ))}
      </ul>
    </section>
  );
}
