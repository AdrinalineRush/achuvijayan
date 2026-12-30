// Start scripts/serve.py first. Usage: node scripts/check-growth.mjs [engine] [local port]
// PLAYWRIGHT_MODULE may point to a locally installed Playwright ESM entry point.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {launch} from './browser-guard.mjs';
const engine = process.argv[2] || 'chromium';
const origin = new URL('http://127.0.0.1:' + Number(process.argv[3] || 4175)).origin;
const site = 'https://www.achuvijayan.com';
const studio = 'https://www.renderlogic.in';
const partner = '/film-partnerships/';
const xml = await readFile(new URL('../sitemap.xml', import.meta.url), 'utf8');
const paths = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(([,url]) => {
  assert.equal(new URL(url).origin, site);
  return new URL(url).pathname;
});
const {browser, close} = await launch(engine);
const errors = [];
let layouts = 0;
const titles = new Set(), descriptions = new Set();
async function open(options = {}, init) {
  const p = await browser.newPage({viewport: {width: 1440, height: 900}, reducedMotion: 'reduce', ...options});
  p.setDefaultTimeout(15000);
  if (init) await p.addInitScript(init);
  p.on('pageerror', e => errors.push(e.message));
  p.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  // No calls to either production website, media providers, or analytics.
  await p.route('**/*', route => {
    const req = route.request(), u = new URL(req.url());
    if (u.origin !== origin || req.method() !== 'GET' || u.pathname.startsWith('/_vercel/')) return route.abort();
    return route.continue();
  });
  return p;
}

async function briefs(p, route, optedOut, channel = 'linkedin') {
  // A channel travels with its age in minutes. The portfolio's own name has none.
  const known = channel !== 'portfolio', age = known ? {utm_age:'1'} : {};
  const refs = await p.locator('a[data-brief]').evaluateAll(nodes => nodes.map(n => ({
    href: n.href, isAd: !!n.closest('#commercials'), privacy: n.referrerPolicy
  })));
  assert.equal(refs.length, route === '/' ? 5 : 1);
  for (const {href, isAd, privacy} of refs) {
    const url = new URL(href);
    assert.equal(url.origin + url.pathname, studio + '/contact/');
    assert.equal(url.hash, '#project');
    const params = Object.fromEntries(url.searchParams);
    const type = params.type;
    assert(['film','vfx'].includes(type));
    if (optedOut) {
      // The service is what they chose, not how they arrived, so declining keeps it.
      assert.deepEqual(params, {type, ...(isAd ? {service:'brand-films'} : {}), counts:'off'});
      assert.equal(privacy, 'no-referrer');
    } else if (isAd) {
      assert.deepEqual(params, {type:'film', service:'brand-films', source:'achu-commercials',
        utm_source:channel, utm_medium:'referral', utm_campaign:'brand_films', ...age});
    } else assert.deepEqual(params, {type, source:'achu-portfolio', utm_source:channel, utm_medium:'referral', ...age});
  }
  if (route === '/') {
    const guide = new URL(await p.locator('[data-ad-guide]').getAttribute('href'));
    assert.equal(guide.href, studio + '/film-making/ad-films/?' + (optedOut ? 'counts=off' : `utm_source=${channel}&utm_medium=referral${known ? '&utm_age=1' : ''}`));
    assert.equal(refs.filter(l => l.isAd).length, 1);
    assert.equal(refs.filter(l => l.href.includes('type=vfx')).length, 2);
  } else {
    const url = new URL(await p.locator('[data-enquiry]').first().getAttribute('href'));
    assert.equal(url.href, studio + '/film-making/partnerships/' + (optedOut ? '?counts=off' : known ? `?utm_source=${channel}&utm_age=1` : '') + '#enquiry');
  }
}

try {
  for (const route of paths) {
    const p = await open();
    const response = await p.goto(origin + route, {waitUntil:'domcontentloaded'});
    assert.equal(response.status(), 200);
    await p.evaluate(() => document.fonts.ready);
    const meta = await p.evaluate(() => ({
      title: document.title, canonical: document.querySelector('link[rel=canonical]').href,
      description: document.querySelector('meta[name=description]').content,
      ogTitle: document.querySelector('meta[property="og:title"]').content,
      social: document.querySelector('meta[name="twitter:description"]').content,
      schema: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent),
      mainTitles: document.querySelectorAll('h1').length
    }));
    assert.equal(meta.mainTitles, 1);
    assert.equal(meta.canonical, site + route);
    assert.equal(meta.ogTitle, meta.title);
    assert.equal(meta.social, meta.description);
    assert(!titles.has(meta.title) && !descriptions.has(meta.description));
    titles.add(meta.title); descriptions.add(meta.description);
    if (route !== '/') {
      const page = meta.schema['@graph'].find(v => v['@type'] === 'WebPage');
      assert.equal(page.url, meta.canonical);
      assert.equal(page.description, meta.description);
    }
    if (route === '/') {
      assert.match(await p.locator('.tvc-copy').innerText(), /both Dr\. Joy’s Medstore spots below, with Suraj Raj as co-director\. Beylim Content Factory produced them\./);
      assert.match(await p.locator('.tvc-copy').innerText(), /On Cathay Pacific’s Student Fare, I worked on the edit and visual effects\.$/);
      assert.equal(await p.locator('#commercials a[href*="/film-making/ad-films/"]').count(), 1);
      assert.match(await p.locator('.selected-card').filter({hasText:'Aattam'}).textContent(), /Joy Movie Productions/);
    }
    if (route === partner) {
      const question = p.locator('summary').filter({hasText:'co-production discussion'});
      await question.focus(); await p.keyboard.press('Enter');
      assert(await question.evaluate(q => q.parentElement.open));
    }
    const toggle = p.locator(route === '/' ? '.theme-toggle' : '#appearance');
    for (const theme of ['dark', 'light']) {
      if (theme === 'light') await toggle.click();
      assert.equal(await p.locator('html').getAttribute('data-theme'), theme);
      for (const width of [320, 390, 768, 1024, 1440]) {
        await p.setViewportSize({width, height:width < 700 ? 844 : 960});
        const bad = await p.evaluate(async () => {
          await document.fonts.ready;
          const failures = [];
          if (document.documentElement.scrollWidth > innerWidth + 1) failures.push('overflow');
          for (const el of document.querySelectorAll('a[data-brief], .essay p a, .two-routes a, #commercials .selected-footer a')) {
            const r = el.getBoundingClientRect();
            if (r.width < 1 || r.left < -1 || r.right > innerWidth+1) failures.push(el.textContent);
          }
          return failures;
        });
        assert.deepEqual(bad, [], [route, width, theme, ...bad].join(' '));
        layouts++;
      }
    }
    await p.reload({waitUntil:'domcontentloaded'});
    assert.equal(await p.locator('html').getAttribute('data-theme'), 'light');
    await p.close();
  }
  for (const route of ['/', partner]) {
    const p = await open();
    await p.goto(origin + route + '?utm_source=linkedin&source=unexpected&private=never-forward');
    await briefs(p, route, false);
    const opt = p.locator('[data-privacy]');
    if (route === '/') await p.locator('details[aria-label="Traffic privacy"] summary').click();
    await opt.check();
    await briefs(p, route, true);
    assert.equal(new URL(p.url()).search, '?source=unexpected&private=never-forward', 'opting out takes the campaign tag out of the address');
    await opt.uncheck();
    await briefs(p, route, false, 'portfolio'); // The channel was forgotten. Saying yes again does not bring it back.
    await p.goto(origin + route + '?counts=off');
    await briefs(p, route, true);
    await p.close();
    for (const init of [
      () => Object.defineProperty(navigator, 'doNotTrack', {value:'1'}),
      () => Object.defineProperty(navigator, 'globalPrivacyControl', {value:true}),
      () => localStorage.setItem('rl-visit-alerts-opt-out', '1'),
      () => Object.defineProperty(window, 'localStorage', {get(){ throw new Error('Storage blocked'); }})
    ]) {
      const q = await open({}, init);
      await q.goto(origin + route);
      await briefs(q, route, true);
      await q.close();
    }
    const fallback = await open({javaScriptEnabled:false});
    await fallback.goto(origin + route);
    assert(await fallback.locator('a[data-brief]').first().isVisible());
    assert.equal(await fallback.locator('html').getAttribute('data-theme'), 'dark');
    await fallback.close();
  }

  // The remaining checks run on the real address with every request answered locally, so the
  // live-only code runs while nothing can reach a live counter, alert, player or enquiry service.
  const files = new URL('..', import.meta.url);
  const live = async ({webdriver = false, init, start} = {}) => {
    const context = await browser.newContext({viewport:{width:1280, height:900}, reducedMotion:'reduce', serviceWorkers:'block'});
    const sent = [], external = [];
    await context.addInitScript(flag => Object.defineProperty(navigator, 'webdriver', {value: flag}), webdriver);
    if (init) await context.addInitScript(init);
    await context.route('**/*', async route => {
      const req = route.request(), u = new URL(req.url());
      if (u.protocol !== 'https:') return route.continue(); // In-memory artwork, such as blob: URLs.
      if (u.origin === site && u.pathname.startsWith('/_vercel/')) { external.push('vercel'); return route.fulfill({contentType:'text/javascript', body:''}); }
      if (u.origin === site) {
        const path = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname;
        return route.fulfill({path: decodeURIComponent(new URL('.' + path, files).pathname)});
      }
      if (u.href === studio + '/api/film-events') sent.push(JSON.parse(req.postData()));
      else if (u.hostname.endsWith('workers.dev')) external.push('alert');
      else if (u.hostname.includes('youtube')) external.push('youtube');
      return route.fulfill({status:204, body:''});
    });
    const p = await context.newPage();
    p.setDefaultTimeout(15000);
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(site + (start || '/'), {referer: 'https://www.google.com/', waitUntil:'load'});
    return {p, sent, external, context};
  };
  const tap = (p, selector) => p.locator(selector).first().evaluate(link => {
    link.addEventListener('click', event => event.preventDefault(), {once:true}); link.click();
  });
  const settle = p => p.waitForTimeout(200); // Let the last count reach the local handler.
  const go = async (p, path) => { await p.evaluate(to => { location.href = to; }, path); await p.waitForURL(site + path); await p.waitForLoadState('load'); };
  {
    const {p, sent, external, context} = await live();
    assert.deepEqual(external.sort(), ['alert', 'vercel']);
    await tap(p, '.contact-bottom a[href^="mailto:"]'); await tap(p, '.contact-bottom a[href^="mailto:"]');
    await tap(p, 'a[href^="https://wa.me/"]');
    const event = (name, source = 'google') => ({site:'portfolio', source, event:name});
    await settle(p);
    assert.deepEqual(sent, [event('homeEmails'), event('homeWhatsapp')], 'one count per action, not per tap');
    sent.length = 0;
    // Google stays the source on every later page, and a reload counts nothing.
    await go(p, partner); await p.reload({waitUntil:'load'});
    await go(p, paths.find(path => path.includes('first-malayalam-film')));
    await tap(p, 'a[data-action=calls]');
    await settle(p);
    assert.deepEqual(sent, [event('views'), event('guideViews'), event('guideCalls')]);
    await go(p, partner);
    const enquiry = new URL(await p.locator('[data-enquiry]').first().getAttribute('href'));
    assert.deepEqual([enquiry.searchParams.get('utm_source'), enquiry.searchParams.get('utm_age')], ['google', '1']);
    assert.deepEqual(await p.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('rl-entry-v1'))).sort()), ['at', 'source']);
    // Declining clears what the tab remembered and stops every later count.
    await p.locator('[data-privacy]').check();
    assert.equal(await p.evaluate(() => sessionStorage.getItem('rl-entry-v1')), null);
    sent.length = 0;
    await go(p, '/'); await tap(p, '.contact-bottom a[href^="mailto:"]');
    await settle(p);
    assert.deepEqual(sent, []);
    await context.close();
  }
  for (const options of [
    {webdriver: true},
    {init: () => Object.defineProperty(navigator, 'globalPrivacyControl', {value: true})},
    {init: () => localStorage.setItem('rl-visit-alerts-opt-out', '1')},
    {start: '/?counts=off'}
  ]) {
    const {p, sent, external, context} = await live(options);
    await tap(p, 'a[href^="https://wa.me/"]');
    // Follow the page's own link, so a one-visit choice has to travel with it.
    const next = await p.locator('.hero-actions a[href*="/film-partnerships/"]').evaluate(link => link.href);
    await p.evaluate(to => { location.href = to; }, next); await p.waitForURL(next); await p.waitForLoadState('load');
    await settle(p);
    assert.deepEqual([sent, external], [[], []], JSON.stringify(options.start || Object.keys(options)));
    await context.close();
  }
  {
    // Films: one click from the opening, over a film's credits, and never on Aattam.
    const {p, external, context} = await live();
    await p.locator('.hero-actions [data-trailer]').click();
    assert.match(await p.locator('#vbox iframe').getAttribute('src'), /youtube-nocookie\.com\/embed\/Ru5KXsxRIRk\?autoplay=1/);
    assert.equal(await p.locator('.vbox-link').getAttribute('href'), 'https://www.youtube.com/watch?v=Ru5KXsxRIRk');
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.querySelector('#vbox iframe').hasAttribute('src')); // Closing stops the film.
    assert(await p.evaluate(() => document.activeElement.matches('.hero-actions [data-trailer]')));
    await p.locator('.archive-row[data-film=vichithram]').click();
    await p.locator('.preview-open').click();
    assert.match(await p.locator('#detail').innerText(), /Watch on Prime Video/);
    // His own roles and the trailer's credited studio sit side by side, and neither replaces the other.
    assert.match(await p.locator('#detail').innerText(), /Director \/ Editor \/ Producer \/ VFX[^]*VFX studio\s+Iris Pixel, as credited in the official trailer/i);
    await p.locator('#detail [data-trailer]').click();
    await p.locator('.vbox-close').click();
    await p.waitForFunction(() => !document.querySelector('#vbox').open);
    assert(await p.locator('#detail').evaluate(d => d.open), 'the credits stay open under the player');
    assert(await p.locator('html').evaluate(h => h.classList.contains('is-locked')));
    await p.keyboard.press('Escape');
    for (const card of await p.locator('.selected-card').all()) {
      const isAattam = /Aattam/.test(await card.innerText());
      assert.equal(await card.locator('.selected-watch').count(), isAattam ? 0 : 1);
    }
    assert(external.includes('youtube'));
    // Release wording: an unreleased film says so everywhere its year appears.
    const boom = p.locator('.archive-row[data-film=boom-bang]');
    assert.match(await boom.innerText(), /Upcoming · 2027/);
    await boom.click();
    assert.match(await p.locator('.archive-preview-meta').innerText(), /^Upcoming · 2027 \/ VFX$/i);
    await p.locator('.preview-open').click();
    assert.match(await p.locator('#detail .mono').first().innerText(), /^Upcoming · 2027 \/ Malayalam$/i);
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('.reel-clip[data-film=boom-bang] .sr-only').textContent(), 'Boom Bang, Upcoming · 2027');
    assert.doesNotMatch(await p.content(), /Nov(ember)? 2026/);
    // Wording the owner asked to keep.
    const text = await p.locator('main').textContent();
    for (const kept of ['Cathay Pacific', 'TV commercials & corporate films', 'I was one of the company’s two designated partners when it produced the film.'])
      assert(text.includes(kept), kept);
    assert.equal(await p.locator('.tvc-count').getAttribute('data-count'), '300');
    await context.close();
  }

  assert.deepEqual(errors, []);
  console.log(engine, paths.length, 'pages verified,', layouts, 'layout checks plus privacy, attribution, counting, theme, credits, viewing and fallback tests passed.');
} finally { await close(); }
