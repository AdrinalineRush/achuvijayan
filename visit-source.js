// May this visit be counted, and how did it begin? Both are worked out afresh each time the answer
// is used, so another tab, a restored page or a long-open one never acts on an old choice.
//
// A tab keeps one channel name (such as "google") and a time, for 30 minutes from the start of the
// visit. The clock keeps running when someone crosses between the two sites. Nothing here keeps or
// passes on an address, a search term, a person or an ID. Saying no clears what the tab kept and
// takes every tracking tag off the page's links.
//
// achuvijayan.com (visit-source.js) and renderlogic.in (visit.js) share everything below `site`.
(() => {
  const site = {
    api: 'visitSource', name: 'portfolio', domain: 'achuvijayan.com',
    sister: 'studio', sisterDomain: 'renderlogic.in', sisterRoutes: [],
    endpoint: 'https://www.renderlogic.in/api/film-events',
    // Links that name this site as the referrer when no earlier channel is known.
    credited: 'a[data-brief], a[data-ad-guide], .portfolio a[data-studio]'
  };
  if (window[site.api]) return;

  const keys = {
    optOut: 'rl-visit-alerts-opt-out', // This browser said no.
    thisVisit: 'rl-counts-off', // This tab arrived with counts=off.
    entry: 'rl-entry-v1', counted: 'rl-counted-v1'
  };
  const life = 30 * 60000;
  const channels = ['google', 'bing', 'linkedin', 'instagram', 'referral', 'event', 'whatsapp',
    'portfolio', 'studio', 'justdial', 'maps', 'other'];
  const domains = {
    'google.com': 'google', 'google.co.in': 'google', 'bing.com': 'bing', 'justdial.com': 'justdial',
    'instagram.com': 'instagram', 'linkedin.com': 'linkedin', 'whatsapp.com': 'whatsapp'
  };
  const fresh = at => Number.isFinite(at) && Date.now() - at >= 0 && Date.now() - at < life;
  const read = key => { try { return sessionStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => {
    try { value ? sessionStorage.setItem(key, value) : sessionStorage.removeItem(key); } catch {}
  };

  // --- May this visit be counted? ---

  let declined = false; // A "no" this browser could not store.
  const signal = () => navigator.globalPrivacyControl === true ||
    ['1', 'yes'].includes(String(navigator.doNotTrack || window.doNotTrack).toLowerCase());
  const asked = () => new URLSearchParams(location.search).getAll('counts').includes('off');
  const thisVisit = () => declined || asked() || read(keys.thisVisit) === '1';
  function stored() {
    try { return localStorage.getItem(keys.optOut) === '1'; } catch { return 'blocked'; }
  }
  const optedOut = () => signal() || thisVisit() || stored() !== false;

  // --- How did it begin? ---

  let memory = null; // Only for a tab that cannot store anything.
  function entry() {
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(keys.entry)); } catch { saved = memory; }
    return channels.includes(saved?.source) && fresh(saved.at) ? saved : null;
  }
  function remember(next) {
    memory = next;
    write(keys.entry, next && JSON.stringify(next));
  }
  // Going back or reloading continues a visit. The old referrer must not begin a new one.
  function resumed() {
    try {
      const [arrived] = performance.getEntriesByType('navigation');
      return arrived ? ['reload', 'back_forward'].includes(arrived.type) : performance.navigation.type > 0;
    } catch { return false; }
  }
  function arrival() {
    let from;
    try { from = new URL(document.referrer); } catch {}
    const on = domain => from?.hostname === domain || from?.hostname.endsWith('.' + domain);
    if (resumed() || from && (from.origin === location.origin || on(site.domain))) return { within: true };
    const query = new URLSearchParams(location.search);
    const tag = query.get('utm_source')?.toLowerCase();
    if (channels.includes(tag)) {
      const age = query.get('utm_age');
      return { source: tag, at: Date.now() - (/^\d{1,2}$/.test(age) ? age * 60000 : 0) };
    }
    if (site.sisterRoutes.includes(query.get('source')) || on(site.sisterDomain)) return { source: site.sister };
    if (!['http:', 'https:'].includes(from?.protocol)) return {};
    const match = Object.keys(domains).find(on);
    return { source: match ? domains[match] : 'referral' };
  }
  function begin() {
    if (asked()) write(keys.thisVisit, '1');
    if (optedOut()) return;
    const { source, at = Date.now(), within } = arrival(), prior = entry();
    // The two sites link to each other. That step never replaces the channel that came first.
    if (prior && (within || source === site.name || source === site.sister)) return;
    remember(source ? { source, at } : null);
  }

  // --- Links ---

  const written = new WeakMap();
  const isSite = (url, domain) => /^https?:$/.test(url.protocol) && [domain, 'www.' + domain].includes(url.hostname);
  function clean(url, names) {
    for (const name of [...url.searchParams.keys()]) if (names.test(name)) url.searchParams.delete(name);
  }
  // Only the tags written in the page and one known channel name are ever used.
  function prepare(link) {
    if (link.getAttribute('href').startsWith('#')) return; // A jump within the page keeps its address.
    let was = written.get(link);
    if (was?.now !== link.href) written.set(link, was = { href: link.href, policy: link.referrerPolicy });
    let url;
    try { url = new URL(was.href); } catch { return; }
    const here = url.host === location.host, sister = isSite(url, site.sisterDomain);
    if (!(here || sister || isSite(url, site.domain)) || !url.pathname.endsWith('/')) return;
    const off = optedOut(), visit = off ? null : entry();
    let policy = was.policy;
    if (here && url.pathname === location.pathname && url.hash && !url.search) {
      url.search = location.search; // Another jump within the page, written in full. Never reload for it.
    } else if (off) {
      clean(url, /^(source|utm_.*)$/);
      if (sister || thisVisit()) url.searchParams.set('counts', 'off');
      if (sister) policy = 'no-referrer';
    } else if (sister) {
      const credited = site.credited && link.matches(site.credited);
      // Whole minutes since the visit began, so the other site forgets at the same moment.
      const age = visit && Math.max(1, Math.ceil((Date.now() - visit.at) / 60000));
      const passed = visit && visit.source !== site.sister && age * 60000 < life ? visit : null;
      if (passed || credited) url.searchParams.set('utm_source', passed ? passed.source : site.name);
      if (credited) url.searchParams.set('utm_medium', 'referral');
      if (passed) url.searchParams.set('utm_age', age);
    }
    if (link.href !== url.href) link.href = url.href;
    if (link.referrerPolicy !== policy) link.referrerPolicy = policy;
    was.now = link.href;
  }

  // --- Keep the page in step with the answer ---

  function replaceAddress(change) {
    const url = new URL(location.href), before = url.href;
    change(url);
    if (url.href !== before) try { history.replaceState(history.state, '', url.href); } catch {}
  }
  let shown, timer;
  function current() {
    const off = optedOut(), visit = off ? null : entry();
    const state = off ? 'off' : visit?.source || 'unknown';
    for (const box of document.querySelectorAll('[data-privacy]')) {
      box.checked = off;
      box.disabled = signal() || stored() === 'blocked';
    }
    if (state !== shown) {
      shown = state;
      if (off) {
        remember(null);
        write(keys.counted);
        replaceAddress(url => {
          clean(url, /^utm_/); // Or a reload or a copied link would bring them back.
          // A new tab opened from here cannot see this tab's memory, so the address carries it.
          if (thisVisit()) url.searchParams.set('counts', 'off');
        });
      }
      for (const link of document.links) prepare(link);
      clearTimeout(timer);
      if (visit) timer = setTimeout(current, visit.at + life - Date.now() + 50);
    }
    return visit?.source || 'unknown';
  }
  function choose(off) {
    declined = false;
    try { off ? localStorage.setItem(keys.optOut, '1') : localStorage.removeItem(keys.optOut); }
    catch { declined = off; }
    if (!off) { // A clear yes also ends a visit that arrived with counts=off.
      write(keys.thisVisit);
      replaceAddress(url => { if (url.searchParams.has('counts')) url.searchParams.delete('counts'); });
    }
    current();
  }

  begin();
  current();
  // The last moment before a link is used, however it is used: click, tap, keyboard, new tab or copy.
  for (const type of ['pointerdown', 'click', 'contextmenu']) document.addEventListener(type, event => {
    const link = event.target.closest?.('a[href]');
    if (!link) return;
    current();
    prepare(link);
  }, true);
  document.addEventListener('change', event => {
    if (event.target.matches?.('[data-privacy]')) choose(event.target.checked);
  });
  document.addEventListener('visibilitychange', () => current());
  window.addEventListener('pageshow', () => current()); // Including a page restored whole by the Back button.
  window.addEventListener('storage', event => {
    if (event.key === null || event.key === keys.optOut) current();
  });

  // --- Counts ---

  // Previews, local copies and automated browsers never look like a visitor. Neither does a page that is
  // only passing someone on from an old address: the page they reach is the visit.
  const counts = () => location.origin === 'https://www.' + site.domain && !navigator.webdriver &&
    !window.passingOn && !optedOut();
  // One count per action, page and tab in 30 minutes, so a reload or a double tap adds nothing.
  const tally = {};
  function count(event) {
    if (!counts() || !window.fetch) return;
    const action = event + ' ' + location.pathname;
    let counted = tally;
    try { counted = { ...tally, ...JSON.parse(sessionStorage.getItem(keys.counted)) }; } catch {}
    if (fresh(counted[action])) return;
    tally[action] = Date.now();
    const recent = Object.entries({ ...counted, ...tally }).filter(([, at]) => fresh(at));
    write(keys.counted, JSON.stringify(Object.fromEntries(recent)));
    fetch(site.endpoint, {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ site: site.name, source: current(), event })
    }).catch(() => {});
  }
  // A tab opened in the background counts once someone looks at it.
  function countView(event) {
    if (document.visibilityState === 'visible') return count(event);
    document.addEventListener('visibilitychange', function seen() {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', seen);
      count(event);
    });
  }

  window[site.api] = { channels, current, optedOut, counts, count, countView };
})();
