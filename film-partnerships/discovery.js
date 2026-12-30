// Theme control and coarse counts for the partnership page and its producer guides.
// visit-source.js decides whether a visit may be counted, runs the privacy box and prepares every link.
(() => {
    const visit = window.visitSource;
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
    if (!visit) return;
    const guide = document.body.hasAttribute('data-guide');
    visit.countView(guide ? 'guideViews' : 'views');
    // A guide's only direct contact is the phone link in its header.
    for (const link of document.querySelectorAll('a[data-action]'))
        link.addEventListener('click', () => visit.count(guide ? 'guideCalls' : link.dataset.action));
})();
