import { onFrame, onVisible, clamp, lerp } from './env.js';

const root = document.documentElement;

export const initProgress = () => {
  const bar = document.querySelector('[data-progress]');
  const update = () => {
    const max = root.scrollHeight - innerHeight;
    bar.style.setProperty('--progress', String(max > 0 ? scrollY / max : 0));
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
};

export const initReveal = (reducedMotion) => {
  const targets = document.querySelectorAll('.sec-head, .htop, .proj, .cart, .contact-big, .about-text, .term, .page-lead');
  if (reducedMotion) {
    targets.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  document.querySelectorAll('.htop .bar').forEach((bar) => bar.querySelectorAll('i').forEach((el, i) => el.style.setProperty('--i', String(i))));
  targets.forEach((el) => !el.matches('.sec-head, .htop') && el.classList.add('reveal'));
  onVisible(targets, (el) => el.classList.add('is-visible'), { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
};

export const initWords = () => {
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

export const initMarquees = (reducedMotion) => {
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

export const initHorizontal = (reducedMotion) => {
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
