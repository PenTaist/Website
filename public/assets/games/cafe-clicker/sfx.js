import { audio } from '../engine/audio.js';
import { rand } from '../engine/fx.js';

const bell = (note, vol = 0.1, dur = 0.5) => {
  audio.tone({ wave: 'sine', from: note, dur, vol, release: dur * 0.8 });
  audio.tone({ wave: 'sine', from: typeof note === 'number' ? note * 2.76 : note, dur: dur * 0.5, vol: vol * 0.3 });
};

export const sfx = {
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
