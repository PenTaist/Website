import { frames, tint } from '../engine/sprites.js';
import { PALETTES, HALVES, SHOT } from './sprite-data.js';

const mirror = (rows) => rows.map((row) => row + [...row.slice(0, -1)].reverse().join(''));
const build = (name, scale = 3) => frames(HALVES[name].map(mirror), PALETTES[name], scale);
const withFlash = (list) => ({ frames: list, flash: list.map((img) => tint(img, '#ffffff')) });

export const art = {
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

export const sizes = {
  scout: { w: 30, h: 22 },
  diver: { w: 24, h: 26 },
  gunner: { w: 36, h: 26 },
  ufo: { w: 54, h: 20 },
  boss: { w: 84, h: 48 },
};

