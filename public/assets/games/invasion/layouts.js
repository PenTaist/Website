const DX = 44;
const DY = 34;

const fromRows = (counts) =>
  counts.flatMap((n, row) => Array.from({ length: n }, (_, col) => ({ x: (col - (n - 1) / 2) * DX, y: row * DY, row, col })));

const chevron = () => fromRows([9, 9, 9]).map((s) => ({ ...s, y: s.y + Math.abs(s.col - 4) * 14 }));

const pincer = (cols, rows) =>
  Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => [
      { x: -(72 + col * DX), y: row * DY, row, col },
      { x: 72 + col * DX, y: row * DY, row, col: col + cols },
    ]).flat(),
  ).flat();

export const LAYOUTS = [
  { name: 'grille', mode: 'march', build: () => fromRows([6, 6, 6]) },
  { name: 'chevron', mode: 'sway', build: chevron },
  { name: 'pyramide', mode: 'march', build: () => fromRows([2, 4, 6, 8]) },
  { name: 'losange', mode: 'march', build: () => fromRows([2, 4, 6, 6, 4, 2]) },
  { name: 'tenaille', mode: 'sway', build: () => pincer(3, 4) },
  { name: 'damier', mode: 'march', build: () => fromRows([7, 6, 7, 6]) },
];

export const typeFor = (wave, slot) => {
  if (wave >= 3 && slot.row === 0) return 'gunner';
  if (wave >= 2 && (slot.col + slot.row) % 3 === 0) return 'diver';
  return 'scout';
};
