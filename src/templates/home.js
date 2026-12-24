import { html } from '../lib/html.js';
import { games } from '../games.js';
import { cartridges } from './games.js';

const BAR = 24;

const sectionHead = (num, id, title, aside = '') => html`
  <header class="sec-head">
    <span class="sec-num">${num}</span>
    <h2 id="${id}" data-scramble>${title}</h2>
    <span class="sec-rule" aria-hidden="true"></span>
    ${aside ? html`<p class="sec-aside">${aside}</p>` : ''}
  </header>`;

const letters = (word) => [...word].map((ch) => html`<span class="l" aria-hidden="true">${ch}</span>`);

const hero = ({ profile }) => html`
  <section class="hero" aria-labelledby="hero-title">
    <canvas class="hero-field" data-ascii aria-hidden="true"></canvas>
    <div class="hero-grid">
      <div class="hero-meta hero-meta-left">
        <p>// ${profile.role.toLowerCase()}</p>
        <p>infra · réseau · cyber</p>
        <p>${profile.location || 'Internet'}</p>
      </div>
      <div class="hero-meta hero-meta-right">
        ${profile.available ? html`<p><span class="pulse" aria-hidden="true"></span> dispo pour des missions</p>` : ''}
        <p>uptime : 10+ ans</p>
      </div>

      <h1 class="hero-name" id="hero-title" data-letters>
        <span class="visually-hidden">${profile.name}, ${profile.role}</span>
        ${letters(profile.name.toUpperCase())}
      </h1>

      <figure class="hero-avatar" data-tilt data-glitch data-cursor="hello">
        <picture>
          <source srcset="/assets/img/avatar-480.webp" type="image/webp">
          <img src="/assets/img/avatar-480.jpg" width="480" height="480" alt="Avatar de ${profile.name}" fetchpriority="high">
        </picture>
        <span class="glitch-slice" aria-hidden="true"></span>
        <span class="glitch-slice" aria-hidden="true"></span>
        <figcaption>ERR_SLEEP_NOT_FOUND</figcaption>
      </figure>

      <div class="hero-bottom">
        <p class="hero-tagline">${profile.tagline}</p>
        <div class="hero-cta">
          <a class="btn-raw" href="#projets" data-magnetic data-cursor="go">Voir les projets <span aria-hidden="true">→</span></a>
          <a class="btn-raw btn-raw-ghost" href="/jeux/" data-magnetic data-cursor="play">Jouer <span aria-hidden="true">▶</span></a>
        </div>
      </div>
      <a class="scroll-hint" href="#a-propos" aria-label="Défiler vers la suite"><span>scroll</span><i aria-hidden="true"></i></a>
    </div>
  </section>`;

const marquee = ({ skills }, reverse = false) => {
  const items = skills.flatMap((g) => g.items.map((i) => i.name));
  const row = (hidden) => html`<ul class="marquee-row"${hidden ? html` aria-hidden="true"` : ''}>${items.map((n) => html`<li>${n}</li>`)}</ul>`;
  return html`<div class="marquee${reverse ? ' is-reverse' : ''}" data-marquee aria-label="Technologies"><div class="marquee-track">${row(false)}${row(true)}</div></div>`;
};

const words = (text) => text.split(/\s+/).map((w) => html`<span class="w">${w} </span>`);

const about = (data) => html`
  <section class="section about" id="a-propos" aria-labelledby="about-title">
    ${sectionHead('01', 'about-title', 'À propos', 'whoami')}
    <p class="statement" data-words>${words(data.profile.about[0] ?? data.profile.tagline)}</p>
    <div class="about-grid">
      <div class="about-text">
        ${data.profile.about.slice(1).map((p) => html`<p>${p}</p>`)}
        <p class="about-hint">Essaie le terminal → tape <kbd>help</kbd>.</p>
      </div>
      <div class="term" data-terminal data-site="${JSON.stringify(terminalData(data))}">
        <div class="term-bar"><span></span><span></span><span></span><p>guest@pentaist: ~</p></div>
        <div class="term-body" data-term-output aria-live="polite">
          <p>Bienvenue sur pentaist.fr. Tape <b>help</b> pour la liste des commandes.</p>
        </div>
        <form class="term-input" data-term-form>
          <label for="term-cmd"><span class="t-user">guest@pentaist</span>:<span class="t-path">~</span>$</label>
          <input id="term-cmd" name="cmd" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="80" aria-label="Commande du terminal">
        </form>
      </div>
    </div>
  </section>`;

const bar = (level) => {
  const filled = Math.round((level / 100) * BAR);
  const cells = (cls, n) => (n ? html`<i class="${cls}">${'|'.repeat(n)}</i>` : '');
  return html`<span class="bar" aria-hidden="true">[${cells('bar-on', filled)}${cells('bar-off', BAR - filled)}]</span>`;
};

const heat = (level) => (level >= 85 ? 'hot' : level >= 70 ? 'warm' : 'mild');

const stack = ({ skills }) => {
  const rows = skills.flatMap((g, gi) => g.items.map((item) => ({ ...item, category: g.category, gi })));
  const avg = (items) => Math.round(items.reduce((n, i) => n + i.level, 0) / items.length);
  return html`
  <section class="section stack" id="stack" aria-labelledby="stack-title">
    ${sectionHead('02', 'stack-title', 'Stack', 'htop --sort=niveau')}
    <div class="htop" data-htop>
      <div class="htop-meters">
        ${skills.map(
          (g) => html`<p class="meter"><span class="meter-name">${g.category}</span>${bar(avg(g.items))}<span class="meter-val">${avg(g.items)}%</span></p>`,
        )}
        <p class="htop-summary">Tâches : <b>${rows.length}</b> au total, <b>${rows.filter((r) => r.level >= 70).length}</b> en exécution · Charge : 0.42 0.38 0.30 · Uptime : 10+ ans</p>
      </div>
      <div class="htop-filters" role="group" aria-label="Filtrer par catégorie" data-htop-filters>
        <button type="button" aria-pressed="true" data-cat="all"><kbd>F1</kbd>Tout</button>
        ${skills.map((g, gi) => html`<button type="button" aria-pressed="false" data-cat="${gi}"><kbd>F${gi + 2}</kbd>${g.category}</button>`)}
      </div>
      <div class="htop-scroll">
        <table class="htop-table">
          <thead><tr><th scope="col">PID</th><th scope="col">Catégorie</th><th scope="col">Niveau</th><th scope="col">%</th><th scope="col">Commande</th></tr></thead>
          <tbody>
            ${[...rows]
              .sort((a, b) => b.level - a.level)
              .map(
                (r, i) => html`<tr data-cat="${r.gi}" class="is-${heat(r.level)}">
                <td>${1000 + i * 37}</td><td>${r.category}</td><td>${bar(r.level)}</td><td>${r.level}</td><td>${r.name}</td></tr>`,
              )}
          </tbody>
        </table>
      </div>
    </div>
  </section>`;
};

const projectCard = (p, i) => html`
  <article class="proj" data-status="${p.status}" data-cursor="${p.url || p.repo ? 'open' : ''}">
    <div class="proj-top">
      <span class="proj-num">P/${String(i + 1).padStart(2, '0')}</span>
      <span class="proj-status is-${p.status}">${p.status === 'active' ? '● actif' : '○ inactif'}</span>
      ${p.year ? html`<span class="proj-year">${p.year}</span>` : ''}
    </div>
    <h3 class="proj-title">${p.title}</h3>
    <p class="proj-desc">${p.description}</p>
    ${p.tags.length ? html`<ul class="proj-tags">${p.tags.map((t) => html`<li>#${t.toLowerCase().replace(/\s+/g, '-')}</li>`)}</ul>` : ''}
    <div class="proj-links">
      ${p.url ? html`<a href="${p.url}" target="_blank" rel="noopener">Visiter ↗</a>` : ''}
      ${p.repo ? html`<a href="${p.repo}" target="_blank" rel="noopener">Code source ↗</a>` : ''}
    </div>
  </article>`;

const projects = ({ projects: list, profile }) => {
  const sorted = [...list].sort((a, b) => b.featured - a.featured || (a.status === b.status ? 0 : a.status === 'active' ? -1 : 1));
  const github = profile.socials.find((s) => /github/i.test(s.label));
  return html`
  <section class="section projects" id="projets" aria-labelledby="projects-title" data-hscroll>
    <div class="projects-sticky">
      ${sectionHead('03', 'projects-title', 'Projets', `ls ~/projets | wc -l → ${list.length}`)}
      <div class="flags" role="group" aria-label="Filtrer les projets" data-filters>
        <button type="button" aria-pressed="true" data-filter="all">--all</button>
        <button type="button" aria-pressed="false" data-filter="active">--active</button>
        <button type="button" aria-pressed="false" data-filter="inactive">--inactive</button>
      </div>
      <div class="projects-viewport">
        <div class="projects-track" data-track>
          ${sorted.map(projectCard)}
          ${github ? html`<a class="proj proj-more" href="${github.url}" target="_blank" rel="noopener" data-cursor="github"><span>Plus sur GitHub</span><span class="proj-more-arrow" aria-hidden="true">↗</span></a>` : ''}
        </div>
      </div>
      <p class="projects-empty" data-empty hidden>Aucun projet ne correspond à ce filtre.</p>
    </div>
  </section>`;
};

const gamesSection = () => html`
  <section class="section games" id="jeux" aria-labelledby="games-title">
    ${sectionHead('04', 'games-title', 'Mini-jeux', `${games.length} univers · s'ouvrent dans un nouvel onglet`)}
    ${cartridges(games)}
  </section>`;

const contact = ({ profile }) => {
  const discord = profile.socials.find((s) => /discord/i.test(s.label));
  const others = profile.socials.filter((s) => s !== discord);
  return html`
  <section class="section contact" id="contact" aria-labelledby="contact-title">
    ${sectionHead('05', 'contact-title', 'Contact', 'ping pentaist.fr')}
    <p class="contact-lead">Une infra à monter, un service à sécuriser, ou juste envie de parler de libre ? Passe sur mon serveur Discord.</p>
    ${discord ? html`<a class="contact-big" href="${discord.url}" target="_blank" rel="noopener" data-magnetic data-cursor="join"><span class="contact-big-text" data-text="DISCORD">DISCORD</span><span class="contact-big-arrow" aria-hidden="true">↗</span></a>` : ''}
    <ul class="contact-links">
      ${profile.email ? html`<li><a href="mailto:${profile.email}">${profile.email} ↗</a></li>` : ''}
      ${others.map((s) => html`<li><a href="${s.url}" target="_blank" rel="me noopener">${s.label} ↗</a></li>`)}
    </ul>
  </section>`;
};

export const home = (data) =>
  html`${hero(data)}${marquee(data)}${about(data)}${stack(data)}${marquee(data, true)}${projects(data)}${gamesSection()}${contact(data)}`;

export const terminalData = ({ profile, skills, projects: list }) => ({
  name: profile.name,
  role: profile.role,
  tagline: profile.tagline,
  about: profile.about,
  location: profile.location,
  socials: profile.socials,
  skills: skills.map((g) => ({ category: g.category, items: g.items.map((i) => `${i.name} (${i.level}%)`) })),
  projects: list.map((p) => ({ title: p.title, status: p.status, url: p.url || p.repo })),
  games: games.map((g) => ({ slug: g.slug, name: g.name })),
});
