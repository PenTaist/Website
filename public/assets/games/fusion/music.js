const seq = (...parts) =>
  parts
    .map(([note, len]) => (len === 1 ? note : [note, ...Array(len - 1).fill('-')].join(' ')))
    .join(' ');

const bar = (pattern) => pattern.trim().replace(/\s+/g, ' ');

const rest = (n) => Array(n).fill('.').join(' ');

const bass = [
  seq(['D2', 8], ['D2', 4], ['A2', 4]),
  seq(['D2', 8], ['F2', 4], ['A2', 4]),
  seq(['Bb1', 8], ['Bb1', 4], ['F2', 4]),
  seq(['A1', 8], ['A1', 4], ['E2', 4]),
  seq(['G1', 8], ['G1', 4], ['D2', 4]),
  seq(['D2', 8], ['D2', 4], ['A2', 4]),
  seq(['Bb1', 8], ['Bb1', 4], ['F2', 4]),
  seq(['A1', 4], ['A1', 4], ['C#2', 4], ['E2', 4]),
].join(' ');

const chord = (notes) => seq([notes, 16]);

const pad = [
  chord('D3+F3+A3'),
  chord('D3+F3+A3'),
  chord('Bb2+D3+F3'),
  chord('A2+C#3+E3'),
  chord('G2+Bb2+D3'),
  chord('D3+F3+A3'),
  chord('Bb2+D3+F3'),
  chord('A2+C#3+E3'),
].join(' ');

const melody = [
  seq(['.', 4], ['D4', 4], ['F4', 4], ['A4', 4]),
  seq(['G4', 6], ['F4', 2], ['E4', 4], ['D4', 4]),
  seq(['.', 2], ['D4', 2], ['F4', 4], ['Bb4', 4], ['A4', 4]),
  seq(['G4', 4], ['E4', 4], ['C#4', 4], ['.', 4]),
  seq(['D5', 6], ['C5', 2], ['Bb4', 4], ['G4', 4]),
  seq(['A4', 4], ['F4', 4], ['D4', 4], ['F4', 4]),
  seq(['G4', 6], ['F4', 2], ['D4', 4], ['F4', 4]),
  seq(['E4', 8], ['A4', 6], ['.', 2]),
].join(' ');

const march = bar('k . . . . . . . k . . . s . . .');
const fill = bar('k . . . k . . . k . k . s . s s');
const march2 = bar('k . h . . . h . k . h . s . h .');
const drums = [march, march, march, fill, march2, march2, march2, fill].join(' ');

const tink = [
  seq(['D6', 1], [rest(9), 1], ['A5', 1], [rest(5), 1]),
  rest(16),
  rest(16),
  seq(['E6', 1], [rest(15), 1]),
].join(' ');

export const forgeSong = {
  bpm: 62,
  steps: 4,
  swing: 0,
  tracks: [
    { wave: 'drums', vol: 0.22, pattern: drums },
    { wave: 'sawtooth', vol: 0.085, gate: 0.95, attack: 0.09, release: 0.25, pattern: bass },
    { wave: 'triangle', vol: 0.1, gate: 1, attack: 0.04, release: 0.2, pattern: bass.replace(/(\w#?b?)(\d)/g, (m, n, o) => `${n}${Number(o) + 1}`) },
    { wave: 'sawtooth', vol: 0.028, gate: 1, attack: 0.5, release: 0.6, detune: 6, pattern: pad },
    { wave: 'triangle', vol: 0.12, gate: 0.95, attack: 0.06, release: 0.3, vibrato: 3, pattern: melody },
    { wave: 'sine', vol: 0.035, gate: 0.2, release: 0.5, pattern: tink },
  ],
};
