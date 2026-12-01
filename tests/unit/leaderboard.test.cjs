const test = require('node:test');
const assert = require('node:assert/strict');
const { loader } = require('./loader.cjs');

const shared = loader()('shared/leaderboard.ts');
const row = (rank, name, km, rides, is_me = false) => ({ rank, user_id: name, display_name: name, km, rides, is_me });

test('ordinals', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(shared.ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th']);
});

test('nudge tells you how far to the next rider', () => {
  const rows = [row(1, 'Asha', 640, 5), row(2, 'Ravi', 420, 3), row(3, 'Me', 375, 3, true)];
  assert.equal(shared.leaderboardNudge(rows, 'month'), "You're 3rd this month. 45 km to pass Ravi.");
  assert.equal(shared.leaderboardNudge([row(1, 'Me', 900, 6, true), row(2, 'Asha', 10, 1)], 'all'), 'You lead the crew.');
  assert.equal(shared.leaderboardNudge([row(1, 'Me', 120, 1, true), row(1, 'Asha', 120, 1)], 'month'), 'You share 1st place this month.');
  assert.equal(shared.leaderboardNudge([row(1, 'Asha', 120, 1), row(2, 'Me', 0, 0, true)], 'month'), 'Finish a club ride to get on the board this month.');
  assert.match(shared.leaderboardNudge([row(1, 'Me', 0, 0, true)], 'month'), /first one/);
});

test('row detail', () => {
  assert.equal(shared.leaderboardRowDetail({ km: 1240, rides: 9 }), '1,240 km · 9 rides');
  assert.equal(shared.leaderboardRowDetail({ km: 80, rides: 1 }), '80 km · 1 ride');
});
