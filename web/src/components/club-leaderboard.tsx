'use client';
import { useEffect, useState } from 'react';
import {
  LEADERBOARD_PERIODS, leaderboardNudge, leaderboardRowDetail,
  type LeaderboardPeriod, type LeaderboardRow,
} from '@ridentrack/shared';
import { supabase } from '@/lib/supabase';

/** Crew leaderboard: members ranked by km on finished club rides. Members only. */
export function ClubLeaderboard({ clubId }: { clubId: string }) {
  const [period, setPeriod] = useState<LeaderboardPeriod>('month');
  const [result, setResult] = useState<{ key: string; rows: LeaderboardRow[] | null; error: boolean } | null>(null);
  const key = `${clubId}:${period}`;

  useEffect(() => {
    let cancelled = false;
    supabase.rpc('get_club_leaderboard', { p_club_id: clubId, p_period: period }).then(({ data, error }) => {
      if (!cancelled) setResult({ key: `${clubId}:${period}`, rows: error ? null : ((data as LeaderboardRow[] | null) ?? []), error: !!error });
    });
    return () => { cancelled = true; };
  }, [clubId, period]);

  const current = result?.key === key ? result : null;
  const rows = current?.rows ?? null;
  const shown = rows?.filter(r => r.rides > 0).slice(0, 10) ?? [];
  const meBelow = rows?.find(r => r.is_me && r.rides > 0 && !shown.includes(r));
  const nudge = rows ? leaderboardNudge(rows, period) : null;

  return (
    <section aria-labelledby="leaderboard-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="leaderboard-heading" className="font-display text-xl font-semibold">Crew leaderboard</h2>
        <div role="group" aria-label="Leaderboard period" className="flex gap-1">
          {LEADERBOARD_PERIODS.map(p => (
            <button key={p.key} type="button" aria-pressed={period === p.key} onClick={() => setPeriod(p.key)}
              className={'rounded border px-2.5 py-1 text-xs ' + (period === p.key ? 'border-accent text-fg' : 'border-line2 text-muted hover:text-fg')}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {current?.error && <p className="notice notice-error mt-3">Could not load the leaderboard.</p>}
      {!current && <div role="status" aria-label="Loading the leaderboard" className="mt-3 h-24 animate-pulse rounded bg-surface" />}
      {nudge && <p className="mt-3 text-sm font-medium">{nudge}</p>}
      {shown.length > 0 && (
        <ol className="panel mt-3 divide-y divide-line">
          {[...shown, ...(meBelow ? [meBelow] : [])].map(r => (
            <li key={r.user_id} className={'flex items-center gap-3 px-4 py-2.5 ' + (r.is_me ? 'bg-raise' : '')}>
              <span className={'w-6 shrink-0 text-center font-mono text-sm ' + (r.rank <= 3 ? 'text-accent' : 'text-muted')}>{r.rank}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.display_name}{r.is_me ? ' (you)' : ''}</span>
              <span className="text-xs text-muted">{leaderboardRowDetail(r)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
