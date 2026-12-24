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
const W = 480;
const H = 640;
const PLAYER_Y = 560;
const SHIELD_Y = 474;
const HORIZON = 562;

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const MONO_FAMILY = 'ui-monospace, "Cascadia Code", Menlo, Consolas, monospace';
const mono = (size, weight = 700) => `${weight} ${size}px ${MONO_FAMILY}`;

const PALETTE = {
  pink: '#ff4fa3',
  orange: '#ff8a3d',
  gold: '#ffd36b',
  cyan: '#7df9ff',
  violet: '#a78bfa',
  red: '#ff4d6d',
  green: '#7df9a0',
};
return { W, H, PLAYER_Y, SHIELD_Y, HORIZON, reduced, MONO_FAMILY, mono, PALETTE };
})();

const m6 = (() => {
const { W, PLAYER_Y } = m5;
const S = {};

const resetState = (api, shields) => {
  Object.assign(S, {
    api,
    shields,
    wave: 0,
    phase: 'intro',
    phaseTime: 0,
    time: 0,
    warp: 2.5,
    player: { x: W / 2, y: PLAYER_Y, lives: 3, invuln: 0, cool: 0, double: 0, rapid: 0, shield: 0, thrust: 0 },
    enemies: [],
    boss: null,
    ufo: null,
    ufoTimer: 14,
    pBullets: [],
    eBullets: [],
    bonuses: [],
    formation: { x: W / 2, y: -240, dir: 1, mode: 'march', t: 0, total: 1, amp: 0 },
    hull: 100,
    hullFlash: 0,
    combo: 0,
    comboTime: 0,
    aberration: 0,
    banner: null,
  });
};
return { S, resetState };
})();

const m7 = (() => {
const up = (note, octaves = 1) => note.replace(/\d$/, (d) => Number(d) + octaves);

const CHORDS = {
  Am: { root: 'A2', arp: ['A3', 'C4', 'E4', 'A4'], pad: 'A3+C4+E4' },
  F: { root: 'F2', arp: ['F3', 'A3', 'C4', 'F4'], pad: 'F3+A3+C4' },
  C: { root: 'C3', arp: ['C4', 'E4', 'G4', 'C5'], pad: 'C4+E4+G4' },
  G: { root: 'G2', arp: ['G3', 'B3', 'D4', 'G4'], pad: 'G3+B3+D4' },
  Em: { root: 'E2', arp: ['E3', 'G3', 'B3', 'E4'], pad: 'E3+G3+B3' },
  Dm: { root: 'D2', arp: ['D3', 'F3', 'A3', 'D4'], pad: 'D3+F3+A3' },
  Bb: { root: 'Bb2', arp: ['Bb3', 'D4', 'F4', 'Bb4'], pad: 'Bb3+D4+F4' },
  Gm: { root: 'G2', arp: ['G3', 'Bb3', 'D4', 'G4'], pad: 'G3+Bb3+D4' },
  A: { root: 'A2', arp: ['A3', 'C#4', 'E4', 'A4'], pad: 'A3+C#4+E4' },
};

const ARP_ORDER = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 1, 2, 1];

const bassBar = ({ root }, driving) =>
  Array.from({ length: 16 }, (_, i) => {
    if (driving) return i % 8 === 6 ? up(root) : root;
    if (i % 2) return '.';
    return i % 4 === 2 ? up(root) : root;
  });

const arpBar = ({ arp }, driving) => ARP_ORDER.map((n, i) => (driving || i % 2 === 0 ? arp[n] : '.'));
const padBar = ({ pad }) => [pad, ...Array(15).fill('-')];

const DRUMS = {
  calm: 'kh . h . sh . h . kh . h k sh . h o',
  drive: 'kh h h h sh h h h kh h kh h sh h h o',
  boss: 'kh . kh h sh . kh h kh . kh h sh h kh o',
  fill: 'kh . h . sh . h . kh . sh . s s s c',
};

const drumBars = (bars, style) =>
  Array.from({ length: bars }, (_, i) => (i % 4 === 3 ? DRUMS.fill : DRUMS[style])).join(' ');

const song = ({ bpm, a, b, leadA, leadB, mode, wave = 'square' }) => {
  const chords = [...a, ...b].map((name) => CHORDS[name]);
  const driving = mode !== 'calm';
  const join = (fn) => chords.flatMap((c) => fn(c, driving)).join(' ');
  const lead = [...leadA, ...leadB].join(' ');
  const tracks = [
    { wave: 'sawtooth', vol: 0.11, gate: 0.8, release: 0.04, pattern: join(bassBar) },
    { wave: 'triangle', vol: driving ? 0.09 : 0.06, gate: 0.6, pattern: join(arpBar) },
    { wave: 'triangle', vol: 0.05, gate: 0.98, attack: 0.08, release: 0.2, pattern: join(padBar) },
    { wave, vol: 0.075, gate: 0.85, vibrato: 4, release: 0.08, pattern: lead },
    { wave: 'drums', vol: 0.11, pattern: drumBars(8, mode) },
  ];
  if (driving) tracks.push({ wave: 'sawtooth', vol: 0.035, detune: 9, gate: 0.85, vibrato: 3, pattern: lead });
  return { bpm, steps: 4, tracks };
};

const LEAD_A = [
  'A4 - - . C5 - E5 - - - D5 - C5 - . .',
  'A4 - - . C5 - F5 - - - E5 - C5 - . .',
  'G4 - - . C5 - E5 - - - G5 - E5 - D5 -',
  'D5 - - - B4 - . . D5 - G5 - - - . .',
];
const LEAD_B = [
  'F5 - E5 - C5 - . A4 F5 - E5 - C5 - . .',
  'G5 - F5 - D5 - . B4 G5 - F5 - D5 - . .',
  'A5 - - . G5 - E5 - C5 - . . E5 - G5 -',
  'E5 - D5 - B4 - . . G4 - B4 - E5 - - -',
];
const BOSS_A = [
  'D5 - . D5 F5 - A5 - G5 - F5 - D5 - . .',
  'Bb4 - . Bb4 D5 - F5 - E5 - D5 - Bb4 - . .',
  'G4 - . G4 Bb4 - D5 - G5 - F5 - D5 - Bb4 -',
  'A4 - C#5 - E5 - A5 - G5 - E5 - C#5 - . .',
];
const BOSS_B = [
  'D5 D5 . F5 G5 - F5 D5 Bb4 - . D5 . . . .',
  'E5 E5 . G5 A5 - G5 E5 C#5 - . E5 . . . .',
  'F5 - D5 - Bb4 - . D5 F5 - A5 - Bb5 - A5 -',
  'A5 - E5 - C#5 - E5 - A4 - C#5 - E5 - . .',
];

const songs = {
  calm: song({ bpm: 108, a: ['Am', 'F', 'C', 'G'], b: ['F', 'G', 'Am', 'Em'], leadA: LEAD_A, leadB: LEAD_B, mode: 'calm' }),
  drive: song({ bpm: 124, a: ['Am', 'F', 'C', 'G'], b: ['F', 'G', 'Am', 'Em'], leadA: LEAD_A, leadB: LEAD_B, mode: 'drive', wave: 'sawtooth' }),
  boss: song({ bpm: 142, a: ['Dm', 'Bb', 'Gm', 'A'], b: ['Gm', 'A', 'Bb', 'A'], leadA: BOSS_A, leadB: BOSS_B, mode: 'boss', wave: 'sawtooth' }),
};

const songFor = (wave, boss) => (boss ? songs.boss : wave < 4 ? songs.calm : songs.drive);
return { songs, songFor };
})();

const m8 = (() => {
const { audio } = m2;
const sfx = {
  shoot: () => audio.tone({ wave: 'square', from: 1100, to: 380, dur: 0.09, vol: 0.06 }),
  enemyShoot: () => audio.tone({ wave: 'sawtooth', from: 420, to: 180, dur: 0.12, vol: 0.05 }),
  burst: () => audio.tone({ wave: 'sawtooth', from: 520, to: 260, dur: 0.08, vol: 0.05 }),
  hit: () => {
    audio.tone({ wave: 'square', from: 260, to: 150, dur: 0.06, vol: 0.09 });
    audio.noise({ dur: 0.05, vol: 0.08, from: 2400 });
  },
  boom: (big = false) => {
    audio.noise({ dur: big ? 0.7 : 0.28, vol: big ? 0.3 : 0.2, filter: 'lowpass', from: big ? 1800 : 1200, to: 80, q: 0.7 });
    audio.tone({ wave: 'sine', from: big ? 140 : 190, to: 40, dur: big ? 0.5 : 0.22, vol: big ? 0.3 : 0.18 });
  },
  shieldHit: () => audio.noise({ dur: 0.05, vol: 0.07, filter: 'bandpass', from: 3000 }),
  absorb: () => audio.tone({ wave: 'triangle', from: 1400, to: 900, dur: 0.1, vol: 0.1 }),
  shieldUp: () => audio.sequence(['C5', 'G5', 'C6'], { wave: 'triangle', gap: 0.06, vol: 0.14 }),
  bonus: () => audio.sequence(['E5', 'A5', 'C6', 'E6'], { wave: 'square', gap: 0.055, vol: 0.1 }),
  life: () => audio.sequence(['C5', 'E5', 'G5', 'C6', 'E6', 'G6'], { wave: 'square', gap: 0.07, vol: 0.12 }),
  combo: (level) => audio.tone({ wave: 'triangle', from: 600 + level * 90, to: 900 + level * 120, dur: 0.1, vol: 0.1 }),
  playerHit: () => {
    audio.noise({ dur: 0.6, vol: 0.32, filter: 'lowpass', from: 2400, to: 90 });
    audio.tone({ wave: 'sawtooth', from: 520, to: 50, dur: 0.55, vol: 0.2 });
  },
  hull: () => audio.tone({ wave: 'square', from: 120, to: 70, dur: 0.18, vol: 0.12 }),
  ufo: (step) => audio.tone({ wave: 'sine', from: step % 2 ? 540 : 720, to: step % 2 ? 760 : 520, dur: 0.2, vol: 0.05 }),
  warn: () => audio.sequence(['A3', 'E3', 'A3', 'E3'], { wave: 'sawtooth', gap: 0.18, vol: 0.12 }),
  dive: () => audio.tone({ wave: 'sawtooth', from: 900, to: 300, dur: 0.35, vol: 0.05 }),
  waveClear: () => audio.sequence(['E5', 'G5', 'B5', 'E6', 'G6'], { wave: 'square', gap: 0.09, vol: 0.12 }),
  bossDown: () => {
    audio.sequence(['A4', 'C5', 'E5', 'A5', 'C6', 'E6', 'A6'], { wave: 'square', gap: 0.08, vol: 0.12 });
    audio.noise({ dur: 1.2, vol: 0.3, filter: 'lowpass', from: 2000, to: 60 });
  },
  gameOver: () => {
    audio.sequence(['E4', 'C4', 'A3', 'F3', 'E3'], { wave: 'sawtooth', gap: 0.24, vol: 0.14, dur: 0.3 });
    audio.noise({ dur: 1.1, vol: 0.25, filter: 'lowpass', from: 1500, to: 50 });
  },
};
return { sfx };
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
const PALETTES = {
  scout: { p: '#ff4fa3', d: '#9c1d66', e: '#fff3a8', w: '#ffc2e3' },
  diver: { p: '#ff8a3d', d: '#b9400c', e: '#ffffff', f: '#fff27a' },
  gunner: { c: '#7a5cff', d: '#3b2a9c', p: '#a78bfa', e: '#ff3b6b', w: '#7df9ff' },
  ufo: { b: '#8b5cf6', w: '#c4f1ff', m: '#d946ef', l: '#fff27a' },
  player: { w: '#ffffff', b: '#7dd3fc', c: '#ffb347', d: '#2563eb', r: '#ff4d6d' },
  boss: { d: '#3b1478', p: '#7c3aed', c: '#fb7185', e: '#fff27a', o: '#ff4d6d', w: '#e9d5ff', g: '#22d3ee' },
  station: { h: '#aab4d6', d: '#4b5578', w: '#ffd36b', s: '#3b6cff', t: '#7df9ff' },
  shot: { y: '#fff27a', o: '#ff6a3d' },
};

const HALVES = {
  scout: [
    ['..p...', '...p..', '..pppp', '.pp.pe', 'pppppp', 'p.pppp', 'p.p...', '...pp.'],
    ['..p...', '...p..', 'p.pppp', 'ppp.pe', 'pppppp', '..pppp', '..p.p.', '.p....'],
  ],
  diver: [
    ['....d', '...dd', '..dpp', '..dpe', '.ddpp', 'dd.pp', 'd..pp', '...p.', '...f.'],
    ['....d', '...dd', '..dpp', '..dpe', '.ddpp', 'dd.pp', 'd..pp', '...p.', '..f..'],
  ],
  gunner: [
    ['.c.....', '.c..ddd', '.cc.dpp', '..cddpe', '..dpppp', '.dpppdp', '.dp.ppp', '.d..p.p', '....w..'],
    ['.c.....', '.c..ddd', '.cc.dpp', '..cddpe', '..dpppp', '.dpppdp', '.dp.ppp', '.d.p.pp', '...w...'],
  ],
  ufo: [
    ['......bbbb', '....bbwwww', '..bbbbbbbb', '.mmmmmmmmm', 'mlmmlmmlmm', '.mmmmmmmmm', '..mm...mmm'],
    ['......bbbb', '....bbwwww', '..bbbbbbbb', '.mmmmmmmmm', 'mmlmmlmmlm', '.mmmmmmmmm', '..mm...mmm'],
  ],
  player: [
    ['......w', '.....bw', '.....bc', '....bbc', '....bbc', '.b..bbb', '.bb.bbb', '.bbbbbb', 'bbbbbbb', 'bb.bbbb', 'rb..bdd', 'r...bdd'],
  ],
  boss: [
    [
      '............dddd',
      '........ddddpppp',
      '......ddpppppppp',
      '..cc.dpppwwwwppp',
      '.cccdpppppppppoo',
      '.cddpppdddppooee',
      'cc.dppdoooooeeee',
      'c..dppdooooeeeee',
      'c..dpppdoooooeee',
      '.c.dppppdddooooo',
      '...dpppppppppooo',
      '...ddpppdpppdppp',
      '....dpp.dppp.ddd',
      '.....dd..ddd.ggg',
    ],
    [
      '............dddd',
      '........ddddpppp',
      '......ddpppppppp',
      '..cc.dpppwwwwppp',
      '.cccdpppppppppoo',
      '.cddpppdddppooee',
      'cc.dppdoooooeeee',
      'c..dppdooooeeeee',
      'c..dpppdoooooeee',
      '.c.dppppdddooooo',
      '...dpppppppppooo',
      '...ddpppdpppdppp',
      '....dpp.dppp.ddd',
      '....dd..ddd.gggg',
    ],
  ],
  station: [
    [
      '....................h',
      '....................h',
      'ssssssss.....hhhhhhhh',
      'sdsdsdsd..hhhhwhwhhhh',
      'ssssssss.dhhhhhhhhhhh',
      'sdsdsdsd..hhhhwhwhhhh',
      'ssssssss.....hhhhhhhh',
      '....................h',
      '....................t',
    ],
  ],
};

const SHOT = [
  ['.y.', 'yoy', 'yoy', '.o.'],
  ['oyo', '.y.', 'yoy', '.o.'],
];
return { PALETTES, HALVES, SHOT };
})();

const m10 = (() => {
const { frames, tint } = m11;
const { PALETTES, HALVES, SHOT } = m12;
const mirror = (rows) => rows.map((row) => row + [...row.slice(0, -1)].reverse().join(''));
const build = (name, scale = 3) => frames(HALVES[name].map(mirror), PALETTES[name], scale);
const withFlash = (list) => ({ frames: list, flash: list.map((img) => tint(img, '#ffffff')) });

const art = {
  scout: withFlash(build('scout')),
  diver: withFlash(build('diver')),
  gunner: withFlash(build('gunner')),
  ufo: withFlash(build('ufo')),
  boss: withFlash(build('boss')),
  player: build('player')[0],
  playerIcon: build('player', 1)[0],
  station: build('station', 2)[0],
  shot: frames(SHOT, PALETTES.shot, 3),
};

const sizes = {
  scout: { w: 30, h: 22 },
  diver: { w: 24, h: 26 },
  gunner: { w: 36, h: 26 },
  ufo: { w: 54, h: 20 },
  boss: { w: 84, h: 48 },
};
return { art, sizes };
})();

const m9 = (() => {
const { W, H, HORIZON } = m5;
const { art } = m10;
const R = 560;
const CX = W / 2;
const CY = HORIZON + R;
const TEX_W = W * 2;

const canvasOf = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

const seeded = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const buildNebula = () => {
  const c = canvasOf(W, H);
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#06050f');
  sky.addColorStop(0.6, '#150a2e');
  sky.addColorStop(1, '#2a0f3f');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  const rnd = seeded(11);
  g.globalCompositeOperation = 'lighter';
  const tints = ['255,79,163', '124,58,237', '255,138,61', '34,211,238'];
  for (let i = 0; i < 9; i++) {
    const x = rnd() * W;
    const y = rnd() * H * 0.85;
    const r = 90 + rnd() * 140;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(${tints[i % tints.length]},0.2)`);
    rg.addColorStop(1, `rgba(${tints[i % tints.length]},0)`);
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.globalCompositeOperation = 'source-over';
  const moon = g.createRadialGradient(404, 84, 2, 408, 88, 30);
  moon.addColorStop(0, '#f6e7ff');
  moon.addColorStop(1, '#6d4bb0');
  g.fillStyle = moon;
  g.beginPath();
  g.arc(408, 88, 24, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(60,30,110,0.45)';
  [[400, 80, 5], [415, 96, 4], [412, 76, 3]].forEach(([x, y, r]) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  });
  return c;
};

const wrapped = (g, x, draw) => [-TEX_W, 0, TEX_W].forEach((o) => draw(x + o));

const buildEarth = () => {
  const c = canvasOf(TEX_W, 160);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, '#34207a');
  grad.addColorStop(0.3, '#171355');
  grad.addColorStop(1, '#070a26');
  g.fillStyle = grad;
  g.fillRect(0, 0, TEX_W, 160);
  const rnd = seeded(7);
  for (let i = 0; i < 26; i++) {
    const x = rnd() * TEX_W;
    const y = rnd() * 150;
    const rx = 30 + rnd() * 70;
    const ry = 8 + rnd() * 26;
    g.fillStyle = 'rgba(86,52,150,0.5)';
    wrapped(g, x, (px) => {
      g.beginPath();
      g.ellipse(px, y, rx, ry, rnd() - 0.5, 0, Math.PI * 2);
      g.fill();
    });
    for (let k = 0; k < 8; k++) {
      g.fillStyle = k % 3 ? '#ffd27a' : '#ff9b54';
      const dx = (rnd() - 0.5) * rx * 1.4;
      const dy = (rnd() - 0.5) * ry * 1.2;
      wrapped(g, x + dx, (px) => g.fillRect(Math.round(px), Math.round(y + dy), k % 2 ? 2 : 1, 1));
    }
  }
  return c;
};

const buildClouds = () => {
  const c = canvasOf(TEX_W, 160);
  const g = c.getContext('2d');
  const rnd = seeded(23);
  for (let i = 0; i < 22; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,160,200,0.10)' : 'rgba(150,190,255,0.09)';
    const x = rnd() * TEX_W;
    const y = rnd() * 150;
    const rx = 40 + rnd() * 90;
    wrapped(g, x, (px) => {
      g.beginPath();
      g.ellipse(px, y, rx, 3 + rnd() * 5, 0, 0, Math.PI * 2);
      g.fill();
    });
  }
  return c;
};

const buildAtmosphere = () => {
  const c = canvasOf(W, H);
  const g = c.getContext('2d');
  g.save();
  g.beginPath();
  g.rect(0, 0, W, H);
  g.arc(CX, CY, R - 2, 0, Math.PI * 2);
  g.clip('evenodd');
  const halo = g.createRadialGradient(CX, CY, R - 6, CX, CY, R + 90);
  halo.addColorStop(0, 'rgba(125,249,255,0.38)');
  halo.addColorStop(0.18, 'rgba(255,90,150,0.2)');
  halo.addColorStop(1, 'rgba(255,90,150,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, W, H);
  g.restore();
  [[28, 'rgba(255,90,150,0.10)'], [14, 'rgba(255,150,90,0.16)'], [6, 'rgba(125,249,255,0.3)'], [2, '#b9fbff']].forEach(([width, color]) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.arc(CX, CY, R, 0, Math.PI * 2);
    g.stroke();
  });
  return c;
};

const buildStars = () => {
  const rnd = seeded(5);
  return [
    { count: 46, speed: 7, size: 1, alpha: 0.5 },
    { count: 30, speed: 18, size: 1, alpha: 0.75 },
    { count: 14, speed: 40, size: 2, alpha: 1 },
  ].map((layer) => ({
    ...layer,
    stars: Array.from({ length: layer.count }, () => ({ x: Math.round(rnd() * W), y: rnd() * H, phase: rnd() * 6.28, warm: rnd() > 0.7 })),
  }));
};

const createWorld = () => {
  const nebula = buildNebula();
  const earth = buildEarth();
  const clouds = buildClouds();
  const atmosphere = buildAtmosphere();
  const layers = buildStars();
  let t = 0;
  let speedMul = 1;

  const drawEarth = (ctx) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, R, 0, Math.PI * 2);
    ctx.clip();
    const o1 = -((t * 8) % TEX_W);
    const o2 = -((t * 22) % TEX_W);
    ctx.drawImage(earth, Math.round(o1), HORIZON);
    ctx.drawImage(earth, Math.round(o1 + TEX_W), HORIZON);
    ctx.drawImage(clouds, Math.round(o2), HORIZON + 6);
    ctx.drawImage(clouds, Math.round(o2 + TEX_W), HORIZON + 6);
    ctx.restore();
  };

  const drawStation = (ctx, hull) => {
    const x = Math.round(CX + Math.sin(t * 0.12) * 150);
    const y = H - 40;
    ctx.drawImage(art.station, x - art.station.width / 2, y - art.station.height / 2);
    const low = hull < 35;
    const on = Math.floor(t * (low ? 6 : 1.5)) % 2 === 0;
    ctx.fillStyle = low ? '#ff4d6d' : '#7df9ff';
    if (on) ctx.fillRect(x - 1, y - art.station.height / 2 - 2, 3, 3);
  };

  return {
    update(dt, warp = 1) {
      t += dt;
      speedMul += (warp - speedMul) * Math.min(1, dt * 3);
      layers.forEach((layer) =>
        layer.stars.forEach((s) => {
          s.y += layer.speed * speedMul * dt;
          if (s.y > H) {
            s.y -= H;
            s.x = Math.round(Math.random() * W);
          }
        }),
      );
    },
    draw(ctx, hull = 100) {
      ctx.drawImage(nebula, 0, 0);
      layers.forEach((layer) =>
        layer.stars.forEach((s) => {
          ctx.globalAlpha = layer.alpha * (0.55 + 0.45 * Math.sin(t * 2 + s.phase));
          ctx.fillStyle = s.warm ? '#ffd9a8' : '#e8e4ff';
          const len = layer.size === 2 && speedMul > 1.5 ? Math.min(14, speedMul * 4) : layer.size;
          ctx.fillRect(s.x, Math.round(s.y), layer.size, len);
        }),
      );
      ctx.globalAlpha = 1;
      drawEarth(ctx);
      ctx.drawImage(atmosphere, 0, 0);
      drawStation(ctx, hull);
    },
  };
};
return { createWorld };
})();

const m13 = (() => {
const { W, H } = m5;
const make = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

const createCrt = () => {
  const overlay = make(W, H);
  const g = overlay.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.13)';
  for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  const vignette = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.78);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.5)');
  g.fillStyle = vignette;
  g.fillRect(0, 0, W, H);

  let red = null;
  let cyan = null;

  const tinted = (target, source, color) => {
    const tg = target.getContext('2d');
    tg.globalCompositeOperation = 'copy';
    tg.drawImage(source, 0, 0);
    tg.globalCompositeOperation = 'multiply';
    tg.fillStyle = color;
    tg.fillRect(0, 0, target.width, target.height);
  };

  return {
    aberrate(ctx, canvas, amount) {
      if (!red || red.width !== canvas.width) {
        red = make(canvas.width, canvas.height);
        cyan = make(canvas.width, canvas.height);
      }
      tinted(red, canvas, '#ff0000');
      tinted(cyan, canvas, '#00ffff');
      const dx = Math.round(amount * (canvas.width / W));
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.55;
      ctx.drawImage(red, dx, 0);
      ctx.drawImage(cyan, -dx, 0);
      ctx.restore();
    },
    overlay(ctx) {
      ctx.drawImage(overlay, 0, 0, W, H);
    },
  };
};
return { createCrt };
})();

const m14 = (() => {
const { W, SHIELD_Y } = m5;
const CELL = 3;
const COLS = 24;
const ROWS = 14;
const SHAPE = [
  '....################....',
  '..####################..',
  '.######################.',
  '########################',
  '########################',
  '########################',
  '########################',
  '########################',
  '########################',
  '########################',
  '########################',
  '#######..........#######',
  '######............######',
  '#####..............#####',
].map((row) => (row.length === COLS ? row : row.padEnd(COLS, '.')));

const COUNT = 4;
const hash = (c, r) => ((c * 73856093) ^ (r * 19349663)) & 7;

const createShields = () => {
  const list = Array.from({ length: COUNT }, (_, i) => {
    const canvas = document.createElement('canvas');
    canvas.width = COLS * CELL;
    canvas.height = ROWS * CELL;
    return { x: Math.round((W / COUNT) * (i + 0.5) - (COLS * CELL) / 2), cells: new Uint8Array(COLS * ROWS), canvas, dirty: true };
  });

  const repaint = (shield) => {
    const g = shield.canvas.getContext('2d');
    g.clearRect(0, 0, shield.canvas.width, shield.canvas.height);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!shield.cells[r * COLS + c]) continue;
        const edge = r === 0 || !shield.cells[(r - 1) * COLS + c];
        const light = 62 + hash(c, r) * 2 + (edge ? 16 : 0) - r;
        g.fillStyle = `hsl(${28 + r * 1.2} 95% ${light}%)`;
        g.fillRect(c * CELL, r * CELL, CELL, CELL);
      }
    }
    shield.dirty = false;
  };

  const cellAt = (shield, x, y) => {
    const c = Math.floor((x - shield.x) / CELL);
    const r = Math.floor((y - SHIELD_Y) / CELL);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return -1;
    return shield.cells[r * COLS + c] ? r * COLS + c : -1;
  };

  const erodeCircle = (x, y, radius) => {
    let removed = 0;
    list.forEach((shield) => {
      const cx = (x - shield.x) / CELL;
      const cy = (y - SHIELD_Y) / CELL;
      for (let r = Math.max(0, Math.floor(cy - radius - 1)); r <= Math.min(ROWS - 1, Math.ceil(cy + radius + 1)); r++) {
        for (let c = Math.max(0, Math.floor(cx - radius - 1)); c <= Math.min(COLS - 1, Math.ceil(cx + radius + 1)); c++) {
          const dist = Math.hypot(c + 0.5 - cx, r + 0.5 - cy);
          if (shield.cells[r * COLS + c] && dist <= radius + (Math.random() - 0.5) * 1.2) {
            shield.cells[r * COLS + c] = 0;
            shield.dirty = true;
            removed += 1;
          }
        }
      }
    });
    return removed;
  };

  return {
    reset() {
      list.forEach((shield) => {
        SHAPE.forEach((row, r) => [...row].forEach((ch, c) => (shield.cells[r * COLS + c] = ch === '#' ? 1 : 0)));
        shield.dirty = true;
      });
    },
    hitSegment(x, y0, y1) {
      const dir = y1 >= y0 ? 1 : -1;
      for (let y = y0; dir > 0 ? y <= y1 : y >= y1; y += 2 * dir) {
        if (list.some((shield) => cellAt(shield, x, y) >= 0)) {
          erodeCircle(x, y, 2.2);
          return { x, y };
        }
      }
      return null;
    },
    erodeRect(x, y, w, h) {
      return erodeCircle(x + w / 2, y + h / 2, Math.max(w, h) / (2 * CELL) + 0.5);
    },
    draw(ctx) {
      list.forEach((shield) => {
        if (shield.dirty) repaint(shield);
        ctx.drawImage(shield.canvas, shield.x, SHIELD_Y);
      });
    },
  };
};
return { createShields };
})();

const m16 = (() => {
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

const m18 = (() => {
const { createParticles, createFloaters, rand } = m16;
const { S } = m6;
const { reduced, MONO_FAMILY } = m5;
const particles = createParticles(900);
const floaters = createFloaters();

const FIRE = ['#fff27a', '#ffb347', '#ff6a3d', '#ff4fa3'];

const shake = (amount, time = 0.25) => S.api.shake(reduced ? amount * 0.25 : amount, time);
const flash = (color, time = 0.15) => !reduced && S.api.flash(color, time);
const aberrate = (value) => {
  if (!reduced) S.aberration = Math.max(S.aberration, value);
};

const popText = (text, x, y, color = '#ffffff', size = 13) => floaters.add(text, x, y, { color, size, font: MONO_FAMILY, rise: 34 });

const explode = (x, y, size = 1, colors = FIRE) => {
  particles.emit({ x, y, count: Math.round(16 * size), speed: [40, 210 * size], life: [0.3, 0.85], size: [2, 5], color: colors, drag: 2 });
  particles.emit({ x, y, count: Math.round(4 * size), speed: [5, 60], life: [0.2, 0.45], size: [8, 14], color: '#ffffff', shape: 'circle', drag: 3 });
};

const sparks = (x, y, color = '#fff27a', count = 6) =>
  particles.emit({ x, y, count, speed: [40, 140], life: [0.15, 0.4], size: [1.5, 3], color, drag: 2 });

const trail = (x, y, color) =>
  particles.emit({ x: x + rand(-3, 3), y, count: 1, speed: [5, 25], angle: [Math.PI * 0.4, Math.PI * 0.6], life: [0.15, 0.3], size: [2, 4], color });

const updateEffects = (dt) => {
  particles.update(dt);
  floaters.update(dt);
};

const clearEffects = () => {
  particles.clear();
  floaters.clear();
};
return { particles, floaters, shake, flash, aberrate, popText, explode, sparks, trail, updateEffects, clearEffects };
})();

const m17 = (() => {
const { W } = m5;
const { S } = m6;
const { art } = m10;
const { sfx } = m8;
const { particles } = m18;
const { drawSprite } = m11;
const SPEED = 280;

const updatePlayer = (dt, api) => {
  const p = S.player;
  const dir = (api.held('right') ? 1 : 0) - (api.held('left') ? 1 : 0);
  p.x = Math.max(24, Math.min(W - 24, p.x + dir * SPEED * dt));
  p.thrust += (Math.abs(dir) - p.thrust) * Math.min(1, dt * 8);
  p.invuln = Math.max(0, p.invuln - dt);
  p.cool -= dt;
  if (api.held('action') && p.cool <= 0) {
    p.cool = p.rapid > 0 ? 0.14 : 0.3;
    const offsets = p.double > 0 ? [-9, 9] : [0];
    offsets.forEach((dx) => S.pBullets.push({ x: p.x + dx, y: p.y - 22, vy: -640 }));
    sfx.shoot();
  }
  particles.emit({ x: p.x, y: p.y + 20, count: 1, speed: [30, 90], angle: [Math.PI * 0.45, Math.PI * 0.55], life: [0.12, 0.28], size: [2, 4], color: ['#ffb347', '#ff6a3d', '#fff27a'] });
};

const drawFlame = (ctx, x, y, time, boost = 0) => {
  const len = 8 + Math.sin(time * 60) * 3 + boost * 5;
  ctx.fillStyle = '#ff6a3d';
  ctx.fillRect(x - 5, y + 18, 4, len);
  ctx.fillRect(x + 1, y + 18, 4, len);
  ctx.fillStyle = '#fff27a';
  ctx.fillRect(x - 4, y + 18, 2, len * 0.55);
  ctx.fillRect(x + 2, y + 18, 2, len * 0.55);
};

const drawShip = (ctx, x, y, time, thrust = 0) => {
  drawFlame(ctx, x, y, time, thrust);
  drawSprite(ctx, art.player, Math.round(x), Math.round(y));
};

const drawPlayer = (ctx) => {
  const p = S.player;
  if (p.invuln > 0 && Math.floor(p.invuln * 12) % 2) return;
  drawShip(ctx, p.x, p.y, S.time, p.thrust);
  if (p.shield > 0) {
    const fading = p.shield < 1.5 && Math.floor(p.shield * 8) % 2;
    ctx.save();
    ctx.globalAlpha = fading ? 0.25 : 0.55 + Math.sin(S.time * 8) * 0.15;
    ctx.strokeStyle = '#8ab4ff';
    ctx.fillStyle = 'rgba(138,180,255,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
};

const drawPlayerShots = (ctx) => {
  ctx.save();
  ctx.shadowColor = '#7df9ff';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#d9fdff';
  S.pBullets.forEach((b) => ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 8, 3, 16));
  ctx.restore();
};
return { updatePlayer, drawFlame, drawShip, drawPlayer, drawPlayerShots };
})();

const m15 = (() => {
const { W, PLAYER_Y } = m5;
const { rand } = m16;
const { drawSprite } = m11;
const { art } = m10;
const { drawShip } = m17;
const { particles, explode } = m18;
const ROWS = ['gunner', 'diver', 'scout'];

const createTitle = () => {
  const drones = ROWS.flatMap((type, r) =>
    Array.from({ length: 7 }, (_, c) => ({ type, x: W / 2 + (c - 3) * 52, y: 96 + r * 46, phase: c * 0.7 + r, hidden: 0 })),
  );
  const ship = { x: W / 2, target: W / 2, cool: 1 };
  const shots = [];
  let t = 0;

  return {
    update(dt) {
      t += dt;
      ship.x += (ship.target - ship.x) * Math.min(1, dt * 3);
      ship.cool -= dt;
      if (ship.cool <= 0 && Math.abs(ship.target - ship.x) < 6) {
        shots.push({ x: ship.x, y: PLAYER_Y - 22 });
        const live = drones.filter((d) => !d.hidden);
        const next = live[Math.floor(Math.random() * live.length)];
        ship.target = next ? next.x : W / 2;
        ship.cool = rand(0.5, 1.1);
      }
      shots.forEach((s) => (s.y -= 560 * dt));
      shots.forEach((s) => {
        const d = drones.filter((o) => !o.hidden && Math.abs(o.x - s.x) < 22).sort((a, b) => b.y - a.y)[0];
        if (d && s.y < d.y + 14) {
          s.y = -99;
          d.hidden = 2.5;
          explode(d.x, d.y + Math.sin(t * 2 + d.phase) * 4, 0.9);
        }
      });
      shots.splice(0, shots.length, ...shots.filter((s) => s.y > -20));
      drones.forEach((d) => (d.hidden = Math.max(0, d.hidden - dt)));
      particles.update(dt);
    },
    draw(ctx) {
      drones.forEach((d) => {
        if (d.hidden) return;
        const set = art[d.type].frames;
        const x = d.x + Math.sin(t * 0.9 + d.phase) * 8;
        drawSprite(ctx, set[Math.floor(t * 3 + d.phase) & 1], Math.round(x), Math.round(d.y + Math.sin(t * 2 + d.phase) * 4));
      });
      ctx.fillStyle = '#d9fdff';
      shots.forEach((s) => ctx.fillRect(Math.round(s.x) - 1, Math.round(s.y) - 8, 3, 16));
      drawShip(ctx, ship.x, PLAYER_Y, t, 0.5);
      particles.draw(ctx);
    },
  };
};
return { createTitle };
})();

const m19 = (() => {
const DX = 44;
const DY = 34;

const fromRows = (counts) =>
  counts.flatMap((n, row) => Array.from({ length: n }, (_, col) => ({ x: (col - (n - 1) / 2) * DX, y: row * DY, row, col })));

const chevron = () => fromRows([9, 9, 9]).map((s) => ({ ...s, y: s.y + Math.abs(s.col - 4) * 14 }));

const pincer = (cols, rows) =>
  Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => [
      { x: -(72 + col * DX), y: row * DY, row, col },
      { x: 72 + col * DX, y: row * DY, row, col: col + cols },
    ]).flat(),
  ).flat();

const LAYOUTS = [
  { name: 'grille', mode: 'march', build: () => fromRows([6, 6, 6]) },
  { name: 'chevron', mode: 'sway', build: chevron },
  { name: 'pyramide', mode: 'march', build: () => fromRows([2, 4, 6, 8]) },
  { name: 'losange', mode: 'march', build: () => fromRows([2, 4, 6, 6, 4, 2]) },
  { name: 'tenaille', mode: 'sway', build: () => pincer(3, 4) },
  { name: 'damier', mode: 'march', build: () => fromRows([7, 6, 7, 6]) },
];

const typeFor = (wave, slot) => {
  if (wave >= 3 && slot.row === 0) return 'gunner';
  if (wave >= 2 && (slot.col + slot.row) % 3 === 0) return 'diver';
  return 'scout';
};
return { LAYOUTS, typeFor };
})();

const m22 = (() => {
const { H } = m5;
const { rand } = m16;
const { S } = m6;
const { sfx } = m8;
const { popText, sparks } = m18;
const BONUS = {
  double: { label: '2', color: '#7df9ff', text: 'TIR DOUBLE', time: 12 },
  rapid: { label: 'R', color: '#fff27a', text: 'TIR RAPIDE', time: 12 },
  shield: { label: 'S', color: '#8ab4ff', text: 'BOUCLIER', time: 7 },
  life: { label: '+', color: '#ff6b9a', text: 'VIE +1' },
};

const WEIGHTS = [['double', 3], ['rapid', 3], ['shield', 2], ['life', 0.7]];

const roll = () => {
  const total = WEIGHTS.reduce((sum, [, w]) => sum + w, 0);
  let n = Math.random() * total;
  for (const [type, weight] of WEIGHTS) {
    n -= weight;
    if (n <= 0) return type;
  }
  return 'double';
};

const dropBonus = (x, y, type = roll()) => {
  if (type === 'life' && S.player.lives >= 5) type = 'shield';
  S.bonuses.push({ type, x, y, t: rand(0, 6) });
};

const maybeDrop = (x, y, chance = 0.1) => Math.random() < chance && dropBonus(x, y);

const apply = (type) => {
  const p = S.player;
  const info = BONUS[type];
  if (type === 'life') {
    p.lives = Math.min(5, p.lives + 1);
    sfx.life();
  } else {
    p[type] = info.time;
    if (type === 'shield') sfx.shieldUp();
    else sfx.bonus();
  }
  popText(info.text, p.x, p.y - 34, info.color, 14);
};

const updateBonuses = (dt) => {
  const p = S.player;
  S.bonuses.forEach((b) => {
    b.y += 74 * dt;
    b.t += dt;
    if (Math.abs(b.x - p.x) < 22 && Math.abs(b.y - p.y) < 24) {
      b.dead = true;
      sparks(b.x, b.y, BONUS[b.type].color, 12);
      apply(b.type);
    } else if (b.y > H + 20) b.dead = true;
  });
  S.bonuses = S.bonuses.filter((b) => !b.dead);
  ['double', 'rapid', 'shield'].forEach((k) => (p[k] = Math.max(0, p[k] - dt)));
};

const drawBonuses = (ctx) => {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  S.bonuses.forEach((b) => {
    const info = BONUS[b.type];
    const x = Math.round(b.x + Math.sin(b.t * 3) * 3);
    const y = Math.round(b.y);
    ctx.shadowColor = info.color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#12091f';
    ctx.strokeStyle = info.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 12, y - 9, 24, 18, 6);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = info.color;
    ctx.font = '800 13px ui-monospace, monospace';
    ctx.fillText(info.label, x, y + 1);
  });
  ctx.restore();
};
return { BONUS, dropBonus, maybeDrop, updateBonuses, drawBonuses };
})();

const m21 = (() => {
const { W, H, PLAYER_Y, PALETTE } = m5;
const { rand, randInt } = m16;
const { S } = m6;
const { sfx } = m8;
const { dropBonus, maybeDrop } = m22;
const { explode, sparks, popText, shake, flash, aberrate } = m18;
const POINTS = { scout: 10, diver: 30, gunner: 60 };
const BLASTS = {
  scout: ['#ff4fa3', '#ffc2e3', '#fff27a'],
  diver: ['#ff8a3d', '#fff27a', '#ffffff'],
  gunner: ['#a78bfa', '#7df9ff', '#ff3b6b'],
};

const multiplier = () => 1 + Math.min(7, Math.floor(S.combo / 3));

const award = (points, x, y) => {
  S.combo += 1;
  S.comboTime = 2.4;
  const mult = multiplier();
  const gain = points * mult;
  S.api.ui.addScore(gain);
  popText(mult > 1 ? `+${gain} ×${mult}` : `+${gain}`, x, y - 8, mult > 1 ? PALETTE.gold : '#ffffff', 12 + Math.min(mult, 4));
  if (S.combo % 3 === 0) sfx.combo(mult);
};

const endGame = (title, reason) => {
  S.api.over(title, `${reason} · Vague ${S.wave} · Score : ${Math.floor(S.api.ui.score).toLocaleString('fr-FR')}`);
};

const damageHull = (amount, loud = true) => {
  S.hull = Math.max(0, S.hull - amount);
  S.hullFlash = 0.4;
  if (loud) {
    shake(5, 0.3);
    flash(PALETTE.red, 0.2);
    sfx.hull();
  }
  if (S.hull <= 0) endGame('Station détruite', 'La station orbitale est tombée');
};

const hurtPlayer = () => {
  const p = S.player;
  if (p.invuln > 0) return;
  p.lives -= 1;
  p.double = 0;
  p.rapid = 0;
  S.combo = 0;
  explode(p.x, p.y, 1.8, ['#7dd3fc', '#ffffff', '#ffb347', '#ff6a3d']);
  sfx.playerHit();
  shake(9, 0.5);
  flash('#ffffff', 0.25);
  aberrate(4);
  if (p.lives <= 0) {
    endGame('Vaisseau perdu', 'Plus aucune vie');
    return;
  }
  p.invuln = 2.4;
  p.x = W / 2;
  S.eBullets = [];
};

const killEnemy = (e) => {
  if (e.dead) return;
  e.dead = true;
  explode(e.x, e.y, e.type === 'gunner' ? 1.3 : 1, BLASTS[e.type]);
  sfx.boom(false);
  shake(2, 0.12);
  aberrate(1.2);
  award(POINTS[e.type], e.x, e.y);
  maybeDrop(e.x, e.y, e.type === 'gunner' ? 0.16 : 0.08);
};

const damageEnemy = (e, dmg = 1) => {
  e.hp -= dmg;
  if (e.hp <= 0) return killEnemy(e);
  e.flash = 0.08;
  sfx.hit();
  sparks(e.x, e.y + e.h / 2, '#ffffff', 5);
};

const damageBoss = (dmg = 1) => {
  const b = S.boss;
  if (!b || b.dying) return;
  b.hp -= dmg;
  b.flash = 0.06;
  sfx.hit();
  sparks(b.x + rand(-30, 30), b.y + 20, '#ffffff', 4);
  if (b.hp > 0) return;
  b.dying = 2;
  S.eBullets = [];
  sfx.bossDown();
  shake(10, 1.8);
  flash('#ffffff', 0.4);
};

const killUfo = () => {
  const u = S.ufo;
  u.dead = true;
  explode(u.x, u.y, 1.6, ['#d946ef', '#7df9ff', '#fff27a']);
  sfx.boom(true);
  shake(5, 0.3);
  aberrate(2);
  award([100, 150, 300][randInt(0, 2)] * 1, u.x, u.y);
  dropBonus(u.x, u.y);
};

const collideShots = () => {
  S.pBullets.forEach((b) => {
    const e = S.enemies.find((en) => !en.dead && Math.abs(b.x - en.x) < en.w / 2 + 2 && Math.abs(b.y - en.y) < en.h / 2 + 6);
    if (e) {
      b.dead = true;
      damageEnemy(e);
      return;
    }
    const boss = S.boss;
    if (boss && !boss.dying && boss.entered && Math.abs(b.x - boss.x) < 44 && Math.abs(b.y - boss.y) < 28) {
      b.dead = true;
      damageBoss();
      return;
    }
    const u = S.ufo;
    if (u && !u.dead && Math.abs(b.x - u.x) < 28 && Math.abs(b.y - u.y) < 14) {
      b.dead = true;
      u.hp -= 1;
      if (u.hp <= 0) killUfo();
      else sfx.hit();
    }
  });
};

const updateBullets = (dt) => {
  const p = S.player;
  S.pBullets.forEach((b) => (b.y += b.vy * dt));
  collideShots();
  S.pBullets = S.pBullets.filter((b) => !b.dead && b.y > -20);

  let hit = false;
  S.eBullets.forEach((b) => {
    const prevY = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.t += dt;
    if (b.y > H + 10 || b.y < -30 || b.x < -20 || b.x > W + 20) {
      b.dead = true;
      return;
    }
    if (b.vy > 0 && S.shields.hitSegment(b.x, prevY, b.y)) {
      b.dead = true;
      sparks(b.x, b.y, '#ffb347', 4);
      sfx.shieldHit();
      return;
    }
    if (Math.abs(b.x - p.x) < 13 && Math.abs(b.y - p.y) < 15) {
      b.dead = true;
      if (p.shield > 0) {
        sparks(b.x, b.y, '#8ab4ff', 8);
        sfx.absorb();
      } else if (p.invuln <= 0) hit = true;
      return;
    }
    if (b.y > PLAYER_Y + 56) {
      b.dead = true;
      sparks(b.x, b.y, '#ff8a3d', 5);
      if (!b.boss) damageHull(1.2, false);
    }
  });
  S.eBullets = S.eBullets.filter((b) => !b.dead);
  if (hit) hurtPlayer();
  S.comboTime -= dt;
  if (S.comboTime <= 0) S.combo = 0;
  S.hullFlash = Math.max(0, S.hullFlash - dt);
  S.aberration = Math.max(0, S.aberration - dt * 9);
};
return { multiplier, award, endGame, damageHull, hurtPlayer, killEnemy, damageEnemy, damageBoss, killUfo, updateBullets };
})();

const m20 = (() => {
const { W, H, SHIELD_Y } = m5;
const { rand, lerp, clamp, ease } = m16;
const { S } = m6;
const { sizes } = m10;
const { sfx } = m8;
const { explode, shake, flash, popText, trail, aberrate } = m18;
const { damageHull, hurtPlayer, killEnemy, award, endGame } = m21;
const { dropBonus } = m22;
const { LAYOUTS, typeFor } = m19;
const TELEGRAPH = 0.7;
const BOSS_PATTERNS = [['fan', 'rain'], ['fan', 'spiral', 'rain'], ['spiral', 'fan', 'rain', 'spiral']];

const createEnemy = (type, slot) => ({
  type,
  sx: slot.x,
  sy: slot.y,
  x: W / 2 + slot.x,
  y: -100,
  ...sizes[type],
  hp: type === 'gunner' ? 3 + Math.floor(S.wave / 8) : 1,
  state: 'form',
  t: 0,
  phase: rand(0, 6.28),
  flash: 0,
  shootCd: rand(1.8, 5.5),
  diveCd: rand(5, 11),
  burst: 0,
  burstT: 0,
});

const difficulty = () => 1 + S.wave * 0.12;

const fire = (x, y, angle, speed, boss = false) => {
  if (S.eBullets.length > (boss ? 170 : 7 + S.wave)) return;
  S.eBullets.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, t: 0, boss });
};

const aimAt = (x, y) => Math.atan2(S.player.y - y, S.player.x - x);

const spawnWave = (wave) => {
  S.wave = wave;
  S.phase = 'intro';
  S.phaseTime = 0;
  S.enemies = [];
  S.boss = null;
  S.eBullets = [];
  S.ufo = null;
  S.ufoTimer = rand(14, 24);
  const F = S.formation;
  Object.assign(F, { x: W / 2, y: -240, dir: Math.random() < 0.5 ? -1 : 1, t: 0, amp: 0 });
  if (wave % 5 === 0) {
    const max = 50 + wave * 8;
    S.boss = { x: W / 2, y: -70, targetY: 108, w: 84, h: 48, hp: max, max, flash: 0, t: 0, ph: 0, pat: 'rest', patT: 1.2, step: 0, tick: 0, a: 0, entered: false, dying: 0 };
    return;
  }
  const layout = LAYOUTS[(wave - 1) % LAYOUTS.length];
  F.mode = layout.mode;
  layout.build().forEach((slot) => S.enemies.push(createEnemy(typeFor(wave, slot), slot)));
  F.total = S.enemies.length;
};

const moveFormation = (dt) => {
  const F = S.formation;
  const members = S.enemies.filter((e) => e.state === 'form');
  if (!members.length) return;
  const minX = Math.min(...members.map((e) => e.sx)) - 18;
  const maxX = Math.max(...members.map((e) => e.sx)) + 18;
  const remaining = 1 - S.enemies.length / F.total;
  const speed = (26 + S.wave * 3.2) * (1 + remaining * 1.8);
  if (F.mode === 'march') {
    F.x += F.dir * speed * dt;
    if (F.x + maxX > W - 8 && F.dir > 0) {
      F.x = W - 8 - maxX;
      F.dir = -1;
      F.y += 14;
    } else if (F.x + minX < 8 && F.dir < 0) {
      F.x = 8 - minX;
      F.dir = 1;
      F.y += 14;
    }
  } else {
    F.amp = Math.max(0, W / 2 - 8 - Math.max(Math.abs(minX), Math.abs(maxX)));
    F.x = W / 2 + Math.sin(F.t * (0.7 + remaining * 0.8)) * F.amp;
    F.y += (5 + S.wave * 0.5) * (1 + remaining) * dt;
  }
};

const hasEnemyBelow = (e) => S.enemies.some((o) => o !== e && o.state === 'form' && Math.abs(o.x - e.x) < 24 && o.y > e.y);

const updateEnemy = (e, dt, playing) => {
  const F = S.formation;
  const p = S.player;
  e.t += dt;
  e.flash = Math.max(0, e.flash - dt);

  if (e.state === 'form') {
    e.x = F.x + e.sx;
    e.y = F.y + e.sy + Math.sin(F.t * 2 + e.phase) * 3;
    if (!playing) return;
    e.shootCd -= dt;
    if (e.type === 'scout' && e.shootCd <= 0) {
      e.shootCd = rand(2.5, 6.5) / difficulty();
      if (!hasEnemyBelow(e)) {
        fire(e.x, e.y + 12, Math.PI / 2, 170 + S.wave * 6);
        sfx.enemyShoot();
      }
    }
    if (e.type === 'gunner' && e.shootCd <= 0 && !e.burst) {
      e.burst = 3;
      e.burstT = 0;
    }
    if (e.burst) {
      e.burstT -= dt;
      if (e.burstT <= 0) {
        fire(e.x, e.y + 12, aimAt(e.x, e.y) + rand(-0.1, 0.1), 200 + S.wave * 5);
        sfx.burst();
        e.burst -= 1;
        e.burstT = 0.14;
        if (!e.burst) e.shootCd = rand(3.5, 7) / difficulty();
      }
    }
    if (e.type === 'diver') {
      e.diveCd -= dt;
      const diving = S.enemies.filter((o) => o.state === 'dive' || o.state === 'tele').length;
      if (e.diveCd <= 0 && diving < 1 + Math.floor(S.wave / 3)) {
        e.state = 'tele';
        e.t = 0;
      }
    }
    if (e.y + e.h / 2 > SHIELD_Y + 44) endGame('Invasion réussie', 'Les drones ont atteint la station');
    return;
  }

  if (e.state === 'tele') {
    e.x = F.x + e.sx + Math.sin(e.t * 80) * 2;
    e.y = F.y + e.sy;
    if (e.t >= TELEGRAPH) {
      Object.assign(e, { state: 'dive', t: 0, x0: e.x, y0: e.y, tx: clamp(p.x + rand(-50, 50), 30, W - 30), vy: 190 + S.wave * 7, shot: false });
      sfx.dive();
    }
    return;
  }

  if (e.state === 'dive') {
    e.y += e.vy * dt;
    const k = clamp((e.y - e.y0) / (H - e.y0), 0, 1);
    e.x = lerp(e.x0, e.tx, ease.inOut(k)) + Math.sin(e.t * 6) * 34 * (1 - k);
    trail(e.x, e.y - 8, '#ffb347');
    if (!e.shot && k > 0.3) {
      e.shot = true;
      fire(e.x, e.y + 10, aimAt(e.x, e.y), 210);
      sfx.enemyShoot();
    }
    if (e.y + e.h / 2 > SHIELD_Y) S.shields.erodeRect(e.x - e.w / 2, e.y - e.h / 2, e.w, e.h);
    if (Math.abs(e.x - p.x) < 22 && Math.abs(e.y - p.y) < 22) {
      if (p.shield <= 0) hurtPlayer();
      killEnemy(e);
    } else if (e.y > H + 10) {
      damageHull(10);
      Object.assign(e, { state: 'return', x: F.x + e.sx, y: -30 });
    }
    return;
  }

  if (e.state === 'return') {
    const tx = F.x + e.sx;
    const ty = F.y + e.sy;
    const dist = Math.hypot(tx - e.x, ty - e.y);
    if (dist < 8) Object.assign(e, { state: 'form', diveCd: rand(6, 12) });
    else {
      const step = Math.min(dist, 220 * dt);
      e.x += ((tx - e.x) / dist) * step;
      e.y += ((ty - e.y) / dist) * step;
    }
  }
};

const updateEnemies = (dt) => {
  const F = S.formation;
  F.t += dt;
  if (S.phase === 'intro' && !S.boss) {
    const k = clamp(S.phaseTime / 1.8, 0, 1);
    F.y = lerp(-240, 66, ease.outCubic(k));
    if (k >= 1) S.phase = 'play';
  }
  const playing = S.phase === 'play';
  if (playing || S.phase === 'intro') {
    if (playing) moveFormation(dt);
    S.enemies.forEach((e) => updateEnemy(e, dt, playing));
  }
  S.enemies = S.enemies.filter((e) => !e.dead);
};

const bossPatterns = {
  fan(b) {
    b.tick = Math.max(0.55, 1.05 - b.ph * 0.2);
    const n = 5 + b.ph * 2;
    const base = aimAt(b.x, b.y + 24);
    for (let i = 0; i < n; i++) fire(b.x, b.y + 24, base + (i - (n - 1) / 2) * 0.17, 175 + b.ph * 15, true);
    sfx.burst();
  },
  spiral(b) {
    b.tick = 0.075;
    b.a += 0.38;
    const arms = b.ph === 2 ? 3 : 2;
    for (let i = 0; i < arms; i++) fire(b.x, b.y + 16, b.a + (i * Math.PI * 2) / arms, 140 + b.ph * 10, true);
    if (Math.round(b.a / 0.38) % 4 === 0) sfx.enemyShoot();
  },
  rain(b) {
    b.tick = 0.13 - b.ph * 0.02;
    fire(rand(16, W - 16), b.y + 30, Math.PI / 2, 210, true);
  },
};

const updateBoss = (dt) => {
  const b = S.boss;
  if (!b) return;
  b.t += dt;
  b.flash = Math.max(0, b.flash - dt);
  if (!b.entered) {
    b.y += 70 * dt;
    if (b.y >= b.targetY) {
      b.y = b.targetY;
      b.entered = true;
      S.phase = 'play';
    }
    return;
  }
  if (b.dying > 0) {
    b.dying -= dt;
    if (Math.random() < dt * 14) {
      explode(b.x + rand(-42, 42), b.y + rand(-24, 24), 1.3);
      sfx.boom(false);
    }
    if (b.dying <= 0) {
      explode(b.x, b.y, 3.5, ['#fff27a', '#ff4d6d', '#a78bfa', '#ffffff']);
      aberrate(5);
      award(1500 + S.wave * 100, b.x, b.y);
      dropBonus(b.x - 20, b.y, 'life');
      dropBonus(b.x + 20, b.y, 'shield');
      S.boss = null;
    }
    return;
  }
  b.x = W / 2 + Math.sin(b.t * 0.8) * 130;
  const ratio = b.hp / b.max;
  const ph = ratio > 0.66 ? 0 : ratio > 0.33 ? 1 : 2;
  if (ph !== b.ph) {
    b.ph = ph;
    b.step = 0;
    b.pat = 'rest';
    b.patT = 1.2;
    S.eBullets = [];
    popText(`PHASE ${ph + 1}`, b.x, b.y + 50, '#ff4d6d', 18);
    shake(6, 0.4);
    flash('#ff4d6d', 0.2);
  }
  b.patT -= dt;
  if (b.patT <= 0) {
    if (b.pat === 'rest') {
      const seq = BOSS_PATTERNS[b.ph];
      b.pat = seq[b.step++ % seq.length];
      b.patT = 3.2;
      b.tick = 0;
    } else {
      b.pat = 'rest';
      b.patT = 0.9;
    }
  }
  if (b.pat !== 'rest') {
    b.tick -= dt;
    if (b.tick <= 0) bossPatterns[b.pat](b);
  }
};

const updateUfo = (dt) => {
  if (!S.ufo && S.phase === 'play' && !S.boss) {
    S.ufoTimer -= dt;
    if (S.ufoTimer <= 0) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      S.ufo = { x: dir > 0 ? -40 : W + 40, y: 46, vx: 95 * dir, hp: 2, t: 0, snd: 0, n: 0, dead: false };
      S.ufoTimer = rand(18, 30);
    }
  }
  const u = S.ufo;
  if (!u) return;
  u.x += u.vx * dt;
  u.t += dt;
  u.snd -= dt;
  if (u.snd <= 0) {
    sfx.ufo(u.n++);
    u.snd = 0.22;
  }
  if (u.dead || u.x < -60 || u.x > W + 60) S.ufo = null;
};
return { spawnWave, updateEnemies, updateBoss, updateUfo };
})();

const m23 = (() => {
const { W } = m5;
const { drawSprite } = m11;
const { S } = m6;
const { art } = m10;
const pick = (set, flashing, index) => (flashing ? set.flash : set.frames)[index];

const drawEnemies = (ctx) => {
  S.enemies.forEach((e) => {
    const rate = e.state === 'dive' ? 10 : 3;
    const frame = Math.floor(S.time * rate + e.phase) & 1;
    drawSprite(ctx, pick(art[e.type], e.flash > 0, frame), Math.round(e.x), Math.round(e.y));
    if (e.state === 'tele' && Math.floor(e.t * 14) % 2) {
      ctx.fillStyle = '#ff4d6d';
      ctx.font = '800 14px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('!', e.x, e.y - 18);
    }
  });
};

const drawBoss = (ctx) => {
  const b = S.boss;
  if (!b) return;
  const jitter = b.dying > 0 ? (Math.random() - 0.5) * 6 : 0;
  const frame = Math.floor(b.t * 4) & 1;
  drawSprite(ctx, pick(art.boss, b.flash > 0 || (b.dying > 0 && Math.random() < 0.3), frame), Math.round(b.x + jitter), Math.round(b.y));
  if (!b.entered) return;
  const w = 280;
  const x = (W - w) / 2;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x, 38, w, 7);
  ctx.fillStyle = b.ph === 2 ? '#ff4d6d' : b.ph === 1 ? '#ff8a3d' : '#ffd36b';
  ctx.fillRect(x, 38, w * Math.max(0, b.hp / b.max), 7);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.strokeRect(x - 0.5, 37.5, w + 1, 8);
};

const drawUfo = (ctx) => {
  const u = S.ufo;
  if (!u) return;
  const frame = Math.floor(u.t * 6) & 1;
  drawSprite(ctx, pick(art.ufo, false, frame), Math.round(u.x), Math.round(u.y));
  const beam = ctx.createLinearGradient(0, u.y + 10, 0, u.y + 40);
  beam.addColorStop(0, 'rgba(125,249,255,0.25)');
  beam.addColorStop(1, 'rgba(125,249,255,0)');
  ctx.fillStyle = beam;
  ctx.fillRect(u.x - 10, u.y + 10, 20, 30);
};

const drawEnemyShots = (ctx) => {
  ctx.save();
  S.eBullets.forEach((b) => {
    const angle = Math.atan2(b.vy, b.vx) - Math.PI / 2;
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = b.boss ? '#ff4fa3' : '#ff8a3d';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    drawSprite(ctx, art.shot[Math.floor(b.t * 14) & 1], Math.round(b.x), Math.round(b.y), { rotation: angle });
  });
  ctx.restore();
};
return { drawEnemies, drawBoss, drawUfo, drawEnemyShots };
})();

const m24 = (() => {
const { W, H, PALETTE, mono } = m5;
const { drawSprite } = m11;
const { S } = m6;
const { art } = m10;
const { multiplier } = m21;
const { BONUS } = m22;
const bar = (ctx, x, y, w, h, ratio, color) => {
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, w * ratio), h);
};

const showBanner = (text, sub = '', color = '#ffffff', dur = 2.2) => {
  S.banner = { text, sub, color, t: 0, dur };
};

const updateBanner = (dt) => {
  if (!S.banner) return;
  S.banner.t += dt;
  if (S.banner.t >= S.banner.dur) S.banner = null;
};

const drawBanner = (ctx) => {
  const b = S.banner;
  if (!b) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, b.t * 4, (b.dur - b.t) * 4);
  ctx.textAlign = 'center';
  ctx.shadowColor = b.color;
  ctx.shadowBlur = 18;
  ctx.fillStyle = b.color;
  ctx.font = mono(30, 800);
  ctx.fillText(b.text, W / 2 + (1 - Math.min(1, b.t * 3)) * 40, H * 0.36);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#e9dcff';
  ctx.font = mono(12);
  ctx.fillText(b.sub, W / 2, H * 0.36 + 24);
  ctx.restore();
};

const drawHud = (ctx) => {
  const p = S.player;
  ctx.save();
  for (let i = 0; i < p.lives; i++) drawSprite(ctx, art.playerIcon, 22 + i * 20, 18);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#c7b8ff';
  ctx.font = mono(11);
  ctx.fillText(`VAGUE ${S.wave}`, W / 2, 21);

  ctx.textAlign = 'right';
  ctx.fillStyle = S.hullFlash > 0 ? PALETTE.red : '#c7b8ff';
  ctx.fillText('STATION', W - 12, 16);
  const hull = S.hull / 100;
  bar(ctx, W - 122, 21, 110, 6, hull, hull > 0.6 ? PALETTE.green : hull > 0.3 ? PALETTE.gold : PALETTE.red);

  const mult = multiplier();
  if (S.combo >= 3) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = mono(16, 800);
    ctx.fillText(`×${mult}`, W - 12, 48);
    bar(ctx, W - 62, 54, 50, 3, Math.min(1, S.comboTime / 2.4), PALETTE.gold);
  }

  let y = 34;
  ['double', 'rapid', 'shield'].forEach((key) => {
    if (p[key] <= 0) return;
    const info = BONUS[key];
    ctx.textAlign = 'left';
    ctx.fillStyle = info.color;
    ctx.font = mono(11, 800);
    ctx.fillText(info.label, 12, y + 7);
    bar(ctx, 26, y, 40, 4, p[key] / info.time, info.color);
    y += 12;
  });
  ctx.restore();
  drawBanner(ctx);
};
return { showBanner, updateBanner, drawHud };
})();

const m0 = (() => {
const { createGame, audio } = m1;
const { W, H } = m5;
const { S, resetState } = m6;
const { songFor } = m7;
const { sfx } = m8;
const { createWorld } = m9;
const { createCrt } = m13;
const { createShields } = m14;
const { createTitle } = m15;
const { LAYOUTS } = m19;
const { spawnWave, updateEnemies, updateBoss, updateUfo } = m20;
const { updateBullets } = m21;
const { updatePlayer, drawPlayer, drawPlayerShots } = m17;
const { updateBonuses, drawBonuses } = m22;
const { drawEnemies, drawBoss, drawUfo, drawEnemyShots } = m23;
const { drawHud, showBanner, updateBanner } = m24;
const { particles, floaters, updateEffects, clearEffects, flash } = m18;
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
return {};
})();
