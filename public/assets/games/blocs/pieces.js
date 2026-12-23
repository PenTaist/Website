export const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

export const COLORS = {
  I: '#35e6ff',
  O: '#ffd23f',
  T: '#d65bff',
  S: '#4dff9a',
  Z: '#ff4d6d',
  J: '#5b8cff',
  L: '#ff9a3c',
};

const BASE = {
  I: ['0000', '1111', '0000', '0000'],
  O: ['11', '11'],
  T: ['010', '111', '000'],
  S: ['011', '110', '000'],
  Z: ['110', '011', '000'],
  J: ['100', '111', '000'],
  L: ['001', '111', '000'],
};

const rotateMatrix = (m) => m.map((_, y) => m.map((__, x) => m[m.length - 1 - x][y]));

const cellsOf = (m) => m.flatMap((row, y) => row.flatMap((v, x) => (v ? [[x, y]] : [])));

export const SHAPES = Object.fromEntries(
  TYPES.map((type) => {
    let m = BASE[type].map((row) => [...row].map(Number));
    const states = [];
    for (let i = 0; i < 4; i++) {
      states.push(cellsOf(m));
      m = rotateMatrix(m);
    }
    return [type, states];
  }),
);

const parse = (text) =>
  text.split(' ').map((pair) => {
    const [x, y] = pair.split(',').map(Number);
    return [x, -y];
  });

const KICKS_JLSTZ = {
  '01': '0,0 -1,0 -1,1 0,-2 -1,-2',
  10: '0,0 1,0 1,-1 0,2 1,2',
  12: '0,0 1,0 1,-1 0,2 1,2',
  21: '0,0 -1,0 -1,1 0,-2 -1,-2',
  23: '0,0 1,0 1,1 0,-2 1,-2',
  32: '0,0 -1,0 -1,-1 0,2 -1,2',
  30: '0,0 -1,0 -1,-1 0,2 -1,2',
  '03': '0,0 1,0 1,1 0,-2 1,-2',
};

const KICKS_I = {
  '01': '0,0 -2,0 1,0 -2,-1 1,2',
  10: '0,0 2,0 -1,0 2,1 -1,-2',
  12: '0,0 -1,0 2,0 -1,2 2,-1',
  21: '0,0 1,0 -2,0 1,-2 -2,1',
  23: '0,0 2,0 -1,0 2,1 -1,-2',
  32: '0,0 -2,0 1,0 -2,-1 1,2',
  30: '0,0 1,0 -2,0 1,-2 -2,1',
  '03': '0,0 -1,0 2,0 -1,2 2,-1',
};

const table = (source) => Object.fromEntries(Object.entries(source).map(([key, value]) => [key, parse(value)]));
const TABLES = { I: table(KICKS_I), JLSTZ: table(KICKS_JLSTZ) };

export const kicks = (type, from, to) => {
  if (type === 'O') return [[0, 0]];
  return (type === 'I' ? TABLES.I : TABLES.JLSTZ)[`${from}${to}`];
};

export const createBag = () => {
  let bag = [];
  return () => {
    if (!bag.length) {
      bag = [...TYPES];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    return bag.pop();
  };
};
