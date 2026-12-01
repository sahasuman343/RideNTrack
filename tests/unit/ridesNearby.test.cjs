const test = require('node:test');
const assert = require('node:assert/strict');
const { loader } = require('./loader.cjs');

const shared = loader()('shared/ridesNearby.ts');
const TODAY = new Date(2026, 11, 1, 10, 0);

test('one line says how far, when and how many', () => {
  assert.equal(shared.nearbyRideLine({ distance_km: 4.23, from_meetup: false, start_date: '2026-12-02', rider_count: 6, max_participants: null }, TODAY), '4.2 km away · Tomorrow · 6 riders');
  assert.equal(shared.nearbyRideLine({ distance_km: 42.6, from_meetup: true, start_date: '2026-12-01', rider_count: 1, max_participants: 10 }, TODAY), '43 km away (meetup) · Today · 1/10 riders');
  assert.match(shared.nearbyRideLine({ distance_km: 3, from_meetup: null, start_date: '2026-12-06', rider_count: 2, max_participants: null }, TODAY), /Dec/);
  assert.match(shared.nearbyRideLine({ distance_km: 3, from_meetup: null, start_date: null, rider_count: 2, max_participants: null }, TODAY), /Date to be set/);
});

test('the button matches the ride', () => {
  assert.equal(shared.nearbyRideAction({ joined: true, paid: true, rider_count: 9, max_participants: 9 }), 'open');
  assert.equal(shared.nearbyRideAction({ joined: false, paid: true, rider_count: 1, max_participants: null }), 'register');
  assert.equal(shared.nearbyRideAction({ joined: false, paid: false, rider_count: 5, max_participants: 5 }), 'full');
  assert.equal(shared.nearbyRideAction({ joined: false, paid: false, rider_count: 4, max_participants: 5 }), 'join');
});
