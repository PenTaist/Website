const m1 = (() => {
document.fonts?.load('16px Audiowide');
return {};
})();

const m4 = (() => {
const safe = (fn, fallback) => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

const store = {
  get: (key, fallback = null) => safe(() => JSON.parse(localStorage.getItem(key)) ?? fallback, fallback),
  set: (key, value) => safe(() => localStorage.setItem(key, JSON.stringify(value))),
};

const bestScore = (slug) => Number(store.get(`game:${slug}:best`, 0)) || 0;

const saveBest = (slug, score) => {
  const best = Math.max(Math.floor(score), bestScore(slug));
  store.set(`game:${slug}:best`, best);
  return best;
};
return { store, bestScore, saveBest };
})();

const m3 = (() => {
const { store } = m4;
const NOTES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const freq = (note) => {
  if (typeof note === 'number') return note;
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(note);
  if (!m) return 0;
  const semi = NOTES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
  return 440 * 2 ** ((semi - 69) / 12);
};

let ctx = null;
let master;
let musicBus;
let sfxBus;
let noiseBuffer;
let muted = store.get('game:muted', false);
let song = null;
let songTimer = 0;
let nextStep = 0;
let step = 0;
const listeners = new Set();

const ensure = () => {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  musicBus = ctx.createGain();
  musicBus.gain.value = 0.45;
  sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.7;
  musicBus.connect(master);
  sfxBus.connect(master);
  master.connect(comp).connect(ctx.destination);
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
};

const envelope = (gain, t, vol, dur, attack = 0.005, release = 0.05) => {
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol, t + attack);
  gain.gain.setValueAtTime(vol, t + Math.max(attack, dur - release));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
};

const playTone = (bus, { wave = 'square', from, to, dur = 0.15, vol = 0.2, at, attack, release, detune = 0, vibrato = 0 }) => {
  const t = at ?? ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.detune.value = detune;
  osc.frequency.setValueAtTime(Math.max(1, freq(from)), t);
  if (to !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freq(to)), t + dur);
  if (vibrato) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 6;
    depth.gain.value = vibrato;
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(t);
    lfo.stop(t + dur);
  }
  envelope(gain, t, vol, dur, attack, release);
  osc.connect(gain).connect(bus);
  osc.start(t);
  osc.stop(t + dur + 0.02);
};

const playNoise = (bus, { dur = 0.15, vol = 0.2, filter = 'bandpass', from = 1200, to, q = 1, at }) => {
  const t = at ?? ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const biquad = ctx.createBiquadFilter();
  biquad.type = filter;
  biquad.Q.value = q;
  biquad.frequency.setValueAtTime(from, t);
  if (to) biquad.frequency.exponentialRampToValueAtTime(to, t + dur);
  const gain = ctx.createGain();
  envelope(gain, t, vol, dur, 0.002, dur * 0.8);
  src.connect(biquad).connect(gain).connect(bus);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
};

const DRUMS = {
  k: (bus, at, vol) => playTone(bus, { wave: 'sine', from: 150, to: 40, dur: 0.18, vol: vol * 1.6, at }),
  s: (bus, at, vol) => playNoise(bus, { dur: 0.14, vol, filter: 'bandpass', from: 1800, q: 0.8, at }),
  h: (bus, at, vol) => playNoise(bus, { dur: 0.04, vol: vol * 0.5, filter: 'highpass', from: 7000, at }),
  o: (bus, at, vol) => playNoise(bus, { dur: 0.22, vol: vol * 0.5, filter: 'highpass', from: 6000, at }),
  c: (bus, at, vol) => playNoise(bus, { dur: 0.6, vol: vol * 0.6, filter: 'highpass', from: 5000, at }),
};

const parse = (pattern) => pattern.trim().split(/\s+/);

const scheduleStep = (time) => {
  const stepDur = 60 / song.bpm / (song.steps ?? 4);
  song.tracks.forEach((track) => {
    const tokens = track.tokens;
    const token = tokens[step % tokens.length];
    if (token === '.' || token === '-') return;
    let hold = 1;
    while (tokens[(step + hold) % tokens.length] === '-' && hold < tokens.length) hold += 1;
    const vol = track.vol ?? 0.2;
    if (track.wave === 'drums') {
      [...token].forEach((d) => DRUMS[d]?.(musicBus, time, vol));
      return;
    }
    token.split('+').forEach((note) =>
      playTone(musicBus, {
        wave: track.wave ?? 'square',
        from: note,
        dur: stepDur * hold * (track.gate ?? 0.9),
        vol,
        at: time,
        attack: track.attack ?? 0.005,
        release: track.release ?? 0.06,
        detune: track.detune ?? 0,
        vibrato: track.vibrato ?? 0,
      }),
    );
  });
};

const tick = () => {
  if (!song || !ctx) return;
  const stepDur = 60 / song.bpm / (song.steps ?? 4);
  while (nextStep < ctx.currentTime + 0.12) {
    const swing = song.swing && step % 2 ? stepDur * song.swing : 0;
    scheduleStep(nextStep + swing);
    nextStep += stepDur;
    step += 1;
  }
};

const audio = {
  unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
  },

  get muted() {
    return muted;
  },

  setMuted(value) {
    muted = Boolean(value);
    store.set('game:muted', muted);
    if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.02);
    listeners.forEach((fn) => fn(muted));
  },

  toggle() {
    this.setMuted(!muted);
    return muted;
  },

  onChange(fn) {
    listeners.add(fn);
  },

  tone(opts) {
    if (!ensure() || muted) return;
    playTone(sfxBus, opts);
  },

  noise(opts) {
    if (!ensure() || muted) return;
    playNoise(sfxBus, opts);
  },

  sequence(notes, { wave = 'square', vol = 0.2, gap = 0.08, dur } = {}) {
    if (!ensure() || muted) return;
    notes.forEach((note, i) => note && playTone(sfxBus, { wave, from: note, dur: dur ?? gap, vol, at: ctx.currentTime + i * gap }));
  },

  playMusic(definition) {
    if (!ensure()) return;
    if (song?.source === definition) return;
    this.stopMusic();
    song = { ...definition, source: definition, tracks: definition.tracks.map((t) => ({ ...t, tokens: parse(t.pattern) })) };
    step = 0;
    nextStep = ctx.currentTime + 0.05;
    songTimer = setInterval(tick, 25);
    tick();
  },

  stopMusic() {
    clearInterval(songTimer);
    song = null;
  },

  pauseMusic() {
    clearInterval(songTimer);
    songTimer = 0;
  },

  resumeMusic() {
    if (!song || songTimer || !ctx) return;
    nextStep = ctx.currentTime + 0.05;
    songTimer = setInterval(tick, 25);
  },
};
return { freq, audio };
})();

const m5 = (() => {
const KEYMAP = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'action',
  Enter: 'action',
  KeyX: 'alt',
  ShiftLeft: 'alt',
};

const ignored = (e) => {
  const target = e.target instanceof Element ? e.target : document.body;
  return Boolean(target.closest('input, textarea, select, [contenteditable]')) || e.altKey || e.ctrlKey || e.metaKey;
};

const onKeys = (down, up) => {
  addEventListener('keydown', (e) => {
    const action = KEYMAP[e.code];
    if (!action || ignored(e)) return;
    e.preventDefault();
    down(action, e);
  });
  if (up) {
    addEventListener('keyup', (e) => {
      const action = KEYMAP[e.code];
      if (action) up(action, e);
    });
  }
};

const onSwipe = (target, callback, threshold = 24) => {
  let start = null;
  target.addEventListener('pointerdown', (e) => {
    start = { x: e.clientX, y: e.clientY };
  });
  target.addEventListener('pointerup', (e) => {
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    start = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
    callback(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  });
};
return { KEYMAP, onKeys, onSwipe };
})();

const m2 = (() => {
const { audio } = m3;
const { bestScore, saveBest } = m4;
const { onKeys, onSwipe, KEYMAP } = m5;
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

const createShell = (slug) => {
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

const createGame = (game) => {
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
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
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

  ui.pad.querySelectorAll('[data-action]').forEach((button) => {
    const { action } = button.dataset;
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      press(action);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => button.addEventListener(type, () => release(action)));
  });

  document.addEventListener('visibilitychange', () => document.hidden && api.pause());
  addEventListener('blur', () => held.clear());

  game.reset(api);
  resize();
  matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', resize, { once: true });
  requestAnimationFrame(loop);
  return api;
};
return { createShell, createGame, audio, KEYMAP };
})();

const m6 = (() => {
const rand = (min, max) => min + Math.random() * (max - min);
const randInt = (min, max) => Math.floor(rand(min, max + 1));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const lerp = (a, b, t) => a + (b - a) * t;

const ease = {
  outCubic: (t) => 1 - (1 - t) ** 3,
  outBack: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
};

const createParticles = (max = 600) => {
  let list = [];
  return {
    emit({ x, y, count = 10, speed = [40, 140], angle = [0, Math.PI * 2], life = [0.4, 0.9], size = [2, 4], color = '#fff', gravity = 0, drag = 0, shape = 'square', fade = true }) {
      const colors = [].concat(color);
      for (let i = 0; i < count && list.length < max; i++) {
        const a = rand(angle[0], angle[1]);
        const v = rand(speed[0], speed[1]);
        const l = rand(life[0], life[1]);
        list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: l, max: l, size: rand(size[0], size[1]), color: pick(colors), gravity, drag, shape, fade });
      }
    },
    update(dt) {
      list.forEach((p) => {
        p.vy += p.gravity * dt;
        p.vx *= 1 - p.drag * dt;
        p.vy *= 1 - p.drag * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
      });
      list = list.filter((p) => p.life > 0);
    },
    draw(ctx) {
      list.forEach((p) => {
        ctx.globalAlpha = p.fade ? Math.max(0, p.life / p.max) : 1;
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        }
      });
      ctx.globalAlpha = 1;
    },
    clear() {
      list = [];
    },
    get count() {
      return list.length;
    },
  };
};

const createFloaters = () => {
  let list = [];
  return {
    add(text, x, y, { color = '#fff', size = 14, life = 0.9, rise = 40, font = 'system-ui, sans-serif' } = {}) {
      list.push({ text, x, y, color, size, life, max: life, rise, font });
    },
    update(dt) {
      list.forEach((f) => {
        f.y -= f.rise * dt;
        f.life -= dt;
      });
      list = list.filter((f) => f.life > 0);
    },
    draw(ctx) {
      ctx.save();
      ctx.textAlign = 'center';
      list.forEach((f) => {
        ctx.globalAlpha = Math.min(1, (f.life / f.max) * 2);
        ctx.fillStyle = f.color;
        ctx.font = `800 ${f.size}px ${f.font}`;
        ctx.fillText(f.text, f.x, f.y);
      });
      ctx.restore();
    },
    clear() {
      list = [];
    },
  };
};
return { rand, randInt, pick, clamp, lerp, ease, createParticles, createFloaters };
})();

const m7 = (() => {
const W = 480;
const H = 640;
const WALL_L = 6;
const WALL_R = W - 6;
const WALL_T = 44;
const BRICK_W = 44;
const BRICK_H = 20;
const BRICK_STEP_X = 46;
const BRICK_STEP_Y = 23;
const BRICK_X0 = 11;
const BRICK_Y0 = 78;
const COLS = 10;
const PADDLE_Y = 590;
const PADDLE_H = 14;
const HORIZON = 410;
const BALL_R = 6;
const FONT = 'Audiowide, ui-monospace, monospace';
const FONT_DISPLAY = 'Audiowide, system-ui, sans-serif';
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
return { W, H, WALL_L, WALL_R, WALL_T, BRICK_W, BRICK_H, BRICK_STEP_X, BRICK_STEP_Y, BRICK_X0, BRICK_Y0, COLS, PADDLE_Y, PADDLE_H, HORIZON, BALL_R, FONT, FONT_DISPLAY, CALM };
})();

const m9 = (() => {
const LEVELS = [
  {
    name: 'AUBE',
    rows: ['..........', '.rrrrrrrr.', '.oooooooo.', '.yyyyyyyy.', '.gggggggg.', '.cccccccc.', '..........'],
  },
  {
    name: 'SOLEIL',
    rows: ['..oooooo..', '.oyyyyyyo.', 'oyyrrrryyo', 'oyy2rr2yyo', '.oyyyyyyo.', '..oooooo..', '#.#....#.#'],
  },
  {
    name: 'PALMIER',
    rows: ['..gg..gg..', '.gggggggg.', 'gg.gggg.gg', 'g...nn...g', '....nn....', '....2n....', '....nn....', '.yyyyyyyy.'],
  },
  {
    name: 'CŒUR',
    rows: ['.rr....rr.', 'rrrr..rrrr', 'rrrrrrrrrr', 'rr222222rr', '.rr2222rr.', '..rrrrrr..', '...rrrr...', '....rr....'],
  },
  {
    name: 'VAGUE',
    rows: ['cc..cc..cc', '.cc..cc..c', '..cc..cc..', 'pp..pp..pp', '.pp..pp..p', '*#..**..#*', '2222222222'],
  },
  {
    name: 'GRILLE',
    rows: ['#r#r33r#r#', 'r2r2**2r2r', '2r2r33r2r2', 'o2o2oo2o2o', '#y#y33y#y#', '.c.c..c.c.'],
  },
  {
    name: 'PYRAMIDE',
    rows: ['....33....', '...3**3...', '..222222..', '.oooooooo.', 'yyyyyyyyyy', '#gggggggg#', '2pppppppp2', '..........', '#........#'],
  },
];

const FILL = 'roygcpn';

const seeded = (seed) => {
  let a = seed * 7919 + 17;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const generate = (index) => {
  const rng = seeded(index);
  const depth = Math.min(10, 6 + Math.floor((index - LEVELS.length) / 2));
  const hard = Math.min(0.6, 0.18 + (index - LEVELS.length) * 0.04);
  const rows = [];
  for (let r = 0; r < depth; r++) {
    const half = Array.from({ length: 5 }, () => {
      const roll = rng();
      if (roll < 0.14) return '.';
      if (roll < 0.14 + hard * 0.5) return '2';
      if (roll < 0.14 + hard * 0.75) return '3';
      if (roll < 0.14 + hard * 0.75 + 0.05) return '*';
      if (roll < 0.14 + hard * 0.75 + 0.08 && r > 1) return '#';
      return FILL[(r + Math.floor(rng() * 2)) % FILL.length];
    });
    rows.push([...half, ...[...half].reverse()].join(''));
  }
  return { name: `ZONE ${index + 1}`, rows };
};

const levelAt = (index) => (index < LEVELS.length ? LEVELS[index] : generate(index));
return { LEVELS, levelAt };
})();

const m11 = (() => {
const cache = new Map();

const sprite = (rows, palette, scale = 1) => {
  const key = `${rows.join('|')}::${JSON.stringify(palette)}::${scale}`;
  if (cache.has(key)) return cache.get(key);
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const g = canvas.getContext('2d');
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const color = palette[ch];
      if (!color) return;
      g.fillStyle = color;
      g.fillRect(x * scale, y * scale, scale, scale);
    }),
  );
  cache.set(key, canvas);
  return canvas;
};

const frames = (list, palette, scale = 1) => list.map((rows) => sprite(rows, palette, scale));

const drawSprite = (ctx, img, x, y, { scale = 1, flipX = false, rotation = 0, alpha = 1, center = true } = {}) => {
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  if (rotation) ctx.rotate(rotation);
  if (flipX) ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, center ? -w / 2 : 0, center ? -h / 2 : 0, w, h);
  ctx.restore();
};

const tint = (img, color) => {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const g = canvas.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = color;
  g.fillRect(0, 0, img.width, img.height);
  return canvas;
};
return { sprite, frames, drawSprite, tint };
})();

const m12 = (() => {
const toRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

const toHex = ([r, g, b]) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

const mix = (a, b, t) => {
  const [r1, g1, b1] = toRgb(a);
  const [r2, g2, b2] = toRgb(b);
  return toHex([r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t]);
};

const lighten = (hex, t) => mix(hex, '#ffffff', t);
const darken = (hex, t) => mix(hex, '#000000', t);

const rgba = (hex, alpha) => {
  const [r, g, b] = toRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};
return { mix, lighten, darken, rgba };
})();

const m10 = (() => {
const { sprite } = m11;
const { BRICK_W, BRICK_H, FONT } = m7;
const { mix, lighten, darken, rgba } = m12;
const BRICK_COLORS = {
  r: '#ff3d7f',
  o: '#ff8a2b',
  y: '#ffd23f',
  g: '#3ddc97',
  c: '#35d6ff',
  p: '#a45cff',
  n: '#b9733a',
  2: '#8fb0d6',
  3: '#e6b94a',
  '#': '#6c6580',
  '*': '#ff4630',
};

const CAPSULES = {
  multi: { color: '#35d6ff', letter: 'M', name: 'MULTI-BALLE' },
  wide: { color: '#3ddc97', letter: 'W', name: 'RAQUETTE LARGE' },
  laser: { color: '#ff3d7f', letter: 'L', name: 'LASER' },
  slow: { color: '#6a8cff', letter: 'S', name: 'BALLE LENTE' },
  fire: { color: '#ff8a2b', letter: 'F', name: 'BALLE DE FEU' },
  life: { color: '#ff7ad9', letter: '♥', name: '+1 VIE' },
  short: { color: '#7a1f2e', letter: '!', name: 'RAQUETTE COURTE' },
};

const SCALE = 2;
const GW = BRICK_W / SCALE;
const GH = BRICK_H / SCALE;
const cache = new Map();

const brickRows = () =>
  Array.from({ length: GH }, (_, y) =>
    Array.from({ length: GW }, (_, x) => {
      if (y === 0 || y === GH - 1 || x === 0 || x === GW - 1) return 'o';
      if (y === 1 || x === 1) return 'h';
      if (y === GH - 2 || x === GW - 2) return 's';
      if (y === 2 && x > 2 && x < 8) return 'w';
      if (y === 3 && x === 2) return 'w';
      return 'b';
    }).join(''),
  );

const palette = (base) => ({ o: darken(base, 0.55), h: lighten(base, 0.45), b: base, s: darken(base, 0.28), w: '#ffffff' });

const crack = (canvas, level) => {
  const g = canvas.getContext('2d');
  const lines = [
    [[34, 4], [30, 10], [34, 14], [28, 20], [32, 26]],
    [[10, 36], [14, 30], [10, 24], [16, 18], [12, 8]],
    [[56, 2], [52, 12], [58, 18], [50, 30], [54, 38]],
  ].slice(0, level);
  g.lineWidth = 2;
  g.lineCap = 'butt';
  lines.forEach((points) => {
    g.strokeStyle = 'rgba(10, 4, 20, 0.85)';
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x * 0.6 + 4, y * 0.5) : g.moveTo(x * 0.6 + 4, y * 0.5)));
    g.stroke();
    g.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    g.lineWidth = 1;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x * 0.6 + 5, y * 0.5 + 1) : g.moveTo(x * 0.6 + 5, y * 0.5 + 1)));
    g.stroke();
    g.lineWidth = 2;
  });
};

const decorate = (canvas, type) => {
  const g = canvas.getContext('2d');
  if (type === '#') {
    g.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let x = -BRICK_H; x < BRICK_W; x += 10) {
      g.beginPath();
      g.moveTo(x, BRICK_H);
      g.lineTo(x + 5, BRICK_H);
      g.lineTo(x + 5 + BRICK_H, 0);
      g.lineTo(x + BRICK_H, 0);
      g.fill();
    }
    g.fillStyle = '#c9c2d8';
    [6, BRICK_W - 8].forEach((x) => g.fillRect(x, 8, 2, 2));
  }
  if (type === '*') {
    g.fillStyle = '#ffe15a';
    const cx = BRICK_W / 2;
    const cy = BRICK_H / 2;
    g.fillRect(cx - 1, cy - 6, 2, 12);
    g.fillRect(cx - 6, cy - 1, 12, 2);
    g.fillStyle = '#fff6c2';
    g.fillRect(cx - 3, cy - 3, 6, 6);
    g.fillStyle = '#ff4630';
    g.fillRect(cx - 1, cy - 1, 2, 2);
  }
};

const brickImage = (type, hp = 1, maxHp = 1) => {
  const key = `${type}${hp}${maxHp}`;
  if (cache.has(key)) return cache.get(key);
  const base = type === '3' && hp < 3 ? mix(BRICK_COLORS[3], BRICK_COLORS[2], 0.35 * (3 - hp)) : BRICK_COLORS[type];
  const canvas = document.createElement('canvas');
  canvas.width = BRICK_W;
  canvas.height = BRICK_H;
  canvas.getContext('2d').drawImage(sprite(brickRows(), palette(base), SCALE), 0, 0);
  decorate(canvas, type);
  if (maxHp > hp) crack(canvas, maxHp - hp);
  cache.set(key, canvas);
  return canvas;
};

const capsuleImage = (kind) => {
  const key = `cap-${kind}`;
  if (cache.has(key)) return cache.get(key);
  const { color, letter } = CAPSULES[kind];
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 28;
  const g = canvas.getContext('2d');
  g.translate(6, 6);
  g.save();
  g.shadowColor = color;
  g.shadowBlur = 8;
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(0, 0, 36, 16, 8);
  g.fill();
  g.restore();
  const body = g.createLinearGradient(0, 0, 0, 16);
  body.addColorStop(0, lighten(color, 0.55));
  body.addColorStop(0.5, color);
  body.addColorStop(1, darken(color, 0.4));
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(0, 0, 36, 16, 8);
  g.fill();
  g.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = '#fff';
  g.font = `400 12px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(letter, 18, 9);
  cache.set(key, canvas);
  return canvas;
};

const PADDLE_PALETTE = { o: '#2b0b3f', h: '#ffb3e6', b: '#ff4fa8', s: '#a01a72', c: '#35d6ff' };
const CAP_LEFT = ['..oooo', '.ohhhh', 'ohhbbb', 'ohbbbb', 'osbbbb', '.osssb', '..oooo'];
const MID = ['o', 'h', 'h', 'b', 's', 's', 'o'];
const CANNON = ['.oo.', 'ohho', 'ohho', 'obbo', 'obbo'];

const paddleParts = () => ({
  left: sprite(CAP_LEFT, PADDLE_PALETTE, 2),
  right: sprite(CAP_LEFT.map((row) => [...row].reverse().join('')), PADDLE_PALETTE, 2),
  mid: sprite(MID, PADDLE_PALETTE, 2),
  cannon: sprite(CANNON, PADDLE_PALETTE, 2),
});

const heartImage = (on = true) =>
  sprite(['.rr.rr.', 'rwrrrrr', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], { r: on ? '#ff4f8f' : '#3a2146', w: on ? '#ffd0e4' : '#3a2146' }, 2);

const ballImage = () => {
  if (cache.has('ball')) return cache.get('ball');
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const g = canvas.getContext('2d');
  const glow = g.createRadialGradient(16, 16, 2, 16, 16, 15);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  glow.addColorStop(0.3, 'rgba(255, 225, 120, 0.75)');
  glow.addColorStop(1, 'rgba(255, 90, 160, 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 32, 32);
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(16, 16, 5.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = rgba('#ffd23f', 0.6);
  g.beginPath();
  g.arc(17, 17.5, 3.5, 0, Math.PI * 2);
  g.fill();
  cache.set('ball', canvas);
  return canvas;
};
return { BRICK_COLORS, CAPSULES, brickImage, capsuleImage, paddleParts, heartImage, ballImage };
})();

const m8 = (() => {
const { W, H, WALL_L, WALL_R, WALL_T, BRICK_W, BRICK_H, BRICK_STEP_X, BRICK_STEP_Y, BRICK_X0, BRICK_Y0, PADDLE_Y, PADDLE_H, BALL_R, CALM } = m7;
const { levelAt } = m9;
const { BRICK_COLORS, CAPSULES } = m10;
const { lighten, darken } = m12;
const { rand, clamp } = m6;
const PADDLE_WIDTHS = { normal: 84, wide: 132, short: 54 };
const DROPS = [['multi', 3], ['wide', 3], ['laser', 2], ['slow', 2], ['fire', 1.5], ['life', 0.6], ['short', 2]];
const BASE_POINTS = { 2: 20, 3: 30, '*': 25 };
const MAX_LIVES = 5;

const pickDrop = () => {
  const total = DROPS.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = Math.random() * total;
  for (const [kind, weight] of DROPS) {
    roll -= weight;
    if (roll <= 0) return kind;
  }
  return 'multi';
};

const createWorld = (events, fx) => {
  const world = {
    demo: false,
    level: 0,
    lives: 3,
    bricks: [],
    balls: [],
    capsules: [],
    bullets: [],
    paddle: { x: W / 2, target: W / 2, w: PADDLE_WIDTHS.normal },
    timers: { wide: 0, short: 0, laser: 0, slow: 0, fire: 0 },
    combo: 0,
    boost: 0,
    phase: 'play',
    phaseTime: 0,
    banner: 0,
    time: 0,
    levelName: '',
    fireCooldown: 0,
    wallCooldown: 0,
    gameOver: false,
  };
  let demoWait = 0;

  const baseSpeed = () => 300 + 12 * Math.min(world.level, 8);
  const speed = () => baseSpeed() * (1 + world.boost) * (world.timers.slow > 0 ? 0.72 : 1);
  const remaining = () => world.bricks.filter((b) => b.alive && b.type !== '#').length;
  const stuck = () => world.balls.filter((b) => b.stuck);

  const newBall = (extra = {}) => ({ x: world.paddle.x, y: PADDLE_Y - BALL_R - 1, vx: 0, vy: 0, stuck: true, offset: 0, trail: [], ...extra });

  const spawnStuck = () => {
    world.balls = [newBall()];
    world.combo = 0;
  };

  const loadLevel = (index) => {
    const { name, rows } = levelAt(index);
    world.level = index;
    world.levelName = name;
    world.bricks = [];
    rows.forEach((row, r) =>
      [...row].forEach((char, c) => {
        if (char === '.') return;
        const hp = char === '2' ? 2 : char === '3' ? 3 : char === '#' ? Infinity : 1;
        world.bricks.push({
          x: BRICK_X0 + c * BRICK_STEP_X,
          y: BRICK_Y0 + r * BRICK_STEP_Y,
          w: BRICK_W,
          h: BRICK_H,
          type: char,
          hp,
          maxHp: hp,
          alive: true,
          row: rows.length - 1 - r,
          delay: r * 0.07 + c * 0.012,
          appear: 0,
          flash: 0,
          fuse: 0,
        });
      }),
    );
    world.capsules = [];
    world.bullets = [];
    Object.keys(world.timers).forEach((key) => (world.timers[key] = 0));
    world.boost = 0;
    world.phase = 'play';
    world.phaseTime = 0;
    world.banner = 2.4;
    world.paddle.w = PADDLE_WIDTHS.normal;
    spawnStuck();
    events.level(index);
  };

  const launch = () => {
    const balls = stuck();
    if (!balls.length) return false;
    balls.forEach((ball) => {
      const angle = clamp(ball.offset / 60, -0.5, 0.5) + rand(-0.18, 0.18);
      const sp = speed();
      ball.vx = Math.sin(angle) * sp;
      ball.vy = -Math.cos(angle) * sp;
      ball.stuck = false;
    });
    events.launch();
    return true;
  };

  const fire = () => {
    if (world.timers.laser <= 0 || world.fireCooldown > 0 || stuck().length) return false;
    world.fireCooldown = 0.22;
    const p = world.paddle;
    [-1, 1].forEach((side) => world.bullets.push({ x: p.x + side * (p.w / 2 - 8), y: PADDLE_Y - 8 }));
    events.laser();
    return true;
  };

  const brickCenter = (b) => [b.x + b.w / 2, b.y + b.h / 2];

  const burst = (b, count = 14, power = 1) => {
    const [cx, cy] = brickCenter(b);
    const base = BRICK_COLORS[b.type];
    fx.particles.emit({
      x: cx,
      y: cy,
      count: CALM ? Math.ceil(count / 3) : count,
      speed: [50, 220 * power],
      life: [0.4, 0.9],
      size: [2, 5],
      color: [base, lighten(base, 0.5), darken(base, 0.3)],
      gravity: 520,
      drag: 0.4,
    });
  };

  const destroy = (b, { drop = true } = {}) => {
    if (!b.alive) return;
    b.alive = false;
    const [cx, cy] = brickCenter(b);
    world.combo += 1;
    world.boost = Math.min(0.45, world.boost + 0.008);
    const base = BASE_POINTS[b.type] ?? 10;
    const points = Math.round(base * (1 + Math.floor(world.combo / 3) * 0.5));
    events.score(points);
    fx.floaters.add(`+${points}`, cx, cy, { color: lighten(BRICK_COLORS[b.type], 0.4), size: 13 });
    if (world.combo >= 5 && world.combo % 5 === 0) {
      fx.floaters.add(`COMBO ×${world.combo}`, clamp(cx, 70, W - 70), cy - 18, { color: '#ffd23f', size: 17, life: 1.2, rise: 50 });
      events.combo(world.combo);
    }
    if (b.type === '*') {
      burst(b, 40, 1.8);
      fx.particles.emit({ x: cx, y: cy, count: CALM ? 6 : 24, speed: [30, 160], life: [0.3, 0.7], size: [4, 9], color: ['#fff3a0', '#ff9a3c', '#ff4630'], drag: 2, shape: 'circle' });
      events.explode();
      world.bricks.forEach((n) => {
        if (!n.alive || n.type === '#' || n.fuse > 0) return;
        const [nx, ny] = brickCenter(n);
        if (Math.abs(nx - cx) <= BRICK_STEP_X * 1.1 && Math.abs(ny - cy) <= BRICK_STEP_Y * 1.1) n.fuse = 0.09;
      });
    } else {
      burst(b);
      events.brick(b.row);
    }
    if (drop && !world.demo && world.capsules.length < 4 && Math.random() < 0.14) world.capsules.push({ x: cx, y: cy, kind: pickDrop() });
  };

  const damage = (b, amount = 1) => {
    if (b.type === '#') {
      events.metal();
      return false;
    }
    b.hp -= amount;
    b.flash = 0.14;
    if (b.hp <= 0) destroy(b);
    else {
      burst(b, 5, 0.6);
      events.crack(b.row);
    }
    return true;
  };

  const speedFix = (ball) => {
    const sp = Math.hypot(ball.vx, ball.vy) || 1;
    const minY = sp * 0.26;
    if (Math.abs(ball.vy) < minY) {
      ball.vy = (ball.vy < 0 ? -1 : 1) * minY;
      const vx = Math.sqrt(Math.max(0, sp * sp - minY * minY));
      ball.vx = (ball.vx < 0 ? -1 : 1) * vx;
    }
  };

  const hitPaddle = (ball, py) => {
    const p = world.paddle;
    const half = p.w / 2;
    if (ball.vy <= 0 || ball.y + BALL_R < PADDLE_Y || py + BALL_R > PADDLE_Y + 8) return;
    if (ball.y - BALL_R > PADDLE_Y + PADDLE_H || Math.abs(ball.x - p.x) > half + BALL_R) return;
    const rel = clamp((ball.x - p.x) / (half + BALL_R), -1, 1);
    const angle = rel * 1.12;
    const sp = Math.hypot(ball.vx, ball.vy);
    ball.vx = Math.sin(angle) * sp;
    ball.vy = -Math.cos(angle) * sp;
    ball.y = PADDLE_Y - BALL_R;
    world.combo = 0;
    events.paddle();
    fx.particles.emit({ x: ball.x, y: PADDLE_Y, count: CALM ? 2 : 6, speed: [30, 120], angle: [-Math.PI, 0], life: [0.2, 0.45], size: [1.5, 3], color: ['#ffffff', '#ff9ae0'], gravity: 300 });
  };

  const hitBricks = (ball, px, py) => {
    const fire = world.timers.fire > 0;
    for (const b of world.bricks) {
      if (!b.alive || b.appear < 0.7) continue;
      const cx = clamp(ball.x, b.x, b.x + b.w);
      const cy = clamp(ball.y, b.y, b.y + b.h);
      const dx = ball.x - cx;
      const dy = ball.y - cy;
      if (dx * dx + dy * dy > BALL_R * BALL_R) continue;
      const solid = b.type === '#';
      damage(b, fire ? 3 : 1);
      if (fire && !solid) continue;
      let flipX;
      if (dx !== 0 && dy !== 0) flipX = Math.abs(dx) > Math.abs(dy);
      else if (dx !== 0) flipX = true;
      else if (dy !== 0) flipX = false;
      else flipX = px < b.x || px > b.x + b.w;
      if (flipX) {
        ball.vx = Math.abs(ball.vx) * (ball.x < b.x + b.w / 2 ? -1 : 1);
        ball.x = ball.x < b.x + b.w / 2 ? b.x - BALL_R - 0.1 : b.x + b.w + BALL_R + 0.1;
      } else {
        ball.vy = Math.abs(ball.vy) * (ball.y < b.y + b.h / 2 ? -1 : 1);
        ball.y = ball.y < b.y + b.h / 2 ? b.y - BALL_R - 0.1 : b.y + b.h + BALL_R + 0.1;
      }
      speedFix(ball);
      return;
    }
  };

  const advance = (ball, h) => {
    const px = ball.x;
    const py = ball.y;
    ball.x += ball.vx * h;
    ball.y += ball.vy * h;
    if (ball.x < WALL_L + BALL_R) {
      ball.x = WALL_L + BALL_R;
      ball.vx = Math.abs(ball.vx);
      wallSound();
    } else if (ball.x > WALL_R - BALL_R) {
      ball.x = WALL_R - BALL_R;
      ball.vx = -Math.abs(ball.vx);
      wallSound();
    }
    if (ball.y < WALL_T + BALL_R) {
      ball.y = WALL_T + BALL_R;
      ball.vy = Math.abs(ball.vy);
      wallSound();
    }
    hitPaddle(ball, py);
    hitBricks(ball, px, py);
  };

  const wallSound = () => {
    if (world.wallCooldown > 0) return;
    world.wallCooldown = 0.05;
    events.wall();
  };

  const updateBall = (ball, dt) => {
    if (ball.stuck) {
      ball.offset = clamp(ball.offset, -world.paddle.w / 2 + 8, world.paddle.w / 2 - 8);
      ball.x = world.paddle.x + ball.offset;
      ball.y = PADDLE_Y - BALL_R - 1;
      return;
    }
    const target = speed();
    const current = Math.hypot(ball.vx, ball.vy) || target;
    const k = 1 + (target / current - 1) * Math.min(1, dt * 5);
    ball.vx *= k;
    ball.vy *= k;
    const steps = Math.max(1, Math.ceil((target * dt) / 3));
    for (let i = 0; i < steps; i++) advance(ball, dt / steps);
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 16) ball.trail.shift();
    if (ball.y > H + 20) ball.dead = true;
  };

  const applyCapsule = (kind) => {
    const t = world.timers;
    const { x, y } = { x: world.paddle.x, y: PADDLE_Y - 24 };
    fx.floaters.add(CAPSULES[kind].name, clamp(x, 80, W - 80), y, { color: CAPSULES[kind].color === '#7a1f2e' ? '#ff6a7a' : CAPSULES[kind].color, size: 14, life: 1.3, rise: 40 });
    if (kind === 'short') events.malus();
    else if (kind === 'life') events.life();
    else events.powerup();
    if (kind === 'multi') {
      if (stuck().length) launch();
      const sources = world.balls.filter((b) => !b.stuck).slice(0, 2);
      sources.forEach((src) =>
        [-0.4, 0.4].forEach((turn) => {
          const sp = Math.hypot(src.vx, src.vy);
          const angle = Math.atan2(src.vy, src.vx) + turn;
          world.balls.push(newBall({ x: src.x, y: src.y, vx: Math.cos(angle) * sp, vy: Math.sin(angle) * sp, stuck: false }));
        }),
      );
    } else if (kind === 'wide') {
      t.wide = 14;
      t.short = 0;
    } else if (kind === 'short') {
      t.short = 10;
      t.wide = 0;
    } else if (kind === 'laser') t.laser = 14;
    else if (kind === 'slow') t.slow = 10;
    else if (kind === 'fire') t.fire = 8;
    else if (kind === 'life') world.lives = Math.min(MAX_LIVES, world.lives + 1);
  };

  const loseLife = () => {
    if (world.demo) {
      spawnStuck();
      demoWait = 0.5;
      return;
    }
    world.lives -= 1;
    world.boost *= 0.4;
    world.capsules = [];
    world.bullets = [];
    Object.keys(world.timers).forEach((key) => (world.timers[key] = 0));
    events.lifeLost();
    if (world.lives <= 0) {
      world.gameOver = true;
      events.over();
      return;
    }
    spawnStuck();
  };

  const updateBricks = (dt) => {
    world.bricks.forEach((b) => {
      b.delay -= dt;
      if (b.delay <= 0 && b.appear < 1) b.appear = Math.min(1, b.appear + dt / 0.35);
      if (b.flash > 0) b.flash -= dt;
      if (b.fuse > 0) {
        b.fuse -= dt;
        if (b.fuse <= 0 && b.alive) destroy(b, { drop: false });
      }
    });
  };

  const updateBullets = (dt) => {
    world.bullets.forEach((bullet) => {
      bullet.y -= 660 * dt;
      const hit = world.bricks.find((b) => b.alive && b.appear >= 0.7 && bullet.x >= b.x && bullet.x <= b.x + b.w && bullet.y >= b.y && bullet.y <= b.y + b.h);
      if (hit) {
        damage(hit, 1);
        fx.particles.emit({ x: bullet.x, y: bullet.y, count: 4, speed: [30, 120], life: [0.15, 0.3], size: [1.5, 3], color: ['#ff9ae0', '#fff'] });
        bullet.dead = true;
      }
      if (bullet.y < WALL_T) bullet.dead = true;
    });
    world.bullets = world.bullets.filter((b) => !b.dead);
  };

  const updateCapsules = (dt) => {
    const p = world.paddle;
    world.capsules.forEach((c) => {
      c.y += 120 * dt;
      if (c.y + 8 >= PADDLE_Y && c.y - 8 <= PADDLE_Y + PADDLE_H && Math.abs(c.x - p.x) <= p.w / 2 + 16) {
        c.dead = true;
        applyCapsule(c.kind);
      } else if (c.y > H + 20) c.dead = true;
    });
    world.capsules = world.capsules.filter((c) => !c.dead);
  };

  const updatePaddle = (dt) => {
    const p = world.paddle;
    const t = world.timers;
    const targetW = t.wide > 0 ? PADDLE_WIDTHS.wide : t.short > 0 ? PADDLE_WIDTHS.short : PADDLE_WIDTHS.normal;
    p.w += (targetW - p.w) * Math.min(1, dt * 10);
    const min = WALL_L + p.w / 2;
    const max = WALL_R - p.w / 2;
    p.target = clamp(p.target, min, max);
    p.x += (p.target - p.x) * Math.min(1, dt * 28);
    p.x = clamp(p.x, min, max);
  };

  return {
    world,
    launchOrFire: () => launch() || fire(),
    fire,
    launch,
    nudge(dx) {
      world.paddle.target += dx;
    },
    moveTo(x) {
      world.paddle.target = x;
    },
    newGame() {
      world.demo = false;
      world.gameOver = false;
      world.lives = 3;
      world.combo = 0;
      world.paddle.x = world.paddle.target = W / 2;
      loadLevel(0);
    },
    startDemo() {
      world.demo = true;
      world.gameOver = false;
      world.paddle.x = world.paddle.target = W / 2;
      loadLevel(1);
      world.banner = 0;
      demoWait = 0.8;
    },
    update(dt) {
      world.time += dt;
      world.wallCooldown -= dt;
      world.fireCooldown -= dt;
      world.banner = Math.max(0, world.banner - dt);
      Object.keys(world.timers).forEach((key) => (world.timers[key] = Math.max(0, world.timers[key] - dt)));
      if (world.demo) {
        const ball = world.balls.find((b) => !b.stuck) ?? world.balls[0];
        if (ball) world.paddle.target = ball.x + Math.sin(world.time * 1.1) * world.paddle.w * 0.3;
        if (ball?.stuck && (demoWait -= dt) <= 0) launch();
        if (!remaining()) loadLevel(world.level === 1 ? 3 : 1);
      }
      updatePaddle(dt);
      updateBricks(dt);
      if (world.phase === 'clear') {
        world.phaseTime += dt;
        if (world.phaseTime > 2.6) loadLevel(world.level + 1);
        return;
      }
      world.balls.forEach((ball) => updateBall(ball, dt));
      world.balls = world.balls.filter((b) => !b.dead);
      updateBullets(dt);
      updateCapsules(dt);
      if (!world.balls.length) loseLife();
      if (!world.demo && world.phase === 'play' && !remaining() && !world.gameOver) {
        world.phase = 'clear';
        world.phaseTime = 0;
        world.balls = [];
        world.bullets = [];
        world.capsules = [];
        const bonus = 200 + world.lives * 100 + world.level * 50;
        events.score(bonus);
        events.levelClear(bonus);
      }
    },
  };
};
return { createWorld };
})();

const m13 = (() => {
const { W, H, HORIZON, CALM } = m7;
const { rgba } = m12;
const { rand } = m6;
const VARIANTS = [
  { sky: ['#12052b', '#3a0f5c', '#b2285f', '#ff7a45'], sunTop: '#ffe45c', sunBottom: '#ff2d8a', far: '#4a1a63', near: '#1d0933', rim: '#ff4fa8', grid: '#ff4fd8', glow: '#ff6a8a' },
  { sky: ['#07082a', '#1d1366', '#7a2c9e', '#ff5fa2'], sunTop: '#ffd0f0', sunBottom: '#a64bff', far: '#2d1b6e', near: '#120a3a', rim: '#7ab8ff', grid: '#6ab4ff', glow: '#b36bff' },
  { sky: ['#041428', '#0b3a52', '#1f8f94', '#ffb36b'], sunTop: '#fff1a8', sunBottom: '#ff7a59', far: '#0f4660', near: '#06202f', rim: '#5af2d6', grid: '#4af0e0', glow: '#5af2d6' },
];

const SUN = { x: W / 2, y: 330, r: 118 };

const canvasOf = (w, h) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
};

const ridge = (g, baseY, points, fill, rim) => {
  g.beginPath();
  g.moveTo(0, baseY);
  points.forEach(([x, y]) => g.lineTo(x, y));
  g.lineTo(W, baseY);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (rim) {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = rgba(rim, 0.65);
    g.lineWidth = 1.5;
    g.stroke();
  }
};

const palm = (g, x, base, lean, scale, color) => {
  g.save();
  g.translate(x, base);
  g.scale(scale, scale);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(lean * 0.2, -80, lean, -150);
  g.stroke();
  g.translate(lean, -150);
  [-2.7, -2.2, -1.6, -1.0, -0.4, 0.15].forEach((angle, i) => {
    g.save();
    g.rotate(angle * 0.6 + (i % 2 ? 0.1 : -0.1));
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(28, -26, 62, 8);
    g.quadraticCurveTo(30, -10, 0, 4);
    g.fill();
    g.restore();
  });
  [-1, 1].forEach((side) => {
    g.save();
    g.scale(side, 1);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(34, -34, 70, -6);
    g.quadraticCurveTo(36, -22, 0, 4);
    g.fill();
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(30, 6, 54, 40);
    g.quadraticCurveTo(26, 20, 0, 6);
    g.fill();
    g.restore();
  });
  g.restore();
};

const buildStatic = (v) => {
  const canvas = canvasOf(W, H);
  const g = canvas.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, HORIZON);
  v.sky.forEach((color, i) => sky.addColorStop(i / (v.sky.length - 1), color));
  g.fillStyle = sky;
  g.fillRect(0, 0, W, HORIZON);
  const halo = g.createRadialGradient(SUN.x, SUN.y, SUN.r * 0.8, SUN.x, SUN.y, SUN.r * 2.4);
  halo.addColorStop(0, rgba(v.glow, 0.5));
  halo.addColorStop(1, rgba(v.glow, 0));
  g.fillStyle = halo;
  g.fillRect(0, 0, W, HORIZON);
  return canvas;
};

const buildForeground = (v) => {
  const canvas = canvasOf(W, H);
  const g = canvas.getContext('2d');
  ridge(g, HORIZON + 2, [[0, 360], [40, 330], [80, 352], [130, 300], [175, 345], [220, 372], [270, 348], [320, 296], [372, 350], [420, 322], [460, 346], [W, 332]], v.far, v.rim);
  ridge(g, HORIZON + 2, [[0, 384], [60, 366], [110, 388], [170, 372], [240, 392], [310, 376], [380, 394], [440, 370], [W, 386]], v.near, v.rim);
  const ground = g.createLinearGradient(0, HORIZON, 0, H);
  ground.addColorStop(0, '#0c0420');
  ground.addColorStop(1, '#050210');
  g.fillStyle = ground;
  g.fillRect(0, HORIZON, W, H - HORIZON);
  const line = g.createLinearGradient(0, HORIZON - 4, 0, HORIZON + 6);
  line.addColorStop(0, rgba(v.grid, 0));
  line.addColorStop(0.5, rgba(v.grid, 0.9));
  line.addColorStop(1, rgba(v.grid, 0));
  g.fillStyle = line;
  g.fillRect(0, HORIZON - 4, W, 10);
  g.strokeStyle = rgba(v.grid, 0.45);
  g.lineWidth = 1;
  for (let i = -14; i <= 14; i++) {
    g.beginPath();
    g.moveTo(W / 2 + i * 14, HORIZON);
    g.lineTo(W / 2 + i * 120, H);
    g.stroke();
  }
  palm(g, 34, HORIZON + 8, 22, 1.05, '#08020f');
  palm(g, 78, HORIZON + 12, -10, 0.6, '#0a0316');
  palm(g, W - 36, HORIZON + 8, -26, 1.1, '#08020f');
  palm(g, W - 86, HORIZON + 12, 12, 0.62, '#0a0316');
  return canvas;
};

const createBackdrop = () => {
  const cache = new Map();
  const sunWork = canvasOf(SUN.r * 2, SUN.r * 2);
  const stars = Array.from({ length: 70 }, () => ({ x: rand(0, W), y: rand(0, HORIZON - 80), phase: rand(0, 6.28), size: Math.random() < 0.15 ? 2 : 1, appear: Math.random() }));
  const comets = [];
  let variant = 0;
  let time = 0;
  let scroll = 0;
  let age = 0;

  const parts = (index) => {
    if (!cache.has(index)) {
      const v = VARIANTS[index];
      const base = canvasOf(SUN.r * 2, SUN.r * 2);
      const g = base.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 0, SUN.r * 2);
      grad.addColorStop(0, v.sunTop);
      grad.addColorStop(1, v.sunBottom);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(SUN.r, SUN.r, SUN.r, 0, Math.PI * 2);
      g.fill();
      cache.set(index, { back: buildStatic(v), front: buildForeground(v), sun: base, v });
    }
    return cache.get(index);
  };

  const drawSun = (ctx, p) => {
    const g = sunWork.getContext('2d');
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, sunWork.width, sunWork.height);
    g.drawImage(p.sun, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    const offset = (time * 6) % 22;
    for (let y = SUN.r - 16; y < SUN.r * 2; y += 22) {
      const at = y + offset;
      const thick = 2 + Math.max(0, (at - SUN.r) / SUN.r) * 10;
      g.fillRect(0, at - thick / 2, SUN.r * 2, thick);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, HORIZON);
    ctx.clip();
    ctx.drawImage(sunWork, SUN.x - SUN.r, SUN.y - SUN.r);
    ctx.restore();
  };

  const drawGridFloor = (ctx, v) => {
    ctx.strokeStyle = rgba(v.grid, 0.7);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const depth = H - HORIZON;
    for (let i = 0; i < 14; i++) {
      const t = ((i + scroll) % 14) / 14;
      const y = HORIZON + depth * t * t;
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();
  };

  return {
    setVariant(index) {
      variant = index % VARIANTS.length;
      age = 0;
    },
    update(dt, speed = 1) {
      time += dt;
      age += dt;
      scroll += dt * 1.6 * speed;
      if (!CALM && Math.random() < dt * 0.15) comets.push({ x: rand(60, W), y: rand(20, 160), life: 0.7 });
      comets.forEach((c) => {
        c.life -= dt;
        c.x -= 260 * dt;
        c.y += 90 * dt;
      });
      while (comets.length && comets[0].life <= 0) comets.shift();
    },
    draw(ctx) {
      const p = parts(variant);
      ctx.drawImage(p.back, 0, 0);
      const visible = Math.min(1, 0.25 + age / 25);
      stars.forEach((s) => {
        if (s.appear > visible) return;
        const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(time * 1.4 + s.phase));
        ctx.fillStyle = `rgba(255, 245, 230, ${twinkle * Math.min(1, (visible - s.appear) * 6 + 0.2)})`;
        ctx.fillRect(s.x, s.y, s.size, s.size);
      });
      comets.forEach((c) => {
        const grad = ctx.createLinearGradient(c.x, c.y, c.x + 46, c.y - 16);
        grad.addColorStop(0, `rgba(255, 255, 255, ${c.life})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x + 46, c.y - 16);
        ctx.stroke();
      });
      drawSun(ctx, p);
      ctx.drawImage(p.front, 0, 0);
      drawGridFloor(ctx, p.v);
      return p.v;
    },
    get palette() {
      return VARIANTS[variant];
    },
  };
};
return { createBackdrop };
})();

const m14 = (() => {
const { W, H, WALL_L, WALL_R, WALL_T, PADDLE_Y, PADDLE_H, BALL_R, FONT, FONT_DISPLAY } = m7;
const { brickImage, capsuleImage, paddleParts, heartImage, ballImage, CAPSULES } = m10;
const { rgba } = m12;
const { ease } = m6;
const parts = paddleParts();
const heartOn = heartImage(true);
const heartOff = heartImage(false);
const ballSprite = ballImage();

const text = (ctx, value, x, y, { size = 14, color = '#fff', align = 'center', font = FONT, weight = 400, glow } = {}) => {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 14;
  }
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
  ctx.shadowBlur = 0;
};

const drawWalls = (ctx, palette) => {
  ctx.save();
  ctx.shadowColor = palette.rim;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = rgba(palette.rim, 0.9);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(WALL_L - 2, H);
  ctx.lineTo(WALL_L - 2, WALL_T - 1);
  ctx.lineTo(WALL_R + 2, WALL_T - 1);
  ctx.lineTo(WALL_R + 2, H);
  ctx.stroke();
  ctx.restore();
};

const drawBricks = (ctx, world) => {
  world.bricks.forEach((b) => {
    if (!b.alive || b.appear <= 0) return;
    const e = ease.outCubic(b.appear);
    const y = b.y - (1 - e) * 36;
    ctx.globalAlpha = e;
    const solid = b.hp === Infinity;
    ctx.drawImage(brickImage(b.type, solid ? 1 : b.hp, solid ? 1 : b.maxHp), b.x, y);
    if (b.type === '*') {
      ctx.fillStyle = `rgba(255, 220, 120, ${0.1 + 0.12 * (0.5 + 0.5 * Math.sin(world.time * 6 + b.x))})`;
      ctx.fillRect(b.x, y, b.w, b.h);
    }
    if (b.flash > 0 || b.fuse > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${b.fuse > 0 ? 0.7 : b.flash / 0.14})`;
      ctx.fillRect(b.x, y, b.w, b.h);
    }
    ctx.globalAlpha = 1;
  });
};

const drawBalls = (ctx, world) => {
  const fire = world.timers.fire > 0;
  const slow = world.timers.slow > 0;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  world.balls.forEach((ball) => {
    ball.trail.forEach((pt, i) => {
      const k = (i + 1) / ball.trail.length;
      ctx.globalAlpha = k * 0.5;
      ctx.fillStyle = fire ? (i % 2 ? '#ff4630' : '#ffb02b') : slow ? '#6a8cff' : '#ff6ac8';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, BALL_R * k * 0.95, 0, Math.PI * 2);
      ctx.fill();
    });
  });
  ctx.restore();
  world.balls.forEach((ball) => {
    if (fire) {
      ctx.fillStyle = 'rgba(255, 120, 30, 0.35)';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, BALL_R * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(ballSprite, ball.x - 16, ball.y - 16);
  });
};

const drawPaddle = (ctx, world) => {
  const p = world.paddle;
  const x = p.x - p.w / 2;
  const capW = parts.left.width;
  const h = parts.left.height;
  const y = PADDLE_Y + (PADDLE_H - h) / 2;
  ctx.save();
  const glow = ctx.createRadialGradient(p.x, y + h + 4, 4, p.x, y + h + 4, p.w * 0.8);
  glow.addColorStop(0, 'rgba(255, 79, 168, 0.55)');
  glow.addColorStop(1, 'rgba(255, 79, 168, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(p.x - p.w, y, p.w * 2, h + 40);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(parts.mid, x + capW, y, p.w - capW * 2, h);
  ctx.drawImage(parts.left, x, y);
  ctx.drawImage(parts.right, x + p.w - capW, y);
  const pulse = 0.5 + 0.5 * Math.sin(world.time * 5);
  ctx.fillStyle = `rgba(53, 214, 255, ${0.5 + pulse * 0.4})`;
  ctx.fillRect(x + capW + 2, y + h / 2 - 1, p.w - capW * 2 - 4, 2);
  if (world.timers.laser > 0) {
    ctx.drawImage(parts.cannon, x + 6, y - parts.cannon.height + 4);
    ctx.drawImage(parts.cannon, x + p.w - 6 - parts.cannon.width, y - parts.cannon.height + 4);
  }
  ctx.restore();
};

const drawBullets = (ctx, world) => {
  ctx.save();
  ctx.shadowColor = '#ff4fd8';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#ffd0f4';
  world.bullets.forEach((b) => ctx.fillRect(b.x - 1.5, b.y - 9, 3, 14));
  ctx.restore();
};

const drawCapsules = (ctx, world) => {
  world.capsules.forEach((c) => {
    const img = capsuleImage(c.kind);
    const wobble = Math.sin(world.time * 6 + c.x) * 2;
    ctx.drawImage(img, c.x - 24 + wobble, c.y - 14);
  });
};

const drawTimers = (ctx, world) => {
  const items = [
    ['wide', 'wide', 14],
    ['short', 'short', 10],
    ['laser', 'laser', 14],
    ['slow', 'slow', 10],
    ['fire', 'fire', 8],
  ].filter(([key]) => world.timers[key] > 0);
  items.forEach(([key, kind, max], i) => {
    const x = 10 + i * 62;
    const y = H - 20;
    ctx.globalAlpha = 0.9;
    ctx.drawImage(capsuleImage(kind), x - 6, y - 16, 36, 21);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fillRect(x, y + 8, 30, 3);
    ctx.fillStyle = CAPSULES[kind].color === '#7a1f2e' ? '#ff6a7a' : CAPSULES[kind].color;
    ctx.fillRect(x, y + 8, 30 * (world.timers[key] / max), 3);
    ctx.globalAlpha = 1;
  });
};

const drawHud = (ctx, world) => {
  ctx.fillStyle = 'rgba(8, 2, 24, 0.55)';
  ctx.fillRect(0, 0, W, WALL_T - 1);
  for (let i = 0; i < 5; i++) {
    if (i >= Math.max(3, world.lives)) break;
    ctx.drawImage(i < world.lives ? heartOn : heartOff, 12 + i * 20, 14);
  }
  text(ctx, `NIVEAU ${world.level + 1} · ${world.levelName}`, W / 2, 22, { size: 13, color: '#ffe7f5', glow: '#ff4fa8' });
  if (world.combo >= 3) text(ctx, `COMBO ×${world.combo}`, W - 12, 22, { size: 13, color: '#ffd23f', align: 'right', glow: '#ff9a3c' });
  drawTimers(ctx, world);
};

const drawBanners = (ctx, world, state) => {
  if (world.phase === 'clear') {
    const k = Math.min(1, world.phaseTime / 0.4);
    ctx.globalAlpha = k;
    text(ctx, 'NIVEAU TERMINÉ', W / 2, 330, { size: 36, font: FONT_DISPLAY, color: '#fff', glow: '#ff4fa8', weight: 400 });
    text(ctx, 'Prépare-toi pour la suite…', W / 2, 368, { size: 14, color: '#ffd7ee' });
    ctx.globalAlpha = 1;
    return;
  }
  if (world.banner > 0 && state === 'running') {
    const p = world.banner / 2.4;
    const intro = ease.outBack(Math.min(1, (1 - p) * 4));
    ctx.save();
    ctx.globalAlpha = Math.min(1, p * 3);
    ctx.translate(W / 2, 420);
    ctx.scale(0.6 + intro * 0.4, 0.6 + intro * 0.4);
    text(ctx, `NIVEAU ${world.level + 1}`, 0, 0, { size: 44, font: FONT_DISPLAY, color: '#fff', glow: '#ff4fa8', weight: 400 });
    text(ctx, world.levelName, 0, 36, { size: 18, color: '#ffd23f', glow: '#ff9a3c' });
    ctx.restore();
  }
  if (world.balls.some((b) => b.stuck) && state === 'running' && !world.demo && world.banner < 1.6) {
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(world.time * 5);
    text(ctx, 'ESPACE · TAP · CLIC : LANCER', W / 2, PADDLE_Y - 40, { size: 12, color: '#ffe7f5' });
    ctx.globalAlpha = 1;
  }
};

const drawWorld = (ctx, world, fx, palette, { hud, state }) => {
  drawWalls(ctx, palette);
  drawBricks(ctx, world);
  drawCapsules(ctx, world);
  drawBullets(ctx, world);
  drawBalls(ctx, world);
  drawPaddle(ctx, world);
  fx.particles.draw(ctx);
  fx.floaters.draw(ctx);
  if (hud) {
    drawHud(ctx, world);
    drawBanners(ctx, world, state);
  }
};
return { drawWorld };
})();

const m15 = (() => {
const CHORDS = {
  Am: { root: 'A2', notes: ['A3', 'C4', 'E4'] },
  F: { root: 'F2', notes: ['F3', 'A3', 'C4'] },
  C: { root: 'C3', notes: ['C4', 'E4', 'G4'] },
  G: { root: 'G2', notes: ['G3', 'B3', 'D4'] },
  Em: { root: 'E2', notes: ['E3', 'G3', 'B3'] },
  E: { root: 'E2', notes: ['E3', 'G#3', 'B3'] },
};

const SECTION_A = ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'E'];
const SECTION_B = ['F', 'G', 'Am', 'Em', 'F', 'G', 'C', 'E'];
const BARS = [...SECTION_A, ...SECTION_B];

const LEAD = [
  'E5 - - - C5 - - . E5 - D5 - C5 - - .',
  'A4 - - - C5 - - . F5 - E5 - C5 - A4 -',
  'G4 - - - C5 - - . E5 - - - G5 - - .',
  'F5 - E5 - D5 - - . B4 - - - D5 - - .',
  'E5 - - - A5 - - . G5 - E5 - C5 - - .',
  'A5 - - - F5 - - . C5 - A4 - C5 - F5 -',
  'D5 - G5 - - - B5 - A5 - G5 - D5 - - .',
  'G#4 - B4 - E5 - - - G#5 - - - . . . .',
  'C6 - - A5 - - F5 - C5 - - A4 - - C5 -',
  'D6 - - B5 - - G5 - D5 - - B4 - - D5 -',
  'E5 - E5 - A5 - - E5 - - C6 - - B5 - A5',
  'G5 - - E5 - - B4 - E5 - - G5 - - . .',
  'A5 - - C6 - - A5 - F5 - - A5 - - C6 -',
  'B5 - - D6 - - B5 - G5 - - B5 - - D6 -',
  'C6 - E6 - G6 - - - E6 - C6 - G5 - E5 -',
  'B5 - G#5 - E5 - B4 - G#4 - - - . . . .',
].join(' ');

const bass = BARS.map((name) => {
  const root = CHORDS[name].root;
  const high = root.replace(/\d/, (n) => Number(n) + 1);
  return [root, root, high, root, root, root, high, root].flatMap((note) => [note, '.']).join(' ');
}).join(' ');

const pad = BARS.map((name) => [CHORDS[name].notes.join('+'), ...Array(15).fill('-')].join(' ')).join(' ');

const arp = BARS.map((name) => {
  const up = CHORDS[name].notes.map((n) => n.replace(/\d/, (d) => Number(d) + 1));
  const order = [0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 2, 1, 2, 1];
  return order.map((i) => up[i]).join(' ');
}).join(' ');

const drumBar = (first, fill) => {
  const bar = ['k', '.', 'h', '.', 'ks', '.', 'h', '.', 'k', '.', 'h', '.', 'ks', '.', 'h', 'h'];
  if (first) bar[0] = 'kc';
  if (fill) bar.splice(12, 4, 'ks', 's', 's', 's');
  return bar.join(' ');
};

const drums = BARS.map((_, i) => drumBar(i % 8 === 0, i % 8 === 7)).join(' ');

const song = {
  bpm: 112,
  steps: 4,
  tracks: [
    { wave: 'sawtooth', vol: 0.12, attack: 0.004, release: 0.05, gate: 0.7, pattern: bass },
    { wave: 'sawtooth', vol: 0.028, attack: 0.25, release: 0.5, gate: 1, detune: -9, pattern: pad },
    { wave: 'sawtooth', vol: 0.028, attack: 0.25, release: 0.5, gate: 1, detune: 9, pattern: pad },
    { wave: 'square', vol: 0.03, attack: 0.002, release: 0.04, gate: 0.5, pattern: arp },
    { wave: 'square', vol: 0.065, attack: 0.01, release: 0.12, gate: 0.95, vibrato: 4, detune: 4, pattern: LEAD },
    { wave: 'drums', vol: 0.1, pattern: drums },
  ],
};
return { song };
})();

const m16 = (() => {
const { audio } = m2;
const SCALE = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6', 'G6', 'A6'];

const sfx = {
  paddle: () => {
    audio.tone({ wave: 'square', from: 180, to: 300, dur: 0.07, vol: 0.12 });
    audio.noise({ dur: 0.04, vol: 0.05, filter: 'highpass', from: 3000 });
  },
  wall: () => audio.tone({ wave: 'triangle', from: 520, to: 420, dur: 0.05, vol: 0.1 }),
  brick: (row = 0) => audio.tone({ wave: 'square', from: SCALE[Math.max(0, Math.min(9, row))], dur: 0.07, vol: 0.09 }),
  crack: (row = 0) => {
    audio.tone({ wave: 'square', from: SCALE[Math.max(0, Math.min(9, row))], to: 'C5', dur: 0.06, vol: 0.08 });
    audio.noise({ dur: 0.05, vol: 0.06, filter: 'bandpass', from: 2500 });
  },
  metal: () => {
    audio.tone({ wave: 'triangle', from: 1150, to: 900, dur: 0.1, vol: 0.09 });
    audio.tone({ wave: 'sine', from: 1720, dur: 0.14, vol: 0.05 });
  },
  break: (row = 0) => {
    audio.tone({ wave: 'square', from: SCALE[Math.max(0, Math.min(9, row))], dur: 0.08, vol: 0.1 });
    audio.noise({ dur: 0.12, vol: 0.09, filter: 'bandpass', from: 4200, to: 900, q: 0.6 });
  },
  explode: () => {
    audio.noise({ dur: 0.5, vol: 0.2, filter: 'lowpass', from: 2600, to: 120 });
    audio.tone({ wave: 'sine', from: 140, to: 30, dur: 0.4, vol: 0.28 });
  },
  powerup: () => audio.sequence(['C5', 'E5', 'G5', 'C6', 'E6'], { wave: 'square', vol: 0.08, gap: 0.05, dur: 0.09 }),
  malus: () => audio.sequence(['E4', 'D4', 'C4', 'A3'], { wave: 'sawtooth', vol: 0.08, gap: 0.07, dur: 0.1 }),
  life: () => audio.sequence(['G5', 'C6', 'E6', 'G6', 'C7'], { wave: 'triangle', vol: 0.14, gap: 0.07, dur: 0.12 }),
  laser: () => audio.tone({ wave: 'sawtooth', from: 1600, to: 260, dur: 0.14, vol: 0.07 }),
  launch: () => audio.tone({ wave: 'triangle', from: 260, to: 620, dur: 0.1, vol: 0.1 }),
  lifeLost: () => {
    audio.tone({ wave: 'sawtooth', from: 520, to: 70, dur: 0.7, vol: 0.14 });
    audio.noise({ dur: 0.5, vol: 0.1, filter: 'lowpass', from: 1800, to: 120 });
  },
  levelClear: () => {
    audio.sequence(['A4', 'C5', 'E5', 'A5', 'E5', 'A5', 'C6', 'E6'], { wave: 'square', vol: 0.08, gap: 0.09, dur: 0.14 });
    audio.sequence(['A3', 'A3', 'E3', 'A3'], { wave: 'sawtooth', vol: 0.09, gap: 0.18, dur: 0.2 });
  },
  gameOver: () => {
    audio.sequence(['A4', 'G4', 'E4', 'C4', 'A3', 'E3'], { wave: 'square', vol: 0.09, gap: 0.2, dur: 0.3 });
    audio.sequence(['A2', 'G2', 'E2', 'C2', 'A1', 'E1'], { wave: 'sawtooth', vol: 0.09, gap: 0.2, dur: 0.3 });
    audio.noise({ dur: 1.4, vol: 0.07, filter: 'lowpass', from: 2000, to: 100 });
  },
};
return { sfx };
})();

const m0 = (() => {
const { createGame } = m2;
const { createParticles, createFloaters } = m6;
const { W, H, CALM, WALL_T } = m7;
const { createWorld } = m8;
const { createBackdrop } = m13;
const { drawWorld } = m14;
const { song } = m15;
const { sfx } = m16;
const fx = { particles: createParticles(700), floaters: createFloaters() };
const backdrop = createBackdrop();
let cur = null;

const shake = (amount, time) => !CALM && cur?.shake(amount, time);

const events = {
  level: (index) => backdrop.setVariant(index),
  launch: () => sfx.launch(),
  paddle: () => sfx.paddle(),
  wall: () => sfx.wall(),
  brick: (row) => {
    sfx.break(row);
    shake(0.8, 0.06);
  },
  crack: (row) => sfx.crack(row),
  metal: () => sfx.metal(),
  explode() {
    sfx.explode();
    shake(5, 0.3);
  },
  score: (points) => !world.world.demo && cur.ui.addScore(points),
  combo: () => {},
  powerup: () => sfx.powerup(),
  malus: () => sfx.malus(),
  life: () => sfx.life(),
  laser: () => sfx.laser(),
  lifeLost() {
    sfx.lifeLost();
    shake(7, 0.4);
    cur.flash('#ff2d6a', 0.25);
  },
  levelClear() {
    sfx.levelClear();
    if (!CALM) cur.flash('#ffffff', 0.2);
    for (let i = 0; i < 8; i++) fx.particles.emit({ x: Math.random() * W, y: 120 + Math.random() * 200, count: 14, speed: [60, 220], life: [0.6, 1.2], size: [2, 5], color: ['#ffd23f', '#ff4fa8', '#35d6ff', '#ffffff'], gravity: 200, drag: 0.8 });
  },
  over() {
    cur.over('Game over');
  },
};

const world = createWorld(events, fx);

const ambient = (dt, speed = 1) => {
  backdrop.update(dt, speed);
  fx.particles.update(dt);
  fx.floaters.update(dt);
};

const api = createGame({
  slug: 'casse-briques',
  name: 'Casse-briques',
  width: W,
  height: H,
  tap: true,
  music: song,
  reset(a) {
    cur = a;
    fx.particles.clear();
    fx.floaters.clear();
    world.newGame();
  },
  update(dt, a) {
    if (a.held('left')) world.nudge(-560 * dt);
    if (a.held('right')) world.nudge(560 * dt);
    if (a.held('action')) world.fire();
    world.update(dt);
    ambient(dt, world.world.phase === 'clear' ? 5 : 1 + world.world.boost);
  },
  idle(dt, a) {
    if (a.state === 'paused') return;
    if (a.state === 'ready') {
      if (!world.world.demo) world.startDemo();
      world.update(dt);
    }
    ambient(dt, a.state === 'over' ? 0.4 : 1);
  },
  draw(ctx, a) {
    backdrop.draw(ctx);
    drawWorld(ctx, world.world, fx, backdrop.palette, { hud: a.state !== 'ready' && !world.world.demo, state: a.state });
    if (a.state === 'over') {
      ctx.fillStyle = 'rgba(10, 0, 20, 0.45)';
      ctx.fillRect(0, WALL_T, W, H);
    }
  },
  onAction(action) {
    if (action === 'action' || action === 'tap') world.launchOrFire();
  },
  onOver() {
    sfx.gameOver();
    shake(9, 0.6);
  },
});

const canvas = api.canvas;
let drag = null;

canvas.addEventListener('pointermove', (e) => {
  if (api.state !== 'running') return;
  if (e.pointerType === 'mouse') {
    world.moveTo(api.toCanvas(e.clientX, e.clientY).x);
  } else if (drag && drag.id === e.pointerId) {
    const x = api.toCanvas(e.clientX, e.clientY).x;
    world.nudge((x - drag.x) * 1.3);
    drag.x = x;
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return;
  drag = { id: e.pointerId, x: api.toCanvas(e.clientX, e.clientY).x };
  canvas.setPointerCapture(e.pointerId);
});

['pointerup', 'pointercancel'].forEach((type) => canvas.addEventListener(type, () => (drag = null)));
return {};
})();
