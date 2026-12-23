import { audio, freq } from '../engine/audio.js';

const SCALE = ['D3', 'F3', 'G3', 'A3', 'C4', 'D4', 'F4', 'G4', 'A4', 'C5', 'D5', 'F5'];

export const sfx = {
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
