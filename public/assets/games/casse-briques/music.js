const CHORDS = {
  Am: { root: 'A2', notes: ['A3', 'C4', 'E4'] },
  F: { root: 'F2', notes: ['F3', 'A3', 'C4'] },
  C: { root: 'C3', notes: ['C4', 'E4', 'G4'] },
  G: { root: 'G2', notes: ['G3', 'B3', 'D4'] },
  Em: { root: 'E2', notes: ['E3', 'G3', 'B3'] },
  E: { root: 'E2', notes: ['E3', 'G#3', 'B3'] },
};

const SECTION_A = ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'E'];
const SECTION_B = ['F', 'G', 'Am', 'Em', 'F', 'G', 'C', 'E'];
const BARS = [...SECTION_A, ...SECTION_B];

const LEAD = [
  'E5 - - - C5 - - . E5 - D5 - C5 - - .',
  'A4 - - - C5 - - . F5 - E5 - C5 - A4 -',
  'G4 - - - C5 - - . E5 - - - G5 - - .',
  'F5 - E5 - D5 - - . B4 - - - D5 - - .',
  'E5 - - - A5 - - . G5 - E5 - C5 - - .',
  'A5 - - - F5 - - . C5 - A4 - C5 - F5 -',
  'D5 - G5 - - - B5 - A5 - G5 - D5 - - .',
  'G#4 - B4 - E5 - - - G#5 - - - . . . .',
  'C6 - - A5 - - F5 - C5 - - A4 - - C5 -',
  'D6 - - B5 - - G5 - D5 - - B4 - - D5 -',
  'E5 - E5 - A5 - - E5 - - C6 - - B5 - A5',
  'G5 - - E5 - - B4 - E5 - - G5 - - . .',
  'A5 - - C6 - - A5 - F5 - - A5 - - C6 -',
  'B5 - - D6 - - B5 - G5 - - B5 - - D6 -',
  'C6 - E6 - G6 - - - E6 - C6 - G5 - E5 -',
  'B5 - G#5 - E5 - B4 - G#4 - - - . . . .',
].join(' ');

const bass = BARS.map((name) => {
  const root = CHORDS[name].root;
  const high = root.replace(/\d/, (n) => Number(n) + 1);
  return [root, root, high, root, root, root, high, root].flatMap((note) => [note, '.']).join(' ');
}).join(' ');

const pad = BARS.map((name) => [CHORDS[name].notes.join('+'), ...Array(15).fill('-')].join(' ')).join(' ');

const arp = BARS.map((name) => {
  const up = CHORDS[name].notes.map((n) => n.replace(/\d/, (d) => Number(d) + 1));
  const order = [0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 2, 1, 2, 1];
  return order.map((i) => up[i]).join(' ');
}).join(' ');

const drumBar = (first, fill) => {
  const bar = ['k', '.', 'h', '.', 'ks', '.', 'h', '.', 'k', '.', 'h', '.', 'ks', '.', 'h', 'h'];
  if (first) bar[0] = 'kc';
  if (fill) bar.splice(12, 4, 'ks', 's', 's', 's');
  return bar.join(' ');
};

const drums = BARS.map((_, i) => drumBar(i % 8 === 0, i % 8 === 7)).join(' ');

export const song = {
  bpm: 112,
  steps: 4,
  tracks: [
    { wave: 'sawtooth', vol: 0.12, attack: 0.004, release: 0.05, gate: 0.7, pattern: bass },
    { wave: 'sawtooth', vol: 0.028, attack: 0.25, release: 0.5, gate: 1, detune: -9, pattern: pad },
    { wave: 'sawtooth', vol: 0.028, attack: 0.25, release: 0.5, gate: 1, detune: 9, pattern: pad },
    { wave: 'square', vol: 0.03, attack: 0.002, release: 0.04, gate: 0.5, pattern: arp },
    { wave: 'square', vol: 0.065, attack: 0.01, release: 0.12, gate: 0.95, vibrato: 4, detune: 4, pattern: LEAD },
    { wave: 'drums', vol: 0.1, pattern: drums },
  ],
};
