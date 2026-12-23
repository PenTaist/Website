import { audio } from '../engine/engine.js';

const SCALE = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6', 'G6', 'A6'];

export const sfx = {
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
