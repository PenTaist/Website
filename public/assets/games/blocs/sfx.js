import { audio } from '../engine/engine.js';

const arpeggio = (notes, wave = 'triangle', vol = 0.16, gap = 0.06) => audio.sequence(notes, { wave, vol, gap, dur: gap * 2.4 });

export const sfx = {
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
