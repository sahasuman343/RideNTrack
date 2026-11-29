const test = require('node:test');
const assert = require('node:assert/strict');
const { loader } = require('./loader.cjs');

const shared = loader()('shared/types.ts');

test('start and finish are green guide boards, every other stop a blue facility sign', () => {
  assert.equal(shared.waypointSignTone('origin'), 'guide');
  assert.equal(shared.waypointSignTone('destination'), 'guide');
  for (const t of ['fuel', 'food', 'rest', 'repair', 'accommodation', 'sightseeing', 'meetup', 'stop', undefined]) {
    assert.equal(shared.waypointSignTone(t), 'facility');
  }
});

test('a new rider sees the first stones ahead and no progress yet', () => {
  const l = shared.kmMilestoneLadder(0);
  assert.equal(l.reachedCount, 0);
  assert.deepEqual(l.stones.map(s => s.km), [100, 500]);
  assert.ok(l.stones.every(s => !s.reached));
  assert.deepEqual(l.next, { km: 100, remainingKm: 100, progress: 0 });
});

test('7,220 km has reached 5,000 and is 2,780 km from 10,000', () => {
  const l = shared.kmMilestoneLadder(7220);
  assert.equal(l.reachedCount, 5);
  assert.deepEqual(l.stones.map(s => [s.km, s.reached]), [[500, true], [1000, true], [2500, true], [5000, true], [10000, false], [25000, false]]);
  assert.equal(l.next.km, 10000);
  assert.equal(l.next.remainingKm, 2780);
  assert.ok(Math.abs(l.next.progress - 2220 / 5000) < 1e-9);
});

test('every stone reached leaves nothing next, and bad input counts as zero', () => {
  const l = shared.kmMilestoneLadder(120000);
  assert.equal(l.next, null);
  assert.equal(l.stones.length, 6);
  assert.ok(l.stones.every(s => s.reached));
  assert.equal(shared.kmMilestoneLadder(null).reachedCount, 0);
  assert.equal(shared.kmMilestoneLadder(Number.NaN).reachedCount, 0);
  assert.equal(shared.kmMilestoneLadder(-5).next.km, 100);
});

test('stones use Indian digit grouping', () => {
  assert.equal(shared.formatMilestoneKm(1000), '1,000');
  assert.equal(shared.formatMilestoneKm(100000), '1,00,000');
});

test('highway legs get green boards with their shields, city legs blue', () => {
  assert.deepEqual(shared.classifyRoad('NH3, Khardung La Road'), { tone: 'highway', shields: ['NH 3'] });
  assert.deepEqual(shared.classifyRoad('NH 44, SH-17, AH1'), { tone: 'highway', shields: ['NH 44', 'SH 17'] });
  assert.deepEqual(shared.classifyRoad('Mumbai-Pune Expressway'), { tone: 'highway', shields: [] });
  assert.deepEqual(shared.classifyRoad('MG Road, Residency Road'), { tone: 'city', shields: [] });
  assert.deepEqual(shared.classifyRoad('MDR 45'), { tone: 'city', shields: [] });
  assert.deepEqual(shared.classifyRoad(null), { tone: 'city', shields: [] });
  assert.equal(shared.guideBoardColours('highway').face, '#1d6b3c');
  assert.equal(shared.guideBoardColours('city').face, '#1f4fa8');
});
