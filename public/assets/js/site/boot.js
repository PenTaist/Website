const LINES = [
  ['ok', 'Initialisation du noyau pentaist-6.12'],
  ['ok', 'Montage de /home/portfolio'],
  ['ok', 'Démarrage de nginx.service'],
  ['warn', 'cafe.service : niveau de caféine bas'],
  ['ok', 'Chargement de 7 mini-jeux'],
  ['ok', 'Connexion établie. Bienvenue.'],
];

export const initBoot = (reducedMotion) => {
  const boot = document.querySelector('[data-boot]');
  if (!boot) return;
  let seen = false;
  try {
    seen = sessionStorage.getItem('booted') === '1';
    sessionStorage.setItem('booted', '1');
  } catch {}
  if (seen || reducedMotion) {
    boot.classList.add('is-skipped');
    return;
  }

  const log = boot.querySelector('[data-boot-log]');
  let i = 0;
  let timer;
  const finish = () => {
    clearTimeout(timer);
    boot.classList.add('is-done');
    boot.addEventListener('transitionend', () => boot.classList.add('is-skipped'), { once: true });
    document.dispatchEvent(new CustomEvent('booted'));
  };
  const line = () => {
    if (i >= LINES.length) {
      timer = setTimeout(finish, 180);
      return;
    }
    const [kind, text] = LINES[i++];
    const tag = document.createElement('span');
    tag.className = kind;
    tag.textContent = kind === 'ok' ? '[  OK  ] ' : '[ WARN ] ';
    log.append(tag, `${text}\n`);
    timer = setTimeout(line, 90 + Math.random() * 70);
  };
  line();
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((type) => addEventListener(type, finish, { once: true, passive: true }));
};
