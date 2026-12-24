import { html } from '../lib/html.js';
import { games } from '../games.js';
import { head } from './head.js';
import { icon } from './icons.js';

const SCENE_ITEMS = 12;
const PAD_NAMES = { left: 'Gauche', right: 'Droite', up: 'Haut', down: 'Bas', action: 'Action', hold: 'Réserve' };

export const gameStyles = (game) => ['/assets/games/engine/shell.css', `/assets/games/${game.slug}/style.css`];

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

const intro = (skin) => html`
  <div class="g-intro" data-intro aria-hidden="true">
    <div class="g-intro-scene">${range(6).map((i) => html`<span class="g-intro-i g-intro-${i}"></span>`)}</div>
    <div class="g-intro-text">${skin.intro.map((line) => html`<p class="g-intro-line">${line}</p>`)}</div>
    <p class="g-intro-skip">Appuie sur une touche pour entrer</p>
  </div>`;

const padButton = ({ action, label, area, name }) =>
  html`<button type="button" class="g-pad-btn g-pad-${area ?? action}" data-action="${action}"${/\p{L}/u.test(label) ? '' : html` aria-label="${name ?? PAD_NAMES[action]}"`}>${label}</button>`;

const overlay = (game) => html`
  <div class="g-overlay" data-overlay>
    <p class="g-overlay-kicker">${game.universe}</p>
    <p class="g-overlay-title" data-overlay-title>${game.name}</p>
    <p data-overlay-text>${game.summary}</p>
    <button class="g-start" type="button" data-start>${game.skin.start ?? 'Jouer'}</button>
    <p class="g-help"><span class="g-help-desktop">${game.controls.desktop}</span><span class="g-help-mobile">${game.controls.mobile}</span></p>
  </div>`;

export const gameDocument = (ctx, page, game) => {
  const { skin } = game;
  return `<!DOCTYPE html>${html`
<html lang="fr">
<head>
  ${head(ctx, page)}
  ${gameStyles(game).map((href) => html`<link rel="stylesheet" href="${ctx.asset(href)}">`)}
  <script type="module" src="${ctx.asset(`/assets/games/${game.slug}/game.js`)}"></script>
</head>
<body class="g-body g-${game.slug}">
  ${intro(skin)}
  <div class="g-scene" aria-hidden="true">${range(SCENE_ITEMS).map((i) => html`<span class="g-scene-i g-scene-${i}"></span>`)}</div>

  <div class="g-app" data-game="${game.slug}" data-label-pause="${skin.labels.pause}" data-label-resume="${skin.labels.resume}" data-label-retry="${skin.labels.retry}">
    <header class="g-bar">
      <a class="g-back" href="/jeux/" aria-label="${skin.back}"><span class="g-back-arrow" aria-hidden="true">←</span> <span class="g-back-text">${skin.back}</span></a>
      <h1 class="g-title" data-label="${game.name}">${game.name}</h1>
      <p class="g-hud">
        <span class="g-hud-item g-hud-score"><span class="g-hud-label">${skin.score}</span><b data-score>0</b></span>
        <span class="g-hud-item g-hud-best"><span class="g-hud-label">${skin.best}</span><b data-best>0</b></span>
      </p>
      <div class="g-actions">
        <button class="g-btn" type="button" data-mute aria-pressed="false" aria-label="Couper le son">${icon('volume', null, 'icon-on')}${icon('volumeOff', null, 'icon-off')}</button>
        ${game.canvas ? html`<button class="g-btn" type="button" data-pause aria-label="Pause">${icon('pause')}</button>` : ''}
        <button class="g-btn" type="button" data-restart aria-label="Recommencer">${icon('restart')}</button>
        <button class="g-btn" type="button" data-fullscreen aria-label="Plein écran">${icon('fullscreen')}</button>
      </div>
    </header>

    <main class="g-main">
      <div class="g-frame" data-label="${game.name}">
        <span class="g-frame-i g-frame-1" aria-hidden="true"></span>
        <span class="g-frame-i g-frame-2" aria-hidden="true"></span>
        <span class="g-frame-i g-frame-3" aria-hidden="true"></span>
        <span class="g-frame-i g-frame-4" aria-hidden="true"></span>
        <div class="g-stage" data-stage>${game.canvas ? overlay(game) : ''}</div>
      </div>
      <div class="g-pad" data-pad${game.canvas ? html` data-layout="${game.pad?.layout ?? 'none'}"` : ''}>${(game.pad?.buttons ?? []).map(padButton)}</div>
    </main>
  </div>

  <aside class="g-about" aria-labelledby="g-about-title">
    <header class="g-about-head">
      <p class="g-about-kicker">${game.universe}</p>
      <h2 id="g-about-title">${skin.about}</h2>
    </header>
    <section class="g-about-block">
      <h3>${game.name}</h3>
      <p>${game.description}</p>
    </section>
    <section class="g-about-block">
      <h3>Commandes</h3>
      <dl>
        <dt>Clavier / souris</dt><dd>${game.controls.desktop}</dd>
        <dt>Tactile</dt><dd>${game.controls.mobile}</dd>
      </dl>
    </section>
    <nav class="g-about-block" aria-label="${skin.others}">
      <h3>${skin.others}</h3>
      <ul class="g-others">
        ${games.filter((g) => g.slug !== game.slug).map((g) => html`<li><a href="/jeux/${g.slug}/">${g.name}</a></li>`)}
        <li><a href="/">← Retour au portfolio</a></li>
      </ul>
    </nav>
  </aside>
  <noscript><p class="g-about">Ce jeu a besoin de JavaScript pour fonctionner.</p></noscript>
</body>
</html>`}`;
};
