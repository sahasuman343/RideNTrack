const test = require('node:test');
const assert = require('node:assert/strict');
const { loader } = require('./loader.cjs');

const wl = loader()('supabase/functions/_shared/waitlist.ts');
const headers = obj => ({ get: k => obj[k.toLowerCase()] ?? null });

test('client IP comes from the first forwarded entry', () => {
  assert.equal(wl.clientIp(headers({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' })), '203.0.113.9');
  assert.equal(wl.clientIp(headers({ 'cf-connecting-ip': '198.51.100.2' })), '198.51.100.2');
  // A forged x-forwarded-for can't override the platform's own header.
  assert.equal(wl.clientIp(headers({ 'x-forwarded-for': '1.2.3.4', 'cf-connecting-ip': '198.51.100.2' })), '198.51.100.2');
  assert.equal(wl.clientIp(headers({})), 'unknown');
});

test('IP hash is salted hex and never the IP', async () => {
  const a = await wl.ipHash('203.0.113.9', 'salt-1');
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, await wl.ipHash('203.0.113.9', 'salt-2'));
  assert.ok(!a.includes('203'));
});

test('Turnstile: only success true passes; errors and empty tokens fail', async () => {
  let sent;
  const ok = async (url, init) => { sent = { url, body: init.body.toString() }; return new Response(JSON.stringify({ success: true })); };
  assert.equal(await wl.verifyTurnstile('tok', 'sec', '203.0.113.9', ok), true);
  assert.equal(sent.url, wl.TURNSTILE_VERIFY_URL);
  assert.match(sent.body, /secret=sec/);
  assert.match(sent.body, /remoteip=203.0.113.9/);
  assert.equal(await wl.verifyTurnstile('tok', 'sec', null, async () => new Response(JSON.stringify({ success: false }))), false);
  assert.equal(await wl.verifyTurnstile('tok', 'sec', null, async () => { throw new Error('down'); }), false);
  assert.equal(await wl.verifyTurnstile('', 'sec', null, ok), false);
  assert.equal(await wl.verifyTurnstile('tok', '', null, ok), false);
});

test('confirmation email links to /waitlist/confirm with the token', () => {
  const m = wl.confirmationEmail({ to: 'a@example.test', from: 'rideNtrack <hi@ridentrack.com>', siteUrl: 'https://www.ridentrack.com/', token: 'ab'.repeat(32) });
  assert.equal(m.link, 'https://www.ridentrack.com/waitlist/confirm?token=' + 'ab'.repeat(32));
  assert.deepEqual(m.to, ['a@example.test']);
  assert.ok(m.text.includes(m.link) && m.html.includes(m.link));
  assert.match(m.text, /Everyone who confirms gets early access to the app/);
  assert.match(m.html, /early access to the app/);
  // Launch offer: 3 months of Pro for everyone who confirms (not the old first-10 offer).
  assert.match(m.text, /3 months of Pro free/);
  assert.match(m.html, /3 months of Pro free/);
  assert.match(m.text, /first time you sign in to the app with this email/);
  assert.doesNotMatch(m.text + m.html, /first 10/);
});
