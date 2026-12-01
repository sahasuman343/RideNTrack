// Waitlist: the form on the home page and /waitlist passes a Turnstile check
// and posts to the waitlist-join Edge Function; /waitlist/confirm opens the
// emailed link. Turnstile, the function and the database calls are mocked here
// (the database rules are tested in tests/db/190_waitlist.sql). The header
// buttons are compact. No network calls leave the machine.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const origin = 'http://127.0.0.1:3000';
const API = 'https://ridentrack-test.supabase.co';

(async () => {
  const server = spawn(process.execPath, ['../node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1'], { cwd: 'web', stdio: 'inherit' });
  let browser;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(origin)).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
    fs.mkdirSync('test-results/marketing', { recursive: true });
    browser = await chromium.launch();
    const errors = [];
    const calls = [];
    let joinReply = { status: 200, json: { status: 'check_email' } }, confirmReply = { status: 200, json: { status: 'confirmed', early: true } };
    let turnstileWorks = true;

    const context = await browser.newContext({ viewport: { width: 360, height: 800 }, reducedMotion: 'reduce' });
    const TURNSTILE = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    await context.route(u => !u.href.startsWith(origin) && !u.href.startsWith(API) && u.href !== TURNSTILE, r => r.abort());
    // Stand-in for Cloudflare's widget: passes at once with a fixed token.
    await context.route(TURNSTILE, r => turnstileWorks
      ? r.fulfill({ contentType: 'text/javascript', body: "window.turnstile={render:function(el,o){window.__ts=o;el.dataset.widget='1';setTimeout(function(){o.callback('test-turnstile-token')},0);return 'w1'},reset:function(){setTimeout(function(){window.__ts.callback('test-turnstile-token')},0)}};" })
      : r.abort());
    await context.route(API + '/rest/v1/rpc/**', async r => {
      const name = new URL(r.request().url()).pathname.split('/').pop();
      calls.push({ name, body: r.request().postDataJSON(), apikey: r.request().headers().apikey });
      if (name === 'confirm_waitlist') return r.fulfill(confirmReply);
      return r.fulfill({ status: 404, json: {} });
    });
    await context.route(API + '/functions/v1/waitlist-join', async r => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, body: 'ok' });
      calls.push({ name: 'waitlist-join', body: r.request().postDataJSON(), apikey: r.request().headers().apikey });
      return r.fulfill(joinReply);
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));

    // Header: on a 360 px screen the wordmark, Sign in and Create account share one row;
    // the waitlist button joins them on wide screens.
    await page.goto(origin + '/');
    const header = page.locator('header').first();
    const brand = await header.getByRole('link').first().boundingBox();
    for (const name of ['Sign in', 'Create account']) {
      const box = await header.getByRole('link', { name, exact: true }).boundingBox();
      assert.ok(box && box.height <= 36, `${name} button is compact: ${box && box.height}px`);
      assert.ok(Math.abs((box.y + box.height / 2) - (brand.y + brand.height / 2)) < 8, `${name} sits on the wordmark's row`);
    }
    const signUp = await header.getByRole('link', { name: 'Create account', exact: true }).boundingBox();
    assert.ok(signUp.height <= 30, `Create account is small on phones: ${signUp.height}px`);
    assert.equal(await header.getByRole('link', { name: 'Join waitlist' }).isVisible(), false, 'waitlist button waits for wide screens');
    // The hero's main button leads to the waitlist form on the same page.
    const heroCta = page.locator('main section').first().getByRole('link', { name: 'Join the waitlist' });
    assert.equal(await heroCta.getAttribute('href'), '#waitlist');
    assert.equal(await page.locator('main section').first().getByRole('link', { name: /Create a free account/ }).count(), 0, 'no account button in the hero');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'header fits at 360px');
    await page.setViewportSize({ width: 1280, height: 800 });
    const wide = await header.getByRole('link', { name: 'Join waitlist' }).boundingBox();
    assert.ok(wide && wide.height <= 36, `Join waitlist button is compact on wide screens: ${wide && wide.height}px`);
    await page.setViewportSize({ width: 360, height: 800 });

    // Home page form.
    const home = page.locator('#waitlist');
    await home.getByRole('heading', { name: 'Get the app early.' }).waitFor();
    // The launch offer: early access plus 3 months of Pro for everyone (not the old first-10 offer).
    await home.getByText('get early access to the app, plus 3 months of Pro free when it launches').waitFor();
    assert.equal(await page.getByText(/first 10/i).count(), 0, 'no first-10 offer on the home page');
    // How many free places are left is never shown.
    assert.equal(await page.getByText(/free Pro places (left|are taken)/).count(), 0, 'no places-left counter');
    assert.equal(calls.filter(c => c.name === 'waitlist_places_left').length, 0, 'places left is not fetched');
    await home.getByLabel('Email').fill('not-an-email');
    await home.getByRole('button', { name: 'Join the waitlist' }).click();
    await home.getByRole('alert').filter({ hasText: 'Enter a valid email address.' }).waitFor();
    assert.equal(calls.filter(c => c.name === 'waitlist-join').length, 0, 'bad email is caught before the request');

    await home.getByLabel('Email').fill('  rider@example.test ');
    await home.getByLabel('Name (optional)').fill('Asha');
    await home.getByRole('button', { name: 'Join the waitlist' }).click();
    await home.getByRole('status').filter({ hasText: 'Check your email.' }).waitFor();
    await home.getByText('Open it to confirm your place and get early access to the app and 3 months of Pro free.').waitFor();
    const join = calls.find(c => c.name === 'waitlist-join');
    assert.deepEqual(join.body, { email: 'rider@example.test', name: 'Asha', turnstile_token: 'test-turnstile-token' });
    assert.equal(join.apikey, 'test-only-placeholder', 'uses the public key only');
    await page.screenshot({ path: 'test-results/marketing/waitlist-joined-360.png' });

    // /waitlist page: server error message, then a normal signup.
    joinReply = { status: 400, json: { error: 'Enter a valid email address.' } };
    await page.goto(origin + '/waitlist');
    await page.getByText('Join the waitlist to get early access to the app before it launches, and 3 months of Pro free from your first sign-in.').waitFor();
    assert.match(await page.locator('meta[name="description"]').getAttribute('content'), /get early access to the app and 3 months of Pro free/);
    assert.equal(await page.getByText(/first 10/i).count(), 0, 'no first-10 offer on /waitlist');
    await page.getByLabel('Email').fill('odd@example.test');
    await page.getByRole('button', { name: 'Join the waitlist' }).click();
    await page.getByRole('alert').filter({ hasText: 'Enter a valid email address.' }).waitFor();
    joinReply = { status: 500, json: {} };
    await page.getByRole('button', { name: 'Join the waitlist' }).click();
    await page.getByRole('alert').filter({ hasText: 'Couldn’t join the waitlist just now.' }).waitFor();
    joinReply = { status: 429, json: {} };
    await page.getByRole('button', { name: 'Join the waitlist' }).click();
    await page.getByRole('alert').filter({ hasText: 'Too many tries.' }).waitFor();
    joinReply = { status: 200, json: { status: 'check_email' } };
    await page.getByRole('button', { name: 'Join the waitlist' }).click();
    await page.getByRole('status').filter({ hasText: 'Check your email.' }).waitFor();
    await page.screenshot({ path: 'test-results/marketing/waitlist-page-360.png', fullPage: true });

    // A bot filling the hidden field gets the normal answer and nothing is sent.
    const before = calls.filter(c => c.name === 'waitlist-join').length;
    await page.goto(origin + '/waitlist');
    await page.getByLabel('Email').fill('bot@example.test');
    await page.locator('input[name="website"]').fill('spam', { force: true });
    await page.getByRole('button', { name: 'Join the waitlist' }).click();
    await page.getByRole('status').filter({ hasText: 'Check your email.' }).waitFor();
    assert.equal(calls.filter(c => c.name === 'waitlist-join').length, before, 'honeypot signup is not sent');

    // Turnstile blocked: the form says so and sends nothing.
    turnstileWorks = false;
    const ctx2 = await browser.newContext({ viewport: { width: 360, height: 800 }, reducedMotion: 'reduce' });
    await ctx2.route(u => !u.href.startsWith(origin), r => r.abort());
    const blocked = await ctx2.newPage();
    blocked.on('pageerror', e => errors.push(e.message));
    await blocked.goto(origin + '/waitlist');
    await blocked.getByLabel('Email').fill('blocked@example.test');
    await blocked.getByRole('button', { name: 'Join the waitlist' }).click();
    await blocked.getByRole('alert').filter({ hasText: 'The bot check couldn’t load.' }).waitFor();
    await ctx2.close();
    turnstileWorks = true;

    // The emailed link: opening it changes nothing until the button is pressed.
    const token = 'ab'.repeat(32);
    const confirmBtn = () => page.getByRole('button', { name: 'Confirm my email' });
    const confirmsBefore = calls.filter(c => c.name === 'confirm_waitlist').length;
    await page.goto(origin + '/waitlist/confirm?token=' + token);
    await confirmBtn().waitFor();
    await page.waitForTimeout(300);
    assert.equal(calls.filter(c => c.name === 'confirm_waitlist').length, confirmsBefore, 'opening the link must not confirm');
    assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow');
    await confirmBtn().click();
    // Early or not, every confirmed rider gets the same early-access message.
    await page.getByRole('status').filter({ hasText: 'you’ll get early access to the app' }).filter({ hasText: 'Pro is free for your first 3 months' }).waitFor();
    assert.equal(await page.getByText(/first 10/i).count(), 0, 'no first-10 promise after confirming');
    assert.deepEqual(calls.filter(c => c.name === 'confirm_waitlist').pop().body, { p_token: token });
    await page.screenshot({ path: 'test-results/marketing/waitlist-confirmed-360.png' });
    confirmReply = { status: 200, json: { status: 'confirmed', early: false } };
    await page.goto(origin + '/waitlist/confirm?token=' + token);
    await confirmBtn().click();
    await page.getByRole('status').filter({ hasText: 'You’re on the list.' }).filter({ hasText: 'early access' }).waitFor();
    confirmReply = { status: 200, json: { status: 'expired' } };
    await page.goto(origin + '/waitlist/confirm?token=' + token);
    await confirmBtn().click();
    await page.getByRole('alert').filter({ hasText: 'This link has expired.' }).waitFor();
    const confirmCalls = calls.filter(c => c.name === 'confirm_waitlist').length;
    await page.goto(origin + '/waitlist/confirm?token=nope');
    await page.getByRole('alert').filter({ hasText: 'This link doesn’t work.' }).waitFor();
    assert.equal(calls.filter(c => c.name === 'confirm_waitlist').length, confirmCalls, 'a malformed token is not sent');

    // With the API down, the form still loads and says so plainly.
    await context.unroute(API + '/rest/v1/rpc/**');
    await context.route(API + '/**', r => r.abort());
    await page.goto(origin + '/waitlist');
    await page.getByRole('button', { name: 'Join the waitlist' }).waitFor();
    assert.equal(await page.getByText(/free Pro places/).count(), 0, 'no places count shown');
    await page.getByLabel('Email').fill('offline@example.test');
    await page.getByRole('button', { name: 'Join the waitlist' }).click();
    await page.getByRole('alert').filter({ hasText: 'No connection.' }).waitFor();

    assert.deepEqual(errors, []);
    console.log('Waitlist browser checks passed.');
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
