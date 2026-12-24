const m1 = (() => {
document.fonts?.load('16px "Press Start 2P"');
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
const W = 480;
const H = 640;
const COLS = 10;
const ROWS = 22;
const HIDDEN = 2;
const CELL = 28;
const BX = 100;
const BY = 40;
const GROUND_Y = 606;
const FONT = 'ui-monospace, "Cascadia Code", Menlo, Consolas, monospace';
const FONT_DISPLAY = '"Press Start 2P", ui-monospace, monospace';
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
return { W, H, COLS, ROWS, HIDDEN, CELL, BX, BY, GROUND_Y, FONT, FONT_DISPLAY, CALM };
})();

const m7 = (() => {
const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

const COLORS = {
  I: '#35e6ff',
  O: '#ffd23f',
  T: '#d65bff',
  S: '#4dff9a',
  Z: '#ff4d6d',
  J: '#5b8cff',
  L: '#ff9a3c',
};

const BASE = {
  I: ['0000', '1111', '0000', '0000'],
  O: ['11', '11'],
  T: ['010', '111', '000'],
  S: ['011', '110', '000'],
  Z: ['110', '011', '000'],
  J: ['100', '111', '000'],
  L: ['001', '111', '000'],
};

const rotateMatrix = (m) => m.map((_, y) => m.map((__, x) => m[m.length - 1 - x][y]));

const cellsOf = (m) => m.flatMap((row, y) => row.flatMap((v, x) => (v ? [[x, y]] : [])));

const SHAPES = Object.fromEntries(
  TYPES.map((type) => {
    let m = BASE[type].map((row) => [...row].map(Number));
    const states = [];
    for (let i = 0; i < 4; i++) {
      states.push(cellsOf(m));
      m = rotateMatrix(m);
    }
    return [type, states];
  }),
);

const parse = (text) =>
  text.split(' ').map((pair) => {
    const [x, y] = pair.split(',').map(Number);
    return [x, -y];
  });

const KICKS_JLSTZ = {
  '01': '0,0 -1,0 -1,1 0,-2 -1,-2',
  10: '0,0 1,0 1,-1 0,2 1,2',
  12: '0,0 1,0 1,-1 0,2 1,2',
  21: '0,0 -1,0 -1,1 0,-2 -1,-2',
  23: '0,0 1,0 1,1 0,-2 1,-2',
  32: '0,0 -1,0 -1,-1 0,2 -1,2',
  30: '0,0 -1,0 -1,-1 0,2 -1,2',
  '03': '0,0 1,0 1,1 0,-2 1,-2',
};

const KICKS_I = {
  '01': '0,0 -2,0 1,0 -2,-1 1,2',
  10: '0,0 2,0 -1,0 2,1 -1,-2',
  12: '0,0 -1,0 2,0 -1,2 2,-1',
  21: '0,0 1,0 -2,0 1,-2 -2,1',
  23: '0,0 2,0 -1,0 2,1 -1,-2',
  32: '0,0 -2,0 1,0 -2,-1 1,2',
  30: '0,0 1,0 -2,0 1,-2 -2,1',
  '03': '0,0 -1,0 2,0 -1,2 2,-1',
};

const table = (source) => Object.fromEntries(Object.entries(source).map(([key, value]) => [key, parse(value)]));
const TABLES = { I: table(KICKS_I), JLSTZ: table(KICKS_JLSTZ) };

const kicks = (type, from, to) => {
  if (type === 'O') return [[0, 0]];
  return (type === 'I' ? TABLES.I : TABLES.JLSTZ)[`${from}${to}`];
};

const createBag = () => {
  let bag = [];
  return () => {
    if (!bag.length) {
      bag = [...TYPES];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    return bag.pop();
  };
};
return { TYPES, COLORS, SHAPES, kicks, createBag };
})();

const m8 = (() => {
const { COLS, ROWS, HIDDEN } = m6;
const { SHAPES, TYPES, kicks, createBag } = m7;
const LOCK_DELAY = 0.5;
const MAX_LOCK_RESETS = 15;
const DAS = 0.14;
const ARR = 0.035;
const LINE_POINTS = [0, 100, 300, 500, 800];
const CLEAR_TIME = 0.5;

const gravityFor = (level) => Math.max(0.02, (0.8 - (level - 1) * 0.007) ** (level - 1));

const createLogic = (events) => {
  const state = {
    grid: [],
    rowOffset: [],
    piece: null,
    queue: [],
    hold: null,
    canHold: true,
    level: 1,
    lines: 0,
    combo: -1,
    backToBack: false,
    clearing: null,
    over: false,
    lockTimer: 0,
    lockResets: 0,
    lowestY: 0,
    fall: 0,
    grounded: false,
    das: { dir: 0, last: 0, timer: 0, active: false },
  };
  let nextType = createBag();

  const emptyRow = () => Array(COLS).fill(0);

  const collides = (type, rot, x, y) =>
    SHAPES[type][rot].some(([cx, cy]) => {
      const gx = x + cx;
      const gy = y + cy;
      return gx < 0 || gx >= COLS || gy >= ROWS || (gy >= 0 && state.grid[gy][gx]);
    });

  const pieceCells = (piece = state.piece) => SHAPES[piece.type][piece.rot].map(([cx, cy]) => [piece.x + cx, piece.y + cy]);

  const ghostY = () => {
    let y = state.piece.y;
    while (!collides(state.piece.type, state.piece.rot, state.piece.x, y + 1)) y += 1;
    return y;
  };

  const refill = () => {
    while (state.queue.length < 4) state.queue.push(nextType());
  };

  const spawn = (held) => {
    refill();
    const type = held ?? state.queue.shift();
    refill();
    state.piece = { type, rot: 0, x: type === 'O' ? 4 : 3, y: 1 };
    state.lockTimer = 0;
    state.lockResets = 0;
    state.lowestY = state.piece.y;
    state.fall = 0;
    state.grounded = false;
    if (collides(type, 0, state.piece.x, state.piece.y)) {
      state.over = true;
      events.over();
      return;
    }
    events.spawn(type);
  };

  const touchLock = () => {
    if (!state.grounded || state.lockResets >= MAX_LOCK_RESETS) return;
    state.lockTimer = 0;
    state.lockResets += 1;
  };

  const tryMove = (dx, dy) => {
    const p = state.piece;
    if (collides(p.type, p.rot, p.x + dx, p.y + dy)) return false;
    p.x += dx;
    p.y += dy;
    if (p.y > state.lowestY) {
      state.lowestY = p.y;
      state.lockResets = 0;
      state.lockTimer = 0;
    } else if (dx) {
      touchLock();
    }
    return true;
  };

  const shift = (dir) => {
    if (state.clearing || state.over || !tryMove(dir, 0)) return false;
    events.move();
    return true;
  };

  const rotate = (dir = 1) => {
    if (state.clearing || state.over) return false;
    const p = state.piece;
    const to = (p.rot + dir + 4) % 4;
    for (const [kx, ky] of kicks(p.type, p.rot, to)) {
      if (!collides(p.type, to, p.x + kx, p.y + ky)) {
        p.rot = to;
        p.x += kx;
        p.y += ky;
        if (p.y > state.lowestY) {
          state.lowestY = p.y;
          state.lockResets = 0;
        }
        touchLock();
        events.rotate();
        return true;
      }
    }
    return false;
  };

  const removeRows = (rows) => {
    const sorted = [...rows].sort((a, b) => a - b);
    const kept = state.grid.filter((_, y) => !sorted.includes(y));
    const offsets = state.grid.map((_, y) => {
      if (sorted.includes(y)) return null;
      return sorted.filter((r) => r > y).length;
    });
    state.grid = [...sorted.map(emptyRow), ...kept];
    state.rowOffset = [...sorted.map(() => 0), ...offsets.filter((o) => o !== null)];
    return state.rowOffset;
  };

  const finishClear = () => {
    const { rows } = state.clearing;
    state.clearing = null;
    removeRows(rows);
    if (state.grid.every((row) => row.every((v) => !v))) events.perfect(2000 * state.level);
    const level = Math.min(30, 1 + Math.floor(state.lines / 10));
    if (level > state.level) {
      state.level = level;
      events.levelUp(level);
    }
    spawn();
  };

  const lock = () => {
    const cells = pieceCells();
    const index = TYPES.indexOf(state.piece.type) + 1;
    cells.forEach(([x, y]) => {
      if (y >= 0) state.grid[y][x] = index;
    });
    const locked = state.piece;
    state.piece = null;
    state.canHold = true;
    events.lock(cells, locked.type);
    if (cells.every(([, y]) => y < HIDDEN)) {
      state.over = true;
      events.over();
      return;
    }
    const rows = state.grid.flatMap((row, y) => (row.every(Boolean) ? [y] : []));
    if (!rows.length) {
      state.combo = -1;
      spawn();
      return;
    }
    state.combo += 1;
    let points = LINE_POINTS[Math.min(rows.length, 4)] * state.level;
    const quad = rows.length >= 4;
    const b2b = quad && state.backToBack;
    if (b2b) points = Math.floor(points * 1.5);
    state.backToBack = quad;
    const comboPoints = state.combo > 0 ? 50 * state.combo * state.level : 0;
    state.lines += rows.length;
    state.clearing = { rows, time: 0, duration: CLEAR_TIME };
    events.clear({ rows, count: rows.length, combo: state.combo, b2b, points: points + comboPoints, comboPoints });
  };

  const hardDrop = () => {
    if (state.clearing || state.over || !state.piece) return;
    const from = state.piece.y;
    const to = ghostY();
    state.piece.y = to;
    const trail = pieceCells();
    events.hardDrop(to - from, trail);
    lock();
  };

  const swapHold = () => {
    if (state.clearing || state.over || !state.canHold || !state.piece) return;
    const current = state.piece.type;
    const previous = state.hold;
    state.hold = current;
    state.canHold = false;
    spawn(previous ?? undefined);
    events.hold();
  };

  const stepHorizontal = (dt, held) => {
    const das = state.das;
    const left = held('left');
    const right = held('right');
    const dir = left && right ? das.last : left ? -1 : right ? 1 : 0;
    if (dir !== das.dir) {
      das.dir = dir;
      das.timer = 0;
      das.active = false;
    }
    if (!dir) return;
    das.timer += dt;
    if (!das.active) {
      if (das.timer < DAS) return;
      das.active = true;
      das.timer -= DAS;
      shift(dir);
    }
    while (das.timer >= ARR) {
      das.timer -= ARR;
      shift(dir);
    }
  };

  const stepGravity = (dt, held) => {
    const p = state.piece;
    const soft = held('down');
    const interval = soft ? Math.min(gravityFor(state.level), 0.035) : gravityFor(state.level);
    const grounded = collides(p.type, p.rot, p.x, p.y + 1);
    if (grounded) {
      if (!state.grounded) events.land();
      state.grounded = true;
      state.lockTimer += dt * (soft ? 3 : 1);
      if (state.lockTimer >= LOCK_DELAY) lock();
      return;
    }
    state.grounded = false;
    state.fall += dt;
    while (state.fall >= interval && state.piece && !collides(p.type, p.rot, p.x, p.y + 1)) {
      state.fall -= interval;
      tryMove(0, 1);
      if (soft) events.soft();
    }
  };

  return {
    state,
    collides,
    pieceCells,
    ghostY,
    shift,
    rotate,
    hardDrop,
    hold: swapHold,
    press(dir) {
      state.das.last = dir;
      state.das.dir = dir;
      state.das.timer = 0;
      state.das.active = false;
      shift(dir);
    },
    reset() {
      state.grid = Array.from({ length: ROWS }, emptyRow);
      state.rowOffset = Array(ROWS).fill(0);
      Object.assign(state, { hold: null, canHold: true, level: 1, lines: 0, combo: -1, backToBack: false, clearing: null, over: false });
      state.das = { dir: 0, last: 0, timer: 0, active: false };
      state.queue = [];
      nextType = createBag();
      spawn();
    },
    update(dt, held) {
      if (state.over) return;
      if (state.clearing) {
        state.clearing.time += dt;
        if (state.clearing.time >= state.clearing.duration) finishClear();
        return;
      }
      if (!state.piece) return;
      stepHorizontal(dt, held);
      if (state.piece) stepGravity(dt, held);
    },
  };
};
return { gravityFor, createLogic };
})();

const m10 = (() => {
const G = {
  ナ: ['..#..', '..#..', '#####', '..#..', '.##..', '.#...', '#....'],
  イ: ['...#.', '..#..', '.##..', '#.#..', '..#..', '..#..', '..#..'],
  ト: ['.#...', '.#...', '.##..', '.#.##', '.#...', '.#...', '.#...'],
  ミ: ['.###.', '...#.', '.....', '.###.', '...#.', '.....', '####.'],
  ン: ['##...', '.##.#', '....#', '...#.', '..#..', '.#...', '#....'],
  エ: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  コ: ['#####', '....#', '....#', '....#', '....#', '....#', '#####'],
  ー: ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  ロ: ['#####', '#...#', '#...#', '#...#', '#...#', '#...#', '#####'],
  ヨ: ['#####', '....#', '....#', '#####', '....#', '....#', '#####'],
  ユ: ['.####', '....#', '....#', '.####', '....#', '....#', '#####'],
  ニ: ['.###.', '.....', '.....', '.....', '.....', '.....', '#####'],
};

const WORDS = ['ナイト', 'ミント', 'エコー', 'ロン', 'ヨコ', 'ユニ'];

const glyph = (char) => G[char];
return { WORDS, glyph };
})();

const m11 = (() => {
const { COLORS, TYPES } = m7;
const PAD = 10;
const cache = new Map();

const rgba = (hex, alpha) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

const roundRect = (g, x, y, w, h, r) => {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
};

const glassCell = (g, color, size, ghost) => {
  const x = PAD + 1;
  const s = size - 2;
  if (ghost) {
    roundRect(g, x + 1, x + 1, s - 2, s - 2, 4);
    g.fillStyle = rgba(color, 0.08);
    g.fill();
    g.strokeStyle = rgba(color, 0.55);
    g.lineWidth = 1.5;
    g.stroke();
    return;
  }
  g.save();
  g.shadowColor = color;
  g.shadowBlur = 9;
  roundRect(g, x, x, s, s, 5);
  g.fillStyle = rgba(color, 0.55);
  g.fill();
  g.restore();
  const body = g.createLinearGradient(x, x, x + s, x + s);
  body.addColorStop(0, rgba('#ffffff', 0.55));
  body.addColorStop(0.35, rgba(color, 0.85));
  body.addColorStop(1, rgba(color, 0.45));
  roundRect(g, x, x, s, s, 5);
  g.fillStyle = body;
  g.fill();
  g.strokeStyle = rgba('#ffffff', 0.7);
  g.lineWidth = 1.2;
  roundRect(g, x + 0.6, x + 0.6, s - 1.2, s - 1.2, 4.5);
  g.stroke();
  g.save();
  roundRect(g, x, x, s, s, 5);
  g.clip();
  g.fillStyle = 'rgba(255, 255, 255, 0.22)';
  g.beginPath();
  g.moveTo(x, x);
  g.lineTo(x + s * 0.75, x);
  g.lineTo(x, x + s * 0.75);
  g.fill();
  g.fillStyle = 'rgba(0, 0, 0, 0.18)';
  g.fillRect(x, x + s * 0.72, s, s * 0.3);
  g.restore();
  g.fillStyle = 'rgba(255, 255, 255, 0.9)';
  g.fillRect(x + 4, x + 3, s * 0.3, 2);
  g.fillRect(x + 3, x + 4, 2, s * 0.2);
};

const cellSprite = (type, size, ghost = false) => {
  const key = `${type}${size}${ghost}`;
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = size + PAD * 2;
  canvas.height = size + PAD * 2;
  glassCell(canvas.getContext('2d'), COLORS[type], size, ghost);
  cache.set(key, canvas);
  return canvas;
};

const drawCell = (ctx, type, x, y, size, { ghost = false, alpha = 1, scale = 1 } = {}) => {
  const img = cellSprite(type, size, ghost);
  const s = img.width * scale;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  ctx.drawImage(img, x - ((PAD * 2 + size) * scale - size) / 2, y - ((PAD * 2 + size) * scale - size) / 2, s, s);
  ctx.globalAlpha = prev;
};

const typeByIndex = (index) => TYPES[index - 1];
return { rgba, cellSprite, drawCell, typeByIndex };
})();

const m12 = (() => {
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

const m9 = (() => {
const { W, H, GROUND_Y, CALM } = m6;
const { glyph, WORDS } = m10;
const { rgba } = m11;
const { createParticles, rand, lerp, clamp } = m12;
const THEMES = [
  { top: '#0a0620', mid: '#2a0f4a', low: '#8a2a8a', glow: '#ff3fa4', far: '#1d1040', near: '#0d0723', neon: ['#ff3fa4', '#35e6ff', '#ffd23f'] },
  { top: '#04101f', mid: '#0b2a4a', low: '#1a7a9a', glow: '#35e6ff', far: '#0d2442', near: '#061325', neon: ['#35e6ff', '#ff3fa4', '#7dffb2'] },
  { top: '#150a1e', mid: '#4a1530', low: '#d0602a', glow: '#ff9a3c', far: '#2e1236', near: '#150a1b', neon: ['#ff9a3c', '#ff4d6d', '#ffe27a'] },
  { top: '#03140f', mid: '#0a3a2e', low: '#228a6a', glow: '#4dff9a', far: '#0c2c2c', near: '#051719', neon: ['#4dff9a', '#35e6ff', '#ff3fa4'] },
  { top: '#1a0508', mid: '#4a0f1f', low: '#b0283e', glow: '#ff4d6d', far: '#2c0d1e', near: '#15060e', neon: ['#ff4d6d', '#ffd23f', '#d65bff'] },
  { top: '#070722', mid: '#1a1a5a', low: '#5a4ad0', glow: '#9b7bff', far: '#16164c', near: '#09092a', neon: ['#9b7bff', '#ff3fa4', '#35e6ff'] },
];

const LAYER_W = W + 70;
const PX = 3;

const seeded = (seed) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const makeCanvas = (w, h) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
};

const buildSky = (theme) => {
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, theme.top);
  sky.addColorStop(0.55, theme.mid);
  sky.addColorStop(1, theme.low);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  const rng = seeded(7);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = rgba('#ffffff', rng() * 0.5 + 0.1);
    g.fillRect(Math.floor(rng() * W), Math.floor(rng() * 300), 1, 1);
  }
  const moon = g.createRadialGradient(350, 150, 4, 350, 150, 120);
  moon.addColorStop(0, rgba(theme.glow, 0.55));
  moon.addColorStop(0.2, rgba(theme.glow, 0.2));
  moon.addColorStop(1, rgba(theme.glow, 0));
  g.fillStyle = moon;
  g.fillRect(200, 0, 280, 300);
  g.fillStyle = rgba('#ffffff', 0.8);
  g.beginPath();
  g.arc(350, 150, 15, 0, Math.PI * 2);
  g.fill();
  return canvas;
};

const buildSkyline = (theme, { seed, minW, maxW, minH, maxH, color, windowChance, scale }) => {
  const canvas = makeCanvas(LAYER_W, GROUND_Y + 2);
  const g = canvas.getContext('2d');
  const rng = seeded(seed);
  const buildings = [];
  let x = -10;
  while (x < LAYER_W) {
    const w = Math.floor(lerp(minW, maxW, rng()));
    const h = Math.floor(lerp(minH, maxH, rng()));
    const top = GROUND_Y - h;
    const body = g.createLinearGradient(0, top, 0, GROUND_Y);
    body.addColorStop(0, color);
    body.addColorStop(1, rgba(theme.low, scale > 1 ? 0.35 : 0.5));
    g.fillStyle = body;
    g.fillRect(x, top, w, h + 2);
    g.fillStyle = rgba(theme.glow, scale > 1 ? 0.28 : 0.15);
    g.fillRect(x + w - 2, top, 2, h);
    g.fillRect(x, top, w, 1);
    if (rng() > 0.55) {
      g.fillStyle = color;
      g.fillRect(x + w / 2 - 1, top - 14, 2, 14);
    }
    const size = scale > 1 ? 4 : 2;
    for (let wy = top + 8; wy < GROUND_Y - 10; wy += size * 2.4) {
      for (let wx = x + 5; wx < x + w - 6; wx += size * 2.2) {
        if (rng() > windowChance) continue;
        const hue = rng();
        g.fillStyle = rgba(hue > 0.8 ? theme.neon[1] : hue > 0.4 ? '#ffe9a8' : theme.neon[0], 0.35 + rng() * 0.5);
        g.fillRect(Math.floor(wx), Math.floor(wy), size, size);
      }
    }
    buildings.push({ x, w, top });
    x += w + Math.floor(rng() * 6);
  }
  return { canvas, buildings };
};

const makeSign = (word, color, vertical) => {
  const chars = [...word];
  const gw = 5 * PX;
  const gh = 7 * PX;
  const gap = PX * 2;
  const w = (vertical ? gw : chars.length * gw + (chars.length - 1) * gap) + 12;
  const h = (vertical ? chars.length * gh + (chars.length - 1) * gap : gh) + 12;
  const make = (on) => {
    const canvas = makeCanvas(w + 24, h + 24);
    const g = canvas.getContext('2d');
    g.translate(12, 12);
    g.fillStyle = 'rgba(5, 3, 14, 0.8)';
    g.beginPath();
    g.roundRect(0, 0, w, h, 4);
    g.fill();
    g.save();
    g.shadowColor = color;
    g.shadowBlur = on ? 10 : 0;
    g.strokeStyle = on ? color : rgba(color, 0.18);
    g.lineWidth = 1.5;
    g.stroke();
    g.fillStyle = on ? color : rgba(color, 0.14);
    chars.forEach((char, i) => {
      const ox = 6 + (vertical ? 0 : i * (gw + gap));
      const oy = 6 + (vertical ? i * (gh + gap) : 0);
      glyph(char).forEach((row, y) =>
        [...row].forEach((cell, x) => cell === '#' && g.fillRect(ox + x * PX, oy + y * PX, PX - 0.5, PX - 0.5)),
      );
    });
    g.restore();
    return canvas;
  };
  return { on: make(true), off: make(false), w: w + 24, h: h + 24 };
};

const SIGN_SLOTS = [
  { x: 4, y: 360, vertical: true },
  { x: 40, y: 470, vertical: true },
  { x: 428, y: 330, vertical: true },
  { x: 388, y: 470, vertical: true },
  { x: 8, y: 6, vertical: false },
  { x: 410, y: 8, vertical: false },
  { x: 150, y: 150, vertical: false, title: true },
  { x: 260, y: 250, vertical: false, title: true },
];

const buildLayers = (theme) => ({
  sky: buildSky(theme),
  far: buildSkyline(theme, { seed: 11, minW: 24, maxW: 52, minH: 150, maxH: 330, color: theme.far, windowChance: 0.12, scale: 1 }).canvas,
  near: buildSkyline(theme, { seed: 29, minW: 44, maxW: 90, minH: 220, maxH: 470, color: theme.near, windowChance: 0.3, scale: 2 }).canvas,
});

const buildFog = (theme) => {
  const canvas = makeCanvas(W * 2, 120);
  const g = canvas.getContext('2d');
  const rng = seeded(3);
  for (let i = 0; i < 9; i++) {
    const x = rng() * W * 2;
    const grad = g.createRadialGradient(x, 80, 0, x, 80, 110);
    grad.addColorStop(0, rgba(theme.glow, 0.13));
    grad.addColorStop(1, rgba(theme.glow, 0));
    g.fillStyle = grad;
    g.fillRect(x - 110, 0, 220, 120);
  }
  return canvas;
};

const createCity = () => {
  const layerCache = new Map();
  const fogCache = new Map();
  const particles = createParticles(160);
  let theme = 0;
  let previous = null;
  let fade = 0;
  let time = 0;
  let parallax = 0;
  const layersFor = (index) => {
    if (!layerCache.has(index)) {
      layerCache.set(index, buildLayers(THEMES[index]));
      fogCache.set(index, buildFog(THEMES[index]));
    }
    return layerCache.get(index);
  };

  const signs = SIGN_SLOTS.map((slot, i) => ({ ...slot, word: WORDS[i % WORDS.length], seed: i * 1.7, mode: ['steady', 'flicker', 'pulse'][i % 3], sprites: new Map() }));
  const signSprite = (sign, index) => {
    if (!sign.sprites.has(index)) sign.sprites.set(index, makeSign(sign.word, THEMES[index].neon[signs.indexOf(sign) % 3], sign.vertical));
    return sign.sprites.get(index);
  };
  const intensity = (sign) => {
    if (sign.mode === 'pulse') return 0.65 + 0.35 * Math.sin(time * 2.2 + sign.seed);
    if (sign.mode === 'flicker') {
      const phase = (time * 0.3 + sign.seed) % 1;
      if (phase < 0.07) return Math.floor(time * 22) % 2 ? 0.15 : 1;
      return 1;
    }
    return Math.sin(time * 0.9 + sign.seed) > -0.85 ? 1 : 0.2;
  };

  const drops = Array.from({ length: CALM ? 50 : 130 }, () => ({
    x: rand(-40, W + 40),
    y: rand(-H, GROUND_Y),
    speed: rand(520, 820),
    len: rand(8, 18),
    end: rand(GROUND_Y + 4, H - 4),
    front: Math.random() < 0.2,
  }));
  const ripples = [];

  const drawLayer = (ctx, layers, alpha, dx) => {
    ctx.globalAlpha = alpha;
    ctx.drawImage(layers.sky, 0, 0);
    ctx.drawImage(layers.far, -35 + dx * 0.4, 0);
    ctx.drawImage(layers.near, -35 + dx, 0);
    ctx.globalAlpha = 1;
  };

  const drawSigns = (ctx, index, title) => {
    signs.forEach((sign) => {
      if (sign.title && !title) return;
      const sprite = signSprite(sign, index);
      const k = intensity(sign);
      const x = sign.x - 12 + parallax * 12;
      ctx.drawImage(sprite.off, x, sign.y - 12);
      ctx.globalAlpha = k;
      ctx.drawImage(sprite.on, x, sign.y - 12);
      ctx.globalAlpha = 1;
    });
  };

  const drawGround = (ctx, layers, index, title) => {
    const theme_ = THEMES[index];
    const ground = ctx.createLinearGradient(0, GROUND_Y, 0, H);
    ground.addColorStop(0, rgba(theme_.near, 1));
    ground.addColorStop(1, '#05030c');
    ctx.fillStyle = ground;
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    const depth = H - GROUND_Y;
    const sx = 35 - parallax * 22;
    for (let y = 0; y < depth; y += 3) {
      ctx.globalAlpha = 0.42 * (1 - y / depth);
      const wobble = Math.sin(time * 2 + y * 0.9) * 2;
      ctx.drawImage(layers.near, sx, GROUND_Y - y - 3, W, 3, wobble, GROUND_Y + y, W, 3);
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    signs.forEach((sign) => {
      if (sign.title && !title) return;
      const color = THEMES[index].neon[signs.indexOf(sign) % 3];
      const k = intensity(sign) * 0.22;
      const grad = ctx.createLinearGradient(0, GROUND_Y, 0, H);
      grad.addColorStop(0, rgba(color, k));
      grad.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(sign.x + parallax * 12, GROUND_Y, sign.vertical ? 24 : 50, depth);
    });
    ctx.restore();
    const edge = ctx.createLinearGradient(0, GROUND_Y - 3, 0, GROUND_Y + 10);
    edge.addColorStop(0, rgba(THEMES[index].glow, 0));
    edge.addColorStop(0.3, rgba(THEMES[index].glow, 0.45));
    edge.addColorStop(1, rgba(THEMES[index].glow, 0));
    ctx.fillStyle = edge;
    ctx.fillRect(0, GROUND_Y - 3, W, 13);
    const fog = fogCache.get(index);
    ctx.globalAlpha = 0.9;
    const fx = -((time * 8) % W);
    ctx.drawImage(fog, fx, GROUND_Y - 100);
    ctx.drawImage(fog, fx + W * 2 - 1, GROUND_Y - 100);
    ctx.globalAlpha = 1;
  };

  return {
    get theme() {
      return theme;
    },
    setTheme(index) {
      const next = index % THEMES.length;
      if (next === theme) return;
      previous = theme;
      theme = next;
      fade = 1;
      layersFor(next);
    },
    setParallax(value) {
      parallax = lerp(parallax, clamp(value, -1, 1), 0.06);
    },
    update(dt) {
      time += dt;
      if (fade > 0) fade = Math.max(0, fade - dt / 1.6);
      drops.forEach((d) => {
        d.y += d.speed * dt;
        d.x -= d.speed * 0.1 * dt;
        if (d.y < d.end) return;
        if (!d.front) {
          ripples.push({ x: d.x, y: d.end, life: 0.6, max: 0.6 });
          if (ripples.length > 40) ripples.shift();
          if (Math.random() < 0.5 && !CALM) particles.emit({ x: d.x, y: d.end, count: 2, speed: [25, 70], angle: [-Math.PI * 0.85, -Math.PI * 0.15], life: [0.15, 0.3], size: [1, 2], color: '#bcd4ff', gravity: 260 });
        }
        d.y = rand(-60, -4);
        d.x = rand(-20, W + 60);
        d.end = rand(GROUND_Y + 4, H - 4);
      });
      ripples.forEach((r) => (r.life -= dt));
      while (ripples.length && ripples[0].life <= 0) ripples.shift();
      particles.update(dt);
    },
    draw(ctx, { title = false } = {}) {
      const layers = layersFor(theme);
      const dx = parallax * 22;
      if (fade > 0 && previous !== null) drawLayer(ctx, layersFor(previous), 1, dx);
      drawLayer(ctx, layers, fade > 0 ? 1 - fade : 1, dx);
      drawSigns(ctx, theme, title);
      drawGround(ctx, layers, theme, title);
      this.drawRain(ctx, false);
    },
    drawRain(ctx, front) {
      ctx.lineCap = 'round';
      ctx.lineWidth = front ? 1.6 : 1;
      ctx.strokeStyle = front ? 'rgba(190, 210, 255, 0.22)' : 'rgba(170, 195, 255, 0.34)';
      ctx.beginPath();
      drops.forEach((d) => {
        if (d.front !== front || d.y > d.end) return;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + d.len * 0.1, d.y + d.len * (front ? 1.8 : 1));
      });
      ctx.stroke();
      if (front) return;
      ctx.strokeStyle = 'rgba(200, 220, 255, 0.5)';
      ctx.lineWidth = 1;
      ripples.forEach((r) => {
        const p = 1 - r.life / r.max;
        ctx.globalAlpha = (1 - p) * 0.7;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, 2 + p * 11, 1 + p * 3, 0, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
      particles.draw(ctx);
    },
  };
};
return { THEMES, createCity };
})();

const m13 = (() => {
const { BX, BY, CELL, COLS, HIDDEN, FONT_DISPLAY, CALM } = m6;
const { rgba } = m11;
const { createParticles, createFloaters, ease } = m12;
const createEffects = () => {
  const particles = createParticles(500);
  const floaters = createFloaters();
  let banners = [];
  let trails = [];
  let lockFlashes = [];
  let waves = [];

  const cellX = (x) => BX + x * CELL;
  const cellY = (y) => BY + (y - HIDDEN) * CELL;

  return {
    particles,
    floaters,
    clear() {
      particles.clear();
      floaters.clear();
      banners = [];
      trails = [];
      lockFlashes = [];
      waves = [];
    },
    banner(text, color, { sub = '', size = 40, duration = 1.3 } = {}) {
      banners.push({ text, sub, color, size, time: 0, duration });
    },
    lock(cells, color) {
      lockFlashes.push({ cells, color, life: 0.25 });
    },
    trail(cells, distance, color) {
      if (distance < 2) return;
      trails.push({ cells, distance, color, life: 0.22 });
      cells.forEach(([x, y]) =>
        particles.emit({ x: cellX(x) + CELL / 2, y: cellY(y) + CELL, count: CALM ? 1 : 3, speed: [20, 90], angle: [-Math.PI, 0], life: [0.2, 0.5], size: [1.5, 3], color, gravity: 220 }),
      );
    },
    burst(rows, colorOf) {
      rows.forEach((row) => {
        waves.push({ y: cellY(row), life: 0.5, max: 0.5 });
        for (let x = 0; x < COLS; x++) {
          particles.emit({
            x: cellX(x) + CELL / 2,
            y: cellY(row) + CELL / 2,
            count: CALM ? 1 : 4,
            speed: [60, rows.length >= 4 ? 340 : 230],
            life: [0.45, 1],
            size: [2, 5],
            color: [colorOf(row, x), '#ffffff'],
            gravity: 420,
            drag: 0.6,
          });
        }
      });
    },
    sparkle(x, y, color, count = 20) {
      particles.emit({ x, y, count, speed: [40, 200], life: [0.5, 1.1], size: [2, 4], color: [color, '#fff'], gravity: 120, drag: 1 });
    },
    update(dt) {
      particles.update(dt);
      floaters.update(dt);
      banners.forEach((b) => (b.time += dt));
      banners = banners.filter((b) => b.time < b.duration);
      trails.forEach((t) => (t.life -= dt));
      trails = trails.filter((t) => t.life > 0);
      lockFlashes.forEach((l) => (l.life -= dt));
      lockFlashes = lockFlashes.filter((l) => l.life > 0);
      waves.forEach((w) => (w.life -= dt));
      waves = waves.filter((w) => w.life > 0);
    },
    drawUnder(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      trails.forEach((t) => {
        const k = t.life / 0.22;
        t.cells.forEach(([x, y]) => {
          const top = cellY(y - t.distance);
          const grad = ctx.createLinearGradient(0, top, 0, cellY(y) + CELL);
          grad.addColorStop(0, rgba(t.color, 0));
          grad.addColorStop(1, rgba(t.color, 0.45 * k));
          ctx.fillStyle = grad;
          ctx.fillRect(cellX(x) + 3, top, CELL - 6, cellY(y) + CELL - top);
        });
      });
      lockFlashes.forEach((l) => {
        ctx.fillStyle = `rgba(255, 255, 255, ${(l.life / 0.25) * 0.7})`;
        l.cells.forEach(([x, y]) => ctx.fillRect(cellX(x) + 2, cellY(y) + 2, CELL - 4, CELL - 4));
      });
      waves.forEach((w) => {
        const p = 1 - w.life / w.max;
        const x = -80 + p * (COLS * CELL + 160);
        const grad = ctx.createLinearGradient(BX + x - 70, 0, BX + x + 70, 0);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        grad.addColorStop(0.5, `rgba(255, 255, 255, ${0.85 * (1 - p * 0.5)})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(BX, w.y, COLS * CELL, CELL);
      });
      ctx.restore();
    },
    drawOver(ctx) {
      particles.draw(ctx);
      floaters.draw(ctx);
      banners.forEach((b) => {
        const p = b.time / b.duration;
        const intro = ease.outBack(Math.min(1, b.time / 0.28));
        const alpha = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1;
        ctx.save();
        ctx.translate(BX + (COLS * CELL) / 2, BY + 230 - p * 24);
        ctx.scale(0.5 + intro * 0.5, 0.5 + intro * 0.5);
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `400 ${Math.round(b.size * 0.62)}px ${FONT_DISPLAY}`;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 22;
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(8, 4, 24, 0.85)';
        ctx.strokeText(b.text, 0, 0);
        ctx.fillStyle = '#fff';
        ctx.fillText(b.text, 0, 0);
        ctx.shadowBlur = 0;
        if (b.sub) {
          ctx.font = `400 11px ${FONT_DISPLAY}`;
          ctx.fillStyle = b.color;
          ctx.fillText(b.sub, 0, b.size * 0.75);
        }
        ctx.restore();
      });
    },
  };
};
return { createEffects };
})();

const m14 = (() => {
const { W, H, BX, BY, CELL, COLS, ROWS, HIDDEN, FONT, CALM } = m6;
const { drawCell, rgba, typeByIndex } = m11;
const { SHAPES, COLORS } = m7;
const { THEMES } = m9;
const { rand } = m12;
const BW = COLS * CELL;
const BH = (ROWS - HIDDEN) * CELL;
const MINI = 16;

const label = (ctx, text, x, y, color, align = 'left') => {
  ctx.font = `700 11px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
};

const panel = (ctx, x, y, w, h, color) => {
  ctx.fillStyle = 'rgba(8, 4, 24, 0.66)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = rgba(color, 0.45);
  ctx.lineWidth = 1.2;
  ctx.stroke();
};

const miniPiece = (ctx, type, cx, cy, size = MINI, alpha = 1) => {
  const cells = SHAPES[type][0];
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX + 1;
  const h = Math.max(...ys) - minY + 1;
  cells.forEach(([x, y]) => drawCell(ctx, type, cx + (x - minX - w / 2) * size, cy + (y - minY - h / 2) * size, size, { alpha }));
};

const drawBoard = (ctx, logic, fx, { theme, time, dim }) => {
  const s = logic.state;
  const color = THEMES[theme].glow;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.fillStyle = 'rgba(6, 3, 20, 0.74)';
  ctx.beginPath();
  ctx.roundRect(BX - 6, BY - 6, BW + 12, BH + 12, 10);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = rgba(color, 0.85);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < COLS; x++) {
    ctx.moveTo(BX + x * CELL + 0.5, BY);
    ctx.lineTo(BX + x * CELL + 0.5, BY + BH);
  }
  for (let y = 1; y < ROWS - HIDDEN; y++) {
    ctx.moveTo(BX, BY + y * CELL + 0.5);
    ctx.lineTo(BX + BW, BY + y * CELL + 0.5);
  }
  ctx.stroke();

  fx.drawUnder(ctx);

  ctx.save();
  ctx.beginPath();
  ctx.rect(BX - 4, BY - 4, BW + 8, BH + 8);
  ctx.clip();
  const clearing = s.clearing;
  for (let y = HIDDEN; y < ROWS; y++) {
    const row = s.grid[y];
    const rowShift = (s.rowOffset[y] || 0) * CELL;
    const isClearing = clearing?.rows.includes(y);
    const p = clearing ? clearing.time / clearing.duration : 0;
    for (let x = 0; x < COLS; x++) {
      if (!row[x]) continue;
      const type = typeByIndex(row[x]);
      const px = BX + x * CELL;
      const py = BY + (y - HIDDEN) * CELL - rowShift;
      if (isClearing) {
        const scale = Math.max(0, 1 - Math.max(0, p - 0.35) / 0.65);
        drawCell(ctx, type, px, py, CELL, { alpha: scale, scale: 0.6 + scale * 0.4 });
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(0, 1 - p * 2.2)})`;
        ctx.fillRect(px, py, CELL, CELL);
      } else {
        drawCell(ctx, type, px, py, CELL, { alpha: dim ? 0.45 : 1 });
      }
    }
  }
  if (s.piece && !clearing) {
    const gy = logic.ghostY();
    SHAPES[s.piece.type][s.piece.rot].forEach(([cx, cy]) => {
      const y = gy + cy;
      if (y >= HIDDEN) drawCell(ctx, s.piece.type, BX + (s.piece.x + cx) * CELL, BY + (y - HIDDEN) * CELL, CELL, { ghost: true });
    });
    const warn = s.grounded ? 0.75 + 0.25 * Math.sin(time * 30) : 1;
    SHAPES[s.piece.type][s.piece.rot].forEach(([cx, cy]) => {
      const y = s.piece.y + cy;
      if (y >= HIDDEN) drawCell(ctx, s.piece.type, BX + (s.piece.x + cx) * CELL, BY + (y - HIDDEN) * CELL, CELL, { alpha: warn });
    });
  }
  ctx.restore();
};

const drawHud = (ctx, logic, { theme }) => {
  const s = logic.state;
  const color = THEMES[theme].glow;
  const text = '#f2e9ff';

  panel(ctx, 8, 40, 84, 84, color);
  label(ctx, 'RÉSERVE', 50, 56, rgba(color, 0.95), 'center');
  if (s.hold) miniPiece(ctx, s.hold, 50, 92, MINI, s.canHold ? 1 : 0.35);

  panel(ctx, 8, 138, 84, 118, color);
  label(ctx, 'NIVEAU', 50, 156, rgba(color, 0.95), 'center');
  ctx.font = `800 24px ${FONT}`;
  ctx.fillStyle = text;
  ctx.fillText(String(s.level), 50, 182);
  label(ctx, 'LIGNES', 50, 208, rgba(color, 0.95), 'center');
  ctx.font = `800 24px ${FONT}`;
  ctx.fillStyle = text;
  ctx.fillText(String(s.lines), 50, 234);

  panel(ctx, 388, 40, 84, 216, color);
  label(ctx, 'SUIVANTES', 430, 56, rgba(color, 0.95), 'center');
  s.queue.slice(0, 3).forEach((type, i) => miniPiece(ctx, type, 430, 94 + i * 56, MINI));

  if (s.combo > 0) {
    panel(ctx, 388, 270, 84, 44, color);
    label(ctx, 'COMBO', 430, 287, rgba(color, 0.95), 'center');
    ctx.font = `800 18px ${FONT}`;
    ctx.fillStyle = text;
    ctx.textAlign = 'center';
    ctx.fillText(`×${s.combo}`, 430, 307);
  }
  if (s.backToBack) label(ctx, 'SÉRIE ★', 430, 332, '#ffd23f', 'center');
};

const createTitlePieces = () => {
  const types = Object.keys(COLORS);
  const make = (initial) => ({
    type: types[Math.floor(Math.random() * types.length)],
    x: rand(30, W - 30),
    y: initial ? rand(-60, H) : rand(-180, -60),
    speed: rand(18, 44),
    angle: rand(0, Math.PI * 2),
    spin: rand(-0.5, 0.5),
    scale: rand(0.8, 1.5),
    alpha: rand(0.55, 0.95),
  });
  const list = Array.from({ length: CALM ? 6 : 10 }, () => make(true));
  return {
    update(dt) {
      list.forEach((p, i) => {
        p.y += p.speed * dt;
        p.angle += p.spin * dt;
        if (p.y > H + 80) list[i] = make(false);
      });
    },
    draw(ctx) {
      list.forEach((p) => {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.globalAlpha = p.alpha;
        const cells = SHAPES[p.type][0];
        const cx = cells.reduce((a, [x]) => a + x, 0) / 4 + 0.5;
        const cy = cells.reduce((a, [, y]) => a + y, 0) / 4 + 0.5;
        const size = CELL * p.scale;
        cells.forEach(([x, y]) => {
          ctx.save();
          ctx.translate((x + 0.5 - cx) * size, (y + 0.5 - cy) * size);
          ctx.scale(p.scale, p.scale);
          drawCell(ctx, p.type, -CELL / 2, -CELL / 2, CELL);
          ctx.restore();
        });
        ctx.restore();
      });
    },
  };
};
return { drawBoard, drawHud, createTitlePieces };
})();

const m15 = (() => {
const CHORDS = {
  Fmaj7: ['F3', 'A3', 'C4', 'E4'],
  Em7: ['E3', 'G3', 'B3', 'D4'],
  Dm7: ['D3', 'F3', 'A3', 'C4'],
  Gm7: ['G3', 'Bb3', 'D4', 'F4'],
  C7: ['C3', 'E3', 'G3', 'Bb3'],
  Bbmaj7: ['Bb3', 'D4', 'F4', 'A4'],
  Am7: ['A3', 'C4', 'E4', 'G4'],
};

const BASS = {
  Fmaj7: ['F2', 'C3'],
  Em7: ['E2', 'B2'],
  Dm7: ['D2', 'A2'],
  Gm7: ['G2', 'D3'],
  C7: ['C2', 'G2'],
  Bbmaj7: ['Bb1', 'F2'],
  Am7: ['A1', 'E2'],
};

const PROGRESSION = [
  ['Fmaj7'], ['Em7'], ['Dm7'], ['Gm7', 'C7'],
  ['Bbmaj7'], ['Am7'], ['Gm7'], ['C7'],
];

const LEAD = [
  'A4 - . C5 - E5 - - D5 - - C5 - . A4 -',
  'G4 - . B4 - D5 - - B4 - - G4 - . . .',
  'F4 - A4 - C5 - - . D5 - C5 - A4 - - .',
  'Bb4 - - D5 - - C5 - E4 - G4 - Bb4 - - .',
  'D5 - - F5 - - A5 - G5 - F5 - D5 - - .',
  'E5 - - G5 - - E5 - C5 - - . A4 - - .',
  'D5 - Bb4 - D5 - F5 - - - G5 - F5 - D5 -',
  'E5 - - C5 - - G4 - - - Bb4 - . . . .',
  'A4 - . C5 - E5 - - G5 - - E5 - . C5 -',
  'G4 - . B4 - D5 - - B4 - - D5 - E5 - .',
  'F4 - A4 - C5 - - . D5 - C5 - A4 - - .',
  'Bb4 - - D5 - - F5 - - - E5 - . . . .',
  'D5 - - F5 - - A5 - G5 - F5 - D5 - - .',
  'E5 - - G5 - - E5 - C5 - - . A4 - - .',
  'D5 - Bb4 - D5 - F5 - - - G5 - F5 - A5 -',
  'C5 - - E5 - - G4 - - - . . . . . .',
].join(' ');

const split = (bar, make) => {
  const size = 16 / bar.length;
  return bar.flatMap((chord) => make(chord, size));
};

const hold = (token, size) => [token, ...Array(size - 1).fill('-')];

const pad = PROGRESSION.flatMap((bar) => split(bar, (chord, size) => hold(CHORDS[chord].join('+'), size))).join(' ');

const stabs = PROGRESSION.flatMap((bar) =>
  split(bar, (chord, size) => {
    const notes = CHORDS[chord].slice(1).join('+');
    return Array.from({ length: size }, (_, i) => (size === 16 ? (i === 6 || i === 10 ? notes : '.') : i === 6 ? notes : '.'));
  }),
).join(' ');

const bass = PROGRESSION.flatMap((bar) =>
  split(bar, (chord, size) => {
    const [root, fifth] = BASS[chord];
    const octave = root.replace(/\d/, (n) => Number(n) + 1);
    const pattern = size === 16 ? { 0: root, 3: root, 6: octave, 8: root, 11: fifth, 14: octave } : { 0: root, 3: root, 6: octave };
    return Array.from({ length: size }, (_, i) => pattern[i] ?? '.');
  }),
).join(' ');

const drumBar = ['kh', '.', 'h', '.', 'sh', '.', 'h', 'k', 'kh', '.', 'kh', '.', 'sh', '.', 'ho', '.'];
const fillBar = ['kh', '.', 'h', '.', 'sh', '.', 'h', 'k', 'kh', '.', 'h', 's', 'sh', 's', 'sh', 'ko'];
const drums = Array.from({ length: 8 }, (_, i) => (i % 4 === 3 ? fillBar : drumBar).join(' ')).join(' ');

const cache = new Map();

const songFor = (level) => {
  const bpm = 92 + Math.min(Math.floor((level - 1) / 2), 5) * 5;
  if (!cache.has(bpm)) {
    cache.set(bpm, {
      bpm,
      steps: 4,
      swing: 0.16,
      tracks: [
        { wave: 'sine', vol: 0.075, attack: 0.1, release: 0.35, gate: 1, pattern: pad },
        { wave: 'triangle', vol: 0.06, attack: 0.004, release: 0.18, gate: 0.7, detune: 6, pattern: stabs },
        { wave: 'triangle', vol: 0.2, attack: 0.008, release: 0.1, gate: 0.85, pattern: bass },
        { wave: 'triangle', vol: 0.1, attack: 0.02, release: 0.14, gate: 0.92, vibrato: 3, pattern: LEAD },
        { wave: 'drums', vol: 0.1, pattern: drums },
      ],
    });
  }
  return cache.get(bpm);
};
return { songFor };
})();

const m16 = (() => {
const { audio } = m2;
const arpeggio = (notes, wave = 'triangle', vol = 0.16, gap = 0.06) => audio.sequence(notes, { wave, vol, gap, dur: gap * 2.4 });

const sfx = {
  move: () => audio.tone({ wave: 'sine', from: 620, to: 540, dur: 0.04, vol: 0.05 }),
  rotate: () => audio.tone({ wave: 'triangle', from: 420, to: 780, dur: 0.07, vol: 0.09 }),
  soft: () => audio.tone({ wave: 'sine', from: 300, to: 260, dur: 0.03, vol: 0.03 }),
  land: () => audio.tone({ wave: 'sine', from: 180, to: 120, dur: 0.06, vol: 0.08 }),
  lock: () => {
    audio.tone({ wave: 'sine', from: 150, to: 55, dur: 0.14, vol: 0.18 });
    audio.noise({ dur: 0.08, vol: 0.1, filter: 'lowpass', from: 1400, to: 200 });
  },
  hardDrop: () => {
    audio.tone({ wave: 'sine', from: 220, to: 45, dur: 0.2, vol: 0.26 });
    audio.noise({ dur: 0.16, vol: 0.2, filter: 'lowpass', from: 3000, to: 150 });
  },
  hold: () => audio.sequence(['E5', 'A5'], { wave: 'sine', vol: 0.1, gap: 0.05 }),
  line: (count) => {
    const scale = ['C5', 'E5', 'G5', 'B5', 'D6'];
    arpeggio(scale.slice(0, count + 1), 'triangle', 0.15, 0.055);
    audio.noise({ dur: 0.25, vol: 0.07, filter: 'highpass', from: 4000 });
  },
  quad: () => {
    arpeggio(['C5', 'E5', 'G5', 'B5', 'D6', 'G6', 'B6'], 'square', 0.08, 0.05);
    arpeggio(['C4', 'G4', 'C5'], 'sawtooth', 0.09, 0.09);
    audio.noise({ dur: 0.7, vol: 0.14, filter: 'bandpass', from: 600, to: 7000, q: 0.7 });
    audio.tone({ wave: 'sine', from: 120, to: 40, dur: 0.45, vol: 0.3 });
  },
  combo: (n) => audio.tone({ wave: 'sine', from: 500 + n * 70, to: 700 + n * 90, dur: 0.12, vol: 0.1 }),
  perfect: () => arpeggio(['C5', 'E5', 'G5', 'C6', 'E6', 'G6', 'C7'], 'triangle', 0.14, 0.07),
  levelUp: () => {
    arpeggio(['F4', 'A4', 'C5', 'F5', 'A5', 'C6'], 'square', 0.07, 0.07);
    arpeggio(['F3', 'C4'], 'triangle', 0.14, 0.2);
  },
  gameOver: () => {
    audio.sequence(['E5', 'D5', 'B4', 'G4', 'E4', 'C4', 'A3'], { wave: 'triangle', vol: 0.16, gap: 0.16, dur: 0.3 });
    audio.sequence(['E3', 'D3', 'B2', 'G2', 'E2', 'C2', 'A1'], { wave: 'sawtooth', vol: 0.07, gap: 0.16, dur: 0.3 });
    audio.noise({ dur: 1.2, vol: 0.08, filter: 'lowpass', from: 2500, to: 100 });
  },
};
return { sfx };
})();

const m0 = (() => {
const { createGame } = m2;
const { W, H, BX, BY, CELL, COLS, HIDDEN, CALM } = m6;
const { COLORS } = m7;
const { createLogic } = m8;
const { createCity } = m9;
const { createEffects } = m13;
const { drawBoard, drawHud, createTitlePieces } = m14;
const { songFor } = m15;
const { sfx } = m16;
const { typeByIndex } = m11;
const CLEAR_NAMES = { 2: 'DOUBLE', 3: 'TRIPLE', 4: 'NÉON !' };

const city = createCity();
const fx = createEffects();
const title = createTitlePieces();
let cur = null;
let clock = 0;

const rowCenter = (row) => BY + (row - HIDDEN) * CELL + CELL / 2;
const boardCenterX = BX + (COLS * CELL) / 2;

const shakeBy = (amount, time) => !CALM && cur.shake(amount, time);

const events = {
  move: sfx.move,
  rotate: sfx.rotate,
  land: sfx.land,
  hold: sfx.hold,
  spawn: () => {},
  soft: () => cur.ui.addScore(1),
  lock(cells, type) {
    sfx.lock();
    fx.lock(cells, COLORS[type]);
  },
  hardDrop(distance, trail) {
    sfx.hardDrop();
    cur.ui.addScore(distance * 2);
    fx.trail(trail, distance, '#ffffff');
    shakeBy(Math.min(4, 1 + distance * 0.2), 0.12);
  },
  clear({ rows, count, combo, b2b, points, comboPoints }) {
    cur.ui.addScore(points);
    const grid = logic.state.grid;
    fx.burst(rows, (row, x) => COLORS[typeByIndex(grid[row][x])] ?? '#fff');
    const middle = rowCenter(rows[Math.floor(rows.length / 2)]);
    fx.floaters.add(`+${points.toLocaleString('fr-FR')}`, boardCenterX, middle - 10, { color: '#ffffff', size: 18, life: 1.1, rise: 36 });
    if (count >= 4) {
      sfx.quad();
      shakeBy(6, 0.4);
      if (!CALM) cur.flash('#ffffff', 0.25);
      fx.banner(CLEAR_NAMES[4], '#35e6ff', { sub: b2b ? 'SÉRIE ×1,5' : '4 LIGNES', size: 46, duration: 1.5 });
    } else {
      sfx.line(count);
      shakeBy(2, 0.15);
      if (count >= 2) fx.banner(CLEAR_NAMES[count], count === 2 ? '#ffd23f' : '#ff3fa4', { size: 38, duration: 1.1 });
    }
    if (combo > 0) {
      sfx.combo(combo);
      fx.floaters.add(`COMBO ×${combo}`, boardCenterX, middle + 18, { color: '#ffd23f', size: 15, life: 1.1, rise: 28 });
      if (comboPoints && count === 1) fx.banner(`COMBO ×${combo}`, '#ffd23f', { size: 28, duration: 0.9 });
    }
  },
  perfect(points) {
    cur.ui.addScore(points);
    sfx.perfect();
    fx.banner('BOARD VIDE !', '#4dff9a', { sub: `+${points.toLocaleString('fr-FR')}`, size: 34, duration: 2 });
    if (!CALM) cur.flash('#4dff9a', 0.35);
    for (let i = 0; i < 6; i++) fx.sparkle(BX + Math.random() * COLS * CELL, BY + 200 + Math.random() * 300, '#4dff9a', 14);
  },
  levelUp(level) {
    sfx.levelUp();
    city.setTheme(level - 1);
    fx.banner(`NIVEAU ${level}`, '#ff3fa4', { size: 32, duration: 1.6 });
    cur.audio.playMusic(songFor(level));
  },
  over() {
    cur.over('Game over');
  },
};

const logic = createLogic(events);

const ambient = (dt) => {
  clock += dt;
  city.update(dt);
  fx.update(dt);
};

const drawScene = (ctx, api) => {
  if (api.state === 'ready') {
    city.setParallax(Math.sin(clock * 0.25));
    city.draw(ctx, { title: true });
    title.draw(ctx);
    city.drawRain(ctx, true);
    return;
  }
  const piece = logic.state.piece;
  if (piece) city.setParallax((piece.x - 4.5) / 5);
  city.draw(ctx);
  drawBoard(ctx, logic, fx, { theme: city.theme, time: clock, dim: api.state === 'over' });
  drawHud(ctx, logic, { theme: city.theme });
  fx.drawOver(ctx);
  city.drawRain(ctx, true);
};

const settle = (dt) => {
  const offsets = logic.state.rowOffset;
  const k = Math.exp(-dt * 13);
  offsets.forEach((v, i) => {
    offsets[i] = Math.abs(v) < 0.01 ? 0 : v * k;
  });
};

const addTouch = (api) => {
  const canvas = api.canvas;
  let g = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || api.state !== 'running') return;
    const p = api.toCanvas(e.clientX, e.clientY);
    g = { id: e.pointerId, x: p.x, y: p.y, startX: p.x, startY: p.y, time: performance.now(), moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id || api.state !== 'running') return;
    const p = api.toCanvas(e.clientX, e.clientY);
    const step = CELL * 0.9;
    while (Math.abs(p.x - g.x) >= step) {
      const dir = Math.sign(p.x - g.x);
      logic.shift(dir);
      g.x += dir * step;
      g.moved = true;
    }
    if (p.y - g.y >= step * 1.2) {
      events.soft();
      g.y += step * 1.2;
      g.moved = true;
    }
  });
  const end = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const p = api.toCanvas(e.clientX, e.clientY);
    const elapsed = performance.now() - g.time;
    if (api.state === 'running') {
      if (!g.moved && elapsed < 280) logic.rotate(1);
      else if (p.y - g.startY > 110 && elapsed < 320 && Math.abs(p.x - g.startX) < 60) logic.hardDrop();
    }
    g = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', () => (g = null));
};

const KEY_ACTIONS = {
  KeyX: () => logic.rotate(1),
  KeyZ: () => logic.rotate(-1),
  KeyC: () => logic.hold(),
  ShiftLeft: () => logic.hold(),
  ShiftRight: () => logic.hold(),
};

const api = createGame({
  slug: 'blocs',
  name: 'Blocs',
  width: W,
  height: H,
  music: () => songFor(1),
  reset(a) {
    cur = a;
    logic.reset();
    fx.clear();
    city.setTheme(0);
  },
  update(dt, a) {
    ambient(dt);
    logic.update(dt, a.held);
    settle(dt);
  },
  idle(dt, a) {
    if (a.state === 'paused') return;
    ambient(dt);
    title.update(dt);
  },
  draw: (ctx, a) => drawScene(ctx, a),
  onAction(action) {
    if (action === 'left') logic.press(-1);
    else if (action === 'right') logic.press(1);
    else if (action === 'up') logic.rotate(1);
    else if (action === 'action') logic.hardDrop();
    else if (action === 'hold') logic.hold();
  },
  onOver() {
    sfx.gameOver();
    shakeBy(8, 0.5);
    for (let i = 0; i < 10; i++) fx.sparkle(BX + Math.random() * COLS * CELL, BY + 300 + Math.random() * 260, '#ff4d6d', 10);
  },
});

addEventListener('keydown', (e) => {
  const action = KEY_ACTIONS[e.code];
  if (!action || e.repeat || e.ctrlKey || e.metaKey || e.altKey || api.state !== 'running') return;
  e.preventDefault();
  action();
});

addTouch(api);
return {};
})();
