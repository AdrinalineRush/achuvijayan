// Consent, sources and shared links on this site alone. Usage: node scripts/check-privacy.mjs [engine]
// Every address is answered from these files, so no preview server is needed and nothing leaves this machine.
// RenderLogic's support-server/privacy.browser.mjs follows visitors across both real sites.
import assert from 'node:assert/strict';
import {launch} from './browser-guard.mjs';
const engine = process.argv[2] || 'chromium';
const site = 'https://www.achuvijayan.com', studio = 'https://www.renderlogic.in';
const files = new URL('..', import.meta.url), google = {referer: 'https://www.google.com/', waitUntil: 'load'};
const {browser, close} = await launch(engine);
const errors = [];

async function visit({init} = {}) {
  const context = await browser.newContext({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce', serviceWorkers: 'block'});
  const sent = [], reports = [];
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', {value: false});
    window.copied = []; Object.defineProperty(navigator, 'clipboard', {value: {writeText: async text => { window.copied.push(text); }}});
  });
  if (init) await context.addInitScript(init);
  await context.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.protocol !== 'https:') return route.continue(); // In-memory artwork, such as blob: URLs.
    if (u.origin === site && !u.pathname.startsWith('/_vercel/'))
      return route.fulfill({path: decodeURIComponent(new URL('.' + u.pathname + (u.pathname.endsWith('/') ? 'index.html' : ''), files).pathname)});
    if (u.href === studio + '/api/film-events') sent.push(JSON.parse(req.postData()));
    else if (u.pathname.startsWith('/_vercel/') || u.hostname.endsWith('workers.dev')) reports.push(u.hostname);
    else if (u.origin === studio) return route.fulfill({contentType: 'text/html', body: '<!doctype html><title>Studio stand-in</title>'});
    return route.fulfill({status: 204, body: ''});
  });
  const open = async () => { const p = await context.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); return p; };
  return {context, open, p: await open(), sent, reports};
}
// Move open pages and later ones forward without letting a timer run.
const shift = ms => { const before = Date.now; Date.now = () => before() + ms; };
const later = async (context, minutes) => { await context.addInitScript(shift, minutes * 60000); for (const p of context.pages()) await p.evaluate(shift, minutes * 60000); };
const tap = (p, selector) => p.locator(selector).first().evaluate(a => { a.addEventListener('click', e => e.preventDefault(), {once: true}); a.click(); });
const settle = p => p.waitForTimeout(180);
const boxes = p => p.locator('[data-privacy]').evaluateAll(list => list.map(b => b.checked));
const toStudio = p => p.evaluate(host => [...document.links].filter(a => a.hostname === host).map(a => ({search: new URL(a.href).search, policy: a.referrerPolicy})), 'www.renderlogic.in');
async function allPrivate(p) {
  assert.deepEqual([...new Set(await boxes(p))], [true], p.url());
  const out = await toStudio(p); assert(out.length, p.url());
  for (const {search, policy} of out) { assert.match(search, /[?&]counts=off/); assert.doesNotMatch(search, /utm_|[?&]source=/); assert.equal(policy, 'no-referrer'); }
}
const pages = ['/', '/film-partnerships/', ...['first-malayalam-film', 'creative-partner', 'live-action-or-hybrid', 'before-development'].map(g => `/film-partnerships/${g}/`)];

try {
  { // counts=off follows every link on every page, with Back and Forward, and nothing is counted.
    const {context, p, sent, reports} = await visit();
    for (const page of pages) {
      await p.goto(site + page + '?counts=off&utm_source=google', google); await allPrivate(p);
      const lost = await p.evaluate(host => [...document.links].filter(a => a.hostname === host && a.pathname.endsWith('/') && new URL(a.href).searchParams.get('counts') !== 'off').map(a => a.href), 'www.achuvijayan.com');
      assert.deepEqual(lost, [], page);
    }
    await p.goto(site + '/film-partnerships/?counts=off', google);
    await p.evaluate(() => { window.stillHere = true; });
    await p.locator('a[href*="#reading"]').first().click(); await settle(p);
    assert.equal(p.url(), site + '/film-partnerships/?counts=off#reading'); assert(await p.evaluate(() => window.stillHere));
    await p.locator('a[href*="creative-partner/"]').first().click(); await p.waitForURL('**/creative-partner/?counts=off'); await p.waitForLoadState('load');
    await p.goBack({waitUntil: 'load'}); await allPrivate(p); await p.goForward({waitUntil: 'load'}); await allPrivate(p);
    await tap(p, 'a[data-action=calls]'); await settle(p);
    assert.deepEqual([sent, reports], [[], []]);
    await context.close();
  }
  for (const query of ['?counts=on&counts=off', '?counts=off&counts=on']) { // Off wins over a repeated on.
    const {context, p, sent, reports} = await visit();
    for (const page of ['/', '/film-partnerships/']) { await p.goto(site + page + query, google); assert.equal(p.url(), site + page + '?counts=off'); await allPrivate(p); }
    await settle(p); assert.deepEqual([sent, reports], [[], []]);
    await context.close();
  }
  { // What is remembered, passed on and loaded is said where it happens.
    const {context, p} = await visit();
    for (const page of pages.slice(1)) {
      await p.goto(site + page, google);
      assert.match(await p.locator('footer .counted').innerText(), /remembers how you arrived, such as Google, for up to 30 minutes\. A link to RenderLogic passes that word on, and RenderLogic saves it with your name if you send an enquiry\./);
    }
    await p.goto(site + '/', google);
    assert.match(await p.locator('details[aria-label="Traffic privacy"] p').textContent(), /loads their pictures and muted previews from YouTube.*The box below does not change that\./);
    await context.close();
  }
  { // A choice on one page reaches another open tab, and yes again starts clean.
    const {context, open, p, sent} = await visit();
    await p.goto(site + '/film-partnerships/', google); await settle(p); sent.length = 0;
    const home = await open(); await home.goto(site + '/', google);
    await home.locator('details[aria-label="Traffic privacy"] summary').click(); await home.locator('[data-privacy]').check();
    await p.waitForFunction(() => document.querySelector('[data-privacy]').checked);
    await allPrivate(p); await allPrivate(home);
    await tap(p, 'a[data-action=whatsapp]'); await tap(home, '.contact-bottom a[href^="mailto:"]'); await settle(p);
    assert.deepEqual(sent, []);
    await p.locator('[data-privacy]').uncheck(); await home.waitForFunction(() => !document.querySelector('[data-privacy]').checked);
    await tap(home, '.contact-bottom a[href^="mailto:"]'); await settle(home);
    assert.deepEqual(sent, [{site: 'portfolio', source: 'unknown', event: 'homeEmails'}]);
    await context.close();
  }
  { // Thirty minutes from arrival, then nothing: on the open page, after a reload and after Back.
    const {context, p, sent} = await visit();
    await p.goto(site + '/film-partnerships/first-malayalam-film/', google); await p.goto(site + '/film-partnerships/creative-partner/', {referer: site + '/film-partnerships/first-malayalam-film/', waitUntil: 'load'});
    await settle(p); assert.deepEqual(sent.map(c => c.source), ['google', 'google']); sent.length = 0;
    await later(context, 28); assert.equal(await p.evaluate(() => window.visitSource.current()), 'google');
    await later(context, 3); await tap(p, 'a[data-action=calls]');
    await p.reload({waitUntil: 'load'}); await tap(p, 'a[data-action=calls]'); await p.goBack({waitUntil: 'load'}); await tap(p, 'a[data-action=calls]'); await settle(p);
    assert(sent.length >= 2 && sent.every(c => c.source === 'unknown'), JSON.stringify(sent));
    for (const {search} of await toStudio(p)) assert.doesNotMatch(search, /google/);
    await context.close();
  }
  { // A shared project link is clean, whoever copies it.
    const {context, p} = await visit();
    for (const query of ['?film=vichithram&utm_source=google&utm_campaign=private', '?film=vichithram&counts=off']) {
      await p.goto(site + '/' + query, google); await p.locator('[data-share]').click();
      assert.deepEqual(await p.evaluate(() => window.copied), [site + '/?film=vichithram#selected']);
    }
    await context.close();
  }
  for (const [name, init] of Object.entries({
    'Global Privacy Control': () => Object.defineProperty(navigator, 'globalPrivacyControl', {value: true}),
    'Do Not Track': () => Object.defineProperty(navigator, 'doNotTrack', {value: '1'}),
    'blocked storage': () => Object.defineProperty(window, 'localStorage', {get() { throw new Error('Storage blocked'); }})
  })) {
    const {context, p, sent, reports} = await visit({init});
    for (const page of pages.slice(0, 3)) { await p.goto(site + page, google); await allPrivate(p); assert(await p.locator('[data-privacy]').first().isDisabled(), name); }
    await settle(p); assert.deepEqual([sent, reports], [[], []], name);
    await context.close();
  }
  { // Ordinary visits are still counted once each, with nothing but three known words.
    const {context, p, sent, reports} = await visit();
    await p.goto(site + '/?utm_source=linkedin&who=private', {waitUntil: 'load'}); await tap(p, 'a[href^="https://wa.me/"]'); await settle(p);
    assert.deepEqual(sent, [{site: 'portfolio', source: 'linkedin', event: 'homeWhatsapp'}]); assert.equal(reports.length, 2);
    for (const {search} of await toStudio(p)) assert.doesNotMatch(search, /private/);
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log(engine, 'consent, attribution, expiry, second tabs, browser signals and shared links passed.');
} finally { await close(); }
