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
const CELL = 32;
const COLS = 19;
const ROWS = 13;
const WIDTH = (COLS + 2) * CELL;
const HEIGHT = (ROWS + 2) * CELL;
const SCARABS_PER_LEVEL = 5;

const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const cellCenter = (c, r) => ({ x: (c + 1.5) * CELL, y: (r + 1.5) * CELL });
const sameCell = (a, b) => a.c === b.c && a.r === b.r;
return { CELL, COLS, ROWS, WIDTH, HEIGHT, SCARABS_PER_LEVEL, DIRS, cellCenter, sameCell };
})();

const m8 = (() => {
const { sprite, frames } = m5;
const SNAKE = { g: '#0f3a2b', G: '#2f9e6b', D: '#1e7350', L: '#7be8a8', Y: '#e8b84a', e: '#ffd24a', p: '#1a0a00', n: '#0a2418', d: '#124632' };

const bodyRows = (variant) => {
  const rows = [];
  for (let y = 0; y < 16; y++) {
    let row = '';
    for (let x = 0; x < 16; x++) {
      const dx = x - 7.5;
      const dy = y - 7.5;
      const d = Math.hypot(dx, dy);
      if (d > 7.7) row += '.';
      else if (d > 6.5) row += 'd';
      else if (variant && d < 2.6) row += 'Y';
      else {
        const u = Math.abs(((x + (variant ? 2 : 0)) % 4) - 1.5) + Math.abs((y % 4) - 1.5);
        row += u >= 2.5 ? 'D' : dx + dy < -4 ? 'L' : 'G';
      }
    }
    rows.push(row);
  }
  return rows;
};

const HEAD_TOP = [
  '................',
  '.....ggggggg....',
  '...ggGGGGGGGgg..',
  '..gGGGGGLLGGGGg.',
  '.gGGYGGLLGGGeeGg',
  '.gGGYGGGGGGGepGg',
  'gGGGYGGGGGGGGGGg',
  'gGDGYGGGGGGGGnGg',
];

const SCARAB = { c: '#4a2f08', Y: '#f2c94c', B: '#25b5a5', l: '#8a5a14', h: '#fff2b0' };
const SCARAB_BODY = [
  '....cccc....',
  '...cYYYYc...',
  '..cYYhYYYc..',
  '..cYBBBBYc..',
  '..cYBBBBYc..',
  '..cYYBBYYc..',
  '..cYYYYYYc..',
  '...cYYYYc...',
  '....cccc....',
];
const LEG_ROWS = [[3, 5, 7], [2, 5, 8], [3, 6, 7], [4, 5, 9]];

const scarabRows = (frame) => {
  const rows = ['............', ...SCARAB_BODY, '............', '............'].map((r) => [...r]);
  LEG_ROWS[frame].forEach((y) => {
    [0, 1, 10, 11].forEach((x) => {
      rows[y][x] = 'l';
    });
  });
  return rows.map((r) => r.join(''));
};

const ANKH = { g: '#6b4a10', Y: '#f6d56a', h: '#fff6c8' };
const ANKH_ROWS = [
  '...ggggg...',
  '..gYYYYYg..',
  '.gYYgggYYg.',
  '.gYg...gYg.',
  '.gYg...gYg.',
  '.gYYg.gYYg.',
  '..gYYgYYg..',
  'ggggYYYgggg',
  'gYYYYhYYYYg',
  'ggggYYYgggg',
  '...gYYYg...',
  '...gYhYg...',
  '...gYYYg...',
  '...gYYYg...',
  '...ggggg...',
];

const TORCH = { b: '#2a1a0c', d: '#6b4423', m: '#9a9a9a' };
const TORCH_ROWS = ['..mmmm..', '..bddb..', '...dd...', '...dd...', '...bd...', '...bd...', '..bddb..', '...bb...'];

const blockCanvas = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const g = canvas.getContext('2d');
  g.fillStyle = '#6e4a24';
  g.fillRect(2, 8, 28, 22);
  g.fillStyle = '#b88a4f';
  g.fillRect(2, 2, 28, 10);
  g.fillStyle = '#d7aa6c';
  g.fillRect(2, 2, 28, 2);
  g.fillStyle = '#8f6636';
  g.fillRect(2, 12, 28, 18);
  g.fillStyle = '#a97a42';
  g.fillRect(4, 14, 24, 14);
  g.fillStyle = '#5a3a1c';
  g.fillRect(14, 16, 4, 10);
  g.fillRect(10, 20, 12, 2);
  g.fillRect(2, 29, 28, 2);
  return canvas;
};

const sprites = {
  body: [sprite(bodyRows(0), SNAKE, 2), sprite(bodyRows(1), SNAKE, 2)],
  head: sprite([...HEAD_TOP, ...[...HEAD_TOP].reverse()], SNAKE, 2),
  scarab: frames([0, 1, 2, 3].map(scarabRows), SCARAB, 2),
  ankh: sprite(ANKH_ROWS, ANKH, 2),
  torch: sprite(TORCH_ROWS, TORCH, 3),
  block: blockCanvas(),
};
return { sprites };
})();

const m9 = (() => {
const { sprite } = m5;
const { CELL, COLS, ROWS, WIDTH, HEIGHT } = m7;
const GLYPHS = [
  ['..###..', '.#.#.#.', '#.###.#', '.#.#.#.', '..###..', '...#...', '..#.#..'],
  ['..###..', '.#...#.', '.#...#.', '..###..', '.#####.', '...#...', '...#...'],
  ['.......', '##.##.#', '..#..#.', '.......', '##.##.#', '..#..#.', '.......'],
  ['..###..', '.#...#.', '#..#..#', '#.###.#', '#..#..#', '.#...#.', '..###..'],
  ['#.....#', '.#...#.', '..#.#..', '...#...', '...#...', '..###..', '.#...#.'],
  ['...#...', '..###..', '...#...', '..###..', '...#...', '..###..', '...#...'],
  ['..##...', '.#.#...', '...#...', '...#...', '...#...', '..#.#..', '.#...#.'],
];

const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const FLOOR = ['#c9a063', '#c29a5c', '#cfa86b', '#bb9255'];

const floorTile = (g, x, y, rnd) => {
  g.fillStyle = FLOOR[Math.floor(rnd() * FLOOR.length)];
  g.fillRect(x, y, CELL, CELL);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(90, 60, 25, 0.35)' : 'rgba(255, 235, 190, 0.3)';
    g.fillRect(x + Math.floor(rnd() * CELL), y + Math.floor(rnd() * CELL), 1 + Math.floor(rnd() * 2), 1);
  }
  g.fillStyle = 'rgba(255, 232, 180, 0.35)';
  g.fillRect(x, y, CELL, 1);
  g.fillRect(x, y, 1, CELL);
  g.fillStyle = 'rgba(70, 45, 18, 0.5)';
  g.fillRect(x, y + CELL - 1, CELL, 1);
  g.fillRect(x + CELL - 1, y, 1, CELL);
  if (rnd() < 0.22) {
    g.strokeStyle = 'rgba(70, 45, 18, 0.7)';
    g.lineWidth = 1;
    g.beginPath();
    let cx = x + rnd() * CELL;
    let cy = y + rnd() * CELL;
    g.moveTo(cx, cy);
    for (let i = 0; i < 4; i++) {
      cx += (rnd() - 0.5) * 12;
      cy += (rnd() - 0.2) * 9;
      g.lineTo(cx, cy);
    }
    g.stroke();
  }
  if (rnd() < 0.12) {
    g.fillStyle = 'rgba(235, 205, 150, 0.45)';
    g.beginPath();
    g.ellipse(x + 8 + rnd() * 16, y + 8 + rnd() * 16, 8, 3, 0, 0, Math.PI * 2);
    g.fill();
  }
};

const wallTile = (g, x, y, c, r, rnd) => {
  g.fillStyle = '#8c5e32';
  g.fillRect(x, y, CELL, CELL);
  g.fillStyle = '#9b6b3a';
  g.fillRect(x, y, CELL, 2);
  g.fillStyle = '#5a3a1c';
  [0, 16].forEach((by) => {
    g.fillRect(x, y + by + 15, CELL, 1);
    const off = (by ? 8 : 0) + ((c + r) % 2 ? 4 : 0);
    g.fillRect(x + off, y + by, 1, 16);
    g.fillRect(x + off + 16, y + by, 1, 16);
  });
  for (let i = 0; i < 10; i++) {
    g.fillStyle = 'rgba(40, 22, 8, 0.28)';
    g.fillRect(x + Math.floor(rnd() * CELL), y + Math.floor(rnd() * CELL), 2, 1);
  }
};

const carve = (g, x, y, index) => {
  const rows = GLYPHS[index % GLYPHS.length];
  const shadow = sprite(rows.map((row) => row.replace(/#/g, 's')), { s: '#2e1a08' }, 3);
  const gold = sprite(rows.map((row) => row.replace(/#/g, 'g')), { g: '#e0a850' }, 3);
  g.drawImage(shadow, x + 6, y + 6);
  g.drawImage(gold, x + 5, y + 5);
};

const torchSpots = () => [
  ...[3, 9, 15].map((c) => ({ c, r: ROWS + 1 })),
  ...[3, 9].flatMap((r) => [{ c: 0, r }, { c: COLS + 1, r }]),
];

const buildWorld = (torchSprite) => {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const g = canvas.getContext('2d');
  const rnd = seeded(2641);
  const total = { c: COLS + 2, r: ROWS + 2 };
  let glyph = 0;

  for (let r = 0; r < total.r; r++) {
    for (let c = 0; c < total.c; c++) {
      const x = c * CELL;
      const y = r * CELL;
      const wall = r === 0 || c === 0 || r === total.r - 1 || c === total.c - 1;
      if (!wall) {
        floorTile(g, x, y, rnd);
        continue;
      }
      wallTile(g, x, y, c, r, rnd);
      const corner = (r === 0 || r === total.r - 1) && (c === 0 || c === total.c - 1);
      if (!corner && (c + r) % 2 === 0) carve(g, x, y, glyph++);
    }
  }

  const shade = (x, y, w, h, x2, y2) => {
    const grad = g.createLinearGradient(x, y, x2, y2);
    grad.addColorStop(0, 'rgba(20, 10, 2, 0.55)');
    grad.addColorStop(1, 'rgba(20, 10, 2, 0)');
    g.fillStyle = grad;
    g.fillRect(x, y, w, h);
  };
  shade(CELL, CELL, WIDTH - CELL * 2, 12, 0, CELL, 0, CELL + 12);
  shade(CELL, CELL, 12, HEIGHT - CELL * 2, CELL, 0, CELL + 12, 0);
  shade(CELL, HEIGHT - CELL - 12, WIDTH - CELL * 2, 12, 0, HEIGHT - CELL, 0, HEIGHT - CELL - 12);
  shade(WIDTH - CELL - 12, CELL, 12, HEIGHT - CELL * 2, WIDTH - CELL, 0, WIDTH - CELL - 12, 0);

  const torches = torchSpots().map(({ c, r }) => ({ x: c * CELL + CELL / 2, y: r * CELL + CELL / 2 + 4 }));
  torches.forEach(({ x, y }) => {
    g.fillStyle = 'rgba(0, 0, 0, 0.35)';
    g.fillRect(x - 7, y - 8, 14, 22);
    g.drawImage(torchSprite, x - torchSprite.width / 2, y - torchSprite.height / 2 + 2);
  });

  return { canvas, torches };
};

const drawFlames = (ctx, torches, time) => {
  torches.forEach(({ x, y }, i) => {
    const f = 1 + Math.sin(time * 11 + i * 3) * 0.14 + Math.sin(time * 23 + i) * 0.08;
    const sway = Math.sin(time * 7 + i * 2) * 1.2;
    [
      ['#e2561b', 6, 11],
      ['#ff9d2e', 4.5, 8.5],
      ['#ffe08a', 2.8, 5.5],
      ['#fff7d6', 1.4, 2.8],
    ].forEach(([color, rx, ry]) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x + sway * (ry / 11), y - 12 - (ry * f) / 2, rx, ry * f, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  });
};
return { buildWorld, drawFlames };
})();

const m10 = (() => {
const createLighting = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');

  return {
    draw(ctx, lights, darkness = 0.84) {
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, width, height);
      g.fillStyle = `rgba(6, 3, 2, ${darkness})`;
      g.fillRect(0, 0, width, height);
      g.globalCompositeOperation = 'destination-out';
      lights.forEach(({ x, y, radius }) => {
        const grad = g.createRadialGradient(x, y, radius * 0.08, x, y, radius);
        grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
        grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.55)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        g.fillStyle = grad;
        g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      });
      ctx.drawImage(canvas, 0, 0, width, height);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      lights.forEach(({ x, y, radius, glow = 0.1, color = '255, 150, 60' }) => {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, radius * 0.7);
        grad.addColorStop(0, `rgba(${color}, ${glow})`);
        grad.addColorStop(1, `rgba(${color}, 0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      });
      ctx.restore();
    },
  };
};
return { createLighting };
})();

const m11 = (() => {
const { drawSprite } = m5;
const { sprites } = m8;
const wavePoints = (points, time) =>
  points.map((p, i) => {
    const n = points.length;
    const a = points[Math.min(i + 1, n - 1)];
    const b = points[Math.max(i - 1, 0)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const amp = Math.min(1, i / 2) * 2.6 * (i > n - 4 ? 0.6 : 1);
    const w = Math.sin(time * 7 - i * 0.9) * amp;
    return { x: p.x - (dy / len) * w, y: p.y + (dx / len) * w };
  });

const drawTongue = (ctx, time) => {
  const pulse = Math.max(0, Math.sin(time * 6));
  const length = 5 + pulse * pulse * 9;
  ctx.strokeStyle = '#e0323c';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(12 + length, 0);
  ctx.moveTo(12 + length, 0);
  ctx.lineTo(16 + length, -3);
  ctx.moveTo(12 + length, 0);
  ctx.lineTo(16 + length, 3);
  ctx.stroke();
};

const drawSnake = (ctx, points, { time, angle, alpha = 1 }) => {
  const pos = wavePoints(points, time);
  const n = pos.length;
  const taper = Math.min(n - 1, 6);

  for (let i = n - 1; i >= 1; i--) {
    const fromTail = n - 1 - i;
    const scale = fromTail < taper ? 0.5 + (0.5 * fromTail) / taper : 1;
    const img = sprites.body[i % 2];
    drawSprite(ctx, img, pos[i].x, pos[i].y, { scale, alpha });
    const mid = { x: (pos[i].x + pos[i - 1].x) / 2, y: (pos[i].y + pos[i - 1].y) / 2 };
    drawSprite(ctx, sprites.body[(i + 1) % 2], mid.x, mid.y, { scale: scale * 0.94, alpha });
  }

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(pos[0].x, pos[0].y);
  ctx.rotate(angle);
  drawTongue(ctx, time);
  ctx.restore();
  drawSprite(ctx, sprites.head, pos[0].x, pos[0].y, { rotation: angle, alpha });
};
return { drawSnake };
})();

const m12 = (() => {
const { COLS, ROWS } = m7;
const MAPS = [
  [
    '...................',
    '...................',
    '...................',
    '....##.......##....',
    '...................',
    '...................',
    '...................',
    '...................',
    '...................',
    '....##.......##....',
    '...................',
    '...................',
    '...................',
  ],
  [
    '...................',
    '...................',
    '...#...........#...',
    '...#...........#...',
    '...................',
    '.......#####.......',
    '...................',
    '.......#####.......',
    '...................',
    '...#...........#...',
    '...#...........#...',
    '...................',
    '...................',
  ],
  [
    '...................',
    '..^^...........^^..',
    '...................',
    '.....#.......#.....',
    '...................',
    '.........^.........',
    '...................',
    '.........^.........',
    '...................',
    '.....#.......#.....',
    '...................',
    '..^^...........^^..',
    '...................',
  ],
  [
    '...................',
    '.#####.......#####.',
    '...................',
    '...................',
    '.......^^^^^.......',
    '...................',
    '...................',
    '...................',
    '.......^^^^^.......',
    '...................',
    '...................',
    '.#####.......#####.',
    '...................',
  ],
];

const layoutFor = (level) => {
  const blocks = [];
  const traps = [];
  if (level < 3) return { blocks, traps };
  MAPS[(level - 3) % MAPS.length].slice(0, ROWS).forEach((row, r) => {
    [...row.slice(0, COLS)].forEach((ch, c) => {
      if (ch === '#') blocks.push({ c, r });
      if (ch === '^') traps.push({ c, r });
    });
  });
  return { blocks, traps };
};
return { layoutFor };
})();

const m13 = (() => {
const { audio } = m2;
const SCALE = ['D5', 'Eb5', 'F#5', 'G5', 'A5', 'Bb5', 'C6', 'D6'];

const sfx = {
  eat(combo = 0) {
    const i = Math.min(combo, SCALE.length - 2);
    audio.tone({ wave: 'square', from: SCALE[i], to: SCALE[i + 1], dur: 0.09, vol: 0.12 });
    audio.noise({ dur: 0.06, vol: 0.07, filter: 'highpass', from: 3500 });
  },
  bonus() {
    audio.sequence(['D5', 'F#5', 'A5', 'D6', 'F#6', 'A6'], { wave: 'triangle', gap: 0.06, vol: 0.2 });
    audio.sequence(['D6', 'A6', 'D7'], { wave: 'sine', gap: 0.09, vol: 0.08 });
  },
  level() {
    audio.sequence(['D4', 'Eb4', 'F#4', 'G4', 'A4', 'Bb4', 'C5', 'D5'], { wave: 'sawtooth', gap: 0.07, vol: 0.12 });
    audio.noise({ dur: 0.5, vol: 0.08, filter: 'bandpass', from: 300, to: 2400 });
  },
  spikes() {
    audio.noise({ dur: 0.12, vol: 0.12, filter: 'highpass', from: 2500 });
    audio.tone({ wave: 'square', from: 180, to: 90, dur: 0.1, vol: 0.08 });
  },
  warn() {
    audio.noise({ dur: 0.05, vol: 0.05, filter: 'bandpass', from: 1500 });
  },
  die() {
    audio.noise({ dur: 0.7, vol: 0.22, filter: 'lowpass', from: 900, to: 80 });
    audio.sequence(['A4', 'G4', 'F#4', 'Eb4', 'D4', 'Bb3', 'A3', 'D3'], { wave: 'sawtooth', gap: 0.11, vol: 0.14 });
  },
};
return { sfx };
})();

const m14 = (() => {
const bars = (list) => list.join(' ');

const MELODY = bars([
  'D5 - . Eb5 F#5 - - Eb5 D5 - . C5 Bb4 - A4 -',
  'G4 - A4 Bb4 A4 - G4 F#4 Eb4 - F#4 G4 A4 - - .',
  'F#4 G4 A4 - Bb4 - C5 D5 Eb5 - - D5 C5 - Bb4 A4',
  'G4 - F#4 Eb4 D4 - - . . . D4 Eb4 F#4 G4 A4 Bb4',
  'A5 - G5 F#5 G5 - A5 - Bb5 - A5 G5 F#5 - Eb5 -',
  'D5 - . Eb5 F#5 G5 F#5 Eb5 D5 - C5 - Bb4 - A4 .',
  'Bb4 C5 D5 - Eb5 - F#5 - G5 - - F#5 Eb5 D5 C5 Bb4',
  'A4 - - . Bb4 A4 G4 F#4 Eb4 - D4 - - - . .',
]);

const BASS = 'D2 - . D2 . . A2 . D2 - . D2 . Eb2 . A2';
const ARP = 'D4 . A4 . D4 . A4 . Eb4 . A4 . Eb4 . A4 .';
const DRONE = 'D3+A3 - - - - - - - - - - - - - - -';
const DRUMS = bars([
  'k . h . s . h k k . h . s . h .',
  'k . h . s . k . k h s . s . ks h',
]);

const build = (bpm) => ({
  bpm,
  steps: 4,
  tracks: [
    { wave: 'sawtooth', vol: 0.075, gate: 0.85, attack: 0.012, release: 0.12, vibrato: 5, pattern: MELODY },
    { wave: 'sine', vol: 0.09, gate: 1, attack: 0.4, release: 0.3, pattern: DRONE },
    { wave: 'triangle', vol: 0.2, gate: 0.8, pattern: BASS },
    { wave: 'square', vol: 0.04, gate: 0.4, pattern: ARP },
    { wave: 'drums', vol: 0.16, pattern: DRUMS },
  ],
});

const songs = { calm: build(104), fast: build(126) };
return { songs };
})();

const m0 = (() => {
const { createGame } = m1;
const { drawSprite } = m5;
const { createParticles, createFloaters, rand, pick, lerp, clamp } = m6;
const { CELL, COLS, ROWS, WIDTH, HEIGHT, DIRS, SCARABS_PER_LEVEL, cellCenter, sameCell } = m7;
const { sprites } = m8;
const { buildWorld, drawFlames } = m9;
const { createLighting } = m10;
const { drawSnake } = m11;
const { layoutFor } = m12;
const { sfx } = m13;
const { songs } = m14;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const shake = (api, amount, time) => !reduced && api.shake(amount, time);
const flash = (api, color, time) => api.flash(color, reduced ? time / 4 : time);
const world = buildWorld(sprites.torch);
const lighting = createLighting(WIDTH, HEIGHT);
const sand = createParticles(700);
const floaters = createFloaters();
const dust = Array.from({ length: 40 }, () => ({ x: rand(0, WIDTH), y: rand(0, HEIGHT), vx: rand(-6, 6), vy: rand(-9, -2), r: rand(0.8, 1.8), p: rand(0, 6.28) }));

const FONT = 'ui-monospace, "Cascadia Code", Menlo, Consolas, monospace';
const COMBO_WINDOW = 3.6;
const BONUS_LIFE = 9;
const TRAP_CYCLE = 4.6;

let s = null;
let clock = 0;

const interval = () => Math.max(0.075, 0.175 - 0.012 * (s.level - 1));
const trapPhase = (trap) => {
  const t = (s.trapClock + trap.offset) % TRAP_CYCLE;
  return t < 2.7 ? 'down' : t < 3.5 ? 'warn' : 'up';
};
const spikesAt = (cell) => s.traps.some((trap) => sameCell(trap, cell) && trapPhase(trap) === 'up');

const occupied = (cell) =>
  [...s.snake, ...s.obstacles, ...s.traps, s.food, s.bonus].some((other) => other && sameCell(other, cell));

const freeCell = () => {
  for (let i = 0; i < 300; i++) {
    const cell = { c: Math.floor(rand(0, COLS)), r: Math.floor(rand(0, ROWS)) };
    if (!occupied(cell)) return cell;
  }
  return { c: 0, r: 0 };
};

const newFood = () => ({ ...freeCell(), born: clock });
const newBonus = () => ({ ...freeCell(), kind: pick(['ankh', 'horus']), life: BONUS_LIFE });

const loadLevel = () => {
  const { blocks, traps } = layoutFor(s.level);
  const head = s.snake[0];
  const lane = (cell) =>
    [0, 1, 2, 3, 4, 5].some((k) => cell.c === head.c + s.dir.x * k && cell.r === head.r + s.dir.y * k);
  const safe = (cell) =>
    !s.snake.some((seg) => sameCell(seg, cell)) && !lane(cell) && Math.max(Math.abs(cell.c - head.c), Math.abs(cell.r - head.r)) > 2;
  s.obstacles = blocks.filter(safe);
  s.traps = traps.filter(safe).map((cell) => ({ ...cell, offset: rand(0, TRAP_CYCLE), last: 'down' }));
  const blocked = (cell) => cell && [...s.obstacles, ...s.traps].some((o) => sameCell(o, cell));
  if (blocked(s.food)) s.food = newFood();
  if (blocked(s.bonus)) s.bonus = null;
};

const reset = () => {
  const snake = [{ c: 4, r: 6 }, { c: 3, r: 6 }, { c: 2, r: 6 }];
  s = {
    snake,
    prev: snake.map((p) => ({ ...p })),
    dir: DIRS.right,
    queue: [],
    timer: 0,
    grow: 0,
    food: null,
    bonus: null,
    eaten: 0,
    level: 1,
    combo: 0,
    comboTime: 0,
    obstacles: [],
    traps: [],
    trapClock: 0,
    dying: 0,
    banner: null,
  };
  s.food = newFood();
  sand.clear();
  floaters.clear();
};

const burst = (cell, colors, count = 18) => {
  const { x, y } = cellCenter(cell.c, cell.r);
  sand.emit({ x, y, count, speed: [40, 170], life: [0.4, 0.95], size: [2, 4], color: colors, gravity: 160, drag: 1.2 });
};

const kill = (api, cause) => {
  s.prev = s.snake.map((p) => ({ ...p }));
  s.dying = reduced ? 0.4 : 0.85;
  s.cause = cause;
  const head = s.snake[0];
  burst(head, ['#2f9e6b', '#7be8a8', '#e8b84a', '#d9b878'], 36);
  shake(api, 7, 0.4);
  flash(api, '#ff5a2b', 0.18);
  api.audio.stopMusic();
  sfx.die();
};

const levelUp = (api) => {
  s.level += 1;
  loadLevel();
  api.ui.addScore(50 * s.level);
  s.banner = { text: `Niveau ${s.level}`, sub: s.level >= 3 ? 'Le tombeau se referme…' : 'Les torches vacillent…', time: 2.2 };
  shake(api, 4, 0.3);
  sfx.level();
  if (s.level === 5) api.audio.playMusic(songs.fast);
};

const eatFood = (api) => {
  s.combo = s.comboTime > 0 ? s.combo + 1 : 0;
  s.comboTime = COMBO_WINDOW;
  const mult = Math.min(1 + s.combo, 5);
  const points = 10 * mult;
  api.ui.addScore(points);
  s.grow += 1;
  s.eaten += 1;
  const { x, y } = cellCenter(s.food.c, s.food.r);
  burst(s.food, ['#f2c94c', '#ffe9a0', '#d9a03a', '#d9b878'], 16);
  floaters.add(`+${points}`, x, y - 10, { color: mult > 1 ? '#ffe08a' : '#f2c94c', size: 13 + mult * 2, font: FONT });
  sfx.eat(s.combo);
  if (s.eaten % SCARABS_PER_LEVEL === 0) levelUp(api);
  s.food = newFood();
  if (!s.bonus && s.eaten >= 3 && Math.random() < 0.24) s.bonus = newBonus();
};

const eatBonus = (api) => {
  const { x, y } = cellCenter(s.bonus.c, s.bonus.r);
  api.ui.addScore(200);
  s.grow += 2;
  burst(s.bonus, ['#f6d56a', '#ffffff', '#25b5a5', '#e8b84a'], 34);
  floaters.add('+200', x, y - 12, { color: '#fff2b0', size: 20, life: 1.3, font: FONT });
  flash(api, '#ffe08a', 0.12);
  sfx.bonus();
  s.bonus = null;
};

const step = (api) => {
  if (s.queue.length) s.dir = s.queue.shift();
  const old = s.snake;
  const head = { c: old[0].c + s.dir.x, r: old[0].r + s.dir.y };
  const body = s.grow > 0 ? old : old.slice(0, -1);
  if (head.c < 0 || head.r < 0 || head.c >= COLS || head.r >= ROWS) return kill(api, 'mur');
  if (s.obstacles.some((o) => sameCell(o, head))) return kill(api, 'pierre');
  if (body.some((seg) => sameCell(seg, head))) return kill(api, 'queue');
  if (spikesAt(head)) return kill(api, 'pointes');
  s.snake = [head, ...body];
  s.prev = s.snake.map((_, i) => ({ ...old[Math.min(i, old.length - 1)] }));
  if (s.grow > 0) s.grow -= 1;
  if (sameCell(head, s.food)) eatFood(api);
  else if (s.bonus && sameCell(head, s.bonus)) eatBonus(api);
};

const updateTraps = () => {
  const head = s.snake[0];
  s.traps.forEach((trap) => {
    const phase = trapPhase(trap);
    if (phase !== trap.last) {
      const near = Math.hypot(trap.c - head.c, trap.r - head.r) < 7;
      if (near && phase === 'warn') sfx.warn();
      if (near && phase === 'up') sfx.spikes();
      trap.last = phase;
    }
  });
};

const tickAmbient = (dt) => {
  sand.update(dt);
  floaters.update(dt);
  dust.forEach((d) => {
    d.p += dt;
    d.x += (d.vx + Math.sin(d.p) * 4) * dt;
    d.y += d.vy * dt;
    if (d.y < 0) d.y = HEIGHT;
    if (d.x < 0) d.x = WIDTH;
    if (d.x > WIDTH) d.x = 0;
  });
};

const update = (dt, api) => {
  tickAmbient(dt);
  if (s.banner && (s.banner.time -= dt) <= 0) s.banner = null;
  if (s.dying > 0) {
    s.dying -= dt;
    if (s.dying <= 0) api.over(`Englouti par ${{ mur: 'le mur', pierre: 'la pierre', queue: 'ta propre queue', pointes: 'les pointes' }[s.cause]}`);
    return;
  }
  s.trapClock += dt;
  s.comboTime = Math.max(0, s.comboTime - dt);
  if (s.bonus && (s.bonus.life -= dt) <= 0) s.bonus = null;
  updateTraps();
  s.timer += dt;
  while (s.timer >= interval() && s.dying <= 0) {
    s.timer -= interval();
    step(api);
  }
  if (s.dying <= 0 && spikesAt(s.snake[0])) kill(api, 'pointes');
};

const idle = (dt) => tickAmbient(dt);

const onAction = (action) => {
  const dir = DIRS[action];
  if (!dir || s.dying > 0) return;
  const last = s.queue.at(-1) ?? s.dir;
  if (dir.x === last.x && dir.y === last.y) return;
  if (dir.x === -last.x && dir.y === -last.y) return;
  if (s.queue.length < 3) s.queue.push(dir);
};

const drawTrap = (ctx, trap) => {
  const { x, y } = cellCenter(trap.c, trap.r);
  const phase = trapPhase(trap);
  ctx.fillStyle = 'rgba(30, 16, 6, 0.75)';
  ctx.fillRect(x - 13, y - 13, 26, 26);
  const holes = [[-7, -7], [7, -7], [-7, 7], [7, 7], [0, 0]];
  const lift = phase === 'up' ? 1 : phase === 'warn' ? 0.25 + 0.15 * Math.sin(clock * 30) : 0;
  holes.forEach(([dx, dy]) => {
    ctx.fillStyle = '#120a04';
    ctx.fillRect(x + dx - 2, y + dy - 2, 4, 4);
    if (lift <= 0) return;
    ctx.fillStyle = phase === 'up' ? '#d8d8d0' : '#9a9a92';
    ctx.beginPath();
    ctx.moveTo(x + dx - 3, y + dy + 3);
    ctx.lineTo(x + dx + 3, y + dy + 3);
    ctx.lineTo(x + dx, y + dy + 3 - 12 * lift);
    ctx.fill();
  });
  if (phase === 'warn') {
    ctx.strokeStyle = `rgba(255, 90, 40, ${0.4 + 0.4 * Math.sin(clock * 20)})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 14, y - 14, 28, 28);
  }
};

const drawHorus = (ctx, x, y) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#f6d56a';
  ctx.fillStyle = '#f4efe0';
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.quadraticCurveTo(0, -12, 12, 0);
  ctx.quadraticCurveTo(0, 8, -12, 0);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1f9fc4';
  ctx.beginPath();
  ctx.arc(1, -1, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#071820';
  ctx.beginPath();
  ctx.arc(1, -1, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-13, -8);
  ctx.quadraticCurveTo(0, -15, 13, -8);
  ctx.moveTo(-5, 4);
  ctx.lineTo(-8, 12);
  ctx.quadraticCurveTo(-4, 14, -2, 10);
  ctx.stroke();
  ctx.restore();
};

const drawItems = (ctx) => {
  const { food, bonus } = s;
  const fc = cellCenter(food.c, food.r);
  const pop = clamp((clock - food.born) / 0.25, 0, 1);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(fc.x, fc.y + 10, 9, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const frame = Math.floor(clock * 8) % sprites.scarab.length;
  drawSprite(ctx, sprites.scarab[frame], fc.x, fc.y + Math.sin(clock * 4) * 1.5, { scale: pop });

  if (!bonus) return;
  const bc = cellCenter(bonus.c, bonus.r);
  const blink = bonus.life < 3 && Math.floor(clock * 8) % 2 === 0;
  if (blink) return;
  const bob = Math.sin(clock * 3) * 2.5;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(bc.x, bc.y + 12, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  if (bonus.kind === 'ankh') drawSprite(ctx, sprites.ankh, bc.x, bc.y + bob);
  else drawHorus(ctx, bc.x, bc.y + bob);
};

const snakePoints = () => {
  const t = clamp(s.timer / interval(), 0, 1);
  return s.snake.map((p, i) => {
    const from = s.prev[Math.min(i, s.prev.length - 1)];
    return cellCenter(lerp(from.c, p.c, t), lerp(from.r, p.r, t));
  });
};

const angleOf = (points) => {
  if (points.length < 2) return 0;
  return Math.atan2(points[0].y - points[1].y, points[0].x - points[1].x);
};

const drawTitleSnake = (ctx) => {
  const length = 18;
  const span = WIDTH + length * 26 + 120;
  const headX = ((clock * 95) % span) - 40;
  const points = Array.from({ length }, (_, i) => {
    const x = headX - i * 24;
    return { x, y: HEIGHT / 2 + 20 + Math.sin(x * 0.022 + clock * 0.8) * 80 };
  });
  drawSnake(ctx, points, { time: clock, angle: angleOf(points) });
  return points[0];
};

const drawHud = (ctx) => {
  ctx.save();
  ctx.font = `700 12px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e0a850';
  ctx.shadowColor = '#2e1a08';
  ctx.shadowOffsetY = 1;
  ctx.textAlign = 'left';
  ctx.fillText(`NIVEAU ${s.level}`, CELL + 6, 17);
  const done = s.eaten % SCARABS_PER_LEVEL;
  for (let i = 0; i < SCARABS_PER_LEVEL; i++) {
    ctx.fillStyle = i < done ? '#ffe08a' : 'rgba(46, 26, 8, 0.8)';
    const px = WIDTH / 2 + (i - 2) * 16;
    ctx.beginPath();
    ctx.moveTo(px, 10);
    ctx.lineTo(px + 5, 17);
    ctx.lineTo(px, 24);
    ctx.lineTo(px - 5, 17);
    ctx.fill();
  }
  const mult = Math.min(1 + s.combo, 5);
  if (s.comboTime > 0 && mult > 1) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffe08a';
    ctx.fillText(`COMBO x${mult}`, WIDTH - CELL - 6, 17);
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(WIDTH - CELL - 70, 24, 64 * (s.comboTime / COMBO_WINDOW), 2);
  }
  ctx.restore();
};

const drawBanner = (ctx) => {
  if (!s.banner) return;
  const k = s.banner.time;
  const alpha = clamp(Math.min(k, 2.2 - k) * 3, 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe08a';
  ctx.strokeStyle = '#2e1a08';
  ctx.lineWidth = 5;
  ctx.font = `900 40px ${FONT}`;
  ctx.strokeText(s.banner.text.toUpperCase(), WIDTH / 2, HEIGHT / 2 - 8);
  ctx.fillText(s.banner.text.toUpperCase(), WIDTH / 2, HEIGHT / 2 - 8);
  ctx.font = `600 14px ${FONT}`;
  ctx.fillStyle = '#f4e3b8';
  ctx.fillText(s.banner.sub, WIDTH / 2, HEIGHT / 2 + 20);
  ctx.restore();
};

const draw = (ctx, api, dt) => {
  clock += dt;
  const title = api.state === 'ready';
  ctx.drawImage(world.canvas, 0, 0, WIDTH, HEIGHT);

  const lights = world.torches.map(({ x, y }, i) => ({
    x,
    y,
    radius: 175 + Math.sin(clock * 9 + i * 2) * 8 + Math.sin(clock * 23 + i) * 4,
    glow: 0.12,
  }));

  if (!title) {
    s.obstacles.forEach((o) => ctx.drawImage(sprites.block, (o.c + 1) * CELL, (o.r + 1) * CELL - 2));
    s.traps.forEach((trap) => drawTrap(ctx, trap));
    drawItems(ctx);
    const points = snakePoints();
    const flicker = s.dying > 0 && Math.floor(clock * 14) % 2 === 0 ? 0.35 : 1;
    drawSnake(ctx, points, { time: clock, angle: angleOf(points), alpha: flicker });
    lights.push({ x: points[0].x, y: points[0].y, radius: Math.max(115, 190 - s.level * 8), glow: 0.14 });
    const fc = cellCenter(s.food.c, s.food.r);
    lights.push({ x: fc.x, y: fc.y, radius: 70, glow: 0.2, color: '255, 210, 90' });
    if (s.bonus) {
      const bc = cellCenter(s.bonus.c, s.bonus.r);
      lights.push({ x: bc.x, y: bc.y, radius: 120, glow: 0.22, color: '255, 230, 140' });
    }
  } else {
    const head = drawTitleSnake(ctx);
    lights.push({ x: head.x, y: head.y, radius: 200, glow: 0.14 });
  }

  dust.forEach((d) => {
    ctx.fillStyle = `rgba(255, 226, 170, ${0.25 + 0.2 * Math.sin(d.p * 2)})`;
    ctx.fillRect(d.x, d.y, d.r, d.r);
  });
  sand.draw(ctx);
  lighting.draw(ctx, lights, title ? 0.8 : 0.78 + Math.min(0.12, (s.level - 1) * 0.015));
  drawFlames(ctx, world.torches, clock);

  if (!title) {
    floaters.draw(ctx);
    drawHud(ctx);
    drawBanner(ctx);
  }
};

createGame({
  slug: 'snake',
  name: 'Snake',
  width: WIDTH,
  height: HEIGHT,
  swipe: true,
  music: songs.calm,
  reset,
  update,
  idle,
  draw,
  onAction,
});
return {};
})();
