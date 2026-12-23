import { createGame, audio } from '../engine/engine.js';
import { W, H } from './config.js';
import { S, resetState } from './state.js';
import { songFor } from './music.js';
import { sfx } from './sfx.js';
import { createWorld } from './world.js';
import { createCrt } from './crt.js';
import { createShields } from './shields.js';
import { createTitle } from './title.js';
import { LAYOUTS } from './layouts.js';
import { spawnWave, updateEnemies, updateBoss, updateUfo } from './enemies.js';
import { updateBullets } from './combat.js';
import { updatePlayer, drawPlayer, drawPlayerShots } from './player.js';
import { updateBonuses, drawBonuses } from './bonus.js';
import { drawEnemies, drawBoss, drawUfo, drawEnemyShots } from './render.js';
import { drawHud, showBanner, updateBanner } from './hud.js';
import { particles, floaters, updateEffects, clearEffects, flash } from './effects.js';

const world = createWorld();
const crt = createCrt();
const shields = createShields();
const title = createTitle();
let dragging = false;

const announceWave = (wave) => {
  if (wave % 5 === 0) {
    showBanner('ALERTE', 'Vaisseau amiral en approche', '#ff4d6d', 2.8);
    return;
  }
  showBanner(`VAGUE ${wave}`, `Formation : ${LAYOUTS[(wave - 1) % LAYOUTS.length].name}`, '#ffd36b');
};

const nextWave = () => {
  const wave = S.wave + 1;
  spawnWave(wave);
  announceWave(wave);
  audio.playMusic(songFor(wave, wave % 5 === 0));
  if (wave % 5 === 0) {
    sfx.warn();
    flash('#ff4d6d', 0.3);
  }
};

const clearWave = () => {
  S.phase = 'clear';
  S.phaseTime = 0;
  S.eBullets = [];
  const bonus = S.wave * 100;
  S.api.ui.addScore(bonus);
  S.hull = Math.min(100, S.hull + 15);
  sfx.waveClear();
  showBanner(`VAGUE ${S.wave} TERMINÉE`, `Bonus +${bonus} · Station réparée`, '#7df9a0', 2.4);
};

const game = {
  slug: 'invasion',
  name: 'Invasion',
  width: W,
  height: H,
  pad: [
    { action: 'left', label: '◀' },
    { action: 'action', label: 'TIR' },
    { action: 'right', label: '▶' },
  ],
  padLayout: 'row',
  music: () => songFor(S.wave, Boolean(S.boss)),

  reset(api) {
    resetState(api, shields);
    shields.reset();
    clearEffects();
    spawnWave(1);
    announceWave(1);
  },

  update(dt, api) {
    S.time += dt;
    S.phaseTime += dt;
    S.warp += ((S.phase === 'play' ? 1 : 2.4) - S.warp) * Math.min(1, dt * 2);
    world.update(dt, S.warp);
    updatePlayer(dt, api);
    updateEnemies(dt);
    updateBoss(dt);
    updateUfo(dt);
    updateBullets(dt);
    updateBonuses(dt);
    updateEffects(dt);
    updateBanner(dt);
    if (S.phase === 'play' && !S.enemies.length && !S.boss) clearWave();
    else if (S.phase === 'clear' && S.phaseTime > 2.6) nextWave();
  },

  idle(dt, api) {
    if (api.state === 'paused') return;
    world.update(dt, api.state === 'ready' ? 2 : 1);
    if (api.state === 'ready') title.update(dt);
    else {
      updateEffects(dt);
      S.aberration = Math.max(0, S.aberration - dt * 9);
    }
  },

  draw(ctx, api) {
    if (api.state === 'ready') {
      world.draw(ctx, 100);
      title.draw(ctx);
      crt.overlay(ctx);
      return;
    }
    world.draw(ctx, S.hull);
    shields.draw(ctx);
    drawBonuses(ctx);
    drawUfo(ctx);
    drawEnemies(ctx);
    drawBoss(ctx);
    drawEnemyShots(ctx);
    drawPlayerShots(ctx);
    drawPlayer(ctx);
    particles.draw(ctx);
    floaters.draw(ctx);
    drawHud(ctx);
    crt.overlay(ctx);
    if (S.aberration > 0.1) crt.aberrate(ctx, api.canvas, S.aberration);
  },

  onPointer(pos, kind) {
    if (kind === 'down') dragging = true;
    if (kind === 'up') dragging = false;
    if (kind === 'move' && dragging) S.player.x = Math.max(24, Math.min(W - 24, pos.x));
  },

  onOver() {
    sfx.gameOver();
  },
};

createGame(game);
