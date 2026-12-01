/**
 * Crew leaderboard for a club (get_club_leaderboard): members ranked by
 * kilometres on finished club rides, this month or all time.
 */

export type LeaderboardPeriod = 'month' | 'all';

export interface LeaderboardRow {
  rank: number;
  user_id: string;
  display_name: string;
  km: number;
  rides: number;
  is_me: boolean;
}

export const LEADERBOARD_PERIODS: Array<{ key: LeaderboardPeriod; label: string }> = [
  { key: 'month', label: 'This month' },
  { key: 'all', label: 'All time' },
];

export function ordinal(n: number): string {
  const v = n % 100;
  const suffix = v >= 11 && v <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${suffix ?? 'th'}`;
}

/** One line for the rider about their place: "You're 3rd this month. 45 km to pass Asha." */
export function leaderboardNudge(rows: LeaderboardRow[], period: LeaderboardPeriod): string | null {
  const when = period === 'month' ? ' this month' : '';
  const me = rows.find(r => r.is_me);
  const ridden = rows.filter(r => r.rides > 0);
  if (!ridden.length) return period === 'month' ? 'No club rides finished this month yet. The first one puts you on the board.' : 'No club rides finished yet.';
  if (!me || me.rides === 0) return `Finish a club ride to get on the board${when}.`;
  if (me.rank === 1) {
    const tied = rows.filter(r => r.rank === 1 && !r.is_me).length;
    return tied ? `You share 1st place${when}.` : `You lead the crew${when}.`;
  }
  const ahead = rows.filter(r => r.km > me.km).sort((a, b) => a.km - b.km)[0];
  const gap = ahead ? ahead.km - me.km : 0;
  return `You're ${ordinal(me.rank)}${when}.${ahead ? ` ${gap.toLocaleString('en-IN')} km to pass ${ahead.display_name}.` : ''}`;
}

/** "1,240 km · 9 rides" */
export function leaderboardRowDetail(row: Pick<LeaderboardRow, 'km' | 'rides'>): string {
  return `${row.km.toLocaleString('en-IN')} km · ${row.rides} ride${row.rides === 1 ? '' : 's'}`;
}
