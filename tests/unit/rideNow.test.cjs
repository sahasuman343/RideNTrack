const test = require('node:test');
const assert = require('node:assert/strict');
const { loader } = require('./loader.cjs');

const shared = loader()('shared/rideNow.ts');

test('start label is short and never empty', () => {
  assert.equal(shared.rideNowPlaceLabel({ name: '12', street: '100 Feet Rd', district: 'Indiranagar', city: 'Bengaluru' }), 'Indiranagar, Bengaluru');
  assert.equal(shared.rideNowPlaceLabel({ name: '42', subregion: 'Ramanagara' }), 'Ramanagara');
  assert.equal(shared.rideNowPlaceLabel({ city: 'Pune', district: 'Pune' }), 'Pune');
  assert.equal(shared.rideNowPlaceLabel({}), 'Current location');
  assert.equal(shared.rideNowPlaceLabel(null), 'Current location');
});

test('ride name carries the day', () => {
  assert.match(shared.rideNowName(new Date('2026-12-01T04:00:00Z')), /^Ride now · .*Dec/);
});

test('errors read as plain words', () => {
  assert.match(shared.rideNowErrorMessage(new Error('Active trip limit reached for your plan')), /Finish or archive one/);
  assert.match(shared.rideNowErrorMessage({ message: 'A valid start location is required' }), /location/);
  assert.equal(shared.rideNowErrorMessage(null), 'Could not start the ride. Please try again.');
});

test('safety hint nudges riders without an emergency contact', () => {
  assert.match(shared.rideNowSafetyHint('+91 90000 11111'), /texts your emergency contact/);
  assert.match(shared.rideNowSafetyHint('  '), /Add an emergency contact/);
});
