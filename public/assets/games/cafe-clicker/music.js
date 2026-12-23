const seq = (...parts) =>
  parts
    .map(([note, len]) => [note, ...Array(len - 1).fill('-')].join(' '))
    .join(' ');

const walk = (notes) => notes.map((n) => `${n} -`).join(' ');

const CHORDS = {
  Dm9: 'F3+A3+C4+E4',
  G13: 'F3+B3+E4',
  Cmaj9: 'E3+G3+B3+D4',
  A7alt: 'G3+Bb3+C#4',
  Em7: 'G3+B3+D4',
  Fmaj7: 'A3+C4+E4',
};

const FORM = ['Dm9', 'G13', 'Cmaj9', 'A7alt', 'Dm9', 'G13', 'Em7', 'A7alt', 'Fmaj7', 'Em7', 'Dm9', 'G13', 'Em7', 'A7alt', 'Dm9', 'G13'];

const comp = (name, i) => {
  const c = CHORDS[name];
  return i % 2 ? `. . ${c} - . . ${c} .` : `${c} - . ${c} . . ${c} -`;
};

const bass = [
  ['D2', 'F2', 'A2', 'C3'], ['G2', 'B2', 'D3', 'F3'], ['C3', 'E3', 'G3', 'E3'], ['A2', 'C#3', 'E3', 'Eb3'],
  ['D2', 'F2', 'A2', 'C3'], ['G2', 'B2', 'D3', 'B2'], ['E2', 'G2', 'B2', 'D3'], ['A2', 'C#3', 'E3', 'Eb3'],
  ['F2', 'A2', 'C3', 'E3'], ['E2', 'G2', 'B2', 'D3'], ['D2', 'F2', 'A2', 'C3'], ['G2', 'B2', 'D3', 'F3'],
  ['E2', 'G2', 'B2', 'D3'], ['A2', 'C#3', 'E3', 'G3'], ['D2', 'F2', 'A2', 'C3'], ['G2', 'B2', 'D3', 'Ab2'],
]
  .map(walk)
  .join(' ');

const melody = [
  [['.', 2], ['F4', 1], ['A4', 1], ['C5', 2], ['A4', 2]],
  [['G4', 3], ['F4', 1], ['E4', 2], ['.', 2]],
  [['E4', 2], ['G4', 2], ['D5', 3], ['.', 1]],
  [['C#5', 2], ['Bb4', 1], ['A4', 1], ['G4', 2], ['.', 2]],
  [['.', 1], ['A4', 1], ['D5', 2], ['C5', 1], ['A4', 1], ['F4', 2]],
  [['G4', 2], ['B4', 2], ['D5', 2], ['E5', 2]],
  [['D5', 3], ['B4', 1], ['G4', 2], ['.', 2]],
  [['A4', 1], ['C#5', 1], ['E5', 2], ['Eb5', 1], ['D5', 1], ['.', 2]],
  [['A4', 3], ['C5', 1], ['E5', 4]],
  [['D5', 2], ['B4', 2], ['G4', 4]],
  [['F4', 1], ['A4', 1], ['C5', 2], ['E5', 2], ['D5', 2]],
  [['B4', 3], ['G4', 1], ['E4', 2], ['.', 2]],
  [['.', 2], ['G4', 1], ['B4', 1], ['D5', 2], ['B4', 2]],
  [['C#5', 2], ['E5', 2], ['G5', 2], ['E5', 2]],
  [['F5', 3], ['E5', 1], ['D5', 2], ['A4', 2]],
  [['B4', 4], ['.', 4]],
]
  .map((bar) => seq(...bar))
  .join(' ');

const rideA = 'kh . h h h . h h';
const rideB = 'h . h sh h . h h';
const drums = [rideA, rideB, rideA, rideB, rideA, rideB, rideA, 'h . h sh h s h h'].join(' ');

const chords = FORM.map(comp).join(' ');

export const cafeSong = {
  bpm: 76,
  steps: 2,
  swing: 0.33,
  tracks: [
    { wave: 'drums', vol: 0.1, pattern: drums },
    { wave: 'triangle', vol: 0.2, gate: 0.85, attack: 0.012, release: 0.12, pattern: bass },
    { wave: 'sine', vol: 0.055, gate: 0.95, attack: 0.008, release: 0.5, detune: -7, pattern: chords },
    { wave: 'sine', vol: 0.05, gate: 0.95, attack: 0.008, release: 0.5, detune: 7, pattern: chords },
    { wave: 'triangle', vol: 0.085, gate: 0.9, attack: 0.03, release: 0.25, vibrato: 2.5, pattern: melody },
  ],
};
