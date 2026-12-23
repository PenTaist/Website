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

export const initTerminal = () => {
  const term = document.querySelector('[data-terminal]');
  const source = document.getElementById('site-data');
  if (!term || !source) return;
  const data = JSON.parse(source.textContent);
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
