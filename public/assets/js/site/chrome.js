const root = document.documentElement;

export const initTheme = () => {
  const button = document.querySelector('[data-theme-toggle]');
  if (!button) return;
  const sync = () => {
    const light = root.dataset.theme === 'light';
    button.setAttribute('aria-label', `Sombre/Clair : passer au thème ${light ? 'sombre' : 'clair'}`);
    document.dispatchEvent(new CustomEvent('themechange', { detail: root.dataset.theme }));
  };
  button.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    try {
      localStorage.setItem('theme', root.dataset.theme);
    } catch {}
    sync();
  });
  sync();
};

export const initNav = () => {
  const header = document.querySelector('[data-header]');
  const toggle = document.querySelector('[data-nav-toggle]');
  const nav = document.querySelector('[data-nav]');

  const setOpen = (open) => {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    toggle.firstElementChild.textContent = open ? 'Fermer' : 'Menu';
    document.body.style.overflow = open ? 'hidden' : '';
  };
  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
  nav.addEventListener('click', (e) => e.target.closest('a') && setOpen(false));
  addEventListener('keydown', (e) => e.key === 'Escape' && setOpen(false));
  matchMedia('(min-width: 901px)').addEventListener('change', () => setOpen(false));

  const onScroll = () => header.classList.toggle('is-solid', scrollY > innerHeight * 0.85);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const links = new Map([...nav.querySelectorAll('a[href^="/#"]')].map((a) => [a.getAttribute('href').slice(2), a]));
  if (location.pathname !== '/') return;
  const spy = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (entry.isIntersecting) links.forEach((a, id) => a.classList.toggle('is-active', id === entry.target.id));
      }),
    { rootMargin: '-45% 0px -50% 0px' },
  );
  links.forEach((_, id) => {
    const section = document.getElementById(id);
    if (section) spy.observe(section);
  });
};

const pad = (n) => String(n).padStart(2, '0');

export const initClock = () => {
  const clock = document.querySelector('[data-clock]');
  const uptime = document.querySelector('[data-uptime]');
  const format = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Europe/Paris' });
  const start = Date.now();
  const tick = () => {
    if (clock) clock.textContent = format.format(new Date());
    if (uptime) {
      const s = Math.floor((Date.now() - start) / 1000);
      uptime.textContent = `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
    }
  };
  tick();
  setInterval(tick, 1000);
};

export const initBestScores = () => {
  document.querySelectorAll('[data-best-for]').forEach((el) => {
    let best = 0;
    try {
      best = Number(JSON.parse(localStorage.getItem(`game:${el.dataset.bestFor}:best`))) || 0;
    } catch {}
    if (best > 0) el.textContent = `record : ${best.toLocaleString('fr-FR')}`;
  });
};
