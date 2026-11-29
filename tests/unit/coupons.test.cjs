const test = require('node:test');
const assert = require('node:assert/strict');
const { loader } = require('./loader.cjs');

const shared = loader()('shared/premium.ts');
const NOW = new Date('2026-12-01T00:00:00Z');

test('code Pro counts while running and ends by itself', () => {
  assert.equal(shared.profileTier({ subscription_tier: 'free', promo_pro_until: '2027-03-01T00:00:00Z' }, NOW), 'pro_tourer');
  assert.equal(shared.profileTier({ subscription_tier: 'free', promo_pro_until: '2026-11-30T00:00:00Z' }, NOW), 'free');
  assert.equal(shared.profileTier({ subscription_tier: 'pro_tourer', promo_pro_until: null }, NOW), 'pro_tourer');
  assert.equal(shared.profileTier(null, NOW), 'free');
  assert.equal(shared.couponProActive('not a date', NOW), false);
});

test('typed codes are tidied', () => {
  assert.equal(shared.normaliseCouponCode(' ride 90\n'), 'RIDE90');
});

test('every server answer has words for the rider', () => {
  for (const error of ['not_signed_in', 'too_many_attempts', 'invalid', 'expired', 'used_up', 'already_used', 'something_new']) {
    const m = shared.couponMessage({ ok: false, error });
    assert.equal(m.ok, false);
    assert.ok(m.text.length > 10);
  }
  assert.match(shared.couponMessage({ ok: true, pro_until: '2027-03-01T10:00:00Z' }).text, /^Pro is on until .*2027\.$/);
  assert.equal(shared.couponMessage(null).ok, false);
  assert.equal(shared.couponProLabel('2026-11-01T00:00:00Z', NOW), null);
  assert.match(shared.couponProLabel('2027-03-01T10:00:00Z', NOW), /until/);
});
