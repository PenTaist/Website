const m1 = (() => {
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

const lerp = (a, b, t) => a + (b - a) * t;
const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

const mouse = { x: innerWidth / 2, y: innerHeight / 2, active: false };
addEventListener(
  'pointermove',
  (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
  },
  { passive: true },
);
document.addEventListener('pointerleave', () => (mouse.active = false));

const tasks = new Set();
let running = false;
const frame = (now) => {
  tasks.forEach((fn) => fn(now));
  if (tasks.size) requestAnimationFrame(frame);
  else running = false;
};

const onFrame = (fn) => {
  tasks.add(fn);
  if (!running) {
    running = true;
    requestAnimationFrame(frame);
  }
  return () => tasks.delete(fn);
};

const onVisible = (elements, callback, options = { threshold: 0.15 }) => {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      callback(entry.target);
      observer.unobserve(entry.target);
    });
  }, options);
  elements.forEach((el) => observer.observe(el));
};
return { reducedMotion, finePointer, lerp, rand, clamp, mouse, onFrame, onVisible };
})();

const m2 = (() => {
const root = document.documentElement;

const initTheme = () => {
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

const initNav = () => {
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

const initClock = () => {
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

const initBestScores = () => {
  document.querySelectorAll('[data-best-for]').forEach((el) => {
    let best = 0;
    try {
      best = Number(JSON.parse(localStorage.getItem(`game:${el.dataset.bestFor}:best`))) || 0;
    } catch {}
    if (best > 0) el.textContent = `record : ${best.toLocaleString('fr-FR')}`;
  });
};
return { initTheme, initNav, initClock, initBestScores };
})();

const m3 = (() => {
const LINES = [
  ['ok', 'Initialisation du noyau pentaist-6.12'],
  ['ok', 'Montage de /home/portfolio'],
  ['ok', 'Démarrage de nginx.service'],
  ['warn', 'cafe.service : niveau de caféine bas'],
  ['ok', 'Chargement de 7 mini-jeux'],
  ['ok', 'Connexion établie. Bienvenue.'],
];

const initBoot = (reducedMotion) => {
  const boot = document.querySelector('[data-boot]');
  if (!boot) return;
  let seen = false;
  try {
    seen = sessionStorage.getItem('booted') === '1';
    sessionStorage.setItem('booted', '1');
  } catch {}
  if (seen || reducedMotion) {
    boot.remove();
    return;
  }

  const log = boot.querySelector('[data-boot-log]');
  const print = ([kind, text]) => {
    const tag = document.createElement('span');
    tag.className = kind;
    tag.textContent = kind === 'ok' ? '[  OK  ] ' : '[ WARN ] ';
    log.append(tag, `${text}\n`);
  };
  LINES.forEach(print);
  log.style.minHeight = `${log.offsetHeight}px`;
  log.replaceChildren();
  let i = 0;
  let timer;
  const finish = () => {
    clearTimeout(timer);
    boot.classList.add('is-done');
    boot.addEventListener('transitionend', () => boot.remove(), { once: true });
    document.dispatchEvent(new CustomEvent('booted'));
  };
  const line = () => {
    if (i >= LINES.length) {
      timer = setTimeout(finish, 180);
      return;
    }
    print(LINES[i++]);
    timer = setTimeout(line, 90 + Math.random() * 70);
  };
  line();
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((type) => addEventListener(type, finish, { once: true, passive: true }));
};
return { initBoot };
})();

const m4 = (() => {
const { mouse, lerp, onFrame } = m1;
const LABELS = { go: 'voir', play: 'jouer', open: 'ouvrir', join: 'rejoindre', github: 'github', hello: 'salut', home: 'accueil' };

const initCursor = () => {
  const el = document.querySelector('[data-cursor-el]');
  if (!el) return;
  document.documentElement.classList.add('has-cursor');
  const dot = el.querySelector('.cursor-dot');
  const ring = el.querySelector('.cursor-ring');
  const label = el.querySelector('[data-cursor-label]');
  const ringPos = { x: mouse.x, y: mouse.y };

  onFrame(() => {
    ringPos.x = lerp(ringPos.x, mouse.x, 0.18);
    ringPos.y = lerp(ringPos.y, mouse.y, 0.18);
    dot.style.transform = `translate3d(${mouse.x}px, ${mouse.y}px, 0)`;
    ring.style.transform = `translate3d(${ringPos.x}px, ${ringPos.y}px, 0)`;
    el.style.opacity = mouse.active ? '1' : '0';
  });

  document.addEventListener('pointerover', (e) => {
    const target = e.target.closest('a, button, [data-cursor], input, label');
    const key = target?.closest('[data-cursor]')?.dataset.cursor;
    el.classList.toggle('is-hover', Boolean(target) && !key);
    el.classList.toggle('has-label', Boolean(key && LABELS[key]));
    label.textContent = LABELS[key] ?? '';
  });
  addEventListener('pointerdown', () => el.classList.add('is-down'));
  addEventListener('pointerup', () => el.classList.remove('is-down'));
};

const initMagnetic = () => {
  document.querySelectorAll('[data-magnetic]').forEach((el) => {
    const strength = 0.3;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) * strength;
      const y = (e.clientY - r.top - r.height / 2) * strength;
      el.style.transform = `translate(${x}px, ${y}px)`;
    });
    el.addEventListener('pointerleave', () => {
      el.style.transition = 'transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)';
      el.style.transform = '';
      setTimeout(() => (el.style.transition = ''), 600);
    });
  });
};

const initTilt = () => {
  document.querySelectorAll('[data-tilt]').forEach((el) => {
    const max = el.classList.contains('hero-avatar') ? 10 : 7;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      el.style.setProperty('--ry', `${(px - 0.5) * max * 2}deg`);
      el.style.setProperty('--rx', `${(0.5 - py) * max * 2}deg`);
      el.style.setProperty('--mx', `${px * 100}%`);
      el.style.setProperty('--my', `${py * 100}%`);
    });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    });
  });

  document.querySelectorAll('.proj').forEach((el) =>
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    }),
  );
};
return { initCursor, initMagnetic, initTilt };
})();

const m5 = (() => {
const { onVisible } = m1;
const GLYPHS = '!<>-_\\/[]{}—=+*^?#01ABCDEFX§$%&';

const scramble = (el, { duration = 700 } = {}) => {
  const final = el.dataset.final ?? el.textContent;
  el.dataset.final = final;
  if (el.dataset.busy) return;
  el.dataset.busy = '1';
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const revealed = Math.floor(t * final.length);
    el.textContent = [...final]
      .map((ch, i) => (i < revealed || ch === ' ' ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
      .join('');
    if (t < 1) requestAnimationFrame(step);
    else {
      el.textContent = final;
      delete el.dataset.busy;
    }
  };
  requestAnimationFrame(step);
};

const initScramble = () => {
  const heads = document.querySelectorAll('[data-scramble]');
  heads.forEach((el) => el.setAttribute('aria-label', el.textContent));
  onVisible(heads, (el) => scramble(el, { duration: 900 }), { threshold: 0.6 });

  document.querySelectorAll('[data-scramble-hover]').forEach((el) => {
    const trigger = el.closest('a, button') ?? el;
    trigger.addEventListener('pointerenter', () => scramble(el, { duration: 400 }));
  });
};
return { scramble, initScramble };
})();

const m6 = (() => {
const { mouse, onFrame } = m1;
const CHARS = ' .:-=+*#%@';
const CELL = 16;

const initAsciiField = (reducedMotion) => {
  const canvas = document.querySelector('[data-ascii]');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let cols = 0;
  let rows = 0;
  let colors = {};
  let visible = true;
  let ripples = [];

  const readColors = () => {
    const css = getComputedStyle(document.documentElement);
    colors = { ink: css.getPropertyValue('--line-strong').trim(), hot: css.getPropertyValue('--hot').trim() };
  };

  const resize = () => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    cols = Math.ceil(width / CELL);
    rows = Math.ceil(height / CELL);
    ctx.font = `${CELL - 4}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  };

  let skip = false;
  const draw = (now) => {
    skip = !skip;
    if (!visible || skip) return;
    const t = now / 1000;
    const rect = canvas.getBoundingClientRect();
    const mx = mouse.x - rect.left;
    const my = mouse.y - rect.top;
    ctx.clearRect(0, 0, rect.width, rect.height);
    ripples = ripples.filter((r) => t - r.t < 1.6);

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const px = x * CELL + CELL / 2;
        const py = y * CELL + CELL / 2;
        let v = Math.sin(x * 0.18 + t * 0.6) * Math.cos(y * 0.22 - t * 0.4) * 0.5 + 0.5;
        v *= 0.35;
        let hot = false;
        if (mouse.active) {
          const d = Math.hypot(px - mx, py - my);
          if (d < 180) {
            v += (1 - d / 180) * 0.9;
            hot = d < 70;
          }
        }
        for (const r of ripples) {
          const d = Math.hypot(px - r.x, py - r.y);
          const wave = (t - r.t) * 420;
          if (Math.abs(d - wave) < 24) {
            v += 0.8 * (1 - (t - r.t) / 1.6);
            hot = true;
          }
        }
        const idx = Math.min(CHARS.length - 1, Math.floor(v * (CHARS.length - 1)));
        if (!idx) continue;
        ctx.fillStyle = hot ? colors.hot : colors.ink;
        ctx.fillText(CHARS[idx], px, py);
      }
    }
  };

  readColors();
  resize();
  addEventListener('resize', resize);
  document.addEventListener('themechange', readColors);
  canvas.closest('section').addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    ripples.push({ x: e.clientX - rect.left, y: e.clientY - rect.top, t: performance.now() / 1000 });
  });
  new IntersectionObserver(([entry]) => (visible = entry.isIntersecting)).observe(canvas);

  if (reducedMotion) draw(0);
  else onFrame(draw);
};
return { initAsciiField };
})();

const m7 = (() => {
const { mouse, onFrame, rand } = m1;
const RADIUS = 260;

const burst = (el, setVars, duration = 180) => {
  setVars();
  el.classList.add('is-glitch');
  setTimeout(() => el.classList.remove('is-glitch'), duration);
};

const schedule = (fn, min, max) => {
  const loop = () => {
    fn();
    setTimeout(loop, rand(min, max));
  };
  setTimeout(loop, rand(min, max));
};

const initHero = (reducedMotion) => {
  const name = document.querySelector('[data-letters]');
  const avatar = document.querySelector('[data-glitch]');
  if (!name) return;
  const letters = [...name.querySelectorAll('.l')];

  const glitchName = () =>
    burst(name, () => letters.forEach((l) => l.style.setProperty('--gx', `${rand(-0.06, 0.06)}em`)), 140);

  const glitchAvatar = () =>
    avatar &&
    burst(
      avatar,
      () => {
        const a = rand(0, 70);
        const b = rand(0, 70);
        avatar.style.setProperty('--g1', `${a}%`);
        avatar.style.setProperty('--g2', `${Math.max(0, 85 - a)}%`);
        avatar.style.setProperty('--g3', `${b}%`);
        avatar.style.setProperty('--g4', `${Math.max(0, 90 - b)}%`);
        avatar.style.setProperty('--gx1', `${rand(-18, 18)}px`);
        avatar.style.setProperty('--gx2', `${rand(-18, 18)}px`);
      },
      220,
    );

  if (reducedMotion) return;

  schedule(glitchName, 2500, 6000);
  schedule(glitchAvatar, 1800, 4500);
  avatar?.addEventListener('pointerenter', () => {
    glitchAvatar();
    setTimeout(glitchAvatar, 260);
  });

  let centers = [];
  const measure = () => {
    centers = letters.map((l) => {
      const r = l.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 + scrollY };
    });
  };
  measure();
  addEventListener('resize', measure);
  document.fonts?.ready.then(measure);

  onFrame(() => {
    if (scrollY > innerHeight) return;
    letters.forEach((l, i) => {
      const c = centers[i];
      const dx = mouse.x - c.x;
      const dy = mouse.y + scrollY - c.y;
      const d = Math.hypot(dx, dy);
      const f = mouse.active && d < RADIUS ? 1 - d / RADIUS : 0;
      l.style.setProperty('--ty', `${-f * 0.18}em`);
      l.style.setProperty('--sy', String(1 + f * 0.22));
      l.style.setProperty('--rot', `${(dx / RADIUS) * f * -8}deg`);
      l.classList.toggle('is-hot', f > 0.62);
    });
  });
};
return { initHero };
})();

const m8 = (() => {
const { onFrame, onVisible, clamp, lerp } = m1;
const root = document.documentElement;

const initProgress = () => {
  const bar = document.querySelector('[data-progress]');
  const update = () => {
    const max = root.scrollHeight - innerHeight;
    bar.style.setProperty('--progress', String(max > 0 ? scrollY / max : 0));
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
};

const initReveal = (reducedMotion) => {
  const targets = document.querySelectorAll('.sec-head, .htop, .proj, .cart, .contact-big, .about-text, .term, .page-lead');
  if (reducedMotion) {
    targets.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  targets.forEach((el) => !el.matches('.sec-head, .htop') && el.classList.add('reveal'));
  onVisible(targets, (el) => el.classList.add('is-visible'), { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
};

const initWords = () => {
  const statement = document.querySelector('[data-words]');
  if (!statement) return;
  const words = [...statement.querySelectorAll('.w')];
  const update = () => {
    const r = statement.getBoundingClientRect();
    const progress = clamp((innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.35), 0, 1);
    const lit = Math.round(progress * words.length);
    words.forEach((w, i) => {
      w.classList.toggle('is-lit', i < lit);
      w.classList.toggle('is-edge', lit < words.length && i < lit && i >= lit - 3);
    });
  };
  addEventListener('scroll', update, { passive: true });
  update();
};

const initMarquees = (reducedMotion) => {
  const marquees = [...document.querySelectorAll('[data-marquee]')].map((el, i) => ({
    el,
    track: el.querySelector('.marquee-track'),
    dir: el.classList.contains('is-reverse') ? 1 : -1,
    offset: i * -200,
  }));
  if (!marquees.length || reducedMotion) return;
  let lastY = scrollY;
  let velocity = 0;

  onFrame(() => {
    const delta = scrollY - lastY;
    lastY = scrollY;
    velocity = lerp(velocity, delta, 0.1);
    marquees.forEach((m) => {
      const half = m.track.scrollWidth / 2;
      m.offset += m.dir * (1 + Math.abs(velocity) * 0.6) * (velocity < 0 ? -1 : 1);
      if (m.offset <= -half) m.offset += half;
      if (m.offset > 0) m.offset -= half;
      m.track.style.transform = `translate3d(${m.offset}px, 0, 0)`;
      m.el.style.setProperty('--skew', `${clamp(velocity * -0.4, -12, 12)}deg`);
    });
  });
};

const initHorizontal = (reducedMotion) => {
  const section = document.querySelector('[data-hscroll]');
  if (!section) return;
  const track = section.querySelector('[data-track]');
  const sticky = section.querySelector('.projects-sticky');
  const desktop = matchMedia('(min-width: 901px) and (min-height: 620px) and (hover: hover)');
  let distance = 0;
  let pinned = false;

  const measure = () => {
    section.classList.remove('is-grid');
    track.style.removeProperty('--hx');
    root.classList.toggle('has-hscroll', desktop.matches);
    pinned = false;
    if (!desktop.matches) return;

    const css = getComputedStyle(sticky);
    const available = sticky.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    distance = Math.max(0, track.scrollWidth - available);

    if (reducedMotion || distance < innerWidth * 0.4) {
      root.classList.remove('has-hscroll');
      section.classList.add('is-grid');
      return;
    }
    pinned = true;
    section.style.setProperty('--hscroll-h', `${innerHeight + distance}px`);
    update();
  };

  const update = () => {
    if (!pinned) return;
    const top = section.getBoundingClientRect().top;
    const progress = clamp(-top / Math.max(1, section.offsetHeight - innerHeight), 0, 1);
    track.style.setProperty('--hx', `${-progress * distance}px`);
  };

  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', measure);
  desktop.addEventListener('change', measure);
  document.addEventListener('projectsfiltered', () => {
    const was = pinned;
    measure();
    if (was !== pinned) section.scrollIntoView({ block: 'start', behavior: 'instant' });
  });
  measure();
};
return { initProgress, initReveal, initWords, initMarquees, initHorizontal };
})();

const m9 = (() => {
const pressGroup = (group, button) =>
  group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));

const initProjectFilters = () => {
  const group = document.querySelector('[data-filters]');
  if (!group) return;
  const cards = document.querySelectorAll('[data-track] [data-status]');
  const empty = document.querySelector('[data-empty]');
  group.addEventListener('click', (e) => {
    const button = e.target.closest('[data-filter]');
    if (!button) return;
    pressGroup(group, button);
    let visible = 0;
    cards.forEach((card) => {
      card.hidden = !(button.dataset.filter === 'all' || card.dataset.status === button.dataset.filter);
      if (!card.hidden) visible += 1;
    });
    empty.hidden = visible > 0;
    document.dispatchEvent(new CustomEvent('projectsfiltered'));
  });
};

const initHtop = () => {
  const htop = document.querySelector('[data-htop]');
  if (!htop) return;
  const group = htop.querySelector('[data-htop-filters]');
  const rows = htop.querySelectorAll('tbody tr');
  const buttons = [...group.querySelectorAll('button')];

  const select = (button) => {
    pressGroup(group, button);
    rows.forEach((row) => (row.hidden = !(button.dataset.cat === 'all' || row.dataset.cat === button.dataset.cat)));
  };
  group.addEventListener('click', (e) => {
    const button = e.target.closest('[data-cat]');
    if (button) select(button);
  });

  addEventListener('keydown', (e) => {
    const n = /^F(\d)$/.exec(e.key)?.[1];
    if (!n || !buttons[n - 1]) return;
    const r = htop.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    e.preventDefault();
    select(buttons[n - 1]);
  });
};
return { initProjectFilters, initHtop };
})();

const m10 = (() => {
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const link = (label, href) => {
  const a = el('a', '', label);
  a.href = href;
  if (/^https?:/.test(href)) {
    a.target = '_blank';
    a.rel = 'noopener';
  }
  return a;
};

const line = (...parts) => {
  const p = el('p');
  p.append(...parts);
  return p;
};

const FORTUNES = [
  "Il n'y a pas de cloud, juste l'ordinateur de quelqu'un d'autre.",
  'Ça marche sur ma machine. On livre ma machine ?',
  "Un bon sysadmin est un sysadmin paresseux : il a tout automatisé.",
  "C'est toujours le DNS.",
  'chmod 777 n’est pas une stratégie de sécurité.',
];

const initTerminal = () => {
  const term = document.querySelector('[data-terminal]');
  if (!term?.dataset.site) return;
  const data = JSON.parse(term.dataset.site);
  const output = term.querySelector('[data-term-output]');
  const form = term.querySelector('[data-term-form]');
  const input = form.querySelector('input');
  const history = [];
  let cursor = 0;

  const print = (...nodes) => {
    output.append(...nodes);
    output.scrollTop = output.scrollHeight;
  };
  const text = (str, cls) => print(el('p', cls, str));

  const commands = {
    help: () =>
      [
        ['whoami', 'qui suis-je'],
        ['about', 'ma présentation'],
        ['skills', 'mes compétences'],
        ['projects', 'mes projets'],
        ['games', 'les mini-jeux'],
        ['play <jeu>', 'lancer un jeu'],
        ['contact', 'me joindre'],
        ['theme', 'basculer clair/sombre'],
        ['fortune', 'une citation'],
        ['clear', 'effacer'],
      ].forEach(([cmd, desc]) => print(line(el('b', '', cmd.padEnd(12)), desc))),
    whoami: () => text(`${data.name} · ${data.role}\n${data.tagline}`),
    about: () => data.about.forEach((p) => text(p)),
    skills: () => data.skills.forEach((g) => print(line(el('b', '', `${g.category} `), g.items.join(', ')))),
    projects: () =>
      data.projects.forEach((p) =>
        print(line(el('span', p.status === 'active' ? 't-ok' : 't-cmd', p.status === 'active' ? '● ' : '○ '), p.url ? link(p.title, p.url) : p.title)),
      ),
    ls: () => text('about.txt  skills/  projects/  games/  .secrets'),
    games: () => data.games.forEach((g) => print(line(link(g.name, `/jeux/${g.slug}/`), el('span', 't-cmd', `  play ${g.slug}`)))),
    play: (arg) => {
      const game = data.games.find((g) => g.slug === arg || g.name.toLowerCase() === arg);
      if (!game) return text(`play : jeu inconnu. Essaie : ${data.games.map((g) => g.slug).join(', ')}`, 't-err');
      text(`Lancement de ${game.name} dans un nouvel onglet…`, 't-ok');
      window.open(`/jeux/${game.slug}/`, '_blank', 'noopener');
    },
    contact: () => data.socials.forEach((s) => print(line(el('b', '', `${s.label.padEnd(10)}`), link(s.url.replace(/^https?:\/\//, ''), s.url)))),
    theme: () => {
      document.querySelector('[data-theme-toggle]')?.click();
      text(`Thème : ${document.documentElement.dataset.theme}`, 't-ok');
    },
    fortune: () => text(FORTUNES[Math.floor(Math.random() * FORTUNES.length)]),
    date: () => text(new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })),
    uptime: () => text('up 10+ ans, 1 utilisateur, load average: 0.42, 0.38, 0.30'),
    pwd: () => text('/home/guest'),
    echo: (arg) => text(arg),
    clear: () => output.replaceChildren(),
    exit: () => text('Il n’y a pas d’issue. Seulement des mini-jeux.', 't-err'),
    cat: (arg) =>
      arg === '.secrets'
        ? text('Permission refusée. Bien essayé ;)', 't-err')
        : arg === 'about.txt'
          ? commands.about()
          : text(`cat : ${arg || '?'} : fichier introuvable`, 't-err'),
    sudo: (arg) => {
      if (/rm\s+-rf/.test(arg)) {
        term.classList.add('is-shaking');
        setTimeout(() => term.classList.remove('is-shaking'), 400);
        document.querySelector('[data-letters]')?.classList.add('is-glitch');
        setTimeout(() => document.querySelector('[data-letters]')?.classList.remove('is-glitch'), 600);
        return text('ERREUR : guest ne fait pas partie du fichier sudoers. Cet incident sera signalé.', 't-err');
      }
      text('[sudo] mot de passe pour guest : ********\nSûrement pas.', 't-err');
    },
  };
  commands.ll = commands.ls;
  commands.projets = commands.projects;
  commands.jeux = commands.games;
  commands.aide = commands.help;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = input.value.trim().slice(0, 80);
    input.value = '';
    if (!raw) return;
    history.push(raw);
    cursor = history.length;
    print(line(el('span', 't-user', 'guest@pentaist'), ':', el('span', 't-path', '~'), `$ ${raw}`));
    const [name, ...rest] = raw.split(/\s+/);
    const command = commands[name.toLowerCase()];
    if (command) command(rest.join(' ').toLowerCase());
    else text(`${name} : commande introuvable. Tape « help ».`, 't-err');
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      cursor = Math.max(0, Math.min(history.length, cursor + (e.key === 'ArrowUp' ? -1 : 1)));
      input.value = history[cursor] ?? '';
    } else if (e.key === 'Tab') {
      const match = Object.keys(commands).find((c) => c.startsWith(input.value) && input.value);
      if (match) {
        e.preventDefault();
        input.value = `${match} `;
      }
    }
  });
  output.addEventListener('click', () => input.focus({ preventScroll: true }));
};
return { initTerminal };
})();

const m0 = (() => {
const { reducedMotion, finePointer } = m1;
const { initTheme, initNav, initClock, initBestScores } = m2;
const { initBoot } = m3;
const { initCursor, initMagnetic, initTilt } = m4;
const { initScramble } = m5;
const { initAsciiField } = m6;
const { initHero } = m7;
const { initProgress, initReveal, initWords, initMarquees, initHorizontal } = m8;
const { initProjectFilters, initHtop } = m9;
const { initTerminal } = m10;
initBoot(reducedMotion);
initTheme();
initNav();
initClock();
initBestScores();
initProgress();
initReveal(reducedMotion);
initWords();
initMarquees(reducedMotion);
initHorizontal(reducedMotion);
initProjectFilters();
initHtop();
initTerminal();
initAsciiField(reducedMotion);
initHero(reducedMotion);

if (!reducedMotion) initScramble();

if (finePointer && !reducedMotion) {
  initCursor();
  initMagnetic();
  initTilt();
}
return {};
})();
