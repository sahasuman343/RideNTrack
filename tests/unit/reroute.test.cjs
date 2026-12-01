const test = require('node:test');
const assert = require('node:assert/strict');
const { loader } = require('./loader.cjs');

const r = loader()('shared/reroute.ts');

// A straight road heading north, ~11 km long (0.1 deg latitude).
const route = [[77.6, 12.9], [77.6, 13.0]];
const stops = [{ lat: 12.93, lng: 77.6 }, { lat: 12.96, lng: 77.6 }, { lat: 12.99, lng: 77.6 }];

test('way-back route waits 30 s off route, then refreshes on time or distance', () => {
  const pos = { lat: 12.95, lng: 77.62 };
  assert.equal(r.shouldFetchWayBack({ nowMs: 10_000, offRouteSinceMs: null, position: pos, lastFetch: null }), false);
  assert.equal(r.shouldFetchWayBack({ nowMs: 20_000, offRouteSinceMs: 0, position: pos, lastFetch: null }), false);
  assert.equal(r.shouldFetchWayBack({ nowMs: 30_000, offRouteSinceMs: 0, position: pos, lastFetch: null }), true);
  const lastFetch = { atMs: 30_000, from: pos };
  assert.equal(r.shouldFetchWayBack({ nowMs: 50_000, offRouteSinceMs: 0, position: pos, lastFetch }), false);
  assert.equal(r.shouldFetchWayBack({ nowMs: 90_000, offRouteSinceMs: 0, position: pos, lastFetch }), true);
  assert.equal(r.shouldFetchWayBack({ nowMs: 50_000, offRouteSinceMs: 0, position: { lat: 12.955, lng: 77.62 }, lastFetch }), true, 'moved ~550 m');
});

test('back on route only inside half the limit, so it does not flicker', () => {
  assert.equal(r.isBackOnRoute(300, 500), false);
  assert.equal(r.isBackOnRoute(200, 500), true);
  assert.equal(r.isBackOnRoute(null, 500), false);
});

test('stops the rider has ridden past are skipped, never backwards, never the last', () => {
  assert.equal(r.nextStopIndexByProgress({ lat: 12.92, lng: 77.6 }, stops, 0, route), 0);
  assert.equal(r.nextStopIndexByProgress({ lat: 12.97, lng: 77.6 }, stops, 0, route), 2, 'past stops 0 and 1');
  assert.equal(r.nextStopIndexByProgress({ lat: 12.91, lng: 77.6 }, stops, 1, route), 1, 'never goes backwards');
  assert.equal(r.nextStopIndexByProgress({ lat: 12.999, lng: 77.6 }, stops, 2, route), 2, 'last stop stays');
  // Far off the route, progress along it means nothing.
  assert.equal(r.nextStopIndexByProgress({ lat: 12.97, lng: 77.7 }, stops, 0, route), 0);
});

test('distance to next stop follows the road, way back first, straight line last', () => {
  const along = r.roadDistanceToStopMeters({ position: { lat: 12.93, lng: 77.6 }, stop: stops[1], routeCoordinates: route, offRouteLimitMeters: 500 });
  assert.equal(along.byRoad, true);
  assert.ok(Math.abs(along.meters - 3317) < 40, `about 3.3 km along the road, got ${along.meters}`);
  const wayBack = r.roadDistanceToStopMeters({ position: { lat: 12.93, lng: 77.7 }, stop: stops[1], routeCoordinates: route, offRouteLimitMeters: 500, wayBackMeters: 14_200 });
  assert.deepEqual(wayBack, { meters: 14_200, byRoad: true });
  const straight = r.roadDistanceToStopMeters({ position: { lat: 12.93, lng: 77.7 }, stop: stops[1], routeCoordinates: route, offRouteLimitMeters: 500 });
  assert.equal(straight.byRoad, false);
  assert.equal(r.roadDistanceToStopMeters({ position: null, stop: stops[1], routeCoordinates: route, offRouteLimitMeters: 500 }), null);
});

test('rider pulse is red when dropped from the pack or off route, green otherwise', () => {
  const base = { offRouteLimitMeters: 500, separationThresholdMeters: 1000 };
  assert.equal(r.riderGapTone({ ...base, isSeparated: false, distanceToRouteMeters: 40 }), 'near');
  assert.equal(r.riderGapTone({ ...base, isSeparated: true, distanceToRouteMeters: 40 }), 'far');
  assert.equal(r.riderGapTone({ ...base, isSeparated: false, distanceToRouteMeters: 900 }), 'far');
  assert.equal(r.riderGapTone({ ...base, nearestRiderMeters: 300 }), 'near');
  assert.equal(r.riderGapTone({ ...base, nearestRiderMeters: 2500 }), 'far');
  const near = r.nearestRiderMeters([{ user_id: 'a', lat: 12.9, lng: 77.6 }, { user_id: 'b', lat: 12.91, lng: 77.6 }]);
  assert.ok(Math.abs(near.get('a') - 1112) < 5);
  assert.equal(r.nearestRiderMeters([{ user_id: 'solo', lat: 12.9, lng: 77.6 }]).get('solo'), Infinity);
});
