// Keep the service and section when a visitor declines referral attribution.
// Only use the tags written in this page. Never pass a visitor's query string on.
(() => {
  const links = [...document.querySelectorAll('a[data-brief], a[data-ad-guide]')].map(link => {
    const url = new URL(link.href);
    const clean = new URL(url);
    for (const tag of ['source', 'utm_source', 'utm_medium', 'utm_campaign']) clean.searchParams.delete(tag);
    clean.searchParams.set('counts', 'off');
    return {link, original: url.href, privateUrl: clean.href};
  });
  const forced = navigator.globalPrivacyControl ||
    ['1', 'yes'].includes(String(navigator.doNotTrack || window.doNotTrack).toLowerCase());
  const queryOptOut = new URLSearchParams(location.search).get('counts') === 'off';

  function update() {
    const checkbox = document.querySelector('[data-privacy]');
    let privateMode = forced || (checkbox ? checkbox.checked : queryOptOut);
    try {
      if (localStorage.getItem('rl-visit-alerts-opt-out') === '1') privateMode = true;
    } catch {
      privateMode = true;
    }
    for (const {link, original, privateUrl} of links) {
      link.href = privateMode ? privateUrl : original;
      link.referrerPolicy = privateMode ? 'no-referrer' : 'strict-origin-when-cross-origin';
    }
  }

  update();
  document.addEventListener('change', event => {
    if (event.target.matches('[data-privacy]')) update();
  });
  window.addEventListener('pageshow', update);
  window.addEventListener('storage', update);
})();
