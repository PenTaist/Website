import { audio } from '../engine/audio.js';

export const sfx = {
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
