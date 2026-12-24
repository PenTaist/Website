const m3 = (() => {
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

const m2 = (() => {
const { store } = m3;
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

const m4 = (() => {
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

const m1 = (() => {
const { audio } = m2;
const { bestScore, saveBest } = m3;
const { onKeys, onSwipe, KEYMAP } = m4;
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

const m5 = (() => {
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

const m6 = (() => {
const SIZE = 4;
const SLIDE = 0.12;
const POP = 0.32;
const SPAWN = 0.2;
const VECTORS = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] };

let nextId = 1;

const makeTile = (value, r, c, delay = 0) => ({
  id: nextId++,
  value,
  shown: value,
  r,
  c,
  fr: r,
  fc: c,
  t: 1,
  pop: 0,
  spawn: delay > 0 ? 1 : 0,
  delay,
  merged: false,
  dying: false,
  into: null,
});

const inside = (r, c) => r >= 0 && c >= 0 && r < SIZE && c < SIZE;

const createBoard = () => {
  let grid = [];
  let tiles = [];
  let events = [];

  const clear = () => {
    grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
    tiles = [];
    events = [];
  };

  const place = (tile) => {
    grid[tile.r][tile.c] = tile;
    tiles.push(tile);
    return tile;
  };

  const spawn = (delay) => {
    const free = [];
    grid.forEach((row, r) => row.forEach((cell, c) => !cell && free.push([r, c])));
    if (!free.length) return null;
    const [r, c] = free[Math.floor(Math.random() * free.length)];
    return place(makeTile(Math.random() < 0.9 ? 2 : 4, r, c, delay));
  };

  clear();

  return {
    get tiles() {
      return tiles;
    },
    get maxValue() {
      return Math.max(2, ...tiles.filter((t) => !t.dying).map((t) => t.value));
    },
    get busy() {
      return tiles.some((t) => t.t < 1);
    },

    reset() {
      clear();
      spawn(0.01);
      spawn(0.2);
    },

    snapshot() {
      return tiles.filter((t) => !t.dying).map((t) => ({ v: t.value, r: t.r, c: t.c }));
    },

    load(cells) {
      clear();
      cells.forEach(({ v, r, c }) => place(makeTile(v, r, c, 0.01)));
    },

    canMove() {
      return grid.some((row, r) =>
        row.some((cell, c) => !cell || grid[r][c + 1]?.value === cell.value || grid[r + 1]?.[c]?.value === cell.value),
      );
    },

    move(direction) {
      const [dr, dc] = VECTORS[direction];
      const rows = [0, 1, 2, 3];
      const cols = [0, 1, 2, 3];
      if (dr > 0) rows.reverse();
      if (dc > 0) cols.reverse();
      tiles.forEach((t) => (t.merged = false));
      let moved = false;
      let gained = 0;
      rows.forEach((r) =>
        cols.forEach((c) => {
          const tile = grid[r][c];
          if (!tile) return;
          let nr = r;
          let nc = c;
          while (inside(nr + dr, nc + dc) && !grid[nr + dr][nc + dc]) {
            nr += dr;
            nc += dc;
          }
          const next = inside(nr + dr, nc + dc) ? grid[nr + dr][nc + dc] : null;
          grid[r][c] = null;
          if (next && next.value === tile.value && !next.merged) {
            Object.assign(tile, { fr: r, fc: c, r: nr + dr, c: nc + dc, t: 0, dying: true, into: next });
            next.value *= 2;
            next.merged = true;
            gained += next.value;
            moved = true;
            return;
          }
          if (nr !== r || nc !== c) {
            Object.assign(tile, { fr: r, fc: c, t: 0 });
            moved = true;
          }
          tile.r = nr;
          tile.c = nc;
          grid[nr][nc] = tile;
        }),
      );
      if (moved) spawn(SLIDE);
      return { moved, gained };
    },

    update(dt) {
      tiles.forEach((tile) => {
        if (tile.delay > 0) {
          tile.delay -= dt;
          return;
        }
        if (tile.spawn > 0) tile.spawn = Math.max(0, tile.spawn - dt / SPAWN);
        if (tile.pop > 0) tile.pop = Math.max(0, tile.pop - dt / POP);
        if (tile.t >= 1) return;
        tile.t = Math.min(1, tile.t + dt / SLIDE);
        if (tile.t < 1 || !tile.dying) return;
        tile.into.shown = tile.into.value;
        tile.into.pop = 1;
        events.push(tile.into);
      });
      tiles = tiles.filter((t) => !(t.dying && t.t >= 1));
    },

    drain() {
      const list = events;
      events = [];
      return list;
    },
  };
};
return { SIZE, SLIDE, createBoard };
})();

const m7 = (() => {
const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

const mix = (a, b, t) => {
  const [A, B] = [parse(a), parse(b)];
  return toHex(A.map((v, i) => v + (B[i] - v) * t));
};

const hsl = (h, s, l) => {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return toHex([f(0) * 255, f(8) * 255, f(4) * 255]);
};

const BASE = [
  ['Silex', '#8d8678'],
  ['Cuivre', '#d2693c'],
  ['Bronze', '#a07b38'],
  ['Fer', '#66768a'],
  ['Acier', '#9fb8d2'],
  ['Argent', '#e4e8ee'],
  ['Or', '#f4c02a'],
  ['Platine', '#b8e4dc'],
  ['Mithril', '#47d1ee'],
  ['Adamantite', '#a85cff'],
  ['Cœur d’étoile', '#ff6f8e'],
];
const BEYOND = ['Étoile filante', 'Nova', 'Comète', 'Aurore', 'Nébuleuse', 'Quasar', 'Infini'];

const cache = new Map();

const tierOf = (value) => Math.round(Math.log2(value)) - 1;

const metalFor = (value) => {
  if (cache.has(value)) return cache.get(value);
  const tier = tierOf(value);
  const beyond = tier >= BASE.length;
  const [name, color] = beyond ? [BEYOND[(tier - BASE.length) % BEYOND.length], hsl((tier * 47) % 360, 0.85, 0.62)] : BASE[tier];
  const luminance = parse(color).reduce((sum, v, i) => sum + v * [0.3, 0.59, 0.11][i], 0);
  const metal = {
    value,
    tier,
    name,
    color,
    glow: tier >= 6,
    dark: luminance > 150,
    pal: {
      o: mix(color, '#000000', 0.68),
      d: mix(color, '#000000', 0.36),
      m: color,
      l: mix(color, '#ffffff', 0.26),
      h: mix(color, '#ffffff', 0.62),
    },
  };
  cache.set(value, metal);
  return metal;
};
return { mix, tierOf, metalFor };
})();

const m8 = (() => {
const { createParticles, rand } = m5;
const COLS = 66;
const ROWS = 46;
const LAYERS = [
  ['#9c1d07', 1],
  ['#e0480e', 0.78],
  ['#ff8a1c', 0.56],
  ['#ffd04a', 0.34],
  ['#fff3b8', 0.15],
];

const createFire = () => {
  const buffer = document.createElement('canvas');
  buffer.width = COLS;
  buffer.height = ROWS;
  const g = buffer.getContext('2d');
  const embers = createParticles(120);
  let carry = 0;

  return {
    embers,
    update(dt, intensity) {
      carry += dt * (4 + intensity * 16);
      while (carry >= 1) {
        carry -= 1;
        embers.emit({
          x: rand(165, 315),
          y: 138,
          count: 1,
          speed: [20, 60],
          angle: [-Math.PI * 0.7, -Math.PI * 0.3],
          life: [1.4, 3],
          size: [2, 3],
          color: ['#ffb347', '#ff7a1a', '#ffd98a'],
          gravity: -6,
          drag: 0.15,
        });
      }
      embers.update(dt);
    },
    draw(ctx, time, intensity, calm) {
      g.clearRect(0, 0, COLS, ROWS);
      const speed = calm ? 0.4 : 1;
      for (let x = 0; x < COLS; x++) {
        const centre = 1 - Math.abs(x - COLS / 2) / (COLS / 2);
        const wobble = 0.72 + 0.28 * Math.sin(time * 8 * speed + x * 0.9) + 0.14 * Math.sin(time * 14 * speed + x * 2.3);
        const height = (5 + 36 * intensity * centre ** 0.8) * wobble;
        LAYERS.forEach(([color, share]) => {
          const h = Math.round(height * share);
          if (h < 1) return;
          g.fillStyle = color;
          g.fillRect(x, ROWS - h, 1, h);
        });
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(buffer, 141, 12, COLS * 3, ROWS * 3);
    },
    drawEmbers(ctx) {
      embers.draw(ctx);
    },
  };
};
return { createFire };
})();

const m10 = (() => {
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

const m9 = (() => {
const { sprite } = m10;
const { mix } = m7;
const W = 480;
const H = 700;
const CELL = 100;
const STEP = 108;
const BX = 28;
const BY = 164;

const WIDTH = 22;
const HEIGHT = 16;

const ingotRows = () => {
  const rows = [];
  for (let y = 0; y < HEIGHT; y++) {
    const top = y < 7;
    const x0 = top ? 4 - Math.floor((y + 1) / 2) : y >= 14 ? 1 : 0;
    const x1 = WIDTH - 1 - x0;
    let row = '';
    for (let x = 0; x < WIDTH; x++) {
      if (x < x0 || x > x1) row += '.';
      else if (x === x0 || x === x1 || y === 0 || y === HEIGHT - 1) row += 'o';
      else if (top) row += y === 1 || x === x0 + 1 ? 'h' : y > 4 && x > x1 - 3 ? 'm' : 'l';
      else if (y === 7) row += 'h';
      else if (x === x0 + 1) row += 'l';
      else if (x >= x1 - 1) row += 'd';
      else row += y < 12 ? 'm' : 'd';
    }
    rows.push(row);
  }
  return rows;
};

const ROWS = ingotRows();

const ingot = (metal) => sprite(ROWS, metal.pal, 4);

const HAMMER = sprite(
  [
    '.oooooooooo.',
    'ohhhhhlllllo',
    'ollllllllddo',
    'oddddddddddo',
    '.oooooooooo.',
    '.....owwo...',
    '.....owwo...',
    '.....owwo...',
    '.....owwo...',
    '.....owwo...',
    '.....oooo...',
  ],
  { o: '#24140d', h: '#eef2f8', l: '#aab6c4', d: '#657080', w: '#a06c3a' },
  3,
);

const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const surface = (dpr) => {
  const canvas = document.createElement('canvas');
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  return [canvas, g];
};

const arch = (g, x, y, w, h) => {
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x, y + 32);
  g.quadraticCurveTo(x, y, x + w / 2, y);
  g.quadraticCurveTo(x + w, y, x + w, y + 32);
  g.lineTo(x + w, y + h);
  g.closePath();
};

const walls = (g) => {
  const rand = rng(7);
  g.fillStyle = '#0d0705';
  g.fillRect(0, 0, W, H);
  for (let y = 0, row = 0; y < H; y += 34, row++) {
    let x = -(row % 2) * 30 - rand() * 20;
    while (x < W) {
      const w = 56 + rand() * 50;
      g.fillStyle = mix('#2a1c14', '#48362b', rand());
      g.fillRect(x + 1, y + 1, w - 2, 32);
      g.fillStyle = 'rgb(255 200 150 / 0.08)';
      g.fillRect(x + 1, y + 1, w - 2, 2);
      g.fillStyle = 'rgb(0 0 0 / 0.28)';
      g.fillRect(x + 1, y + 30, w - 2, 3);
      for (let i = 0; i < 6; i++) {
        g.fillStyle = rand() > 0.5 ? 'rgb(0 0 0 / 0.2)' : 'rgb(255 220 180 / 0.06)';
        g.fillRect(x + 3 + rand() * (w - 8), y + 3 + rand() * 26, 2, 2);
      }
      x += w;
    }
  }
};

const hearth = (g) => {
  const soot = g.createRadialGradient(240, 30, 10, 240, 30, 190);
  soot.addColorStop(0, 'rgb(0 0 0 / 0.65)');
  soot.addColorStop(1, 'rgb(0 0 0 / 0)');
  g.fillStyle = soot;
  g.fillRect(0, 0, W, 200);
  g.fillStyle = '#54402f';
  arch(g, 126, 2, 228, 152);
  g.fill();
  g.strokeStyle = '#7b6350';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#080302';
  arch(g, 140, 12, 200, 142);
  g.fill();
  const inner = g.createRadialGradient(240, 150, 5, 240, 150, 120);
  inner.addColorStop(0, 'rgb(120 40 8 / 0.9)');
  inner.addColorStop(1, 'rgb(20 6 2 / 0)');
  g.fillStyle = inner;
  arch(g, 140, 12, 200, 142);
  g.fill();
};

const anvil = (g) => {
  const points = [
    [8, 598], [472, 598], [472, 612], [440, 626], [384, 634], [364, 652], [376, 672], [424, 686], [434, 700],
    [46, 700], [56, 686], [104, 672], [116, 652], [96, 634], [40, 626], [8, 612],
  ];
  const steel = g.createLinearGradient(0, 598, 0, 700);
  steel.addColorStop(0, '#7a8590');
  steel.addColorStop(0.35, '#3f4851');
  steel.addColorStop(1, '#1d2228');
  g.fillStyle = steel;
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
  g.strokeStyle = '#0c0f12';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = 'rgb(255 255 255 / 0.18)';
  g.fillRect(12, 601, 456, 3);
  g.fillStyle = 'rgb(255 255 255 / 0.06)';
  g.fillRect(124, 640, 6, 40);
  g.fillRect(350, 640, 4, 40);
};

const plate = (g) => {
  const x = BX - 14;
  const y = BY - 14;
  const size = 4 * STEP - 8 + 28;
  const iron = g.createLinearGradient(0, y, 0, y + size);
  iron.addColorStop(0, '#34302d');
  iron.addColorStop(1, '#171412');
  g.fillStyle = iron;
  g.beginPath();
  g.roundRect(x, y, size, size, 12);
  g.fill();
  g.strokeStyle = '#625850';
  g.lineWidth = 3;
  g.stroke();
  [[x + 9, y + 9], [x + size - 9, y + 9], [x + 9, y + size - 9], [x + size - 9, y + size - 9]].forEach(([cx, cy]) => {
    g.fillStyle = '#74695f';
    g.beginPath();
    g.arc(cx, cy, 4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgb(255 255 255 / 0.3)';
    g.fillRect(cx - 2, cy - 2, 2, 2);
  });
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const sx = BX + c * STEP;
      const sy = BY + r * STEP;
      g.fillStyle = '#0c0807';
      g.beginPath();
      g.roundRect(sx, sy, CELL, CELL, 10);
      g.fill();
      const shade = g.createLinearGradient(0, sy, 0, sy + 36);
      shade.addColorStop(0, 'rgb(0 0 0 / 0.65)');
      shade.addColorStop(1, 'rgb(0 0 0 / 0)');
      g.fillStyle = shade;
      g.fillRect(sx, sy, CELL, 36);
      g.strokeStyle = 'rgb(255 190 130 / 0.07)';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(sx + 1, sy + 1, CELL - 2, CELL - 2, 9);
      g.stroke();
    }
  }
};

const ledge = (g) => {
  const rand = rng(21);
  g.fillStyle = '#5b4636';
  g.fillRect(118, 148, 244, 18);
  g.fillStyle = 'rgb(255 220 180 / 0.18)';
  g.fillRect(118, 148, 244, 3);
  g.fillStyle = 'rgb(0 0 0 / 0.4)';
  g.fillRect(118, 162, 244, 4);
  [[190, 140, -0.07], [292, 139, 0.09]].forEach(([x, y, angle]) => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.fillStyle = '#3a2314';
    g.beginPath();
    g.roundRect(-52, -10, 104, 20, 8);
    g.fill();
    g.fillStyle = '#5a3b22';
    g.fillRect(-48, -8, 96, 4);
    g.fillStyle = '#ff7a1a';
    g.fillRect(-50, -2, 6, 6);
    g.restore();
  });
  for (let i = 0; i < 26; i++) {
    g.fillStyle = rand() > 0.5 ? '#ff7a1a' : '#c43a0a';
    g.fillRect(150 + rand() * 180, 142 + rand() * 7, 3, 3);
  }
};

const buildScene = (dpr) => {
  const [back, b] = surface(dpr);
  walls(b);
  hearth(b);
  anvil(b);
  plate(b);
  const [front, f] = surface(dpr);
  ledge(f);
  const [vignette, v] = surface(dpr);
  const shade = v.createRadialGradient(W / 2, H * 0.52, 140, W / 2, H * 0.52, 520);
  shade.addColorStop(0, 'rgb(0 0 0 / 0)');
  shade.addColorStop(1, 'rgb(0 0 0 / 0.62)');
  v.fillStyle = shade;
  v.fillRect(0, 0, W, H);
  return { back, front, vignette };
};
return { W, H, CELL, STEP, BX, BY, ingot, HAMMER, buildScene };
})();

const m11 = (() => {
const { audio, freq } = m2;
const SCALE = ['D3', 'F3', 'G3', 'A3', 'C4', 'D4', 'F4', 'G4', 'A4', 'C5', 'D5', 'F5'];

const sfx = {
  slide() {
    audio.noise({ dur: 0.13, vol: 0.07, filter: 'bandpass', from: 900, to: 300, q: 0.7 });
    audio.tone({ wave: 'sine', from: 110, to: 70, dur: 0.12, vol: 0.08 });
  },
  spawn() {
    audio.tone({ wave: 'triangle', from: 330, to: 440, dur: 0.06, vol: 0.04 });
  },
  blocked() {
    audio.tone({ wave: 'square', from: 120, to: 90, dur: 0.07, vol: 0.05 });
  },
  merge(tier) {
    const f = freq(SCALE[Math.min(tier, SCALE.length - 1)]);
    audio.tone({ wave: 'triangle', from: f, dur: 0.45, vol: 0.15, release: 0.4 });
    audio.tone({ wave: 'sine', from: f * 2.76, dur: 0.3, vol: 0.06, release: 0.28 });
    audio.tone({ wave: 'sine', from: f * 5.4, dur: 0.14, vol: 0.03 });
    audio.noise({ dur: 0.05, vol: 0.1, filter: 'highpass', from: 3000 });
  },
  anvil() {
    audio.tone({ wave: 'sine', from: 95, to: 45, dur: 0.3, vol: 0.32 });
    audio.tone({ wave: 'triangle', from: 1180, dur: 0.7, vol: 0.07, release: 0.6 });
    audio.tone({ wave: 'triangle', from: 1760, dur: 0.5, vol: 0.04, release: 0.4 });
    audio.noise({ dur: 0.08, vol: 0.14, filter: 'highpass', from: 2500 });
  },
  undo() {
    audio.tone({ wave: 'sine', from: 520, to: 140, dur: 0.22, vol: 0.1 });
    audio.noise({ dur: 0.18, vol: 0.05, filter: 'bandpass', from: 300, to: 1400 });
  },
  win() {
    audio.sequence(['D4', 'A4', 'D5', 'F5', 'A5', 'D6'], { wave: 'sawtooth', vol: 0.1, gap: 0.13, dur: 0.3 });
    ['D4', 'F4', 'A4', 'D5'].forEach((note) => audio.tone({ wave: 'triangle', from: note, dur: 1.4, vol: 0.09, release: 1 }));
    this.anvil();
  },
  over() {
    audio.sequence(['A3', 'F3', 'D3', 'A2'], { wave: 'sawtooth', vol: 0.11, gap: 0.24, dur: 0.3 });
    audio.tone({ wave: 'sine', from: 80, to: 30, dur: 0.9, vol: 0.28 });
  },
};
return { sfx };
})();

const m12 = (() => {
const seq = (...parts) =>
  parts
    .map(([note, len]) => (len === 1 ? note : [note, ...Array(len - 1).fill('-')].join(' ')))
    .join(' ');

const bar = (pattern) => pattern.trim().replace(/\s+/g, ' ');

const rest = (n) => Array(n).fill('.').join(' ');

const bass = [
  seq(['D2', 8], ['D2', 4], ['A2', 4]),
  seq(['D2', 8], ['F2', 4], ['A2', 4]),
  seq(['Bb1', 8], ['Bb1', 4], ['F2', 4]),
  seq(['A1', 8], ['A1', 4], ['E2', 4]),
  seq(['G1', 8], ['G1', 4], ['D2', 4]),
  seq(['D2', 8], ['D2', 4], ['A2', 4]),
  seq(['Bb1', 8], ['Bb1', 4], ['F2', 4]),
  seq(['A1', 4], ['A1', 4], ['C#2', 4], ['E2', 4]),
].join(' ');

const chord = (notes) => seq([notes, 16]);

const pad = [
  chord('D3+F3+A3'),
  chord('D3+F3+A3'),
  chord('Bb2+D3+F3'),
  chord('A2+C#3+E3'),
  chord('G2+Bb2+D3'),
  chord('D3+F3+A3'),
  chord('Bb2+D3+F3'),
  chord('A2+C#3+E3'),
].join(' ');

const melody = [
  seq(['.', 4], ['D4', 4], ['F4', 4], ['A4', 4]),
  seq(['G4', 6], ['F4', 2], ['E4', 4], ['D4', 4]),
  seq(['.', 2], ['D4', 2], ['F4', 4], ['Bb4', 4], ['A4', 4]),
  seq(['G4', 4], ['E4', 4], ['C#4', 4], ['.', 4]),
  seq(['D5', 6], ['C5', 2], ['Bb4', 4], ['G4', 4]),
  seq(['A4', 4], ['F4', 4], ['D4', 4], ['F4', 4]),
  seq(['G4', 6], ['F4', 2], ['D4', 4], ['F4', 4]),
  seq(['E4', 8], ['A4', 6], ['.', 2]),
].join(' ');

const march = bar('k . . . . . . . k . . . s . . .');
const fill = bar('k . . . k . . . k . k . s . s s');
const march2 = bar('k . h . . . h . k . h . s . h .');
const drums = [march, march, march, fill, march2, march2, march2, fill].join(' ');

const tink = [
  seq(['D6', 1], [rest(9), 1], ['A5', 1], [rest(5), 1]),
  rest(16),
  rest(16),
  seq(['E6', 1], [rest(15), 1]),
].join(' ');

const forgeSong = {
  bpm: 62,
  steps: 4,
  swing: 0,
  tracks: [
    { wave: 'drums', vol: 0.22, pattern: drums },
    { wave: 'sawtooth', vol: 0.085, gate: 0.95, attack: 0.09, release: 0.25, pattern: bass },
    { wave: 'triangle', vol: 0.1, gate: 1, attack: 0.04, release: 0.2, pattern: bass.replace(/(\w#?b?)(\d)/g, (m, n, o) => `${n}${Number(o) + 1}`) },
    { wave: 'sawtooth', vol: 0.028, gate: 1, attack: 0.5, release: 0.6, detune: 6, pattern: pad },
    { wave: 'triangle', vol: 0.12, gate: 0.95, attack: 0.06, release: 0.3, vibrato: 3, pattern: melody },
    { wave: 'sine', vol: 0.035, gate: 0.2, release: 0.5, pattern: tink },
  ],
};
return { forgeSong };
})();

const m0 = (() => {
const { createShell, audio, KEYMAP } = m1;
const { onSwipe } = m4;
const { store } = m3;
const { createParticles, createFloaters, clamp, lerp, ease, rand } = m5;
const { createBoard, SLIDE } = m6;
const { metalFor, tierOf } = m7;
const { createFire } = m8;
const { buildScene, ingot, HAMMER, W, H, CELL, STEP, BX, BY } = m9;
const { sfx } = m11;
const { forgeSong } = m12;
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
return {};
})();
