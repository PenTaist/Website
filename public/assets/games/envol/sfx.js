import { audio } from '../engine/audio.js';

export const sfx = {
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
