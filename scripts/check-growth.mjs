// Start scripts/serve.py first. Usage: node scripts/check-growth.mjs [engine] [local port]
// PLAYWRIGHT_MODULE may point to a locally installed Playwright ESM entry point.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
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
const browser = await pw[engine].launch();
const errors = [];
let layouts = 0;
const titles = new Set(), descriptions = new Set();
async function open(options = {}, init) {
  const p = await browser.newPage({viewport: {width: 1440, height: 900}, reducedMotion: 'reduce', ...options});
  p.setDefaultTimeout(8000);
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

async function briefs(p, route, optedOut) {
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
      assert.deepEqual(params, {type, counts:'off'});
      assert.equal(privacy, 'no-referrer');
    } else if (isAd) {
      assert.deepEqual(params, {type:'film', source:'achu-commercials',
        utm_source:'portfolio', utm_medium:'referral', utm_campaign:'brand_films'});
    } else assert.deepEqual(params, {type, source:'achu-portfolio'});
  }
  if (route === '/') {
    const guide = new URL(await p.locator('[data-ad-guide]').getAttribute('href'));
    assert.equal(guide.href, studio + '/film-making/ad-films/' + (optedOut ? '?counts=off' : ''));
    assert.equal(refs.filter(l => l.isAd).length, 1);
    assert.equal(refs.filter(l => l.href.includes('type=vfx')).length, 2);
  } else {
    const url = new URL(await p.locator('[data-enquiry]').first().getAttribute('href'));
    assert.equal(url.href, studio + '/film-making/partnerships/?' + (optedOut ? 'counts=off' : 'utm_source=linkedin') + '#enquiry');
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
      assert.match(await p.locator('.tvc-copy').innerText(), /Beylim Content Factory/);
      assert.equal(await p.locator('#commercials a[href$="/ad-films/"]').count(), 1);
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
    await opt.uncheck();
    await briefs(p, route, false);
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
  assert.deepEqual(errors, []);
  console.log(engine, paths.length, 'pages verified,', layouts, 'layout checks plus privacy, attribution, theme, credits and fallback tests passed.');
} finally { await browser.close(); }
