const test = require('node:test');
const assert = require('node:assert/strict');
const { loader } = require('./loader.cjs');

const shared = loader()('shared/launchOffer.ts');

test('welcome only after a real claim', () => {
  assert.match(shared.launchOfferWelcome({ ok: true, pro_until: '2027-03-01T10:00:00Z', pro_days: 90 }), /^Thanks for joining the waitlist\. Pro is on us until .*2027\.$/);
  for (const r of [null, { ok: false, error: 'already_claimed' }, { ok: true }, { ok: true, pro_until: 'nope' }]) assert.equal(shared.launchOfferWelcome(r), null);
});


test('retries only when the server gave no answer', () => {
  assert.equal(shared.launchOfferShouldRetry(null, new Error('offline')), true);
  assert.equal(shared.launchOfferShouldRetry(null, null), true);
  assert.equal(shared.launchOfferShouldRetry({ ok: false, error: 'already_claimed' }, null), false);
  assert.equal(shared.launchOfferShouldRetry({ ok: true, pro_until: '2027-03-01T10:00:00Z' }, null), false);
});
