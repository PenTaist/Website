import { html } from '../lib/html.js';
import { games } from '../games.js';

export const cartridges = (list) => html`
  <ul class="carts">
    ${list.map(
      (g, i) => html`
      <li>
        <a class="cart" data-slug="${g.slug}" href="/jeux/${g.slug}/" target="_blank" rel="noopener" data-tilt data-cursor="play">
          <span class="cart-art" aria-hidden="true"></span>
          <span class="cart-label">
            <span class="cart-num">${String(i + 1).padStart(2, '0')}</span>
            <span class="cart-universe">${g.universe}</span>
          </span>
          <span class="cart-name">${g.name}</span>
          <span class="cart-genre">${g.genre}</span>
          <span class="cart-summary">${g.summary}</span>
          <span class="cart-foot">
            <span class="cart-best" data-best-for="${g.slug}">record : —</span>
            <span class="cart-play">Jouer ↗<span class="visually-hidden"> (nouvel onglet)</span></span>
          </span>
        </a>
      </li>`,
    )}
  </ul>`;

export const gamesHub = () => html`
  <section class="section page-top games-hub">
    <nav class="breadcrumb" aria-label="Fil d'Ariane"><ol><li><a href="/">~</a></li><li aria-current="page">jeux</li></ol></nav>
    <h1 class="page-title" data-scramble>Mini-jeux</h1>
    <p class="page-lead">${games.length} jeux faits main, chacun avec son univers, sa musique et ses sprites. Clavier, souris ou doigt : ils marchent partout et s'ouvrent dans un nouvel onglet. Tes records restent sur ton appareil.</p>
    ${cartridges(games)}
  </section>`;

export const notFound = () => html`
  <section class="section page-top not-found">
    <p class="nf-code" data-text="404" aria-hidden="true">404</p>
    <h1 class="page-title">ERROR : page introuvable</h1>
    <p class="page-lead">Le serveur a cherché partout, même dans <code>/dev/null</code>. Rien.</p>
    <pre class="nf-log" aria-hidden="true">$ curl -I ${'{'}cette-page${'}'}
HTTP/2 404
x-reason: s'est perdue dans le cache</pre>
    <p class="hero-cta">
      <a class="btn-raw" href="/" data-magnetic>← Retour à l'accueil</a>
      <a class="btn-raw btn-raw-ghost" href="/jeux/" data-magnetic>Jouer quand même ▶</a>
    </p>
  </section>`;
