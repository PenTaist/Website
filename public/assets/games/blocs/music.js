const CHORDS = {
  Fmaj7: ['F3', 'A3', 'C4', 'E4'],
  Em7: ['E3', 'G3', 'B3', 'D4'],
  Dm7: ['D3', 'F3', 'A3', 'C4'],
  Gm7: ['G3', 'Bb3', 'D4', 'F4'],
  C7: ['C3', 'E3', 'G3', 'Bb3'],
  Bbmaj7: ['Bb3', 'D4', 'F4', 'A4'],
  Am7: ['A3', 'C4', 'E4', 'G4'],
};

const BASS = {
  Fmaj7: ['F2', 'C3'],
  Em7: ['E2', 'B2'],
  Dm7: ['D2', 'A2'],
  Gm7: ['G2', 'D3'],
  C7: ['C2', 'G2'],
  Bbmaj7: ['Bb1', 'F2'],
  Am7: ['A1', 'E2'],
};

const PROGRESSION = [
  ['Fmaj7'], ['Em7'], ['Dm7'], ['Gm7', 'C7'],
  ['Bbmaj7'], ['Am7'], ['Gm7'], ['C7'],
];

const LEAD = [
  'A4 - . C5 - E5 - - D5 - - C5 - . A4 -',
  'G4 - . B4 - D5 - - B4 - - G4 - . . .',
  'F4 - A4 - C5 - - . D5 - C5 - A4 - - .',
  'Bb4 - - D5 - - C5 - E4 - G4 - Bb4 - - .',
  'D5 - - F5 - - A5 - G5 - F5 - D5 - - .',
  'E5 - - G5 - - E5 - C5 - - . A4 - - .',
  'D5 - Bb4 - D5 - F5 - - - G5 - F5 - D5 -',
  'E5 - - C5 - - G4 - - - Bb4 - . . . .',
  'A4 - . C5 - E5 - - G5 - - E5 - . C5 -',
  'G4 - . B4 - D5 - - B4 - - D5 - E5 - .',
  'F4 - A4 - C5 - - . D5 - C5 - A4 - - .',
  'Bb4 - - D5 - - F5 - - - E5 - . . . .',
  'D5 - - F5 - - A5 - G5 - F5 - D5 - - .',
  'E5 - - G5 - - E5 - C5 - - . A4 - - .',
  'D5 - Bb4 - D5 - F5 - - - G5 - F5 - A5 -',
  'C5 - - E5 - - G4 - - - . . . . . .',
].join(' ');

const split = (bar, make) => {
  const size = 16 / bar.length;
  return bar.flatMap((chord) => make(chord, size));
};

const hold = (token, size) => [token, ...Array(size - 1).fill('-')];

const pad = PROGRESSION.flatMap((bar) => split(bar, (chord, size) => hold(CHORDS[chord].join('+'), size))).join(' ');

const stabs = PROGRESSION.flatMap((bar) =>
  split(bar, (chord, size) => {
    const notes = CHORDS[chord].slice(1).join('+');
    return Array.from({ length: size }, (_, i) => (size === 16 ? (i === 6 || i === 10 ? notes : '.') : i === 6 ? notes : '.'));
  }),
).join(' ');

const bass = PROGRESSION.flatMap((bar) =>
  split(bar, (chord, size) => {
    const [root, fifth] = BASS[chord];
    const octave = root.replace(/\d/, (n) => Number(n) + 1);
    const pattern = size === 16 ? { 0: root, 3: root, 6: octave, 8: root, 11: fifth, 14: octave } : { 0: root, 3: root, 6: octave };
    return Array.from({ length: size }, (_, i) => pattern[i] ?? '.');
  }),
).join(' ');

const drumBar = ['kh', '.', 'h', '.', 'sh', '.', 'h', 'k', 'kh', '.', 'kh', '.', 'sh', '.', 'ho', '.'];
const fillBar = ['kh', '.', 'h', '.', 'sh', '.', 'h', 'k', 'kh', '.', 'h', 's', 'sh', 's', 'sh', 'ko'];
const drums = Array.from({ length: 8 }, (_, i) => (i % 4 === 3 ? fillBar : drumBar).join(' ')).join(' ');

const cache = new Map();

export const songFor = (level) => {
  const bpm = 92 + Math.min(Math.floor((level - 1) / 2), 5) * 5;
  if (!cache.has(bpm)) {
    cache.set(bpm, {
      bpm,
      steps: 4,
      swing: 0.16,
      tracks: [
        { wave: 'sine', vol: 0.075, attack: 0.1, release: 0.35, gate: 1, pattern: pad },
        { wave: 'triangle', vol: 0.06, attack: 0.004, release: 0.18, gate: 0.7, detune: 6, pattern: stabs },
        { wave: 'triangle', vol: 0.2, attack: 0.008, release: 0.1, gate: 0.85, pattern: bass },
        { wave: 'triangle', vol: 0.1, attack: 0.02, release: 0.14, gate: 0.92, vibrato: 3, pattern: LEAD },
        { wave: 'drums', vol: 0.1, pattern: drums },
      ],
    });
  }
  return cache.get(bpm);
};
