const m1 = (() => {
document.fonts?.load('700 24px "Caveat"');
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

const m8 = (() => {
const BUILDINGS = [
  { id: 'barista', name: 'Apprenti barista', base: 12, cps: 0.2, desc: 'Un stagiaire qui rêve de latte art.' },
  { id: 'moulin', name: 'Moulin à grains', base: 90, cps: 1.2, desc: 'Il moud sans relâche, même sous la pluie.' },
  { id: 'percolateur', name: 'Percolateur', base: 800, cps: 7, desc: 'Un classique qui gargouille toute la nuit.' },
  { id: 'expresso', name: 'Machine à expresso', base: 9000, cps: 38, desc: 'Neuf bars de pression, zéro compromis.' },
  { id: 'terrasse', name: 'Terrasse', base: 100000, cps: 210, desc: 'Des clients courageux, même en décembre.' },
  { id: 'torrefacteur', name: 'Torréfacteur', base: 1.2e6, cps: 1200, desc: 'Ça sent le grain grillé jusqu’au pont.' },
  { id: 'camion', name: 'Camion livreur', base: 1.6e7, cps: 6500, desc: 'Livre des sacs de grains en pleine nuit.' },
  { id: 'chaine', name: 'Chaîne de cafés', base: 2.2e8, cps: 36000, desc: 'Un café à chaque coin de rue.' },
  { id: 'plantation', name: 'Plantation', base: 3.5e9, cps: 210000, desc: 'Des hectares de caféiers au soleil.' },
  { id: 'satellite', name: 'Satellite caféiné', base: 6e10, cps: 1.3e6, desc: 'Infuse du café en orbite basse.' },
];

const TIER_NAMES = [
  ['Tablier brodé', 'Formation latte art', 'Équipe de nuit', 'Barista champion', 'Académie du café'],
  ['Meules en acier', 'Moulin à billes', 'Mouture micrométrique', 'Moulin à vapeur', 'Cadence folle'],
  ['Filtre en cuivre', 'Double bouilloire', 'Sifflet à pression', 'Percolateur en argent', 'Percolateur ancestral'],
  ['Pompe rotative', 'Chaudière double', 'Bras à pression', 'Sonde de température', 'Machine à levier d’or'],
  ['Chauffages d’appoint', 'Parasols rayés', 'Guirlandes lumineuses', 'Menu à l’ardoise', 'Terrasse panoramique'],
  ['Tambour en fonte', 'Courbe de torréfaction', 'Flamme maîtrisée', 'Fumée parfumée', 'Grand maître torréfacteur'],
  ['Pneus neige', 'Navigation GPS', 'Livraison express', 'Flotte de nuit', 'Convoi automatisé'],
  ['Enseigne lumineuse', 'Carte de fidélité', 'Franchise', 'Charte graphique', 'Fusion internationale'],
  ['Engrais volcanique', 'Goutte-à-goutte', 'Ombre de bananiers', 'Cueillette mécanisée', 'Grand cru d’altitude'],
  ['Panneaux solaires', 'Lentille de précision', 'Antenne haut débit', 'Réacteur à caféine', 'Orbite géostationnaire'],
];

const TIERS = [
  { at: 1, cost: 10 },
  { at: 5, cost: 50 },
  { at: 25, cost: 500 },
  { at: 50, cost: 5000 },
  { at: 100, cost: 50000 },
];

const buildingUpgrades = BUILDINGS.flatMap((building, target) =>
  TIERS.map((tier, i) => ({
    id: `${building.id}-${i + 1}`,
    kind: 'building',
    target,
    at: tier.at,
    name: TIER_NAMES[target][i],
    desc: `${building.name} : production ×2.`,
    cost: building.base * tier.cost,
    mult: 2,
  })),
);

const clickUpgrades = [
  ['Main ferme', 100, 50],
  ['Tasse isolante', 500, 300],
  ['Pichet précis', 5000, 3000],
  ['Doigts de fée', 50000, 30000],
  ['Geste de maître', 5e5, 3e5],
  ['Poignet de platine', 5e6, 3e6],
].map(([name, cost, unlock], i) => ({
  id: `click-${i + 1}`,
  kind: 'click',
  name,
  desc: 'Chaque clic rapporte ×2.',
  cost,
  unlock,
  mult: 2,
}));

const percentUpgrades = [
  ['Barista intérieur', 2e5, 1e5, 0.01],
  ['Esprit du café', 5e7, 2.5e7, 0.02],
].map(([name, cost, unlock, pct], i) => ({
  id: `pct-${i + 1}`,
  kind: 'pct',
  name,
  desc: `Chaque clic ajoute ${pct * 100} % de ta production par seconde.`,
  cost,
  unlock,
  pct,
}));

const globalUpgrades = [
  ['Grains d’altitude', 2e4, 5e3, 1.1],
  ['Lait d’avoine', 3e6, 2e6, 1.15],
  ['Lumière du lampadaire', 3e8, 2e8, 1.25],
  ['Café doré', 2e10, 1e10, 1.5],
].map(([name, cost, unlock, mult], i) => ({
  id: `global-${i + 1}`,
  kind: 'global',
  name,
  desc: `Toute la production : ×${String(mult).replace('.', ',')}.`,
  cost,
  unlock,
  mult,
}));

const UPGRADES = [...buildingUpgrades, ...clickUpgrades, ...percentUpgrades, ...globalUpgrades];

const sum = (state) => state.counts.reduce((a, b) => a + b, 0);

const ACHIEVEMENTS = [
  ['Première tasse', 'Produire 1 café.', (s) => s.total >= 1],
  ['Service du soir', 'Produire 100 cafés.', (s) => s.total >= 100],
  ['Café de quartier', 'Produire 1 000 cafés.', (s) => s.total >= 1e3],
  ['Les habitués', 'Produire 10 000 cafés.', (s) => s.total >= 1e4],
  ['Institution parisienne', 'Produire 100 000 cafés.', (s) => s.total >= 1e5],
  ['Légende du comptoir', 'Produire 1 million de cafés.', (s) => s.total >= 1e6],
  ['Empire de la nuit', 'Produire 100 millions de cafés.', (s) => s.total >= 1e8],
  ['Plus de café que d’eau', 'Produire 10 milliards de cafés.', (s) => s.total >= 1e10],
  ['Poignet souple', 'Cliquer 100 fois.', (s) => s.clicks >= 100],
  ['Tendinite', 'Cliquer 1 000 fois.', (s) => s.clicks >= 1e3],
  ['Machine à clics', 'Cliquer 10 000 fois.', (s) => s.clicks >= 1e4],
  ['Dix baristas', 'Embaucher 10 apprentis baristas.', (s) => s.counts[0] >= 10],
  ['Moulin à paroles', 'Posséder 25 moulins.', (s) => s.counts[1] >= 25],
  ['Équipe au complet', 'Posséder au moins un bâtiment de chaque type.', (s) => s.counts.every((n) => n > 0)],
  ['Brigade', 'Posséder 50 bâtiments.', (s) => sum(s) >= 50],
  ['Armée du café', 'Posséder 150 bâtiments.', (s) => sum(s) >= 150],
  ['Ça coule de source', 'Atteindre 10 cafés par seconde.', (s, cps) => cps >= 10],
  ['Fontaine', 'Atteindre 1 000 cafés par seconde.', (s, cps) => cps >= 1e3],
  ['Cascade', 'Atteindre 100 000 cafés par seconde.', (s, cps) => cps >= 1e5],
  ['Déluge', 'Atteindre 10 millions de cafés par seconde.', (s, cps) => cps >= 1e7],
  ['Éclat doré', 'Attraper un grain d’or.', (s) => s.golden >= 1],
  ['Chasseur de grains', 'Attraper 7 grains d’or.', (s) => s.golden >= 7],
  ['Orfèvre', 'Attraper 27 grains d’or.', (s) => s.golden >= 27],
  ['Collectionneur', 'Acheter 10 améliorations.', (s) => s.upgrades.length >= 10],
  ['Perfectionniste', 'Acheter 25 améliorations.', (s) => s.upgrades.length >= 25],
  ['Noctambule', 'Jouer pendant 30 minutes.', (s) => s.playTime >= 1800],
].map(([name, desc, test], i) => ({ id: `a${i + 1}`, name, desc, test }));
return { BUILDINGS, UPGRADES, ACHIEVEMENTS };
})();

const m7 = (() => {
const { BUILDINGS, UPGRADES, ACHIEVEMENTS } = m8;
const { store } = m4;
const GROWTH = 1.15;
const GOLD_MULT = 7;
const GOLD_TIME = 30;
const OFFLINE_CAP = 4 * 3600;
const OFFLINE_RATE = 0.5;
const SAVE_KEY = 'game:cafe-clicker:save';

const blank = () => ({
  total: 0,
  cafes: 0,
  clicks: 0,
  counts: BUILDINGS.map(() => 0),
  upgrades: [],
  achievements: [],
  golden: 0,
  bonus: 0,
  playTime: 0,
  started: Date.now(),
  offline: 0,
});

const createEconomy = () => {
  let s = blank();
  let mult;

  const recalc = () => {
    const have = new Set(s.upgrades);
    mult = { building: BUILDINGS.map(() => 1), click: 1, pct: 0, global: 1 };
    UPGRADES.filter((u) => have.has(u.id)).forEach((u) => {
      if (u.kind === 'building') mult.building[u.target] *= u.mult;
      else if (u.kind === 'click') mult.click *= u.mult;
      else if (u.kind === 'pct') mult.pct += u.pct;
      else mult.global *= u.mult;
    });
  };

  const baseCps = () =>
    s.counts.reduce((sum, n, i) => sum + n * BUILDINGS[i].cps * mult.building[i], 0) * mult.global * (1 + 0.01 * s.achievements.length);

  const price = (i, qty = 1) => Math.ceil((BUILDINGS[i].base * GROWTH ** s.counts[i] * (GROWTH ** qty - 1)) / (GROWTH - 1));

  const available = (u) => !s.upgrades.includes(u.id) && (u.kind === 'building' ? s.counts[u.target] >= u.at : s.total >= u.unlock);

  recalc();

  return {
    get state() {
      return s;
    },
    get cps() {
      return baseCps() * (s.bonus > 0 ? GOLD_MULT : 1);
    },
    get baseCps() {
      return baseCps();
    },
    get clickValue() {
      return (mult.click + baseCps() * mult.pct) * (s.bonus > 0 ? GOLD_MULT : 1);
    },
    get totalBuildings() {
      return s.counts.reduce((a, b) => a + b, 0);
    },
    buildingCps: (i) => BUILDINGS[i].cps * mult.building[i] * mult.global * (1 + 0.01 * s.achievements.length),
    price,
    available,
    upgrades: () => UPGRADES.filter(available).sort((a, b) => a.cost - b.cost),

    earn(amount) {
      s.total += amount;
      s.cafes += amount;
    },

    click() {
      const value = this.clickValue;
      s.clicks += 1;
      this.earn(value);
      return value;
    },

    tick(dt) {
      this.earn(this.cps * dt);
      s.playTime += dt;
      if (s.bonus > 0) s.bonus = Math.max(0, s.bonus - dt);
    },

    buy(i, qty) {
      const cost = price(i, qty);
      if (s.cafes < cost) return false;
      s.cafes -= cost;
      s.counts[i] += qty;
      return true;
    },

    buyUpgrade(id) {
      const u = UPGRADES.find((x) => x.id === id);
      if (!u || !available(u) || s.cafes < u.cost) return false;
      s.cafes -= u.cost;
      s.upgrades.push(id);
      recalc();
      return true;
    },

    catchGolden() {
      s.golden += 1;
      s.bonus = Math.min(s.bonus + GOLD_TIME, GOLD_TIME * 3);
    },

    unlockAchievements() {
      const fresh = ACHIEVEMENTS.filter((a) => !s.achievements.includes(a.id) && a.test(s, baseCps()));
      fresh.forEach((a) => s.achievements.push(a.id));
      return fresh;
    },

    catchUp(elapsedMs) {
      const seconds = Math.min(Math.max(elapsedMs / 1000, 0), OFFLINE_CAP);
      const gained = baseCps() * seconds * OFFLINE_RATE;
      if (gained > 0) this.earn(gained);
      return { gained, seconds };
    },

    save() {
      store.set(SAVE_KEY, { ...s, savedAt: Date.now() });
    },

    load() {
      const data = store.get(SAVE_KEY);
      if (!data || !Array.isArray(data.counts)) return null;
      s = { ...blank(), ...data, counts: BUILDINGS.map((_, i) => Number(data.counts[i]) || 0) };
      recalc();
      return Math.max(0, Date.now() - (data.savedAt ?? Date.now()));
    },

    reset() {
      s = blank();
      recalc();
      store.set(SAVE_KEY, null);
    },
  };
};

const UNITS = ['k', 'M', 'Md', 'Bn', 'Bd', 'Tn', 'Td'];

const fmt = (n, decimals = 0) => {
  if (n < 1000) return n.toLocaleString('fr-FR', { maximumFractionDigits: n < 100 ? decimals : 0 });
  const i = Math.min(Math.floor(Math.log10(n) / 3) - 1, UNITS.length - 1);
  const value = n / 1000 ** (i + 1);
  return `${value.toLocaleString('fr-FR', { maximumFractionDigits: value < 10 ? 2 : 1 })} ${UNITS[i]}`;
};
return { GROWTH, GOLD_MULT, GOLD_TIME, createEconomy, fmt };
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

const m10 = (() => {
const { sprite } = m11;
const PALETTE = {
  o: '#1d100a', w: '#f4e6cf', W: '#ffffff', b: '#a2663a', d: '#5a3320', D: '#33190e', r: '#d1463c', R: '#8f2a26',
  y: '#f6c445', Y: '#c9892a', g: '#8d98a3', G: '#cfd7de', s: '#4e5a66', n: '#4aa35f', N: '#2c6e3e', B: '#58b0e6',
  p: '#e9b48c', k: '#14110f', l: '#ff9a3c', c: '#3b1c0d', C: '#e6edf2',
};

const ICONS = {
  barista: [
    '................', '.....oooooo.....', '....orrrrrro....', '...orrrrrrrro...', '..oooooooooooo..', '...oppppppppo...',
    '...opkppppkpo...', '...oppppppppo...', '....oppRRppo....', '.....oppppo.....', '....owwwwwwo....', '...owwrwwrwwo...',
    '...owwwwwwwwo...', '...owwwwwwwwo...', '...oooooooooo...', '................',
  ],
  moulin: [
    '................', '.oo.............', 'o..oooooooooo...', 'o..obbbbbbbbo...', '.oo.obbbbbbo....', '....obbbbbbo....',
    '...oooooooooo...', '...obbbbbbbbo...', '...obddddddbo...', '...obddddddbo...', '...obbbbbbbbo...', '...obbbyybbbo...',
    '...oooooooooo...', '..odddddddddo...', '..oooooooooooo..', '................',
  ],
  percolateur: [
    '................', '......oooo......', '.....oGGGGo.....', '....oGGggGGo....', '....oooooooo....', '....oBBBBBBo....',
    '...ooBBBBBBoo...', '..o.oBccccBo.o..', '..o.oBccccBo.oo.', '..o.oBccccBo..o.', '..oooBccccBooo..', '....oBccccBo....',
    '....oBccccBo....', '....oggggggo....', '...oossssssoo...', '................',
  ],
  expresso: [
    '................', '..oooooooooooo..', '.oGGGGGGGGGGGGo.', '.oGWWGGGGGGGGGo.', '.oGWwGGGRGGYGGo.', '.oGGGGGGGGGGGGo.',
    '.oooooooooooooo.', '.o.ss..ss..ss.o.', '.o.oo..oo..oo.o.', '.o.bb..bb..bb.o.', '.o.bb..bb..bb.o.', '.ow.ww.ww.ww.wo.',
    '.oggggggggggggo.', '.osssssssssssso.', '.oooooooooooooo.', '................',
  ],
  terrasse: [
    '................', '.......oo.......', '.....oorroo.....', '...oorrwwrroo...', '..orrrwwwwrrro..', '.orrwwrrrrwwrro.',
    '.oooooooooooooo.', '.......oo.......', '.......oo.......', '..oooooooooooo..', '..obbbbbbbbbbo..', '..oooooddooooo..',
    '.....od..do.....', '.....od..do.....', '....ood..doo....', '................',
  ],
  torrefacteur: [
    '............oo..', '............og..', '............og..', '...ooooooooooo..', '..osssssssssso..', '.osGGgggggggsso.',
    '.osGgggwwgggsso.', '.osgggwwwwggsso.', '.osgggggggggsso.', '.osssssssssssso.', '..oooooooooooo..', '....ollllllo....',
    '....olyyyylo....', '.....olyylo.....', '...oooooooooo...', '................',
  ],
  camion: [
    '................', '................', '................', '.oooooooooo.....', '.owwwwwwwwwooo..', '.owwwcccwwwoRRo.',
    '.owwcccccwwoRBBo', '.owwwcccwwwoRBBo', '.owwwwwwwwwoRRRo', '.oooooooooooooo.', '..okko....okko..', '..okgo....okgo..',
    '...oo......oo...', '................', '................', '................',
  ],
  chaine: [
    '................', '.ooooooo.ooooooo', '.orwrwro.orwrwro', '.orwrwro.orwrwro', '.ooooooo.ooooooo', '.owwwwwo.owwwwwo',
    '.owyywwo.owyywwo', '.owyywwo.owyywwo', '.owwwwwo.owwwwwo', '.owwoowo.owwoowo', '.owwoowo.owwoowo', '.owwoowo.owwoowo',
    '.ooooooo.ooooooo', '................', '................', '................',
  ],
  plantation: [
    '................', '.....oo...oo....', '....onno.onno...', '...onNnnonnNno..', '..onnrnnnnnrnno.', '..onNnnNnnnnNno.',
    '...onnrnnNrnno..', '....onnnnnnno...', '.....oooooooo...', '....oddddddddo..', '....obbbbbbbbo..', '....obbbbbbbbo..',
    '.....obbbbbbo...', '.....oooooooo...', '................', '................',
  ],
  satellite: [
    '................', '.......oo.......', '......oggo......', '.......oo.......', 'ooooo.oooo.ooooo', 'oBBBo.obbo.oBBBo',
    'oBwBooCbbCooBwBo', 'oBBBo.obbo.oBBBo', 'ooooo.oooo.ooooo', '.......oo.......', '......oyyo......', '.......oo.......',
    '................', '................', '................', '................',
  ],
};

const BEAN = [
  '....oooo....', '..ooyyyyoo..', '.oyyWWyyyyo.', '.oyWyyyYyyo.', 'oyyyyyyYyyyo', 'oyyyyyYyyyyo',
  'oyyyyYyyyyYo', 'oyyyYyyyyyyo', '.oyYyyyyyYo.', '.oyyyyyyyyo.', '..ooyyyyoo..', '....oooo....',
];

const BUILDING_IDS = Object.keys(ICONS);
const icon = (id, scale = 4) => sprite(ICONS[id], PALETTE, scale);
const beanSprite = (scale = 5) => sprite(BEAN, PALETTE, scale);

const cupRows = () => {
  const W = 32;
  const H = 26;
  const grid = Array.from({ length: H }, () => Array(W).fill('.'));
  const set = (x, y, c) => x >= 0 && x < W && y >= 0 && y < H && (grid[y][x] = c);
  const ellipse = (cx, cy, rx, ry, paint) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) paint(x, y);
      }
    }
  };
  ellipse(14, 22, 15, 3, (x, y) => set(x, y, y > 22 ? 'g' : 'w'));
  for (let y = 6; y <= 21; y++) {
    const half = 13 - Math.round(((y - 6) / 15) ** 2 * 5);
    for (let x = 14 - half; x <= 14 + half; x++) set(x, y, x <= 14 - half + 2 ? 'W' : x >= 14 + half - 3 ? 'g' : y === 12 || y === 13 ? 'r' : 'w');
  }
  ellipse(28, 13, 3.4, 5.4, (x, y) => {
    const d = ((x - 28) / 3.4) ** 2 + ((y - 13) / 5.4) ** 2;
    if (d >= 0.45 && grid[y][x] === '.') set(x, y, d > 0.75 ? 'o' : 'w');
  });
  ellipse(14, 6, 13, 4, (x, y) => set(x, y, 'W'));
  ellipse(14, 6.4, 11.5, 3, (x, y) => set(x, y, 'c'));
  ellipse(14, 6.2, 8, 1.8, (x, y) => set(x, y, 'b'));
  const next = grid.map((row) => [...row]);
  grid.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (ch === '.') return;
      const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (grid[y + dy]?.[x + dx] ?? '.') === '.');
      if (open) next[y][x] = 'o';
    }),
  );
  return next.map((row) => row.join(''));
};

const CUP = sprite(cupRows(), PALETTE, 4);
return { BUILDING_IDS, icon, beanSprite, CUP };
})();

const m12 = (() => {
const { audio } = m3;
const { rand } = m6;
const bell = (note, vol = 0.1, dur = 0.5) => {
  audio.tone({ wave: 'sine', from: note, dur, vol, release: dur * 0.8 });
  audio.tone({ wave: 'sine', from: typeof note === 'number' ? note * 2.76 : note, dur: dur * 0.5, vol: vol * 0.3 });
};

const sfx = {
  serve() {
    audio.noise({ dur: 0.14, vol: 0.1, filter: 'bandpass', from: 1300, to: 2600, q: 1.2 });
    audio.tone({ wave: 'sine', from: rand(650, 900), to: rand(380, 480), dur: 0.1, vol: 0.07 });
  },
  buy() {
    audio.tone({ wave: 'triangle', from: 1568, dur: 0.12, vol: 0.1 });
    audio.tone({ wave: 'triangle', from: 2093, dur: 0.35, vol: 0.1, release: 0.3 });
    audio.noise({ dur: 0.06, vol: 0.12, filter: 'highpass', from: 4000 });
    audio.tone({ wave: 'sine', from: 140, to: 70, dur: 0.12, vol: 0.18 });
  },
  denied() {
    audio.tone({ wave: 'square', from: 180, to: 140, dur: 0.12, vol: 0.05 });
  },
  tab() {
    audio.tone({ wave: 'triangle', from: 880, dur: 0.04, vol: 0.05 });
  },
  achievement() {
    ['E5', 'G5', 'B5', 'E6'].forEach((note, i) => setTimeout(() => bell(note, 0.09, 0.6), i * 100));
  },
  goldAppears() {
    bell('B6', 0.06, 0.8);
  },
  gold() {
    ['C6', 'E6', 'G6', 'C7', 'E7'].forEach((note, i) => setTimeout(() => bell(note, 0.08, 0.5), i * 60));
    audio.noise({ dur: 0.4, vol: 0.05, filter: 'highpass', from: 6000 });
  },
};
return { sfx };
})();

const m9 = (() => {
const { BUILDINGS, ACHIEVEMENTS } = m8;
const { fmt } = m7;
const { BUILDING_IDS, icon, beanSprite } = m10;
const { sfx } = m12;
const TABS = [
  ['shop', 'Boutique'],
  ['upgrades', 'Améliorations'],
  ['achievements', 'Succès'],
  ['stats', 'Stats'],
];

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const iconCanvas = (img, className = 'cc-icon') => {
  const canvas = el('canvas', className);
  canvas.width = img.width;
  canvas.height = img.height;
  canvas.getContext('2d').drawImage(img, 0, 0);
  canvas.setAttribute('aria-hidden', 'true');
  return canvas;
};

const duration = (seconds) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min ${Math.floor(seconds % 60)} s`;
};

const upgradeIcon = (u) => (u.kind === 'building' ? icon(BUILDING_IDS[u.target], 3) : u.kind === 'global' ? beanSprite(3) : icon('barista', 3));

const createUi = (stage, eco, { onBuy, onUpgrade }) => {
  stage.classList.add('cc');
  const sceneBox = el('div', 'cc-scene');
  const canvas = el('canvas', 'cc-canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'button');
  canvas.setAttribute('aria-label', 'Servir un café : cliquer sur la tasse');
  const hud = el('div', 'cc-hud');
  const countEl = el('b', 'cc-count', '0');
  const rateEl = el('span', 'cc-rate', '0 par seconde');
  const bonusEl = el('span', 'cc-bonus');
  bonusEl.hidden = true;
  hud.append(el('span', 'cc-label', 'Cafés'), countEl, rateEl, bonusEl);
  const toasts = el('div', 'cc-toasts');
  toasts.setAttribute('role', 'status');
  sceneBox.append(canvas, hud, toasts);

  const shop = el('section', 'cc-shop');
  const tabs = el('div', 'cc-tabs');
  tabs.setAttribute('role', 'tablist');
  const panels = {};
  const tabButtons = {};
  let current = 'shop';
  let qty = 1;

  const select = (id, silent) => {
    current = id;
    Object.entries(panels).forEach(([key, panel]) => (panel.hidden = key !== id));
    Object.entries(tabButtons).forEach(([key, btn]) => btn.setAttribute('aria-selected', String(key === id)));
    if (!silent) sfx.tab();
    refresh(true);
  };

  TABS.forEach(([id, label]) => {
    const button = el('button', 'cc-tab', label);
    button.type = 'button';
    button.setAttribute('role', 'tab');
    button.addEventListener('click', () => select(id));
    tabButtons[id] = button;
    tabs.append(button);
    const panel = el('div', 'cc-panel');
    panel.setAttribute('role', 'tabpanel');
    panels[id] = panel;
  });
  shop.append(tabs, ...Object.values(panels));
  stage.append(sceneBox, shop);

  const qtyBar = el('div', 'cc-qty');
  qtyBar.append(el('span', '', 'Acheter'));
  const qtyButtons = [1, 10].map((n) => {
    const button = el('button', 'cc-qty-btn', `×${n}`);
    button.type = 'button';
    button.addEventListener('click', () => {
      qty = n;
      sfx.tab();
      refresh(true);
    });
    qtyBar.append(button);
    return [n, button];
  });
  const list = el('div', 'cc-list');
  panels.shop.append(qtyBar, list);

  const rows = BUILDINGS.map((b, i) => {
    const button = el('button', 'cc-row');
    button.type = 'button';
    const info = el('span', 'cc-info');
    const name = el('strong', '', b.name);
    const cost = el('span', 'cc-cost');
    const detail = el('small', '', b.desc);
    info.append(name, cost, detail);
    const owned = el('span', 'cc-owned');
    button.append(iconCanvas(icon(BUILDING_IDS[i], 3)), info, owned);
    button.addEventListener('click', () => onBuy(i, qty));
    list.append(button);
    return { button, cost, detail, owned };
  });

  const upgradeList = el('div', 'cc-list');
  const upgradeEmpty = el('p', 'cc-empty', 'Rien à acheter pour le moment. Continue à servir !');
  panels.upgrades.append(upgradeList, upgradeEmpty);
  let upgradeKey = '';
  let upgradeRows = [];

  const trophyGrid = el('div', 'cc-trophies');
  const trophyCount = el('p', 'cc-empty');
  panels.achievements.append(trophyCount, trophyGrid);
  const trophies = ACHIEVEMENTS.map((a) => {
    const tile = el('div', 'cc-trophy');
    tile.append(el('strong', '', a.name), el('small', '', a.desc));
    trophyGrid.append(tile);
    return tile;
  });

  const statsList = el('dl', 'cc-stats');
  panels.stats.append(statsList);

  const reset = el('div', 'cc-modal');
  reset.hidden = true;
  reset.setAttribute('role', 'dialog');
  stage.append(reset);

  const refreshShop = () => {
    const s = eco.state;
    qtyButtons.forEach(([n, button]) => button.setAttribute('aria-pressed', String(n === qty)));
    rows.forEach((row, i) => {
      const price = eco.price(i, qty);
      row.cost.textContent = `${fmt(price)} café${price > 1 ? 's' : ''}${qty > 1 ? ` (×${qty})` : ''}`;
      row.button.classList.toggle('is-afford', s.cafes >= price);
      row.owned.textContent = s.counts[i] || '';
      const each = eco.buildingCps(i);
      const share = s.counts[i] ? ` · total ${fmt(each * s.counts[i], 1)}/s` : '';
      row.detail.textContent = `${BUILDINGS[i].desc} +${fmt(each, 1)}/s chacun${share}`;
      row.button.disabled = false;
      row.button.setAttribute('aria-disabled', String(s.cafes < price));
    });
  };

  const refreshUpgrades = (force) => {
    const available = eco.upgrades();
    const key = available.map((u) => u.id).join(',');
    if (key !== upgradeKey || force) {
      upgradeKey = key;
      upgradeList.replaceChildren();
      upgradeRows = available.map((u) => {
        const button = el('button', 'cc-row');
        button.type = 'button';
        const info = el('span', 'cc-info');
        const cost = el('span', 'cc-cost', `${fmt(u.cost)} cafés`);
        info.append(el('strong', '', u.name), cost, el('small', '', u.desc));
        button.append(iconCanvas(upgradeIcon(u)), info);
        button.addEventListener('click', () => onUpgrade(u.id));
        upgradeList.append(button);
        return { button, cost: u.cost };
      });
      upgradeEmpty.hidden = available.length > 0;
    }
    upgradeRows.forEach((row) => {
      const afford = eco.state.cafes >= row.cost;
      row.button.classList.toggle('is-afford', afford);
      row.button.setAttribute('aria-disabled', String(!afford));
    });
    tabButtons.upgrades.dataset.count = available.length ? String(available.length) : '';
  };

  const refreshTrophies = () => {
    const have = new Set(eco.state.achievements);
    trophies.forEach((tile, i) => tile.classList.toggle('is-done', have.has(ACHIEVEMENTS[i].id)));
    trophyCount.textContent = `${have.size} / ${ACHIEVEMENTS.length} succès · chaque succès ajoute +1 % de production.`;
  };

  const refreshStats = () => {
    const s = eco.state;
    const entries = [
      ['Cafés produits (total)', fmt(s.total)],
      ['Cafés en stock', fmt(s.cafes)],
      ['Production', `${fmt(eco.cps, 1)} / s`],
      ['Valeur d’un clic', fmt(eco.clickValue, 1)],
      ['Clics', fmt(s.clicks)],
      ['Bâtiments', fmt(eco.totalBuildings)],
      ['Améliorations', `${s.upgrades.length}`],
      ['Succès', `${s.achievements.length} / ${ACHIEVEMENTS.length}`],
      ['Grains d’or attrapés', fmt(s.golden)],
      ['Temps de jeu', duration(s.playTime)],
      ['Gagné hors ligne (dernière fois)', fmt(s.offline)],
      ['Ouverture du café', new Date(s.started).toLocaleDateString('fr-FR')],
    ];
    statsList.replaceChildren(...entries.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', v)]));
  };

  function refresh(force = false) {
    const s = eco.state;
    countEl.textContent = fmt(s.cafes);
    rateEl.textContent = `${fmt(eco.cps, 1)} par seconde`;
    bonusEl.hidden = s.bonus <= 0;
    if (s.bonus > 0) bonusEl.textContent = `Grain d’or ×7 · ${Math.ceil(s.bonus)} s`;
    if (current === 'shop') refreshShop();
    if (current === 'upgrades' || force) refreshUpgrades(force);
    if (current === 'achievements' || force) refreshTrophies();
    if (current === 'stats') refreshStats();
    if (current !== 'upgrades') tabButtons.upgrades.dataset.count = String(eco.upgrades().length || '');
  }

  const toast = (title, text, kind = 'success') => {
    const node = el('div', `cc-toast is-${kind}`);
    node.append(el('strong', '', title), el('span', '', text));
    toasts.append(node);
    setTimeout(() => node.classList.add('is-out'), 4200);
    setTimeout(() => node.remove(), 4800);
    while (toasts.children.length > 4) toasts.firstElementChild.remove();
  };

  const confirmReset = (onYes) => {
    const title = el('h2', '', 'Fermer le café ?');
    const text = el('p', '', 'Toute ta progression (cafés, bâtiments, améliorations, succès) sera effacée. Ton record de cafés produits est conservé.');
    const actions = el('div', 'cc-modal-actions');
    const no = el('button', 'cc-btn is-ghost', 'Garder mon café');
    const yes = el('button', 'cc-btn', 'Tout effacer');
    [no, yes].forEach((b) => (b.type = 'button'));
    no.addEventListener('click', () => (reset.hidden = true));
    yes.addEventListener('click', () => {
      reset.hidden = true;
      onYes();
    });
    actions.append(no, yes);
    const box = el('div', 'cc-modal-box');
    box.append(title, text, actions);
    reset.replaceChildren(box);
    reset.hidden = false;
    no.focus({ preventScroll: true });
  };

  select('shop', true);

  return { canvas, refresh, toast, confirmReset, select };
};
return { createUi };
})();

const m14 = (() => {
const W = 640;
const H = 520;
const COUNTER_Y = 440;
const LAMP = { x: 78, y: 150 };
const SIGN = { x: 320, y: 242, text: 'CAFÉ DU RÉVERBÈRE' };

const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const surface = (dpr) => {
  const canvas = document.createElement('canvas');
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  return [canvas, g];
};

const gradient = (g, y0, y1, stops) => {
  const grad = g.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([at, color]) => grad.addColorStop(at, color));
  return grad;
};

const STARS = (() => {
  const rand = rng(11);
  return Array.from({ length: 46 }, () => ({ x: rand() * W, y: rand() * 250, phase: rand() * 6.28, size: rand() > 0.85 ? 2 : 1 }));
})();

const drawSky = (g) => {
  const rand = rng(3);
  g.fillStyle = gradient(g, 0, 400, [[0, '#060513'], [0.55, '#1d1233'], [1, '#55263a']]);
  g.fillRect(0, 0, W, 440);
  g.fillStyle = '#ffe9b8';
  g.beginPath();
  g.arc(560, 52, 17, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#060513';
  g.beginPath();
  g.arc(568, 47, 15, 0, Math.PI * 2);
  g.fill();
  for (let x = -10; x < W; ) {
    const w = 24 + rand() * 30;
    const h = 30 + rand() * 60;
    g.fillStyle = '#150c1f';
    g.fillRect(x, 340 - h, w, h);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = `rgb(255 207 128 / ${0.25 + rand() * 0.4})`;
      g.fillRect(x + 4 + rand() * (w - 10), 340 - h + 6 + rand() * (h - 14), 3, 4);
    }
    x += w + 2;
  }
  g.fillStyle = '#100818';
  g.beginPath();
  [[500, 340], [512, 292], [524, 252], [530, 190], [534, 120], [538, 190], [544, 252], [556, 292], [568, 340], [556, 340], [540, 306], [534, 306], [528, 306], [512, 340]].forEach(([x, y], i) =>
    i ? g.lineTo(x, y) : g.moveTo(x, y),
  );
  g.closePath();
  g.fill();
  g.fillStyle = '#1c1229';
  g.fillRect(522, 188, 24, 4);
  g.fillRect(516, 250, 36, 5);
  g.fillStyle = '#17121c';
  g.fillRect(0, 340, W, 60);
  g.fillStyle = 'rgb(255 214 160 / 0.35)';
  for (let x = 6; x < W; x += 48) g.fillRect(x, 371, 24, 2);
  g.fillStyle = '#2e2431';
  g.fillRect(0, 400, W, 40);
  g.fillStyle = '#4b3c45';
  g.fillRect(0, 400, W, 3);
  g.strokeStyle = 'rgb(255 255 255 / 0.05)';
  g.lineWidth = 1;
  for (let x = 0; x < W; x += 22) {
    g.beginPath();
    g.moveTo(x, 403);
    g.lineTo(x - 6, 440);
    g.stroke();
  }
  for (let y = 414; y < 440; y += 13) g.fillRect(0, y, W, 1);
};

const drawRoof = (g) => {
  g.fillStyle = gradient(g, 66, 120, [[0, '#516074'], [1, '#2a323e']]);
  g.beginPath();
  g.moveTo(100, 122);
  g.lineTo(122, 66);
  g.lineTo(518, 66);
  g.lineTo(540, 122);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgb(0 0 0 / 0.25)';
  for (let y = 74; y < 122; y += 8) {
    g.beginPath();
    g.moveTo(100, y);
    g.lineTo(540, y);
    g.stroke();
  }
  g.fillStyle = 'rgb(255 255 255 / 0.18)';
  g.fillRect(122, 66, 396, 3);
  [[140, 44], [480, 44]].forEach(([x, y]) => {
    g.fillStyle = '#6b3a2a';
    g.fillRect(x, y, 20, 40);
    g.fillStyle = '#2a1c1a';
    g.fillRect(x - 3, y - 4, 26, 6);
    g.fillStyle = 'rgb(0 0 0 / 0.3)';
    for (let r = y + 8; r < y + 40; r += 8) g.fillRect(x, r, 20, 1);
  });
  [175, 440].forEach((x) => {
    g.fillStyle = '#2a323e';
    g.fillRect(x - 2, 76, 34, 36);
    g.fillStyle = '#ffd48a';
    g.fillRect(x + 3, 84, 24, 28);
    g.fillStyle = '#1a2028';
    g.fillRect(x + 14, 84, 2, 28);
    g.fillStyle = '#2a323e';
    g.beginPath();
    g.moveTo(x - 4, 80);
    g.lineTo(x + 15, 66);
    g.lineTo(x + 34, 80);
    g.closePath();
    g.fill();
  });
};

const drawUpperFloor = (g) => {
  g.fillStyle = gradient(g, 120, 218, [[0, '#7d6c5c'], [1, '#54463c']]);
  g.fillRect(110, 120, 420, 98);
  g.fillStyle = 'rgb(0 0 0 / 0.22)';
  g.fillRect(110, 120, 420, 4);
  g.fillStyle = 'rgb(255 235 200 / 0.12)';
  g.fillRect(110, 124, 420, 2);
  [170, 270, 370, 470].forEach((cx) => {
    g.fillStyle = '#12302b';
    g.fillRect(cx - 24, 132, 48, 74);
    g.fillStyle = gradient(g, 138, 204, [[0, '#ffd890'], [1, '#e0903f']]);
    g.fillRect(cx - 18, 138, 36, 66);
    g.fillStyle = '#12302b';
    g.fillRect(cx - 1, 138, 2, 66);
    g.fillRect(cx - 18, 168, 36, 2);
    g.fillStyle = '#1b3a34';
    g.fillRect(cx - 32, 138, 8, 66);
    g.fillRect(cx + 24, 138, 8, 66);
    g.fillStyle = '#10100f';
    g.fillRect(cx - 30, 200, 60, 3);
    for (let x = cx - 28; x <= cx + 28; x += 6) g.fillRect(x, 190, 1.5, 12);
  });
};

const drawFascia = (g) => {
  g.fillStyle = '#0f332c';
  g.fillRect(110, 218, 420, 34);
  g.strokeStyle = '#c9a14a';
  g.lineWidth = 2;
  g.strokeRect(116, 223, 408, 24);
  g.fillStyle = 'rgb(0 0 0 / 0.35)';
  g.fillRect(110, 248, 420, 4);
};

const drawAwning = (g) => {
  for (let i = 0, x = 106; x < 534; i++, x += 24) {
    g.fillStyle = i % 2 ? '#f2e4cb' : '#c4403a';
    g.fillRect(x, 252, 24, 26);
    g.beginPath();
    g.arc(x + 12, 278, 12, 0, Math.PI);
    g.fill();
  }
  g.fillStyle = gradient(g, 252, 292, [[0, 'rgb(0 0 0 / 0.15)'], [1, 'rgb(0 0 0 / 0)']]);
  g.fillRect(106, 252, 428, 40);
  g.fillStyle = gradient(g, 290, 340, [[0, 'rgb(0 0 0 / 0.5)'], [1, 'rgb(0 0 0 / 0)']]);
  g.fillRect(122, 290, 396, 50);
};

const drawVitrine = (g) => {
  g.fillStyle = gradient(g, 284, 440, [[0, '#ffd89a'], [0.5, '#d68a45'], [1, '#7c4020']]);
  g.fillRect(122, 284, 396, 156);
  [[330, 5], [372, 4]].forEach(([y]) => {
    g.fillStyle = '#4a2a16';
    g.fillRect(130, y, 380, 4);
  });
  const rand = rng(5);
  [320, 362].forEach((y, row) => {
    for (let x = 136; x < 500; x += 16 + rand() * 10) {
      const kind = rand();
      g.fillStyle = kind > 0.66 ? '#f4e6cf' : kind > 0.33 ? '#c4403a' : '#6b3d20';
      g.fillRect(x, y - (row ? 8 : 10), 8, row ? 8 : 10);
    }
  });
  [[240], [320], [400]].forEach(([x]) => {
    g.fillStyle = '#2a1c14';
    g.fillRect(x, 284, 1.5, 18);
    g.fillStyle = '#d9a441';
    g.beginPath();
    g.moveTo(x - 12, 312);
    g.lineTo(x + 13, 312);
    g.lineTo(x + 7, 298);
    g.lineTo(x - 6, 298);
    g.closePath();
    g.fill();
  });
  g.strokeStyle = '#0e2a24';
  g.lineWidth = 10;
  g.strokeRect(122, 284, 396, 160);
  [110, 518].forEach((x) => {
    g.fillStyle = gradient(g, 218, 440, [[0, '#8a7868'], [1, '#4b3f36']]);
    g.fillRect(x, 252, 12, 188);
  });
  g.fillStyle = '#3a2f2a';
  g.fillRect(110, 432, 420, 8);
};

const drawLamp = (g) => {
  const { x, y } = LAMP;
  g.fillStyle = '#1d1a22';
  g.fillRect(x - 4, y + 20, 8, 280);
  g.fillRect(x - 9, 420, 18, 20);
  g.fillRect(x - 6, 400, 12, 6);
  g.fillRect(x - 6, y + 14, 12, 6);
  g.fillStyle = '#2a2330';
  g.beginPath();
  g.moveTo(x - 14, y - 12);
  g.lineTo(x + 14, y - 12);
  g.lineTo(x + 18, y - 22);
  g.lineTo(x - 18, y - 22);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffcf7a';
  g.fillRect(x - 12, y - 11, 24, 24);
  g.fillStyle = '#1d1a22';
  g.fillRect(x - 13, y - 11, 2, 24);
  g.fillRect(x + 11, y - 11, 2, 24);
  g.fillRect(x - 1, y - 11, 2, 24);
  g.fillRect(x - 14, y + 13, 28, 4);
};

const drawCounter = (g) => {
  g.fillStyle = gradient(g, 440, 472, [[0, '#d99a58'], [1, '#8a5428']]);
  g.fillRect(0, 440, W, 32);
  g.fillStyle = 'rgb(255 240 210 / 0.45)';
  g.fillRect(0, 440, W, 2);
  g.fillStyle = 'rgb(0 0 0 / 0.25)';
  g.fillRect(0, 470, W, 4);
  g.fillStyle = gradient(g, 472, 520, [[0, '#4a2a17'], [1, '#2a150b']]);
  g.fillRect(0, 472, W, 48);
  g.fillStyle = '#c9a14a';
  g.fillRect(0, 474, W, 3);
  g.strokeStyle = 'rgb(0 0 0 / 0.35)';
  g.lineWidth = 2;
  for (let x = 0; x < W; x += 80) g.strokeRect(x + 8, 486, 64, 28);
};

const buildBackdrop = (dpr) => {
  const [sky, s] = surface(dpr);
  drawSky(s);
  const [facade, f] = surface(dpr);
  drawRoof(f);
  drawUpperFloor(f);
  drawFascia(f);
  drawVitrine(f);
  drawAwning(f);
  drawLamp(f);
  drawCounter(f);
  const [vignette, v] = surface(dpr);
  const shade = v.createRadialGradient(W / 2, H * 0.55, 160, W / 2, H * 0.55, 440);
  shade.addColorStop(0, 'rgb(0 0 0 / 0)');
  shade.addColorStop(1, 'rgb(5 2 12 / 0.55)');
  v.fillStyle = shade;
  v.fillRect(0, 0, W, H);
  return { sky, facade, vignette };
};
return { W, H, COUNTER_Y, LAMP, SIGN, STARS, buildBackdrop };
})();

const m13 = (() => {
const { createParticles, createFloaters, rand, randInt, clamp } = m6;
const { buildBackdrop, W, H, COUNTER_Y, LAMP, SIGN, STARS } = m14;
const { icon, beanSprite, CUP } = m10;
const CUP_X = 320;
const CUP_BASE = 470;
const CUP_HIT = { x1: 236, y1: 340, x2: 404, y2: 490 };
const FONT = '"Caveat", "Palatino Linotype", Palatino, Georgia, serif';
const IDS = ['barista', 'moulin', 'percolateur', 'expresso', 'terrasse', 'torrefacteur', 'camion', 'chaine', 'plantation', 'satellite'];
const VITRINE = [
  [0, 160, 100],
  [1, 224, 100],
  [2, 416, 100],
  [3, 480, 100],
];
const GOLD_LIFE = 13;

const createScene = (canvas, { calm = false } = {}) => {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const layers = buildBackdrop(dpr);
  const sparks = createParticles(260);
  const floaters = createFloaters();
  const drops = Array.from({ length: calm ? 28 : 90 }, () => ({ x: rand(0, W), y: rand(0, COUNTER_Y), speed: rand(420, 640), len: rand(6, 12) }));
  const puffs = [];
  const beans = [];
  const bean = beanSprite(5);
  let t = 0;
  let squash = 0;
  let gold = null;
  let view = { counts: IDS.map(() => 0), bonus: 0, cps: 0 };

  const puff = (x, y, { size = 7, grow = 14, rise = 26, life = 1.6, alpha = 0.3, tone = '255 255 255', drift = 4 } = {}) => {
    if (puffs.length < 90) puffs.push({ x, y, size, grow, rise, life, max: life, alpha, tone, drift, phase: rand(0, 6.28) });
  };

  const count = (id) => view.counts[IDS.indexOf(id)];
  const copies = (id, steps) => steps.filter((n) => count(id) >= n).length;

  const drawIcon = (id, x, bottom, scale, { rotate = 0, stretch = 1, alpha = 1 } = {}) => {
    const img = icon(id, scale);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, bottom);
    ctx.rotate(rotate);
    ctx.scale(1, stretch);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, -img.width / 2, -img.height + scale);
    ctx.restore();
  };

  const glow = (x, y, r, color, alpha) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgb(${color} / ${alpha})`);
    g.addColorStop(1, `rgb(${color} / 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };

  const drawStars = () => {
    STARS.forEach((s) => {
      ctx.fillStyle = `rgb(255 240 220 / ${0.35 + 0.35 * Math.sin(t * 1.5 + s.phase)})`;
      ctx.fillRect(s.x, s.y, s.size, s.size);
    });
  };

  const drawFarLayer = () => {
    if (count('satellite') > 0) {
      const n = 1 + copies('satellite', [10]);
      for (let i = 0; i < n; i++) {
        const x = ((t * 16 + i * 330) % (W + 120)) - 60;
        drawIcon('satellite', x, 70 + Math.sin(x * 0.02 + i) * 18 + 24, 3, { rotate: Math.sin(t + i) * 0.1 });
        if (Math.sin(t * 5 + i) > 0.6) {
          ctx.fillStyle = '#ff9a3c';
          ctx.fillRect(x - 1, 70 + Math.sin(x * 0.02 + i) * 18 - 22, 3, 3);
        }
      }
    }
    [[6, 3, 1], [586, 3, 10], [52, 2, 30], [556, 2, 60]].forEach(([x, scale, need]) => {
      if (count('chaine') < need) return;
      ctx.drawImage(icon('chaine', scale), x, 340 - 14 * scale);
      glow(x + 8 * scale, 340 - 9 * scale, 26, '255 200 110', 0.22);
    });
    if (count('camion') > 0) {
      const n = 1 + copies('camion', [25]);
      for (let i = 0; i < n; i++) {
        const x = ((t * 58 + i * 400) % (W + 260)) - 130;
        drawIcon('camion', x, 398, 4);
        ctx.fillStyle = 'rgb(255 230 160 / 0.5)';
        ctx.fillRect(x + 42, 372, 18, 3);
      }
    }
  };

  const drawRoaster = () => {
    if (count('torrefacteur') < 1) return;
    const n = 1 + copies('torrefacteur', [10]);
    for (let i = 0; i < n; i++) {
      const x = 330 - i * 120;
      drawIcon('torrefacteur', x, 118, 4, { stretch: 1 + Math.sin(t * 3 + i) * 0.01 });
      glow(x - 2, 112, 26, '255 130 40', 0.3 + 0.1 * Math.sin(t * 9 + i));
      if (Math.random() < 0.05) puff(x + 18, 58, { size: 6, grow: 20, rise: 34, life: 2.4, alpha: 0.28, tone: '170 170 180', drift: 16 });
    }
  };

  const drawVitrineItems = () => {
    VITRINE.forEach(([i, x]) => {
      const id = IDS[i];
      const n = count(id);
      if (!n) return;
      const side = x < 320 ? -1 : 1;
      for (let k = copies(id, [25, 10]); k > 0; k--) drawIcon(id, x + side * 26 * k, 366 - k * 3, 3, { alpha: 0.75 });
      const phase = t * (i === 0 ? 5 : 3) + i;
      drawIcon(id, x, 438, 4, { rotate: i === 1 ? Math.sin(phase) * 0.05 : 0, stretch: 1 + Math.sin(phase) * (i === 2 ? 0.015 : 0.02) });
      if (i === 3 && Math.random() < 0.06) puff(x + 14, 380, { size: 4, grow: 10, rise: 30, life: 1.2, alpha: 0.35 });
      if (i === 2 && Math.random() < 0.03) puff(x - 8, 384, { size: 3, grow: 8, rise: 24, life: 1, alpha: 0.3 });
    });
  };

  const drawStreetItems = () => {
    if (count('terrasse') > 0) {
      ctx.strokeStyle = 'rgb(20 10 10 / 0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(530, 150);
      ctx.quadraticCurveTo(580, 190, 636, 170);
      ctx.stroke();
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        const x = (1 - u) ** 2 * 530 + 2 * u * (1 - u) * 580 + u * u * 636;
        const y = (1 - u) ** 2 * 150 + 2 * u * (1 - u) * 190 + u * u * 170;
        ctx.fillStyle = ['#ffd27a', '#ff8a5c', '#fff0c0'][i % 3];
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t * 3 + i);
        ctx.fillRect(x - 1.5, y + 1, 3, 3);
        ctx.globalAlpha = 1;
      }
      drawIcon('terrasse', 574, 438, 4);
      if (count('terrasse') >= 10) drawIcon('terrasse', 620, 436, 3);
    }
    if (count('plantation') > 0) {
      drawIcon('plantation', 34, 438, 4, { rotate: Math.sin(t * 1.4) * 0.015 });
      if (count('plantation') >= 10) drawIcon('plantation', 66, 438, 3);
    }
  };

  const drawSign = () => {
    const blink = Math.sin(t * 1.3) > 0.985 || Math.sin(t * 0.37 + 2) > 0.995 ? 0.35 : 1;
    ctx.save();
    ctx.font = `700 27px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '3px';
    ctx.shadowColor = '#ff8a3c';
    ctx.shadowBlur = calm ? 6 : 14;
    ctx.fillStyle = `rgb(255 214 160 / ${blink})`;
    ctx.fillText(SIGN.text, SIGN.x, SIGN.y);
    ctx.restore();
  };

  const drawLight = () => {
    ctx.globalCompositeOperation = 'lighter';
    const flick = calm ? 0 : Math.sin(t * 13) * 0.02 + Math.sin(t * 5) * 0.02;
    glow(320, 370, 230, '255 170 80', 0.16 + flick);
    [240, 320, 400].forEach((x) => glow(x, 306, 40, '255 210 120', 0.45));
    glow(LAMP.x, LAMP.y, 200, '255 190 100', 0.3 + flick * 2);
    glow(LAMP.x, 420, 90, '255 190 100', 0.18);
    if (count('chaine') > 0) glow(320, 400, 330, '255 120 60', 0.04);
    if (view.bonus > 0) glow(320, 300, 360, '255 210 70', 0.1 + 0.05 * Math.sin(t * 6));
    ctx.globalCompositeOperation = 'source-over';
  };

  const drawRain = () => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, COUNTER_Y);
    ctx.clip();
    ctx.strokeStyle = 'rgb(190 210 255 / 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    drops.forEach((d) => {
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 2, d.y + d.len);
    });
    ctx.stroke();
    ctx.restore();
  };

  const drawGold = () => {
    if (!gold) return;
    const fade = clamp((GOLD_LIFE - gold.age) / 1.5, 0, 1);
    const x = gold.x + Math.sin(gold.age * 1.3) * 26;
    const y = gold.y + Math.sin(gold.age * 2.1) * 12;
    gold.cx = x;
    gold.cy = y;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.globalCompositeOperation = 'lighter';
    glow(x, y, 70, '255 200 60', 0.55 + 0.2 * Math.sin(gold.age * 8));
    ctx.globalCompositeOperation = 'source-over';
    ctx.translate(x, y);
    ctx.rotate(Math.sin(gold.age * 2) * 0.35);
    ctx.drawImage(bean, -bean.width / 2, -bean.height / 2);
    ctx.restore();
  };

  const drawCup = () => {
    const s = squash;
    const sx = 1 + 0.08 * s;
    const sy = 1 - 0.1 * s;
    ctx.save();
    if (view.bonus > 0) {
      ctx.globalCompositeOperation = 'lighter';
      glow(CUP_X, 420, 130, '255 200 70', 0.4);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.translate(CUP_X, CUP_BASE);
    ctx.scale(sx, sy);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(CUP, -58, -100);
    ctx.restore();
    ctx.fillStyle = 'rgb(0 0 0 / 0.25)';
    ctx.beginPath();
    ctx.ellipse(CUP_X, CUP_BASE + 4, 74 * sx, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  const drawPuffs = () =>
    puffs.forEach((p) => {
      const k = 1 - p.life / p.max;
      const r = p.size + p.grow * k;
      ctx.fillStyle = `rgb(${p.tone} / ${p.alpha * Math.sin(Math.min(1, k * 1.2) * Math.PI)})`;
      ctx.beginPath();
      ctx.arc(p.x + Math.sin(p.phase + k * 5) * p.drift, p.y - p.rise * k * p.max, r, 0, Math.PI * 2);
      ctx.fill();
    });

  const drawBeans = () =>
    beans.forEach((b) => {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      ctx.fillStyle = '#5b3319';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2a1408';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.quadraticCurveTo(0, -1.5, 4, 0.5);
      ctx.stroke();
      ctx.restore();
    });

  return {
    canvas,
    set view(value) {
      view = value;
    },
    get gold() {
      return gold;
    },

    serve(text) {
      squash = 1;
      const x = CUP_X + rand(-50, 50);
      floaters.add(text, x, 350, { color: '#ffe3b0', size: 27, font: FONT, life: 1, rise: 60 });
      for (let i = 0; i < randInt(3, 5); i++) {
        beans.push({ x: CUP_X + rand(-20, 20), y: 372, vx: rand(-110, 110), vy: rand(-300, -190), rot: rand(0, 6), vr: rand(-9, 9) });
      }
      for (let i = 0; i < 3; i++) puff(318 + rand(-12, 12), 392, { size: 8, grow: 18, rise: 40, life: 1.4, alpha: 0.4 });
    },

    note(text, color = '#ffd98a') {
      floaters.add(text, rand(250, 390), rand(330, 360), { color, size: 19, font: FONT, life: 1.4, rise: 30 });
    },

    spawnGold() {
      gold = { x: rand(70, W - 70), y: rand(100, 300), age: 0, cx: 0, cy: 0 };
    },

    catchGold() {
      if (!gold) return;
      sparks.emit({ x: gold.cx, y: gold.cy, count: 36, speed: [60, 260], life: [0.5, 1.1], size: [3, 6], color: ['#ffd24a', '#fff3b8', '#ff9a3c'], gravity: 200, shape: 'circle' });
      gold = null;
    },

    goldHit(x, y) {
      return Boolean(gold) && Math.hypot(x - gold.cx, y - gold.cy) < 44;
    },

    celebrate() {
      sparks.emit({ x: 320, y: 300, count: 40, speed: [80, 240], life: [0.6, 1.2], size: [2, 5], color: ['#ffd98a', '#fff3b8', '#ff9a3c'], gravity: 160 });
    },

    update(dt) {
      t += dt;
      squash = Math.max(0, squash - dt * 6);
      drops.forEach((d) => {
        d.y += d.speed * dt;
        d.x -= 40 * dt;
        if (d.y > COUNTER_Y) Object.assign(d, { y: -10, x: rand(0, W + 40) });
      });
      if (Math.random() < dt * 5) puff(318, 394, { size: 6, grow: 16, rise: 34, life: 2.2, alpha: 0.22, drift: 5 });
      puffs.forEach((p) => (p.life -= dt));
      for (let i = puffs.length - 1; i >= 0; i--) if (puffs[i].life <= 0) puffs.splice(i, 1);
      beans.forEach((b) => {
        b.vy += 900 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.vr * dt;
      });
      for (let i = beans.length - 1; i >= 0; i--) if (beans[i].y > 470) beans.splice(i, 1);
      if (gold) {
        gold.age += dt;
        if (gold.age > GOLD_LIFE) gold = null;
        else if (Math.random() < dt * 14) sparks.emit({ x: gold.cx, y: gold.cy, count: 1, speed: [10, 40], life: [0.4, 0.8], size: [2, 3], color: '#ffe38a', shape: 'circle' });
      }
      sparks.update(dt);
      floaters.update(dt);
    },

    draw() {
      ctx.drawImage(layers.sky, 0, 0, W, H);
      drawStars();
      drawFarLayer();
      ctx.drawImage(layers.facade, 0, 0, W, H);
      drawRoaster();
      drawVitrineItems();
      drawStreetItems();
      drawSign();
      drawLight();
      drawRain();
      drawPuffs();
      drawGold();
      drawCup();
      drawBeans();
      sparks.draw(ctx);
      floaters.draw(ctx);
      ctx.drawImage(layers.vignette, 0, 0, W, H);
    },

    toCanvas(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return { x: ((clientX - rect.left) / rect.width) * W, y: ((clientY - rect.top) / rect.height) * H };
    },
  };
};
return { CUP_HIT, createScene };
})();

const m15 = (() => {
const seq = (...parts) =>
  parts
    .map(([note, len]) => [note, ...Array(len - 1).fill('-')].join(' '))
    .join(' ');

const walk = (notes) => notes.map((n) => `${n} -`).join(' ');

const CHORDS = {
  Dm9: 'F3+A3+C4+E4',
  G13: 'F3+B3+E4',
  Cmaj9: 'E3+G3+B3+D4',
  A7alt: 'G3+Bb3+C#4',
  Em7: 'G3+B3+D4',
  Fmaj7: 'A3+C4+E4',
};

const FORM = ['Dm9', 'G13', 'Cmaj9', 'A7alt', 'Dm9', 'G13', 'Em7', 'A7alt', 'Fmaj7', 'Em7', 'Dm9', 'G13', 'Em7', 'A7alt', 'Dm9', 'G13'];

const comp = (name, i) => {
  const c = CHORDS[name];
  return i % 2 ? `. . ${c} - . . ${c} .` : `${c} - . ${c} . . ${c} -`;
};

const bass = [
  ['D2', 'F2', 'A2', 'C3'], ['G2', 'B2', 'D3', 'F3'], ['C3', 'E3', 'G3', 'E3'], ['A2', 'C#3', 'E3', 'Eb3'],
  ['D2', 'F2', 'A2', 'C3'], ['G2', 'B2', 'D3', 'B2'], ['E2', 'G2', 'B2', 'D3'], ['A2', 'C#3', 'E3', 'Eb3'],
  ['F2', 'A2', 'C3', 'E3'], ['E2', 'G2', 'B2', 'D3'], ['D2', 'F2', 'A2', 'C3'], ['G2', 'B2', 'D3', 'F3'],
  ['E2', 'G2', 'B2', 'D3'], ['A2', 'C#3', 'E3', 'G3'], ['D2', 'F2', 'A2', 'C3'], ['G2', 'B2', 'D3', 'Ab2'],
]
  .map(walk)
  .join(' ');

const melody = [
  [['.', 2], ['F4', 1], ['A4', 1], ['C5', 2], ['A4', 2]],
  [['G4', 3], ['F4', 1], ['E4', 2], ['.', 2]],
  [['E4', 2], ['G4', 2], ['D5', 3], ['.', 1]],
  [['C#5', 2], ['Bb4', 1], ['A4', 1], ['G4', 2], ['.', 2]],
  [['.', 1], ['A4', 1], ['D5', 2], ['C5', 1], ['A4', 1], ['F4', 2]],
  [['G4', 2], ['B4', 2], ['D5', 2], ['E5', 2]],
  [['D5', 3], ['B4', 1], ['G4', 2], ['.', 2]],
  [['A4', 1], ['C#5', 1], ['E5', 2], ['Eb5', 1], ['D5', 1], ['.', 2]],
  [['A4', 3], ['C5', 1], ['E5', 4]],
  [['D5', 2], ['B4', 2], ['G4', 4]],
  [['F4', 1], ['A4', 1], ['C5', 2], ['E5', 2], ['D5', 2]],
  [['B4', 3], ['G4', 1], ['E4', 2], ['.', 2]],
  [['.', 2], ['G4', 1], ['B4', 1], ['D5', 2], ['B4', 2]],
  [['C#5', 2], ['E5', 2], ['G5', 2], ['E5', 2]],
  [['F5', 3], ['E5', 1], ['D5', 2], ['A4', 2]],
  [['B4', 4], ['.', 4]],
]
  .map((bar) => seq(...bar))
  .join(' ');

const rideA = 'kh . h h h . h h';
const rideB = 'h . h sh h . h h';
const drums = [rideA, rideB, rideA, rideB, rideA, rideB, rideA, 'h . h sh h s h h'].join(' ');

const chords = FORM.map(comp).join(' ');

const cafeSong = {
  bpm: 76,
  steps: 2,
  swing: 0.33,
  tracks: [
    { wave: 'drums', vol: 0.1, pattern: drums },
    { wave: 'triangle', vol: 0.2, gate: 0.85, attack: 0.012, release: 0.12, pattern: bass },
    { wave: 'sine', vol: 0.055, gate: 0.95, attack: 0.008, release: 0.5, detune: -7, pattern: chords },
    { wave: 'sine', vol: 0.05, gate: 0.95, attack: 0.008, release: 0.5, detune: 7, pattern: chords },
    { wave: 'triangle', vol: 0.085, gate: 0.9, attack: 0.03, release: 0.25, vibrato: 2.5, pattern: melody },
  ],
};
return { cafeSong };
})();

const m0 = (() => {
const { createShell, audio } = m2;
const { rand } = m6;
const { createEconomy, fmt, GOLD_MULT, GOLD_TIME } = m7;
const { createUi } = m9;
const { createScene, CUP_HIT } = m13;
const { cafeSong } = m15;
const { sfx } = m12;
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
return {};
})();
