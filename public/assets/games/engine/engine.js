import { audio } from './audio.js';
import { bestScore, saveBest } from './storage.js';
import { onKeys, onSwipe, KEYMAP } from './input.js';

const fmt = (n) => Math.floor(n).toLocaleString('fr-FR');

const initIntro = (slug) => {
  const intro = document.querySelector('[data-intro]');
  if (!intro) return;
  const key = `game:${slug}:intro`;
  const seen = sessionStorage.getItem(key);
  if (seen || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    intro.remove();
    return;
  }
  sessionStorage.setItem(key, '1');
  document.documentElement.classList.add('has-intro');
  let done = false;
  const finish = (e) => {
    if (done) return;
    done = true;
    if (e?.type === 'keydown') {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    intro.classList.add('is-done');
    document.documentElement.classList.remove('has-intro');
    setTimeout(() => intro.remove(), 900);
    removeEventListener('keydown', finish, true);
  };
  const duration = parseFloat(getComputedStyle(intro).getPropertyValue('--intro-duration')) || 2600;
  setTimeout(finish, duration);
  addEventListener('keydown', finish, true);
  intro.addEventListener('pointerdown', finish);
};

export const createShell = (slug) => {
  const root = document.querySelector(`[data-game="${slug}"]`);
  const $ = (sel) => root.querySelector(sel);
  initIntro(slug);
  const { labelPause = 'Pause', labelResume = 'Reprendre', labelRetry = 'Rejouer' } = root.dataset;
  const scoreEl = $('[data-score]');
  const bestEl = $('[data-best]');
  const overlay = $('[data-overlay]');
  const muteBtn = $('[data-mute]');
  const fullBtn = $('[data-fullscreen]');
  let score = 0;
  let best = bestScore(slug);
  bestEl.textContent = fmt(best);

  const syncMute = () => {
    muteBtn.setAttribute('aria-pressed', String(audio.muted));
    muteBtn.setAttribute('aria-label', audio.muted ? 'Activer le son' : 'Couper le son');
  };
  muteBtn.addEventListener('click', () => {
    audio.unlock();
    audio.toggle();
  });
  audio.onChange(syncMute);
  syncMute();

  addEventListener('keydown', (e) => e.code === 'KeyM' && !e.target.closest?.('input, textarea') && audio.toggle());
  ['pointerdown', 'keydown'].forEach((type) => addEventListener(type, () => audio.unlock(), { capture: true }));

  if (fullBtn) {
    if (!document.fullscreenEnabled) fullBtn.hidden = true;
    fullBtn.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.()));
  }

  const setScore = (value) => {
    score = value;
    scoreEl.textContent = fmt(score);
    if (score > best) {
      best = saveBest(slug, score);
      bestEl.textContent = fmt(best);
      root.classList.add('is-record');
    }
  };

  return {
    root,
    stage: $('[data-stage]'),
    pad: $('[data-pad]'),
    restartBtn: $('[data-restart]'),
    pauseBtn: $('[data-pause]'),
    startBtn: $('[data-start]'),
    get score() {
      return score;
    },
    get best() {
      return best;
    },
    setScore,
    addScore: (n) => setScore(score + n),
    resetScore() {
      root.classList.remove('is-record');
      setScore(0);
    },
    labels: { pause: labelPause, resume: labelResume, retry: labelRetry },
    showOverlay(title, text, button = 'Jouer') {
      if (!overlay) return;
      overlay.querySelector('[data-overlay-title]').textContent = title;
      overlay.querySelector('[data-overlay-text]').textContent = text;
      overlay.querySelector('[data-start]').textContent = button;
      overlay.hidden = false;
      overlay.querySelector('[data-start]').focus({ preventScroll: true });
    },
    hideOverlay() {
      if (overlay) overlay.hidden = true;
    },
  };
};

export const createGame = (game) => {
  const ui = createShell(game.slug);
  const canvas = document.createElement('canvas');
  canvas.className = 'g-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Zone de jeu ${game.name}`);
  ui.stage.prepend(canvas);
  ui.root.style.setProperty('--ratio', `${game.width} / ${game.height}`);
  ui.root.style.setProperty('--ratio-n', String(game.width / game.height));
  if (game.pixelated) canvas.classList.add('is-pixelated');
  const ctx = canvas.getContext('2d');

  const held = new Set();
  let state = 'ready';
  let last = performance.now();
  let shake = { amount: 0, time: 0 };
  let flash = { color: '#fff', time: 0, max: 1 };
  let elapsed = 0;

  const api = {
    ui,
    audio,
    ctx,
    canvas,
    width: game.width,
    height: game.height,
    held: (action) => held.has(action),
    get state() {
      return state;
    },
    get time() {
      return elapsed;
    },
    shake(amount = 4, time = 0.25) {
      shake = { amount: Math.max(amount, shake.amount), time: Math.max(time, shake.time) };
    },
    flash(color = '#fff', time = 0.15) {
      flash = { color, time, max: time };
    },
    start() {
      if (state === 'over' || state === 'ready') {
        ui.resetScore();
        game.reset(api);
      }
      state = 'running';
      ui.hideOverlay();
      if (ui.root.contains(document.activeElement)) document.activeElement.blur();
      audio.unlock();
      if (game.music) {
        audio.playMusic(typeof game.music === 'function' ? game.music(api) : game.music);
        audio.resumeMusic();
      }
      game.onStart?.(api);
    },
    pause() {
      if (state !== 'running') return;
      state = 'paused';
      held.clear();
      audio.pauseMusic();
      ui.showOverlay(ui.labels.pause, `Score : ${fmt(ui.score)}`, ui.labels.resume);
    },
    over(title = 'Partie terminée', text) {
      if (state === 'over') return;
      state = 'over';
      held.clear();
      audio.stopMusic();
      const record = ui.score > 0 && ui.score >= ui.best ? ' · Nouveau record !' : '';
      ui.showOverlay(title, text ?? `Score : ${fmt(ui.score)}${record}`, ui.labels.retry);
      game.onOver?.(api);
    },
    toCanvas(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return { x: ((clientX - rect.left) / rect.width) * game.width, y: ((clientY - rect.top) / rect.height) * game.height };
    },
  };

  const resize = () => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = game.width * ratio;
    canvas.height = game.height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.imageSmoothingEnabled = !game.pixelated;
  };

  const render = (dt) => {
    ctx.save();
    if (shake.time > 0) {
      shake.time -= dt;
      ctx.translate((Math.random() - 0.5) * shake.amount * 2, (Math.random() - 0.5) * shake.amount * 2);
      if (shake.time <= 0) shake.amount = 0;
    }
    game.draw(ctx, api, dt);
    ctx.restore();
    if (flash.time > 0) {
      flash.time -= dt;
      ctx.globalAlpha = Math.max(0, flash.time / flash.max) * 0.6;
      ctx.fillStyle = flash.color;
      ctx.fillRect(0, 0, game.width, game.height);
      ctx.globalAlpha = 1;
    }
  };

  const loop = (now) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (state === 'running') {
      elapsed += dt;
      game.update(dt, api);
    } else {
      game.idle?.(dt, api);
    }
    render(state === 'paused' ? 0 : dt);
    requestAnimationFrame(loop);
  };

  const press = (action) => {
    if (state !== 'running') {
      if (action === 'action' || action === 'tap') api.start();
      return;
    }
    held.add(action);
    game.onAction?.(action, api);
  };
  const release = (action) => {
    held.delete(action);
    game.onRelease?.(action, api);
  };

  onKeys(
    (action, e) => {
      if (e.repeat && !game.repeat) return;
      press(action);
    },
    (action) => release(action),
  );
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyP' && e.code !== 'Escape') return;
    if (state === 'running') api.pause();
    else if (state === 'paused') api.start();
  });

  ui.startBtn?.addEventListener('click', () => api.start());
  ui.restartBtn.addEventListener('click', () => {
    state = 'ready';
    api.start();
  });
  ui.pauseBtn?.addEventListener('click', () => (state === 'running' ? api.pause() : state === 'paused' && api.start()));

  canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'running') return;
    game.onPointer?.(api.toCanvas(e.clientX, e.clientY), 'down', api);
    if (game.tap) press('tap');
  });
  canvas.addEventListener('pointermove', (e) => state === 'running' && game.onPointer?.(api.toCanvas(e.clientX, e.clientY), 'move', api));
  canvas.addEventListener('pointerup', (e) => state === 'running' && game.onPointer?.(api.toCanvas(e.clientX, e.clientY), 'up', api));
  if (game.swipe) onSwipe(canvas, (dir) => state === 'running' && press(dir));

  (game.pad ?? []).forEach(({ action, label, area }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `g-pad-btn g-pad-${area ?? action}`;
    button.textContent = label;
    button.setAttribute('aria-label', action);
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      press(action);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => button.addEventListener(type, () => release(action)));
    ui.pad.append(button);
  });
  ui.pad.dataset.layout = game.padLayout ?? 'none';

  document.addEventListener('visibilitychange', () => document.hidden && api.pause());
  addEventListener('blur', () => held.clear());

  game.reset(api);
  resize();
  matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', resize, { once: true });
  requestAnimationFrame(loop);
  return api;
};

export { audio, KEYMAP };
