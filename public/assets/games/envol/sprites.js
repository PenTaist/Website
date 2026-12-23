import { sprite, frames } from '../engine/sprites.js';
import { CAP_WIDTH, CAP_HEIGHT, PIPE_WIDTH } from './config.js';

const FLAME = { o: '#c2410c', R: '#f97316', Y: '#fbbf24', W: '#fff3c4', k: '#3b1500' };
const TIPS = [
  ['.....oo.....', '.....oo.....', '....oRRo....', '....oRRo....', '...oRRRRo...'],
  ['....oo......', '....oRo.....', '...oRRRo....', '...oRRRo....', '...oRRRRo...'],
  ['......oo....', '.....oRo....', '....oRRRo...', '....oRRRo...', '...oRRRRo...'],
];
const FLAME_BODY = [
  '...oRYYRo...',
  '..oRRYYRRo..',
  '..oRYYYYRo..',
  '.oRRYWWYRRo.',
  '.oRYYWWYYRo.',
  '.oRYkWWkYRo.',
  '.oRYWWWWYRo.',
  '..oRYWWYRo..',
  '..oRRYYRRo..',
  '...ooRRoo...',
  '.....oo.....',
];

const SPARK = { y: '#f6c445', W: '#fff8d0' };
const SPARK_PLUS = ['...yy...', '...yy...', '.yyWWyy.', 'yyWWWWyy', 'yyWWWWyy', '.yyWWyy.', '...yy...', '...yy...'];
const SPARK_CROSS = ['y......y', '.yy..yy.', '..yWWy..', '...WW...', '...WW...', '..yWWy..', '.yy..yy.', 'y......y'];

const LOG = { b: '#3b1f0e', B: '#8a5226', d: '#5e3517', r: '#c68a4a', Y: '#f0c27a' };
const LOG_ROWS = ['..bbbbbbbbb.', '.bBBBBBBBBBr', 'bBBdBBBBdBrY', 'bBBBBBBBBBrY', 'bBdBBBBdBBrY', '.bBBBBBBBBBr', '..bbbbbbbbb.'];

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

const brickTile = () => {
  const c = canvas(PIPE_WIDTH, 32);
  const g = c.getContext('2d');
  g.fillStyle = '#8c3a2a';
  g.fillRect(0, 0, PIPE_WIDTH, 32);
  g.fillStyle = '#5b2218';
  for (let row = 0; row < 4; row++) {
    const y = row * 8;
    g.fillRect(0, y + 7, PIPE_WIDTH, 1);
    const off = row % 2 ? 0 : 14;
    for (let x = off; x < PIPE_WIDTH; x += 28) g.fillRect(x, y, 1, 8);
  }
  g.fillStyle = 'rgba(255, 190, 130, 0.12)';
  for (let row = 0; row < 4; row++) g.fillRect(2 + ((row * 9) % 20), row * 8 + 1, 10, 2);
  const shade = g.createLinearGradient(0, 0, PIPE_WIDTH, 0);
  shade.addColorStop(0, 'rgba(255, 220, 170, 0.22)');
  shade.addColorStop(0.3, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(0.75, 'rgba(0, 0, 0, 0.18)');
  shade.addColorStop(1, 'rgba(0, 0, 20, 0.5)');
  g.fillStyle = shade;
  g.fillRect(0, 0, PIPE_WIDTH, 32);
  return c;
};

const capCanvas = (snowOnTop) => {
  const c = canvas(CAP_WIDTH, CAP_HEIGHT);
  const g = c.getContext('2d');
  const top = snowOnTop ? 8 : 0;
  g.fillStyle = '#6d2a20';
  g.fillRect(0, top, CAP_WIDTH, 26);
  g.fillStyle = '#a8503b';
  g.fillRect(0, top, CAP_WIDTH, 4);
  g.fillStyle = '#3d140e';
  g.fillRect(0, top + 22, CAP_WIDTH, 4);
  g.fillStyle = '#8c3a2a';
  for (let x = 4; x < CAP_WIDTH; x += 18) g.fillRect(x, top + 8, 10, 10);
  if (snowOnTop) {
    g.fillStyle = '#eef4ff';
    g.beginPath();
    g.moveTo(0, 10);
    for (let x = 0; x <= CAP_WIDTH; x += 6) g.lineTo(x, 4 + Math.abs(Math.sin(x * 0.35)) * 4);
    g.lineTo(CAP_WIDTH, 11);
    g.fill();
    g.fillStyle = '#b9c9ee';
    g.fillRect(0, 9, CAP_WIDTH, 2);
  } else {
    g.fillStyle = '#d9e8ff';
    for (let x = 6; x < CAP_WIDTH - 4; x += 11) {
      const len = 4 + ((x * 7) % 6);
      g.beginPath();
      g.moveTo(x - 3, 26);
      g.lineTo(x + 3, 26);
      g.lineTo(x, 26 + len);
      g.fill();
    }
  }
  return c;
};

export const sprites = {
  flame: frames(TIPS.map((tip) => [...tip, ...FLAME_BODY]), FLAME, 3),
  spark: frames([SPARK_PLUS, SPARK_CROSS], SPARK, 3),
  log: sprite(LOG_ROWS, LOG, 3),
  brick: brickTile(),
  capUp: capCanvas(true),
  capDown: capCanvas(false),
};
