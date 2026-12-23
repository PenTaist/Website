const CHORD = {
  Em: 'E3 . G3+B3 . G3+B3 .',
  D: 'D3 . F#3+A3 . F#3+A3 .',
  C: 'C3 . E3+G3 . E3+G3 .',
  Am: 'A2 . C3+E3 . C3+E3 .',
  G: 'G2 . B2+D3 . B2+D3 .',
  B7: 'B2 . D#3+F#3 . D#3+F#3 .',
};

const PROGRESSION = ['Em', 'D', 'C', 'Em', 'C', 'Am', 'G', 'Em', 'G', 'Em', 'D', 'G', 'Em', 'D', 'B7', 'Em'];

const MELODY = [
  'B4 . E5 . G5 .',
  'F#5 . E5 . D5 .',
  'E5 . B4 . C5 .',
  'B4 - - - . .',
  'C5 . E5 . G5 .',
  'A5 . G5 . F#5 .',
  'G5 . E5 . F#5 .',
  'E5 - - - . .',
  'G5 . B5 . A5 .',
  'G5 . F#5 . E5 .',
  'D5 . F#5 . A5 .',
  'G5 - - - . .',
  'B5 . A5 . G5 .',
  'F#5 . G5 . A5 .',
  'B4 . D5 . F#5 .',
  'E5 - - - - .',
];

const BELLS = PROGRESSION.map((_, i) => (i % 4 === 3 ? 'E6 . . B5 . G5' : i % 2 ? '. . . . . .' : 'B5 . . . . .'));

const build = (bpm) => ({
  bpm,
  steps: 2,
  tracks: [
    { wave: 'triangle', vol: 0.15, gate: 0.55, attack: 0.004, release: 0.2, pattern: MELODY.join(' ') },
    { wave: 'sine', vol: 0.07, gate: 0.9, attack: 0.004, release: 0.35, detune: 6, pattern: MELODY.join(' ').replace(/(\d)/g, (d) => String(Number(d) + 1)) },
    { wave: 'triangle', vol: 0.12, gate: 0.5, release: 0.15, pattern: PROGRESSION.map((c) => CHORD[c]).join(' ') },
    { wave: 'sine', vol: 0.05, gate: 1, release: 0.7, pattern: BELLS.join(' ') },
    { wave: 'drums', vol: 0.07, pattern: 'kh . h . h .' },
  ],
});

export const songs = { calm: build(126), lively: build(150) };
