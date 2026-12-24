import { createShell, audio, KEYMAP } from '../engine/engine.js';
import { onSwipe } from '../engine/input.js';
import { store } from '../engine/storage.js';
import { createParticles, createFloaters, clamp, lerp, ease, rand } from '../engine/fx.js';
import { createBoard, SLIDE } from './board.js';
import { metalFor, tierOf } from './metals.js';
import { createFire } from './fire.js';
import { buildScene, ingot, HAMMER, W, H, CELL, STEP, BX, BY } from './sprites.js';
import { sfx } from './sfx.js';
import { forgeSong } from './music.js';

const SAVE_KEY = 'game:fusion:save';
const WIN_VALUE = 2048;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FONT = 'ui-monospace, "Cascadia Code", Menlo, Consolas, monospace';
const SERIF = '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';

const ui = createShell('fusion');
const dpr = Math.min(devicePixelRatio || 1, 2);
const canvas = document.createElement('canvas');
canvas.className = 'g-canvas';
canvas.width = W * dpr;
canvas.height = H * dpr;
canvas.setAttribute('role', 'img');
canvas.setAttribute('aria-label', 'Plateau de la forge : grille de lingots 4 par 4');
const ctx = canvas.getContext('2d');
ctx.scale(dpr, dpr);
ui.stage.style.setProperty('--ratio', `${W} / ${H}`);
ui.stage.style.setProperty('--ratio-n', String(W / H));
ui.stage.prepend(canvas);

const scene = buildScene(dpr);
const board = createBoard();
const fire = createFire();
const sparks = createParticles(400);
const floaters = createFloaters();
const hammers = [];

const undoButton = document.createElement('button');
undoButton.type = 'button';
undoButton.className = 'fu-undo';
const panel = document.createElement('div');
panel.className = 'fu-panel';
panel.hidden = true;
panel.setAttribute('role', 'dialog');
panel.setAttribute('aria-live', 'polite');
ui.stage.append(undoButton, panel);

let mode = 'play';
let keepGoing = false;
let charges = 1;
let moves = 0;
let undoSnapshot = null;
let queued = null;
let intensity = 0.3;
let bestTier = 0;
let clock = 0;
let shakeTime = 0;
let overTimer = 0;
let musicOn = false;

const centre = (x, y) => [BX + x * STEP + CELL / 2, BY + y * STEP + CELL / 2];

const save = () => {
  if (mode === 'over') return store.set(SAVE_KEY, null);
  store.set(SAVE_KEY, { cells: board.snapshot(), score: ui.score, charges, moves, keepGoing });
};

const syncUndo = () => {
  undoButton.textContent = `↶ Annuler (${charges})`;
  undoButton.disabled = !undoSnapshot || charges < 1;
};

const closePanel = () => {
  panel.hidden = true;
  panel.replaceChildren();
  ui.stage.focus({ preventScroll: true });
};

const openPanel = (title, text, buttons) => {
  const heading = document.createElement('h2');
  heading.textContent = title;
  const paragraph = document.createElement('p');
  paragraph.textContent = text;
  const row = document.createElement('div');
  row.className = 'fu-actions';
  buttons.forEach(([label, action, secondary]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.className = secondary ? 'fu-btn is-secondary' : 'fu-btn';
    button.addEventListener('click', () => {
      closePanel();
      action();
    });
    row.append(button);
  });
  panel.replaceChildren(heading, paragraph, row);
  panel.hidden = false;
  row.firstElementChild.focus({ preventScroll: true });
};

const refreshBest = () => {
  bestTier = tierOf(board.maxValue);
};

const newGame = () => {
  closePanel();
  board.reset();
  ui.resetScore();
  mode = 'play';
  keepGoing = false;
  charges = 1;
  moves = 0;
  undoSnapshot = null;
  queued = null;
  overTimer = 0;
  refreshBest();
  syncUndo();
  save();
};

const restore = () => {
  const data = store.get(SAVE_KEY);
  if (!data?.cells?.length) return false;
  board.load(data.cells);
  ui.setScore(data.score ?? 0);
  charges = clamp(data.charges ?? 1, 0, 3);
  moves = data.moves ?? 0;
  keepGoing = Boolean(data.keepGoing);
  refreshBest();
  return true;
};

const startMusic = () => {
  if (musicOn) return;
  musicOn = true;
  audio.playMusic(forgeSong);
  audio.resumeMusic();
};

const confirmRestart = () => {
  if (!panel.hidden) return;
  if (mode !== 'play' || moves < 3) return newGame();
  mode = 'panel';
  openPanel('Abandonner cette partie ?', 'La forge sera vidée et une nouvelle partie commencera.', [
    ['Oui, recommencer', newGame],
    ['Non, continuer', () => (mode = 'play'), true],
  ]);
};

const showOver = () => {
  mode = 'over';
  save();
  sfx.over();
  const record = ui.score > 0 && ui.score >= ui.best ? ' Nouveau record !' : '';
  const buttons = [['Nouvelle partie', newGame]];
  if (undoSnapshot && charges > 0) buttons.unshift(['Annuler le dernier coup', undo]);
  openPanel('La forge est pleine', `Plus aucun coup possible. Score : ${ui.score.toLocaleString('fr-FR')}.${record}`, buttons);
};

const showWin = () => {
  mode = 'win';
  sfx.win();
  sparks.emit({ x: W / 2, y: 330, count: 90, speed: [80, 300], life: [0.6, 1.4], size: [2, 5], color: ['#ff6f8e', '#ffd98a', '#fff3b8'], gravity: 260 });
  openPanel('Le cœur d’étoile est forgé !', 'Tu as atteint 2048. Continue pour viser plus haut, ou lance une nouvelle partie.', [
    ['Continuer', () => (mode = 'play')],
    ['Nouvelle partie', newGame, true],
  ]);
};

function undo() {
  if (!undoSnapshot || charges < 1 || mode === 'panel') return;
  closePanel();
  board.load(undoSnapshot.cells);
  ui.setScore(undoSnapshot.score);
  charges -= 1;
  moves = Math.max(0, moves - 1);
  undoSnapshot = null;
  mode = 'play';
  queued = null;
  sfx.undo();
  syncUndo();
  save();
}

const onMerge = (tile) => {
  const metal = metalFor(tile.value);
  const [x, y] = centre(tile.c, tile.r);
  sfx.merge(metal.tier);
  hammers.push({ x, y, t: 0 });
  sparks.emit({
    x,
    y,
    count: 8 + metal.tier * 3,
    speed: [60, 120 + metal.tier * 18],
    life: [0.35, 0.8],
    size: [2, 4],
    color: [metal.pal.h, metal.pal.l, '#ffb347', '#fff3b8'],
    gravity: 380,
    drag: 0.5,
  });
  floaters.add(`+${tile.value}`, x, y - 34, { color: metal.pal.h, size: 18, font: FONT, life: 0.8, rise: 50 });
  if (!calm && metal.tier >= 3) shakeTime = 0.12 + metal.tier * 0.01;
  if (metal.tier > bestTier && metal.tier >= 7) {
    sfx.anvil();
    if (charges < 3) {
      charges += 1;
      syncUndo();
      floaters.add('Annulation gagnée', W / 2, 140, { color: '#ffd98a', size: 15, font: SERIF, life: 1.6, rise: 20 });
    }
  }
  bestTier = Math.max(bestTier, metal.tier);
  if (tile.value >= WIN_VALUE && !keepGoing && mode === 'play') {
    keepGoing = true;
    showWin();
  }
};

const act = (direction) => {
  if (mode !== 'play') return;
  if (board.busy) {
    queued = direction;
    return;
  }
  startMusic();
  const before = { cells: board.snapshot(), score: ui.score };
  const { moved, gained } = board.move(direction);
  if (!moved) return sfx.blocked();
  undoSnapshot = before;
  moves += 1;
  ui.addScore(gained);
  sfx.slide();
  setTimeout(sfx.spawn, SLIDE * 1000);
  syncUndo();
  save();
  if (!board.canMove()) overTimer = 0.5;
};

addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.('button')) return;
  if (event.code === 'KeyU' && mode !== 'panel') return undo();
  const direction = KEYMAP[event.code];
  if (!['left', 'right', 'up', 'down'].includes(direction)) return;
  event.preventDefault();
  act(direction);
});
onSwipe(canvas, act, 22);
addEventListener('pointerdown', startMusic, { once: true });
undoButton.addEventListener('click', undo);
ui.restartBtn.addEventListener('click', confirmRestart);
document.addEventListener('visibilitychange', () => (document.hidden ? audio.pauseMusic() : musicOn && audio.resumeMusic()));

const drawTile = (tile) => {
  if (tile.delay > 0) return;
  const metal = metalFor(tile.shown);
  const e = ease.outCubic(tile.t);
  const [x, y] = centre(lerp(tile.fc, tile.c, e), lerp(tile.fr, tile.r, e));
  const grow = tile.spawn > 0 ? ease.outBack(1 - tile.spawn) : 1;
  const hit = Math.sin((1 - tile.pop) * Math.PI) * (tile.pop > 0 ? 1 : 0);
  const sx = grow * (1 + 0.22 * hit);
  const sy = grow * (1 - 0.14 * hit + 0.1 * Math.sin((1 - tile.pop) * Math.PI * 2) * (tile.pop > 0 ? 1 : 0));
  const img = ingot(metal);

  ctx.save();
  ctx.translate(x, y + 2);
  ctx.scale(sx, sy);
  if (metal.glow) {
    const pulse = 0.28 + 0.1 * Math.sin(clock * 3 + tile.id);
    const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 62);
    halo.addColorStop(0, `${metal.color}${Math.round(pulse * 255).toString(16).padStart(2, '0')}`);
    halo.addColorStop(1, `${metal.color}00`);
    ctx.fillStyle = halo;
    ctx.fillRect(-64, -64, 128, 128);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  if (tile.pop > 0) {
    ctx.globalAlpha = tile.pop * 0.5;
    ctx.fillStyle = '#fff6dd';
    ctx.fillRect(-img.width / 2 + 4, -img.height / 2 + 4, img.width - 8, img.height - 8);
    ctx.globalAlpha = 1;
  }
  if (metal.tier >= 5) {
    const phase = (clock * 0.7 + tile.id * 0.37) % 1;
    if (phase < 0.35) {
      const a = Math.sin((phase / 0.35) * Math.PI);
      const gx = -28 + (phase / 0.35) * 56;
      ctx.fillStyle = `rgb(255 255 255 / ${a * 0.9})`;
      ctx.fillRect(gx - 1, -18, 2, 8);
      ctx.fillRect(gx - 4, -15, 8, 2);
    }
  }
  const text = String(tile.shown);
  const size = text.length > 4 ? 15 : text.length > 3 ? 19 : 23;
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = metal.dark ? 'rgb(255 255 255 / 0.6)' : 'rgb(18 6 2 / 0.85)';
  ctx.fillStyle = metal.dark ? '#2a150b' : '#fff7ea';
  ctx.strokeText(text, 0, 10);
  ctx.fillText(text, 0, 10);
  ctx.restore();
};

const drawHammers = () =>
  hammers.forEach((h) => {
    const p = clamp(h.t / 0.22, 0, 1);
    const angle = lerp(-1.25, 0.35, ease.outCubic(p));
    ctx.save();
    ctx.globalAlpha = h.t < 0.22 ? 1 : Math.max(0, 1 - (h.t - 0.22) / 0.15);
    ctx.translate(h.x + 24, h.y + 10);
    ctx.rotate(angle);
    ctx.drawImage(HAMMER, -HAMMER.width / 2 + 8, -HAMMER.height + 4);
    ctx.restore();
  });

const drawHud = () => {
  const metal = metalFor(board.maxValue);
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgb(255 220 180 / 0.55)';
  ctx.font = `700 11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('MEILLEUR LINGOT', 18, 44);
  ctx.fillStyle = metal.pal.h;
  ctx.font = `800 20px ${SERIF}`;
  ctx.fillText(metal.name.length > 9 ? metal.name.slice(0, 10) : metal.name, 18, 70);
  ctx.fillStyle = 'rgb(255 220 180 / 0.55)';
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText(String(metal.value), 18, 90);
  ctx.textAlign = 'right';
  ctx.font = `700 11px ${FONT}`;
  ctx.fillText('COUPS', W - 18, 44);
  ctx.fillStyle = '#ffd98a';
  ctx.font = `800 20px ${SERIF}`;
  ctx.fillText(String(moves), W - 18, 70);
  ctx.restore();
};

const drawGlow = () => {
  const flicker = calm ? 0 : Math.sin(clock * 11) * 0.02 + Math.sin(clock * 5.3) * 0.02;
  const strength = clamp(0.12 + intensity * 0.2 + flicker, 0, 0.5);
  const glow = ctx.createRadialGradient(240, 110, 20, 240, 110, 480);
  glow.addColorStop(0, `rgb(255 150 50 / ${strength})`);
  glow.addColorStop(0.5, `rgb(255 90 20 / ${strength * 0.35})`);
  glow.addColorStop(1, 'rgb(255 60 10 / 0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
};

const update = (dt) => {
  clock += dt;
  intensity += ((0.3 + Math.min(tierOf(board.maxValue), 12) * 0.075) - intensity) * Math.min(1, dt * 2);
  board.update(dt);
  board.drain().forEach(onMerge);
  fire.update(dt, intensity);
  sparks.update(dt);
  floaters.update(dt);
  hammers.forEach((h) => (h.t += dt));
  while (hammers.length && hammers[0].t > 0.4) hammers.shift();
  if (shakeTime > 0) shakeTime -= dt;
  if (queued && !board.busy && mode === 'play') {
    const direction = queued;
    queued = null;
    act(direction);
  }
  if (overTimer > 0 && !board.busy && mode === 'play' && (overTimer -= dt) <= 0) showOver();
};

const draw = () => {
  ctx.save();
  if (shakeTime > 0) ctx.translate(rand(-2.5, 2.5), rand(-2.5, 2.5));
  ctx.drawImage(scene.back, 0, 0, W, H);
  fire.draw(ctx, clock, intensity, calm);
  ctx.drawImage(scene.front, 0, 0, W, H);
  drawGlow();
  drawHud();
  const tiles = [...board.tiles].sort((a, b) => Number(b.dying) - Number(a.dying) || a.value - b.value);
  tiles.forEach(drawTile);
  drawHammers();
  fire.drawEmbers(ctx);
  sparks.draw(ctx);
  floaters.draw(ctx);
  ctx.drawImage(scene.vignette, 0, 0, W, H);
  ctx.restore();
};

let last = performance.now();
const loop = (now) => {
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
};

if (!restore()) newGame();
if (!board.canMove()) newGame();
syncUndo();
requestAnimationFrame(loop);
