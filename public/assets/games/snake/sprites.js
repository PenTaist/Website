import { sprite, frames } from '../engine/sprites.js';

const SNAKE = { g: '#0f3a2b', G: '#2f9e6b', D: '#1e7350', L: '#7be8a8', Y: '#e8b84a', e: '#ffd24a', p: '#1a0a00', n: '#0a2418', d: '#124632' };

const bodyRows = (variant) => {
  const rows = [];
  for (let y = 0; y < 16; y++) {
    let row = '';
    for (let x = 0; x < 16; x++) {
      const dx = x - 7.5;
      const dy = y - 7.5;
      const d = Math.hypot(dx, dy);
      if (d > 7.7) row += '.';
      else if (d > 6.5) row += 'd';
      else if (variant && d < 2.6) row += 'Y';
      else {
        const u = Math.abs(((x + (variant ? 2 : 0)) % 4) - 1.5) + Math.abs((y % 4) - 1.5);
        row += u >= 2.5 ? 'D' : dx + dy < -4 ? 'L' : 'G';
      }
    }
    rows.push(row);
  }
  return rows;
};

const HEAD_TOP = [
  '................',
  '.....ggggggg....',
  '...ggGGGGGGGgg..',
  '..gGGGGGLLGGGGg.',
  '.gGGYGGLLGGGeeGg',
  '.gGGYGGGGGGGepGg',
  'gGGGYGGGGGGGGGGg',
  'gGDGYGGGGGGGGnGg',
];

const SCARAB = { c: '#4a2f08', Y: '#f2c94c', B: '#25b5a5', l: '#8a5a14', h: '#fff2b0' };
const SCARAB_BODY = [
  '....cccc....',
  '...cYYYYc...',
  '..cYYhYYYc..',
  '..cYBBBBYc..',
  '..cYBBBBYc..',
  '..cYYBBYYc..',
  '..cYYYYYYc..',
  '...cYYYYc...',
  '....cccc....',
];
const LEG_ROWS = [[3, 5, 7], [2, 5, 8], [3, 6, 7], [4, 5, 9]];

const scarabRows = (frame) => {
  const rows = ['............', ...SCARAB_BODY, '............', '............'].map((r) => [...r]);
  LEG_ROWS[frame].forEach((y) => {
    [0, 1, 10, 11].forEach((x) => {
      rows[y][x] = 'l';
    });
  });
  return rows.map((r) => r.join(''));
};

const ANKH = { g: '#6b4a10', Y: '#f6d56a', h: '#fff6c8' };
const ANKH_ROWS = [
  '...ggggg...',
  '..gYYYYYg..',
  '.gYYgggYYg.',
  '.gYg...gYg.',
  '.gYg...gYg.',
  '.gYYg.gYYg.',
  '..gYYgYYg..',
  'ggggYYYgggg',
  'gYYYYhYYYYg',
  'ggggYYYgggg',
  '...gYYYg...',
  '...gYhYg...',
  '...gYYYg...',
  '...gYYYg...',
  '...ggggg...',
];

const TORCH = { b: '#2a1a0c', d: '#6b4423', m: '#9a9a9a' };
const TORCH_ROWS = ['..mmmm..', '..bddb..', '...dd...', '...dd...', '...bd...', '...bd...', '..bddb..', '...bb...'];

const blockCanvas = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const g = canvas.getContext('2d');
  g.fillStyle = '#6e4a24';
  g.fillRect(2, 8, 28, 22);
  g.fillStyle = '#b88a4f';
  g.fillRect(2, 2, 28, 10);
  g.fillStyle = '#d7aa6c';
  g.fillRect(2, 2, 28, 2);
  g.fillStyle = '#8f6636';
  g.fillRect(2, 12, 28, 18);
  g.fillStyle = '#a97a42';
  g.fillRect(4, 14, 24, 14);
  g.fillStyle = '#5a3a1c';
  g.fillRect(14, 16, 4, 10);
  g.fillRect(10, 20, 12, 2);
  g.fillRect(2, 29, 28, 2);
  return canvas;
};

export const sprites = {
  body: [sprite(bodyRows(0), SNAKE, 2), sprite(bodyRows(1), SNAKE, 2)],
  head: sprite([...HEAD_TOP, ...[...HEAD_TOP].reverse()], SNAKE, 2),
  scarab: frames([0, 1, 2, 3].map(scarabRows), SCARAB, 2),
  ankh: sprite(ANKH_ROWS, ANKH, 2),
  torch: sprite(TORCH_ROWS, TORCH, 3),
  block: blockCanvas(),
};
