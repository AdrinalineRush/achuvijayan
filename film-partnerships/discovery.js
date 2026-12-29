// Count coarse actions on the two partnership pages only. No IDs, raw referrers or form data.
(() => {
    const site = document.body.dataset.filmSite;
    const theme = document.querySelector('#appearance');
    if (theme) {
        const root = document.documentElement;
        const labelTheme = () => {
            const label = root.dataset.theme === 'light' ? 'Switch to night theme' : 'Switch to day theme';
            theme.title = label;
            theme.setAttribute('aria-label', label);
            if (!theme.classList.contains('theme-toggle')) theme.textContent = label;
        };
        labelTheme();
        theme.hidden = false;
        theme.onclick = () => {
            root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
            labelTheme();
            try { localStorage.setItem('achu-theme', root.dataset.theme); } catch {}
        };
    }
    const optOut = document.querySelector('[data-privacy]');
    const key = 'rl-visit-alerts-opt-out';
    const query = new URLSearchParams(location.search);
    const forced = !!navigator.globalPrivacyControl || ['1','yes'].includes(navigator.doNotTrack || window.doNotTrack);
    const sources = ['google','bing','linkedin','instagram','referral','event','whatsapp','portfolio','studio','justdial','maps','other'];
    function source() {
        const tag = query.get('utm_source')?.toLowerCase();
        if (sources.includes(tag)) return tag;
        if (!document.referrer) return 'unknown';
        const host = new URL(document.referrer).hostname;
        const domains = {
            'achuvijayan.com':'portfolio', 'renderlogic.in':'studio', 'google.com':'google',
            'google.co.in':'google', 'bing.com':'bing', 'justdial.com':'justdial',
            'instagram.com':'instagram', 'linkedin.com':'linkedin', 'whatsapp.com':'whatsapp'
        };
        for (const [domain, label] of Object.entries(domains)) {
            if (host === domain || host.endsWith('.' + domain)) return label;
        }
        return 'referral';
    }
    const channel = source();
    optOut.disabled = forced;
    try { optOut.checked = forced || query.get('counts') === 'off' || localStorage.getItem(key) === '1'; }
    catch { optOut.checked = true; }
    const links = [...document.querySelectorAll('a[data-enquiry], a[data-studio]')];
    function apply() {
        document.body.dataset.source = optOut.checked ? 'unknown' : channel;
        for (const link of links) {
            const url = new URL(link.href);
            url.searchParams.delete('utm_source');
            url.searchParams.delete('counts');
            if (optOut.checked) url.searchParams.set('counts','off');
            else if (channel !== 'unknown') url.searchParams.set('utm_source', channel);
            link.href = url.href;
        }
    }
    apply();
    optOut.onchange = () => {
        try { localStorage.setItem(key, optOut.checked ? '1' : '0'); } catch {}
        apply();
    };
    if (document.body.hasAttribute('data-guide')) return;
    const origin = site === 'studio' ? 'https://www.renderlogic.in' : 'https://www.achuvijayan.com';
    if (location.origin !== origin) return;
    function count(event) {
        if (optOut.checked || !window.fetch) return;
        fetch('https://www.renderlogic.in/api/film-events', {
            method:'POST', credentials:'omit', referrerPolicy:'no-referrer', keepalive:true,
            headers:{'Content-Type':'text/plain'}, body:JSON.stringify({site, source:channel, event})
        }).catch(() => {});
    }
    count('views');
    for (const link of document.querySelectorAll('a[data-action]')) {
        link.addEventListener('click', () => count(link.dataset.action));
    }
    document.querySelector('#partnership-form')?.addEventListener('input', () => count('starts'), {once:true});
})();
