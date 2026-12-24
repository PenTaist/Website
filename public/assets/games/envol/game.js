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
const WIDTH = 420;
const HEIGHT = 640;
const GROUND = HEIGHT - 64;
const FLAME_X = 112;
const FLAME_RADIUS = 11;
const PIPE_WIDTH = 56;
const CAP_WIDTH = 76;
const CAP_HEIGHT = 34;
const PIPE_SPACING = 232;
const PIPES_PER_LEVEL = 7;
const GRAVITY = 1150;
const FLAP = -355;
const MEDALS = [
  { name: 'or', min: 40, color: '#ffd25a' },
  { name: 'argent', min: 25, color: '#cfd6e6' },
  { name: 'bronze', min: 10, color: '#c77a3b' },
];
const medalFor = (score) => MEDALS.find((m) => score >= m.min) ?? null;
return { WIDTH, HEIGHT, GROUND, FLAME_X, FLAME_RADIUS, PIPE_WIDTH, CAP_WIDTH, CAP_HEIGHT, PIPE_SPACING, PIPES_PER_LEVEL, GRAVITY, FLAP, MEDALS, medalFor };
})();

const m8 = (() => {
const { sprite, frames } = m5;
const { CAP_WIDTH, CAP_HEIGHT, PIPE_WIDTH } = m7;
const FLAME = { o: '#c2410c', R: '#f97316', Y: '#fbbf24', W: '#fff3c4', k: '#3b1500' };
const TIPS = [
  ['.....oo.....', '.....oo.....', '....oRRo....', '....oRRo....', '...oRRRRo...'],
  ['....oo......', '....oRo.....', '...oRRRo....', '...oRRRo....', '...oRRRRo...'],
  ['......oo....', '.....oRo....', '....oRRRo...', '....oRRRo...', '...oRRRRo...'],
];
const FLAME_BODY = [
  '...oRYYRo...',
  '..oRRYYRRo..',
  '..oRYYYYRo..',
  '.oRRYWWYRRo.',
  '.oRYYWWYYRo.',
  '.oRYkWWkYRo.',
  '.oRYWWWWYRo.',
  '..oRYWWYRo..',
  '..oRRYYRRo..',
  '...ooRRoo...',
  '.....oo.....',
];

const SPARK = { y: '#f6c445', W: '#fff8d0' };
const SPARK_PLUS = ['...yy...', '...yy...', '.yyWWyy.', 'yyWWWWyy', 'yyWWWWyy', '.yyWWyy.', '...yy...', '...yy...'];
const SPARK_CROSS = ['y......y', '.yy..yy.', '..yWWy..', '...WW...', '...WW...', '..yWWy..', '.yy..yy.', 'y......y'];

const LOG = { b: '#3b1f0e', B: '#8a5226', d: '#5e3517', r: '#c68a4a', Y: '#f0c27a' };
const LOG_ROWS = ['..bbbbbbbbb.', '.bBBBBBBBBBr', 'bBBdBBBBdBrY', 'bBBBBBBBBBrY', 'bBdBBBBdBBrY', '.bBBBBBBBBBr', '..bbbbbbbbb.'];

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

const brickTile = () => {
  const c = canvas(PIPE_WIDTH, 32);
  const g = c.getContext('2d');
  g.fillStyle = '#8c3a2a';
  g.fillRect(0, 0, PIPE_WIDTH, 32);
  g.fillStyle = '#5b2218';
  for (let row = 0; row < 4; row++) {
    const y = row * 8;
    g.fillRect(0, y + 7, PIPE_WIDTH, 1);
    const off = row % 2 ? 0 : 14;
    for (let x = off; x < PIPE_WIDTH; x += 28) g.fillRect(x, y, 1, 8);
  }
  g.fillStyle = 'rgba(255, 190, 130, 0.12)';
  for (let row = 0; row < 4; row++) g.fillRect(2 + ((row * 9) % 20), row * 8 + 1, 10, 2);
  const shade = g.createLinearGradient(0, 0, PIPE_WIDTH, 0);
  shade.addColorStop(0, 'rgba(255, 220, 170, 0.22)');
  shade.addColorStop(0.3, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(0.75, 'rgba(0, 0, 0, 0.18)');
  shade.addColorStop(1, 'rgba(0, 0, 20, 0.5)');
  g.fillStyle = shade;
  g.fillRect(0, 0, PIPE_WIDTH, 32);
  return c;
};

const capCanvas = (snowOnTop) => {
  const c = canvas(CAP_WIDTH, CAP_HEIGHT);
  const g = c.getContext('2d');
  const top = snowOnTop ? 8 : 0;
  g.fillStyle = '#6d2a20';
  g.fillRect(0, top, CAP_WIDTH, 26);
  g.fillStyle = '#a8503b';
  g.fillRect(0, top, CAP_WIDTH, 4);
  g.fillStyle = '#3d140e';
  g.fillRect(0, top + 22, CAP_WIDTH, 4);
  g.fillStyle = '#8c3a2a';
  for (let x = 4; x < CAP_WIDTH; x += 18) g.fillRect(x, top + 8, 10, 10);
  if (snowOnTop) {
    g.fillStyle = '#eef4ff';
    g.beginPath();
    g.moveTo(0, 10);
    for (let x = 0; x <= CAP_WIDTH; x += 6) g.lineTo(x, 4 + Math.abs(Math.sin(x * 0.35)) * 4);
    g.lineTo(CAP_WIDTH, 11);
    g.fill();
    g.fillStyle = '#b9c9ee';
    g.fillRect(0, 9, CAP_WIDTH, 2);
  } else {
    g.fillStyle = '#d9e8ff';
    for (let x = 6; x < CAP_WIDTH - 4; x += 11) {
      const len = 4 + ((x * 7) % 6);
      g.beginPath();
      g.moveTo(x - 3, 26);
      g.lineTo(x + 3, 26);
      g.lineTo(x, 26 + len);
      g.fill();
    }
  }
  return c;
};

const sprites = {
  flame: frames(TIPS.map((tip) => [...tip, ...FLAME_BODY]), FLAME, 3),
  spark: frames([SPARK_PLUS, SPARK_CROSS], SPARK, 3),
  log: sprite(LOG_ROWS, LOG, 3),
  brick: brickTile(),
  capUp: capCanvas(true),
  capDown: capCanvas(false),
};
return { sprites };
})();

const m9 = (() => {
const { rand, randInt } = m6;
const { WIDTH, HEIGHT, GROUND } = m7;
const TILE = 840;
const TAU = Math.PI * 2;

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

const ridge = (x, base, parts) => parts.reduce((sum, [amp, k, phase]) => sum + amp * Math.sin((TAU * k * x) / TILE + phase), base);

const skyLayer = () => {
  const c = canvas(WIDTH, HEIGHT);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, HEIGHT);
  grad.addColorStop(0, '#060a1d');
  grad.addColorStop(0.5, '#14224d');
  grad.addColorStop(0.85, '#2c3566');
  grad.addColorStop(1, '#4a3a5e');
  g.fillStyle = grad;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  const glow = g.createRadialGradient(WIDTH * 0.72, 105, 4, WIDTH * 0.72, 105, 150);
  glow.addColorStop(0, 'rgba(210, 225, 255, 0.4)');
  glow.addColorStop(1, 'rgba(210, 225, 255, 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, WIDTH, 300);
  g.fillStyle = '#f2f5ff';
  g.beginPath();
  g.arc(WIDTH * 0.72, 105, 28, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(150, 165, 205, 0.55)';
  [[-9, -6, 6], [8, 4, 8], [-4, 12, 4], [10, -10, 3]].forEach(([dx, dy, r]) => {
    g.beginPath();
    g.arc(WIDTH * 0.72 + dx, 105 + dy, r, 0, TAU);
    g.fill();
  });
  g.fillStyle = '#14224d';
  g.beginPath();
  g.arc(WIDTH * 0.72 + 14, 105 - 4, 24, 0, TAU);
  g.globalAlpha = 0.18;
  g.fill();
  return c;
};

const mountainLayer = () => {
  const h = 280;
  const c = canvas(TILE, h);
  const g = c.getContext('2d');
  const parts = [[48, 2, 1], [32, 5, 2], [14, 11, 0.5]];
  g.fillStyle = '#1d2a5a';
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x <= TILE; x += 4) g.lineTo(x, h - ridge(x, 120, parts));
  g.lineTo(TILE, h);
  g.fill();
  g.fillStyle = '#b4c4f0';
  for (let x = 0; x < TILE; x += 4) {
    const peak = ridge(x, 120, parts);
    if (peak > 135) g.fillRect(x, h - peak, 4, (peak - 135) * 0.55 + 2);
  }
  return c;
};

const pine = (g, x, base, size) => {
  g.fillStyle = '#0d1636';
  for (let i = 0; i < 3; i++) {
    const w = size * (1 - i * 0.22);
    const y = base - size * 0.7 * i * 0.8;
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.lineTo(x + w / 2, y);
    g.lineTo(x, y - size * 0.7);
    g.fill();
  }
  g.fillStyle = '#c8d6f5';
  g.fillRect(x - 1, base - size * 1.9, 2, 2);
};

const hillLayer = () => {
  const h = 200;
  const c = canvas(TILE, h);
  const g = c.getContext('2d');
  const parts = [[22, 3, 0.4], [12, 7, 2.2]];
  g.fillStyle = '#121b43';
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x <= TILE; x += 4) g.lineTo(x, h - ridge(x, 70, parts));
  g.lineTo(TILE, h);
  g.fill();
  g.fillStyle = '#dbe6ff';
  for (let x = 0; x < TILE; x += 4) g.fillRect(x, h - ridge(x, 70, parts), 4, 3);
  for (let x = 20; x < TILE; x += 38 + ((x * 13) % 22)) {
    const base = h - ridge(x, 70, parts) + 6;
    const size = 20 + ((x * 7) % 14);
    [-TILE, 0, TILE].forEach((off) => pine(g, x + off, base, size));
  }
  return c;
};

const house = (g, x, base, w, h, lit) => {
  g.fillStyle = '#1b1f45';
  g.fillRect(x, base - h, w, h);
  g.fillStyle = '#232857';
  g.fillRect(x + w - 4, base - h, 4, h);
  g.fillStyle = '#1b1f45';
  g.beginPath();
  g.moveTo(x - 6, base - h);
  g.lineTo(x + w / 2, base - h - w * 0.45);
  g.lineTo(x + w + 6, base - h);
  g.fill();
  g.fillStyle = '#e8f0ff';
  g.beginPath();
  g.moveTo(x - 7, base - h + 2);
  g.lineTo(x + w / 2, base - h - w * 0.45 - 2);
  g.lineTo(x + w + 7, base - h + 2);
  g.lineTo(x + w + 7, base - h - 3);
  g.lineTo(x + w / 2, base - h - w * 0.45 - 6);
  g.lineTo(x - 7, base - h - 3);
  g.fill();
  g.fillStyle = '#10142f';
  g.fillRect(x + w * 0.7, base - h - w * 0.5, 7, 16);
  g.fillStyle = '#e8f0ff';
  g.fillRect(x + w * 0.7 - 1, base - h - w * 0.5 - 2, 9, 3);
  const cols = Math.max(1, Math.floor(w / 18));
  for (let i = 0; i < cols; i++) {
    const wx = x + 6 + i * ((w - 12) / cols) + 2;
    const wy = base - h + 8;
    if (!lit[i % lit.length]) {
      g.fillStyle = '#2b3166';
      g.fillRect(wx, wy, 8, 10);
      continue;
    }
    const glow = g.createRadialGradient(wx + 4, wy + 5, 1, wx + 4, wy + 5, 18);
    glow.addColorStop(0, 'rgba(255, 190, 90, 0.5)');
    glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
    g.fillStyle = glow;
    g.fillRect(wx - 14, wy - 13, 36, 36);
    g.fillStyle = '#ffc468';
    g.fillRect(wx, wy, 8, 10);
    g.fillStyle = '#7a4318';
    g.fillRect(wx + 3, wy, 2, 10);
    g.fillRect(wx, wy + 4, 8, 1);
  }
};

const houseLayer = () => {
  const h = 160;
  const c = canvas(TILE, h);
  const g = c.getContext('2d');
  g.fillStyle = '#10142f';
  g.fillRect(0, h - 22, TILE, 22);
  g.fillStyle = '#e8f0ff';
  g.fillRect(0, h - 24, TILE, 3);
  const count = 7;
  for (let i = 0; i < count; i++) {
    const w = randInt(40, 62);
    const x = 12 + i * (TILE / count) + randInt(0, 22);
    house(g, x, h - 20, w, randInt(30, 52), [Math.random() > 0.3, Math.random() > 0.5, Math.random() > 0.4]);
  }
  return c;
};

const roofLayer = () => {
  const c = canvas(TILE, 120);
  const g = c.getContext('2d');
  const w = 105;
  for (let i = 0; i < TILE / w; i++) {
  [-TILE, 0, TILE].forEach((off) => {
    const x = i * w + off;
    const apex = 120 - 64 + ((i * 11) % 10);
    g.fillStyle = '#0b1029';
    g.beginPath();
    g.moveTo(x - 20, 120);
    g.lineTo(x + w / 2, apex);
    g.lineTo(x + w + 20, 120);
    g.fill();
    g.fillStyle = '#eaf1ff';
    g.beginPath();
    g.moveTo(x - 20, 120);
    g.lineTo(x + w / 2, apex);
    g.lineTo(x + w + 20, 120);
    g.lineTo(x + w + 20, 120 - 8);
    g.lineTo(x + w / 2, apex + 12);
    g.lineTo(x - 20, 120 - 8);
    g.fill();
    g.fillStyle = '#c3d3f4';
    g.beginPath();
    g.moveTo(x - 20, 120);
    g.lineTo(x + w / 2, apex + 10);
    g.lineTo(x + w / 2, apex + 18);
    g.lineTo(x - 14, 120);
    g.fill();
    g.fillStyle = '#ffc468';
    g.fillRect(x + w / 2 - 6, 120 - 38, 12, 14);
    g.fillStyle = '#7a4318';
    g.fillRect(x + w / 2 - 1, 120 - 38, 2, 14);
  });
  }
  return c;
};

const stripImage = (top, mid) => {
  const c = canvas(8, 220);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 220);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(0.25, mid);
  grad.addColorStop(0.6, top);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 8, 220);
  return c;
};

const createWorld = (reduced) => {
  const sky = skyLayer();
  const layers = [
    { img: mountainLayer(), factor: 0.04, y: GROUND - 250 },
    { img: hillLayer(), factor: 0.1, y: GROUND - 150 },
    { img: houseLayer(), factor: 0.28, y: GROUND - 120 },
  ];
  const roofs = roofLayer();
  const stars = Array.from({ length: 90 }, () => ({ x: rand(0, WIDTH), y: rand(0, GROUND - 200), r: rand(0.6, 1.6), p: rand(0, TAU), s: rand(1, 3) }));
  const flakes = Array.from({ length: reduced ? 50 : 110 }, () => ({
    x: rand(0, WIDTH),
    y: rand(0, HEIGHT),
    r: rand(0.8, 2.6),
    vy: rand(18, 55),
    p: rand(0, TAU),
  }));
  const auroraStrips = [stripImage('rgba(90, 255, 170, 0.9)', 'rgba(60, 200, 160, 0.5)'), stripImage('rgba(170, 120, 255, 0.8)', 'rgba(110, 90, 220, 0.4)')];
  const aurora = { time: 0, next: rand(8, 16), life: 0 };
  let shooting = null;
  let nextShoot = rand(4, 9);
  let offset = 0;
  let clock = 0;

  const drawTile = (ctx, img, off, y) => {
    const x = -(off % TILE);
    ctx.drawImage(img, x, y);
    ctx.drawImage(img, x + TILE, y);
  };

  return {
    update(dt, speed, wind = 0) {
      clock += dt;
      offset += speed * dt;
      flakes.forEach((f) => {
        f.p += dt;
        f.y += (f.vy + wind * 0.4) * dt * (0.6 + f.r * 0.3);
        f.x += (Math.sin(f.p * 1.3) * 12 - speed * 0.25) * dt * (0.5 + f.r * 0.3);
        if (f.y > HEIGHT) {
          f.y = -4;
          f.x = rand(0, WIDTH);
        }
        if (f.y < -10) f.y = HEIGHT;
        if (f.x < -4) f.x = WIDTH + 4;
        if (f.x > WIDTH + 4) f.x = -4;
      });
      if (aurora.life > 0) aurora.life -= dt;
      else if ((aurora.next -= dt) <= 0) {
        aurora.life = rand(9, 14);
        aurora.total = aurora.life;
        aurora.next = rand(26, 42);
      }
      aurora.time += dt;
      if (shooting) {
        shooting.x += shooting.vx * dt;
        shooting.y += shooting.vy * dt;
        shooting.life -= dt;
        if (shooting.life <= 0) shooting = null;
      } else if ((nextShoot -= dt) <= 0) {
        shooting = { x: rand(WIDTH * 0.3, WIDTH), y: rand(10, 160), vx: -rand(260, 380), vy: rand(80, 140), life: 0.9 };
        nextShoot = rand(7, 16);
      }
    },
    drawBack(ctx) {
      ctx.drawImage(sky, 0, 0);
      stars.forEach((s) => {
        ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(clock * s.s * 0.6 + s.p));
        ctx.fillStyle = '#fff';
        ctx.fillRect(s.x, s.y, s.r, s.r);
      });
      ctx.globalAlpha = 1;
      if (aurora.life > 0) {
        const env = Math.min(1, aurora.life, aurora.total - aurora.life) * 0.3;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, env) * 0.55;
        const n = 42;
        for (let k = 0; k < n; k++) {
          const x = (k * WIDTH) / n;
          const y = 70 + Math.sin(k * 0.35 + aurora.time * 0.5) * 34 + Math.sin(k * 0.13 - aurora.time * 0.3) * 24;
          const tall = 150 + Math.sin(k * 0.5 + aurora.time * 0.8) * 40;
          ctx.drawImage(auroraStrips[k % 7 < 5 ? 0 : 1], x, y, WIDTH / n + 1, tall);
        }
        ctx.restore();
      }
      if (shooting) {
        const { x, y, vx, vy, life } = shooting;
        const grad = ctx.createLinearGradient(x, y, x - vx * 0.18, y - vy * 0.18);
        grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, life * 2)})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - vx * 0.18, y - vy * 0.18);
        ctx.stroke();
      }
      layers.forEach(({ img, factor, y }) => drawTile(ctx, img, offset * factor, y));
    },
    drawRoofs(ctx) {
      drawTile(ctx, roofs, offset, GROUND - 56);
      ctx.fillStyle = '#0b1029';
      ctx.fillRect(0, GROUND + 60, WIDTH, HEIGHT - GROUND - 60);
    },
    drawSnow(ctx, front) {
      ctx.fillStyle = '#fff';
      flakes.forEach((f) => {
        if (f.r >= 1.6 !== front) return;
        ctx.globalAlpha = front ? 0.85 : 0.55;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, TAU);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    },
  };
};
return { createWorld };
})();

const m10 = (() => {
const drawMedal = (ctx, x, y, medal, time) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.moveTo(-18, -44);
  ctx.lineTo(-4, -44);
  ctx.lineTo(8, 0);
  ctx.lineTo(-6, 0);
  ctx.fill();
  ctx.fillStyle = '#2b6cb0';
  ctx.beginPath();
  ctx.moveTo(18, -44);
  ctx.lineTo(4, -44);
  ctx.lineTo(-8, 0);
  ctx.lineTo(6, 0);
  ctx.fill();

  const grad = ctx.createRadialGradient(-8, -8, 2, 0, 0, 30);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.35, medal.color);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.6)');
  ctx.fillStyle = medal.color;
  ctx.beginPath();
  ctx.arc(0, 8, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = grad;
  ctx.globalAlpha = 0.6;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 8, 21, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 7 : 16;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r, 8 + Math.sin(a) * r);
  }
  ctx.fill();

  const shine = ((time * 0.6) % 2) * 80 - 40;
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 8, 28, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.transform(1, 0, -0.5, 1, 0, 0);
  ctx.fillRect(shine, -30, 8, 80);
  ctx.restore();
  ctx.restore();
};
return { drawMedal };
})();

const m11 = (() => {
const { audio } = m2;
const sfx = {
  flap() {
    audio.tone({ wave: 'triangle', from: 330, to: 560, dur: 0.08, vol: 0.09 });
    audio.noise({ dur: 0.07, vol: 0.05, filter: 'highpass', from: 4500 });
  },
  point() {
    audio.tone({ wave: 'sine', from: 'B5', dur: 0.14, vol: 0.07, release: 0.12 });
  },
  spark() {
    audio.sequence(['E6', 'B6'], { wave: 'sine', gap: 0.06, vol: 0.12 });
  },
  log() {
    audio.sequence(['G5', 'B5', 'E6', 'G6'], { wave: 'triangle', gap: 0.06, vol: 0.14 });
  },
  shield() {
    audio.sequence(['E5', 'G5', 'B5', 'E6', 'G6', 'B6'], { wave: 'sine', gap: 0.05, vol: 0.12 });
    audio.noise({ dur: 0.4, vol: 0.05, filter: 'highpass', from: 6000 });
  },
  shieldBreak() {
    audio.noise({ dur: 0.3, vol: 0.18, filter: 'highpass', from: 5000, to: 2000 });
    audio.tone({ wave: 'sine', from: 'E6', to: 'E5', dur: 0.3, vol: 0.12 });
  },
  hit() {
    audio.noise({ dur: 0.45, vol: 0.2, filter: 'lowpass', from: 1400, to: 100 });
    audio.tone({ wave: 'sawtooth', from: 220, to: 55, dur: 0.35, vol: 0.14 });
  },
  gust() {
    audio.noise({ dur: 1.4, vol: 0.07, filter: 'bandpass', from: 400, to: 1800, q: 0.7 });
  },
  level() {
    audio.sequence(['E5', 'G5', 'B5', 'E6'], { wave: 'sine', gap: 0.1, vol: 0.14 });
    audio.sequence(['E6', 'B6'], { wave: 'sine', gap: 0.2, vol: 0.06 });
  },
  gameOver(medal) {
    audio.sequence(['E5', 'B4', 'G4', 'E4', 'B3'], { wave: 'triangle', gap: 0.17, vol: 0.16, dur: 0.3 });
    if (!medal) return;
    const notes = { bronze: ['E5', 'G5'], argent: ['E5', 'G5', 'B5'], or: ['E5', 'G5', 'B5', 'E6', 'G6'] }[medal.name];
    setTimeout(() => audio.sequence(notes, { wave: 'sine', gap: 0.12, vol: 0.15, dur: 0.4 }), 1100);
  },
};
return { sfx };
})();

const m12 = (() => {
const CHORD = {
  Em: 'E3 . G3+B3 . G3+B3 .',
  D: 'D3 . F#3+A3 . F#3+A3 .',
  C: 'C3 . E3+G3 . E3+G3 .',
  Am: 'A2 . C3+E3 . C3+E3 .',
  G: 'G2 . B2+D3 . B2+D3 .',
  B7: 'B2 . D#3+F#3 . D#3+F#3 .',
};

const PROGRESSION = ['Em', 'D', 'C', 'Em', 'C', 'Am', 'G', 'Em', 'G', 'Em', 'D', 'G', 'Em', 'D', 'B7', 'Em'];

const MELODY = [
  'B4 . E5 . G5 .',
  'F#5 . E5 . D5 .',
  'E5 . B4 . C5 .',
  'B4 - - - . .',
  'C5 . E5 . G5 .',
  'A5 . G5 . F#5 .',
  'G5 . E5 . F#5 .',
  'E5 - - - . .',
  'G5 . B5 . A5 .',
  'G5 . F#5 . E5 .',
  'D5 . F#5 . A5 .',
  'G5 - - - . .',
  'B5 . A5 . G5 .',
  'F#5 . G5 . A5 .',
  'B4 . D5 . F#5 .',
  'E5 - - - - .',
];

const BELLS = PROGRESSION.map((_, i) => (i % 4 === 3 ? 'E6 . . B5 . G5' : i % 2 ? '. . . . . .' : 'B5 . . . . .'));

const build = (bpm) => ({
  bpm,
  steps: 2,
  tracks: [
    { wave: 'triangle', vol: 0.15, gate: 0.55, attack: 0.004, release: 0.2, pattern: MELODY.join(' ') },
    { wave: 'sine', vol: 0.07, gate: 0.9, attack: 0.004, release: 0.35, detune: 6, pattern: MELODY.join(' ').replace(/(\d)/g, (d) => String(Number(d) + 1)) },
    { wave: 'triangle', vol: 0.12, gate: 0.5, release: 0.15, pattern: PROGRESSION.map((c) => CHORD[c]).join(' ') },
    { wave: 'sine', vol: 0.05, gate: 1, release: 0.7, pattern: BELLS.join(' ') },
    { wave: 'drums', vol: 0.07, pattern: 'kh . h . h .' },
  ],
});

const songs = { calm: build(126), lively: build(150) };
return { songs };
})();

const m0 = (() => {
const { createGame } = m1;
const { drawSprite } = m5;
const { createParticles, createFloaters, rand, clamp } = m6;
const { WIDTH, HEIGHT, GROUND, FLAME_X, FLAME_RADIUS, PIPE_WIDTH, CAP_WIDTH, CAP_HEIGHT, PIPE_SPACING, PIPES_PER_LEVEL, GRAVITY, FLAP, medalFor } = m7;
const { sprites } = m8;
const { createWorld } = m9;
const { drawMedal } = m10;
const { sfx } = m11;
const { songs } = m12;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const shake = (api, amount, time) => !reduced && api.shake(amount, time);
const flash = (api, color, time) => api.flash(color, reduced ? time / 4 : time);
const world = createWorld(reduced);
const embers = createParticles(260);
const smoke = createParticles(200);
const fx = createParticles(300);
const floaters = createFloaters();
const FONT = '"Fraunces", Georgia, serif';
document.fonts?.load('800 16px "Fraunces"');

const MEDAL_TITLES = { or: 'Médaille d’or', argent: 'Médaille d’argent', bronze: 'Médaille de bronze' };

let s = null;
let brick = null;
let clock = 0;

const level = () => 1 + Math.floor(s.passed / PIPES_PER_LEVEL);
const speed = () => Math.min(205, 125 + 9 * (level() - 1));
const gapSize = () => Math.max(138, 200 - 8 * (level() - 1));
const gapY = (pipe) => pipe.baseY + Math.sin(clock * pipe.freq + pipe.phase) * pipe.amp;

const reset = () => {
  s = {
    x: FLAME_X,
    y: HEIGHT * 0.4,
    vy: 0,
    flap: 0,
    pipes: [],
    items: [],
    passed: 0,
    lastLevel: 1,
    shield: false,
    invuln: 0,
    dead: 0,
    medal: null,
    nextX: WIDTH + 90,
    lastGap: HEIGHT * 0.4,
    gust: { state: null, dir: 1, time: 0, next: rand(10, 16), streaks: [] },
    trail: 0,
  };
  [embers, smoke, fx].forEach((p) => p.clear());
  floaters.clear();
};

const spawnPipe = () => {
  const gap = gapSize();
  const amp = level() >= 4 ? Math.min(46, 14 * (level() - 3)) : 0;
  const margin = gap / 2 + 70 + amp;
  const baseY = clamp(s.lastGap + rand(-150, 150), margin, GROUND - margin);
  s.pipes.push({ x: s.nextX, baseY, gap, amp, freq: rand(0.9, 1.5), phase: rand(0, 6.28), passed: false, smokeTimer: rand(0, 0.2) });
  const mid = { x: s.nextX - PIPE_SPACING / 2 + PIPE_WIDTH / 2, y: (s.lastGap + baseY) / 2 };
  const roll = Math.random();
  if (roll < 0.04 && !s.shield && s.passed >= 3) s.items.push({ ...mid, kind: 'shield' });
  else if (roll < 0.14) s.items.push({ ...mid, kind: 'log' });
  else if (roll < 0.62) s.items.push({ ...mid, kind: 'spark' });
  s.lastGap = baseY;
  s.nextX += PIPE_SPACING;
};

const flap = () => {
  if (s.dead) return;
  s.vy = FLAP;
  s.flap = 1;
  sfx.flap();
  fx.emit({ x: s.x - 6, y: s.y + 14, count: 5, angle: [Math.PI * 0.6, Math.PI * 0.9], speed: [40, 110], life: [0.25, 0.5], size: [2, 3], color: ['#ffd27a', '#ff9d3d'], shape: 'circle' });
};

const hit = (api, cause) => {
  if (s.invuln > 0) return false;
  if (s.shield) {
    s.shield = false;
    s.invuln = 1.3;
    s.vy = cause === 'ground' ? -420 : -240;
    fx.emit({ x: s.x, y: s.y, count: 26, speed: [60, 220], life: [0.4, 0.9], size: [2, 4], color: ['#bfe6ff', '#ffffff', '#7cc4ff'], gravity: 260 });
    shake(api, 5, 0.25);
    flash(api, '#9ad8ff', 0.15);
    sfx.shieldBreak();
    return true;
  }
  s.dead = 0.9;
  s.vy = -170;
  s.medal = medalFor(api.ui.score);
  fx.emit({ x: s.x, y: s.y, count: 36, speed: [60, 260], life: [0.5, 1.2], size: [2, 5], color: ['#ff9d3d', '#ffd27a', '#8a8fa8'], gravity: 300 });
  shake(api, 9, 0.4);
  flash(api, '#ffffff', 0.12);
  api.audio.stopMusic();
  sfx.hit();
  return true;
};

const overlapsRect = (cx, cy, x, y, w, h) => {
  const nx = clamp(cx, x, x + w);
  const ny = clamp(cy, y, y + h);
  return (cx - nx) ** 2 + (cy - ny) ** 2 < FLAME_RADIUS ** 2;
};

const pipeBounds = (pipe) => {
  const top = gapY(pipe) - pipe.gap / 2;
  const bottom = gapY(pipe) + pipe.gap / 2;
  return [
    [pipe.x, -40, PIPE_WIDTH, top + 40],
    [pipe.x - (CAP_WIDTH - PIPE_WIDTH) / 2, top - CAP_HEIGHT, CAP_WIDTH, CAP_HEIGHT],
    [pipe.x, bottom, PIPE_WIDTH, HEIGHT],
    [pipe.x - (CAP_WIDTH - PIPE_WIDTH) / 2, bottom, CAP_WIDTH, 26],
  ];
};

const updateGust = (dt) => {
  const g = s.gust;
  g.streaks.forEach((st) => {
    st.x -= 650 * dt;
    st.y += g.dir * 220 * dt;
  });
  g.streaks = g.streaks.filter((st) => st.x > -80);
  if (!g.state) {
    if (level() >= 2 && (g.next -= dt) <= 0) {
      g.state = 'warn';
      g.time = 1.3;
      g.dir = Math.random() > 0.5 ? 1 : -1;
      sfx.gust();
    }
    return 0;
  }
  g.time -= dt;
  if (g.state === 'warn' && g.time <= 0) {
    g.state = 'blow';
    g.time = 2.2;
  } else if (g.state === 'blow') {
    if (!reduced && Math.random() < dt * 30) g.streaks.push({ x: WIDTH + 20, y: rand(0, GROUND), len: rand(40, 100) });
    if (g.time <= 0) {
      g.state = null;
      g.next = rand(8, 14);
    }
    return g.dir * 300 * Math.sin((Math.PI * (2.2 - g.time)) / 2.2);
  }
  return 0;
};

const collect = (api, item) => {
  const labels = { spark: ['+2', 2, '#ffe08a'], log: ['+5', 5, '#ffb347'] };
  if (item.kind === 'shield') {
    s.shield = true;
    floaters.add('Bouclier', item.x, item.y - 10, { color: '#bfe6ff', size: 16, font: FONT });
    sfx.shield();
  } else {
    const [text, points, color] = labels[item.kind];
    api.ui.addScore(points);
    floaters.add(text, item.x, item.y - 10, { color, size: 16, font: FONT });
    if (item.kind === 'spark') sfx.spark();
    else sfx.log();
  }
  fx.emit({ x: item.x, y: item.y, count: 14, speed: [40, 150], life: [0.3, 0.7], size: [2, 4], color: item.kind === 'shield' ? ['#bfe6ff', '#fff'] : ['#ffe08a', '#fff3c4', '#ffb347'], shape: 'circle' });
};

const emitEmbers = (dt, v) => {
  s.trail -= dt;
  if (s.trail > 0) return;
  s.trail = 0.035;
  embers.emit({ x: s.x - 8, y: s.y + 12, count: 1, angle: [Math.PI * 0.8, Math.PI * 1.15], speed: [20, 70 + v * 0.2], life: [0.45, 0.95], size: [2, 4], color: ['#ffd27a', '#ff9d3d', '#ff6a1f'], gravity: -35, shape: 'circle' });
};

const update = (dt, api) => {
  clock += dt;
  s.flap = Math.max(0, s.flap - dt * 5);
  s.invuln = Math.max(0, s.invuln - dt);
  [embers, smoke, fx, floaters].forEach((p) => p.update(dt));

  if (s.dead) {
    s.dead -= dt;
    s.vy = Math.min(s.vy + GRAVITY * dt, 620);
    s.y = Math.min(s.y + s.vy * dt, GROUND - FLAME_RADIUS);
    world.update(dt, 20);
    if (s.dead <= 0) api.over(s.medal ? MEDAL_TITLES[s.medal.name] : 'La flamme s’éteint');
    return;
  }

  const v = speed();
  const wind = updateGust(dt);
  s.vy = Math.min(s.vy + (GRAVITY + wind) * dt, 560);
  s.y += s.vy * dt;
  if (s.y < FLAME_RADIUS + 4) {
    s.y = FLAME_RADIUS + 4;
    s.vy = Math.max(s.vy, 0);
  }

  s.nextX -= v * dt;
  s.pipes.forEach((p) => {
    p.x -= v * dt;
    if ((p.smokeTimer -= dt) <= 0) {
      p.smokeTimer = 0.16;
      const bottom = gapY(p) + p.gap / 2;
      smoke.emit({ x: p.x + PIPE_WIDTH / 2 + rand(-8, 8), y: bottom - 6, count: 1, angle: [Math.PI, Math.PI], speed: [v * 0.95, v * 1.05], life: [1.4, 2.2], size: [8, 16], color: 'rgba(205, 215, 240, 0.38)', gravity: -48, shape: 'circle' });
    }
    if (!p.passed && p.x + PIPE_WIDTH < s.x) {
      p.passed = true;
      s.passed += 1;
      api.ui.addScore(1);
      sfx.point();
    }
  });
  s.items.forEach((it) => {
    it.x -= v * dt;
  });
  s.pipes = s.pipes.filter((p) => p.x > -CAP_WIDTH);
  s.items = s.items.filter((it) => it.x > -30);
  while (s.nextX < WIDTH + 90) spawnPipe();

  if (level() > s.lastLevel) {
    s.lastLevel = level();
    floaters.add(`Niveau ${level()}`, WIDTH / 2, 190, { color: '#ffe08a', size: 24, life: 1.8, rise: 24, font: FONT });
    sfx.level();
    if (level() === 5) api.audio.playMusic(songs.lively);
  }

  s.items = s.items.filter((it) => {
    if (Math.hypot(it.x - s.x, it.y - s.y) > 24) return true;
    collect(api, it);
    return false;
  });

  emitEmbers(dt, v);

  if (s.y + FLAME_RADIUS >= GROUND) {
    s.y = GROUND - FLAME_RADIUS;
    if (!hit(api, 'ground')) s.vy = 0;
    return;
  }
  const crashed = s.pipes.some((p) => pipeBounds(p).some((rect) => overlapsRect(s.x, s.y, ...rect)));
  if (crashed) hit(api, 'pipe');
  world.update(dt, v, wind);
};

const idle = (dt, api) => {
  clock += dt;
  [embers, smoke, fx, floaters].forEach((p) => p.update(dt));
  world.update(dt, api.state === 'over' ? 30 : 38);
  if (api.state === 'paused') return;
  if (api.state === 'ready') {
    s.x = WIDTH / 2;
    s.y = 190 + Math.sin(clock * 1.8) * 12;
    s.vy = Math.cos(clock * 1.8) * 40;
    emitEmbers(dt, 0);
  }
};

const onAction = (action) => {
  if (action === 'action' || action === 'up' || action === 'tap') flap();
};

const drawPipe = (ctx, p) => {
  const top = gapY(p) - p.gap / 2;
  const bottom = gapY(p) + p.gap / 2;
  brick ??= ctx.createPattern(sprites.brick, 'repeat');
  const capX = -(CAP_WIDTH - PIPE_WIDTH) / 2;
  ctx.save();
  ctx.translate(p.x, top);
  ctx.fillStyle = brick;
  ctx.fillRect(0, -top - 40, PIPE_WIDTH, top + 40 - CAP_HEIGHT + 8);
  ctx.drawImage(sprites.capDown, capX, -CAP_HEIGHT);
  ctx.restore();
  ctx.save();
  ctx.translate(p.x, bottom);
  ctx.fillStyle = brick;
  ctx.fillRect(0, 26, PIPE_WIDTH, HEIGHT - bottom);
  ctx.drawImage(sprites.capUp, capX, -8);
  ctx.restore();
};

const drawItem = (ctx, it) => {
  const bob = Math.sin(clock * 3 + it.x * 0.05) * 4;
  const glow = ctx.createRadialGradient(it.x, it.y + bob, 1, it.x, it.y + bob, 30);
  const color = it.kind === 'shield' ? '150, 215, 255' : '255, 190, 80';
  glow.addColorStop(0, `rgba(${color}, 0.5)`);
  glow.addColorStop(1, `rgba(${color}, 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(it.x - 30, it.y + bob - 30, 60, 60);
  if (it.kind === 'spark') drawSprite(ctx, sprites.spark[Math.floor(clock * 6) % 2], it.x, it.y + bob, { rotation: Math.sin(clock * 2) * 0.3 });
  else if (it.kind === 'log') drawSprite(ctx, sprites.log, it.x, it.y + bob, { rotation: -0.25 });
  else {
    ctx.save();
    ctx.translate(it.x, it.y + bob);
    ctx.strokeStyle = 'rgba(190, 230, 255, 0.95)';
    ctx.fillStyle = 'rgba(150, 210, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillRect(-7, -8, 3, 3);
    ctx.restore();
  }
};

const drawFlame = (ctx, api) => {
  const x = s.x;
  const dead = s.dead > 0;
  const frame = [0, 1, 0, 2][Math.floor(clock * 12) % 4];
  const tilt = clamp(s.vy / 900, -0.4, 0.55);
  const stretch = 1 + s.flap * 0.22;
  const blink = s.invuln > 0 && Math.floor(clock * 14) % 2 === 0;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(x, s.y, 4, x, s.y, 110);
  halo.addColorStop(0, `rgba(255, 170, 70, ${dead ? 0.12 : 0.42})`);
  halo.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - 110, s.y - 110, 220, 220);
  ctx.restore();

  ctx.save();
  ctx.translate(x, s.y);
  ctx.rotate(tilt);
  ctx.scale(1 / stretch, stretch);
  drawSprite(ctx, sprites.flame[frame], 0, -4, { alpha: blink ? 0.4 : dead ? 0.55 : 1 });
  ctx.restore();

  if (s.shield) {
    ctx.save();
    ctx.translate(x, s.y);
    const pulse = 1 + Math.sin(clock * 6) * 0.04;
    ctx.strokeStyle = 'rgba(190, 230, 255, 0.9)';
    ctx.fillStyle = 'rgba(150, 210, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 29 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.fillRect(-16, -18, 4, 4);
    ctx.restore();
  }
};

const drawGust = (ctx) => {
  const g = s.gust;
  ctx.save();
  ctx.strokeStyle = 'rgba(220, 235, 255, 0.4)';
  ctx.lineWidth = 2;
  g.streaks.forEach((st) => {
    ctx.beginPath();
    ctx.moveTo(st.x, st.y);
    ctx.lineTo(st.x + st.len, st.y - g.dir * st.len * 0.3);
    ctx.stroke();
  });
  if (g.state === 'warn' && Math.floor(clock * 6) % 2 === 0) {
    ctx.fillStyle = 'rgba(255, 224, 138, 0.9)';
    ctx.font = `800 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`BOURRASQUE ${g.dir > 0 ? '▼' : '▲'}`, WIDTH / 2, 150);
    ctx.font = `900 34px ${FONT}`;
    ctx.textAlign = 'right';
    const arrow = g.dir > 0 ? '▼' : '▲';
    [0, 1, 2].forEach((i) => {
      ctx.globalAlpha = 0.25 + i * 0.25;
      ctx.fillText(arrow, WIDTH - 12, HEIGHT / 2 + (g.dir > 0 ? i : -i) * 36);
    });
  }
  ctx.restore();
};

const drawScore = (ctx, api) => {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `900 64px ${FONT}`;
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(12, 16, 40, 0.8)';
  ctx.fillStyle = '#fff3d2';
  ctx.shadowColor = 'rgba(255, 150, 60, 0.7)';
  ctx.shadowBlur = 16;
  const text = String(Math.floor(api.ui.score));
  ctx.strokeText(text, WIDTH / 2, 100);
  ctx.fillText(text, WIDTH / 2, 100);
  ctx.restore();
};

const draw = (ctx, api, dt) => {
  world.drawBack(ctx);
  world.drawSnow(ctx, false);
  s.pipes.forEach((p) => drawPipe(ctx, p));
  smoke.draw(ctx);
  world.drawRoofs(ctx);
  s.items.forEach((it) => drawItem(ctx, it));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  embers.draw(ctx);
  ctx.restore();
  drawFlame(ctx, api);
  fx.draw(ctx);
  world.drawSnow(ctx, true);
  drawGust(ctx);
  floaters.draw(ctx);
  if (api.state !== 'ready') drawScore(ctx, api);
  if (api.state === 'over' && s.medal) drawMedal(ctx, WIDTH / 2, 190, s.medal, clock);
};

createGame({
  slug: 'envol',
  name: 'Envol',
  width: WIDTH,
  height: HEIGHT,
  tap: true,
  music: songs.calm,
  reset,
  update,
  idle,
  draw,
  onAction,
  onStart: () => flap(),
  onOver: () => sfx.gameOver(s.medal),
});
return {};
})();
