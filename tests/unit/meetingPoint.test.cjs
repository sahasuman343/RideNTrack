const test = require('node:test');
const assert = require('node:assert/strict');
const { loader } = require('./loader.cjs');

const shared = loader()('shared/meetingPoint.ts');
const route = loader()('shared/route.ts');
const km = (a, b) => route.distanceMeters(a, b) / 1000;

// Bengaluru: Whitefield, Yelahanka, Jayanagar.
const starts = [
  { name: 'Asha', lat: 12.9698, lng: 77.7500 },
  { name: 'Ravi', lat: 13.1007, lng: 77.5963 },
  { name: 'Meera', lat: 12.9250, lng: 77.5938 },
];

test('fair point beats the plain average for the rider who lives furthest', () => {
  const fair = shared.fairMeetingPoint(starts);
  const avg = { lat: starts.reduce((s, p) => s + p.lat, 0) / 3, lng: starts.reduce((s, p) => s + p.lng, 0) / 3 };
  const worstAvg = Math.max(...starts.map(p => km(avg, p)));
  assert.ok(fair.maxKm <= worstAvg + 0.05, `${fair.maxKm} vs ${worstAvg}`);
  assert.equal(fair.legs.length, 3);
  assert.equal(fair.legs[0].km, fair.maxKm);
  assert.equal(fair.leansToDestination, false);
});

test('two riders meet halfway', () => {
  const fair = shared.fairMeetingPoint([{ name: 'A', lat: 12.9, lng: 77.5 }, { name: 'B', lat: 12.9, lng: 77.7 }]);
  assert.ok(Math.abs(fair.legs[0].km - fair.legs[1].km) < 0.2);
  assert.ok(Math.abs(fair.lng - 77.6) < 0.002);
});

test('leans towards the destination only within the slack', () => {
  const nandi = { lat: 13.37, lng: 77.68 };
  const plain = shared.fairMeetingPoint(starts);
  const lean = shared.fairMeetingPoint(starts, nandi);
  assert.equal(lean.leansToDestination, true);
  assert.ok(km(lean, nandi) < km(plain, nandi));
  assert.ok(lean.maxKm <= Math.max(plain.maxKm * 1.15, plain.maxKm + 1) + 0.1);
  assert.match(shared.fairMeetingSummary(lean), /on the way out/);
});

test('needs at least two valid starts', () => {
  assert.equal(shared.fairMeetingPoint([starts[0]]), null);
  assert.equal(shared.fairMeetingPoint([starts[0], { name: 'x', lat: NaN, lng: 1 }]), null);
  assert.equal(shared.minimaxCentre([]), null);
});

test('fuel stops near the point, nearest first, duplicates merged', async () => {
  const fake = async url => {
    assert.match(url, /category\/gas_station\?proximity=77\.6%2C13/);
    return { ok: true, json: async () => ({ features: [
      { geometry: { coordinates: [77.62, 13.0] }, properties: { mapbox_id: 'far', name: 'Far pump', full_address: 'Far' } },
      { geometry: { coordinates: [77.601, 13.0] }, properties: { mapbox_id: 'a', name: 'Near pump', full_address: 'Near' } },
      { geometry: { coordinates: [77.6011, 13.0001] }, properties: { mapbox_id: 'b', name: 'Near pump again' } },
      { geometry: { coordinates: [] }, properties: { name: 'Broken' } },
    ] }) };
  };
  const spots = await shared.searchMeetingSpots({ lat: 13.0, lng: 77.6 }, 'pk.test', fake);
  assert.deepEqual(spots.map(s => s.name), ['Near pump', 'Far pump']);
  assert.deepEqual(await shared.searchMeetingSpots({ lat: 13, lng: 77.6 }, '', fake), []);
});
