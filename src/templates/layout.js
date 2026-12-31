import { html } from '../lib/html.js';
import { head } from './head.js';
import { icon } from './icons.js';

export const siteStyles = ['/assets/css/tokens.css', '/assets/css/base.css', '/assets/css/layout.css', '/assets/css/home.css', '/assets/css/pages.css'];

const nav = [
  { href: '/#a-propos', label: 'À propos' },
  { href: '/#stack', label: 'Stack' },
  { href: '/#projets', label: 'Projets' },
  { href: '/jeux/', label: 'Jeux', section: 'jeux' },
  { href: '/#contact', label: 'Contact' },
];

const header = (ctx, section) => html`
  <header class="site-header" data-header>
    <a class="brand" href="/" aria-label="${ctx.data.profile.name}, accueil" data-cursor="home">
      <span class="brand-name" data-scramble-hover>${ctx.data.profile.name.toUpperCase()}</span><span class="brand-caret" aria-hidden="true">_</span>
    </a>
    <nav class="main-nav" id="main-nav" aria-label="Navigation principale" data-nav>
      <ol>
        ${nav.map(
          (item) => html`<li><a href="${item.href}"${item.section && item.section === section ? html` aria-current="page"` : ''}><span class="nav-label" data-scramble-hover>${item.label}</span></a></li>`,
        )}
      </ol>
    </nav>
    <div class="header-tools">
      <p class="clock" aria-label="Heure à Paris"><span data-clock>--:--:--</span> <span class="clock-zone">PAR</span></p>
      <button class="theme-switch" type="button" data-theme-toggle aria-label="Sombre/Clair : passer au thème clair">
        <span class="theme-dark">Sombre</span><span class="theme-sep">/</span><span class="theme-light">Clair</span>
      </button>
      <button class="nav-toggle" type="button" data-nav-toggle aria-controls="main-nav" aria-expanded="false" aria-label="Ouvrir le menu">
        <span>Menu</span>
      </button>
    </div>
  </header>`;

const footer = (ctx) => html`
  <footer class="site-footer">
    <pre class="footer-logout" aria-hidden="true"><span class="t-user">guest@pentaist</span>:<span class="t-path">~</span>$ exit
déconnexion
Connection to pentaist.fr closed.<span class="footer-caret">_</span></pre>
    <div class="footer-row">
      <p>© ${new Date().getFullYear()} ${ctx.data.profile.name}. Fait main, sans traceur ni cookie.</p>
      <p class="footer-uptime">session uptime <span data-uptime>00:00:00</span></p>
      <ul class="footer-links">
        ${ctx.data.profile.socials.map((s) => html`<li><a href="${s.url}" rel="me noopener" target="_blank">${s.label} ${icon('external')}</a></li>`)}
        <li><a href="#top" data-to-top>Haut de page</a></li>
      </ul>
    </div>
  </footer>`;

const fx = html`
  <div class="fx-grain" aria-hidden="true"></div>
  <div class="fx-progress" aria-hidden="true" data-progress></div>
  <div class="cursor" aria-hidden="true" data-cursor-el><span class="cursor-dot"></span><span class="cursor-ring"><span class="cursor-label" data-cursor-label></span></span></div>`;

export const layout = (ctx, page) => `<!DOCTYPE html>${html`
<html lang="fr" data-theme="dark">
<head>
  ${head(ctx, page)}
  <script src="${ctx.asset('/assets/js/theme-init.js')}"></script>
  <link rel="stylesheet" href="${ctx.asset('/assets/css/site.css')}">
  <script type="module" src="${ctx.asset('/assets/js/site.js')}"></script>
</head>
<body class="${page.bodyClass ?? ''}" id="top">
  <a class="skip-link" href="#contenu">Aller au contenu</a>
  ${page.boot ? html`<div class="boot" data-boot aria-hidden="true"><pre data-boot-log></pre></div>` : ''}
  ${fx}
  ${header(ctx, page.section)}
  <main id="contenu" tabindex="-1">${page.body}</main>
  ${footer(ctx)}
</body>
</html>`}`;
