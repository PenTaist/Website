import './skin.js';
import { createShell, audio } from '../engine/engine.js';
import { rand } from '../engine/fx.js';
import { createEconomy, fmt, GOLD_MULT, GOLD_TIME } from './economy.js';
import { createUi } from './ui.js';
import { createScene, CUP_HIT } from './scene.js';
import { cafeSong } from './music.js';
import { sfx } from './sfx.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const shell = createShell('cafe-clicker');
const eco = createEconomy();

const ui = createUi(shell.stage, eco, {
  onBuy(index, qty) {
    if (!eco.buy(index, qty)) return sfx.denied();
    sfx.buy();
    afterPurchase();
  },
  onUpgrade(id) {
    if (!eco.buyUpgrade(id)) return sfx.denied();
    sfx.buy();
    afterPurchase();
  },
});
const scene = createScene(ui.canvas, { calm });

const timers = { ui: 0, achievements: 0, save: 0, idle: 0, gold: rand(30, 60) };
let last = performance.now();
let lastRefresh = 0;
let musicOn = false;

const checkAchievements = () => {
  const fresh = eco.unlockAchievements();
  if (!fresh.length) return;
  fresh.forEach((a) => ui.toast('Succès débloqué', a.name));
  sfx.achievement();
  scene.celebrate();
  ui.refresh(true);
};

function afterPurchase() {
  checkAchievements();
  ui.refresh(true);
  eco.save();
}

const serve = () => {
  const value = eco.click();
  scene.serve(`+${fmt(value, 1)}`);
  sfx.serve();
  const now = performance.now();
  if (now - lastRefresh > 80) {
    lastRefresh = now;
    ui.refresh();
  }
};

const catchGold = () => {
  eco.catchGolden();
  scene.catchGold();
  sfx.gold();
  scene.note(`Grain d’or ! ×${GOLD_MULT} pendant ${GOLD_TIME} s`, '#ffd24a');
  ui.toast('Grain d’or', `Production et clics ×${GOLD_MULT} pendant ${GOLD_TIME} s.`, 'gold');
  checkAchievements();
};

const startMusic = () => {
  if (musicOn) return;
  musicOn = true;
  audio.playMusic(cafeSong);
  audio.resumeMusic();
};

ui.canvas.addEventListener('pointerdown', (event) => {
  startMusic();
  const { x, y } = scene.toCanvas(event.clientX, event.clientY);
  if (scene.goldHit(x, y)) return catchGold();
  if (x >= CUP_HIT.x1 && x <= CUP_HIT.x2 && y >= CUP_HIT.y1 && y <= CUP_HIT.y2) serve();
});
ui.canvas.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' && event.code !== 'Enter') return;
  event.preventDefault();
  startMusic();
  serve();
});
addEventListener('keydown', startMusic, { once: true });

shell.restartBtn.addEventListener('click', () =>
  ui.confirmReset(() => {
    eco.reset();
    shell.resetScore();
    ui.refresh(true);
    ui.toast('Nouveau départ', 'Le café rouvre ses portes.');
  }),
);

const offline = eco.load();
if (offline !== null) {
  shell.setScore(Math.floor(eco.state.total));
  if (offline > 60000) {
    const { gained, seconds } = eco.catchUp(offline);
    eco.state.offline = gained;
    if (gained > 0) ui.toast('Bon retour !', `En ${Math.round(seconds / 60)} min d’absence, ton café a produit ${fmt(gained)} cafés.`);
  }
}
eco.unlockAchievements();
ui.refresh(true);

const save = () => eco.save();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    save();
    audio.pauseMusic();
  } else if (musicOn) audio.resumeMusic();
});
addEventListener('pagehide', save);

const loop = (now) => {
  const raw = (now - last) / 1000;
  last = now;
  const dt = Math.max(0, Math.min(raw, 0.1));
  if (raw > 1.5) eco.catchUp((raw - dt) * 1000);
  eco.tick(dt);
  scene.view = { counts: eco.state.counts, bonus: eco.state.bonus, cps: eco.cps };
  scene.update(dt);
  scene.draw();

  timers.ui += dt;
  timers.achievements += dt;
  timers.save += dt;
  timers.idle += dt;
  if (!scene.gold) timers.gold -= dt;
  if (timers.ui > 0.25) {
    timers.ui = 0;
    shell.setScore(Math.floor(eco.state.total));
    ui.refresh();
  }
  if (timers.achievements > 1) {
    timers.achievements = 0;
    checkAchievements();
  }
  if (timers.save > 10) {
    timers.save = 0;
    save();
  }
  if (timers.idle > 1.6 && eco.cps > 0) {
    timers.idle = 0;
    scene.note(`+${fmt(eco.cps * 1.6, 1)}`, '#d9c3a0');
  }
  if (timers.gold <= 0 && !scene.gold) {
    timers.gold = rand(70, 130);
    scene.spawnGold();
    sfx.goldAppears();
  }
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);

