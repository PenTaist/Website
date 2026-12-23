import { audio } from '../engine/audio.js';

const SCALE = ['D5', 'Eb5', 'F#5', 'G5', 'A5', 'Bb5', 'C6', 'D6'];

export const sfx = {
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
