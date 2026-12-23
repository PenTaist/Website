import { sprite } from '../engine/sprites.js';

const PALETTE = {
  o: '#1d100a', w: '#f4e6cf', W: '#ffffff', b: '#a2663a', d: '#5a3320', D: '#33190e', r: '#d1463c', R: '#8f2a26',
  y: '#f6c445', Y: '#c9892a', g: '#8d98a3', G: '#cfd7de', s: '#4e5a66', n: '#4aa35f', N: '#2c6e3e', B: '#58b0e6',
  p: '#e9b48c', k: '#14110f', l: '#ff9a3c', c: '#3b1c0d', C: '#e6edf2',
};

const ICONS = {
  barista: [
    '................', '.....oooooo.....', '....orrrrrro....', '...orrrrrrrro...', '..oooooooooooo..', '...oppppppppo...',
    '...opkppppkpo...', '...oppppppppo...', '....oppRRppo....', '.....oppppo.....', '....owwwwwwo....', '...owwrwwrwwo...',
    '...owwwwwwwwo...', '...owwwwwwwwo...', '...oooooooooo...', '................',
  ],
  moulin: [
    '................', '.oo.............', 'o..oooooooooo...', 'o..obbbbbbbbo...', '.oo.obbbbbbo....', '....obbbbbbo....',
    '...oooooooooo...', '...obbbbbbbbo...', '...obddddddbo...', '...obddddddbo...', '...obbbbbbbbo...', '...obbbyybbbo...',
    '...oooooooooo...', '..odddddddddo...', '..oooooooooooo..', '................',
  ],
  percolateur: [
    '................', '......oooo......', '.....oGGGGo.....', '....oGGggGGo....', '....oooooooo....', '....oBBBBBBo....',
    '...ooBBBBBBoo...', '..o.oBccccBo.o..', '..o.oBccccBo.oo.', '..o.oBccccBo..o.', '..oooBccccBooo..', '....oBccccBo....',
    '....oBccccBo....', '....oggggggo....', '...oossssssoo...', '................',
  ],
  expresso: [
    '................', '..oooooooooooo..', '.oGGGGGGGGGGGGo.', '.oGWWGGGGGGGGGo.', '.oGWwGGGRGGYGGo.', '.oGGGGGGGGGGGGo.',
    '.oooooooooooooo.', '.o.ss..ss..ss.o.', '.o.oo..oo..oo.o.', '.o.bb..bb..bb.o.', '.o.bb..bb..bb.o.', '.ow.ww.ww.ww.wo.',
    '.oggggggggggggo.', '.osssssssssssso.', '.oooooooooooooo.', '................',
  ],
  terrasse: [
    '................', '.......oo.......', '.....oorroo.....', '...oorrwwrroo...', '..orrrwwwwrrro..', '.orrwwrrrrwwrro.',
    '.oooooooooooooo.', '.......oo.......', '.......oo.......', '..oooooooooooo..', '..obbbbbbbbbbo..', '..oooooddooooo..',
    '.....od..do.....', '.....od..do.....', '....ood..doo....', '................',
  ],
  torrefacteur: [
    '............oo..', '............og..', '............og..', '...ooooooooooo..', '..osssssssssso..', '.osGGgggggggsso.',
    '.osGgggwwgggsso.', '.osgggwwwwggsso.', '.osgggggggggsso.', '.osssssssssssso.', '..oooooooooooo..', '....ollllllo....',
    '....olyyyylo....', '.....olyylo.....', '...oooooooooo...', '................',
  ],
  camion: [
    '................', '................', '................', '.oooooooooo.....', '.owwwwwwwwwooo..', '.owwwcccwwwoRRo.',
    '.owwcccccwwoRBBo', '.owwwcccwwwoRBBo', '.owwwwwwwwwoRRRo', '.oooooooooooooo.', '..okko....okko..', '..okgo....okgo..',
    '...oo......oo...', '................', '................', '................',
  ],
  chaine: [
    '................', '.ooooooo.ooooooo', '.orwrwro.orwrwro', '.orwrwro.orwrwro', '.ooooooo.ooooooo', '.owwwwwo.owwwwwo',
    '.owyywwo.owyywwo', '.owyywwo.owyywwo', '.owwwwwo.owwwwwo', '.owwoowo.owwoowo', '.owwoowo.owwoowo', '.owwoowo.owwoowo',
    '.ooooooo.ooooooo', '................', '................', '................',
  ],
  plantation: [
    '................', '.....oo...oo....', '....onno.onno...', '...onNnnonnNno..', '..onnrnnnnnrnno.', '..onNnnNnnnnNno.',
    '...onnrnnNrnno..', '....onnnnnnno...', '.....oooooooo...', '....oddddddddo..', '....obbbbbbbbo..', '....obbbbbbbbo..',
    '.....obbbbbbo...', '.....oooooooo...', '................', '................',
  ],
  satellite: [
    '................', '.......oo.......', '......oggo......', '.......oo.......', 'ooooo.oooo.ooooo', 'oBBBo.obbo.oBBBo',
    'oBwBooCbbCooBwBo', 'oBBBo.obbo.oBBBo', 'ooooo.oooo.ooooo', '.......oo.......', '......oyyo......', '.......oo.......',
    '................', '................', '................', '................',
  ],
};

const BEAN = [
  '....oooo....', '..ooyyyyoo..', '.oyyWWyyyyo.', '.oyWyyyYyyo.', 'oyyyyyyYyyyo', 'oyyyyyYyyyyo',
  'oyyyyYyyyyYo', 'oyyyYyyyyyyo', '.oyYyyyyyYo.', '.oyyyyyyyyo.', '..ooyyyyoo..', '....oooo....',
];

export const BUILDING_IDS = Object.keys(ICONS);
export const icon = (id, scale = 4) => sprite(ICONS[id], PALETTE, scale);
export const beanSprite = (scale = 5) => sprite(BEAN, PALETTE, scale);

const cupRows = () => {
  const W = 32;
  const H = 26;
  const grid = Array.from({ length: H }, () => Array(W).fill('.'));
  const set = (x, y, c) => x >= 0 && x < W && y >= 0 && y < H && (grid[y][x] = c);
  const ellipse = (cx, cy, rx, ry, paint) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) paint(x, y);
      }
    }
  };
  ellipse(14, 22, 15, 3, (x, y) => set(x, y, y > 22 ? 'g' : 'w'));
  for (let y = 6; y <= 21; y++) {
    const half = 13 - Math.round(((y - 6) / 15) ** 2 * 5);
    for (let x = 14 - half; x <= 14 + half; x++) set(x, y, x <= 14 - half + 2 ? 'W' : x >= 14 + half - 3 ? 'g' : y === 12 || y === 13 ? 'r' : 'w');
  }
  ellipse(28, 13, 3.4, 5.4, (x, y) => {
    const d = ((x - 28) / 3.4) ** 2 + ((y - 13) / 5.4) ** 2;
    if (d >= 0.45 && grid[y][x] === '.') set(x, y, d > 0.75 ? 'o' : 'w');
  });
  ellipse(14, 6, 13, 4, (x, y) => set(x, y, 'W'));
  ellipse(14, 6.4, 11.5, 3, (x, y) => set(x, y, 'c'));
  ellipse(14, 6.2, 8, 1.8, (x, y) => set(x, y, 'b'));
  const next = grid.map((row) => [...row]);
  grid.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (ch === '.') return;
      const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (grid[y + dy]?.[x + dx] ?? '.') === '.');
      if (open) next[y][x] = 'o';
    }),
  );
  return next.map((row) => row.join(''));
};

export const CUP = sprite(cupRows(), PALETTE, 4);
