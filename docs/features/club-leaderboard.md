# Crew leaderboard

Club members see a **Crew leaderboard** on the club page (app and website),
for **This month** (India time) or **All time**.

- `get_club_leaderboard(club_id, period)`: members only. It ranks members by
  kilometres on finished club rides, then by number of rides. Ties share a
  rank.
- A member gets credit for a ride they led or were on, unless they were
  marked absent or declined. Kilometres are the ride's planned route length,
  the same figure the roster shows.
- Members with no rides in the period are left off, except the viewer, who
  always sees where they stand. The top 10 are shown, plus the viewer if
  they're lower.
- A line above the list says where you stand: "You're 2nd this month. 45 km
  to pass Asha."
- Nothing from the leaderboard appears on the public club page.

Migration: `078_club_leaderboard.sql`.
