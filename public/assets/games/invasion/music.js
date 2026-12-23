const up = (note, octaves = 1) => note.replace(/\d$/, (d) => Number(d) + octaves);

const CHORDS = {
  Am: { root: 'A2', arp: ['A3', 'C4', 'E4', 'A4'], pad: 'A3+C4+E4' },
  F: { root: 'F2', arp: ['F3', 'A3', 'C4', 'F4'], pad: 'F3+A3+C4' },
  C: { root: 'C3', arp: ['C4', 'E4', 'G4', 'C5'], pad: 'C4+E4+G4' },
  G: { root: 'G2', arp: ['G3', 'B3', 'D4', 'G4'], pad: 'G3+B3+D4' },
  Em: { root: 'E2', arp: ['E3', 'G3', 'B3', 'E4'], pad: 'E3+G3+B3' },
  Dm: { root: 'D2', arp: ['D3', 'F3', 'A3', 'D4'], pad: 'D3+F3+A3' },
  Bb: { root: 'Bb2', arp: ['Bb3', 'D4', 'F4', 'Bb4'], pad: 'Bb3+D4+F4' },
  Gm: { root: 'G2', arp: ['G3', 'Bb3', 'D4', 'G4'], pad: 'G3+Bb3+D4' },
  A: { root: 'A2', arp: ['A3', 'C#4', 'E4', 'A4'], pad: 'A3+C#4+E4' },
};

const ARP_ORDER = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 1, 2, 1];

const bassBar = ({ root }, driving) =>
  Array.from({ length: 16 }, (_, i) => {
    if (driving) return i % 8 === 6 ? up(root) : root;
    if (i % 2) return '.';
    return i % 4 === 2 ? up(root) : root;
  });

const arpBar = ({ arp }, driving) => ARP_ORDER.map((n, i) => (driving || i % 2 === 0 ? arp[n] : '.'));
const padBar = ({ pad }) => [pad, ...Array(15).fill('-')];

const DRUMS = {
  calm: 'kh . h . sh . h . kh . h k sh . h o',
  drive: 'kh h h h sh h h h kh h kh h sh h h o',
  boss: 'kh . kh h sh . kh h kh . kh h sh h kh o',
  fill: 'kh . h . sh . h . kh . sh . s s s c',
};

const drumBars = (bars, style) =>
  Array.from({ length: bars }, (_, i) => (i % 4 === 3 ? DRUMS.fill : DRUMS[style])).join(' ');

const song = ({ bpm, a, b, leadA, leadB, mode, wave = 'square' }) => {
  const chords = [...a, ...b].map((name) => CHORDS[name]);
  const driving = mode !== 'calm';
  const join = (fn) => chords.flatMap((c) => fn(c, driving)).join(' ');
  const lead = [...leadA, ...leadB].join(' ');
  const tracks = [
    { wave: 'sawtooth', vol: 0.11, gate: 0.8, release: 0.04, pattern: join(bassBar) },
    { wave: 'triangle', vol: driving ? 0.09 : 0.06, gate: 0.6, pattern: join(arpBar) },
    { wave: 'triangle', vol: 0.05, gate: 0.98, attack: 0.08, release: 0.2, pattern: join(padBar) },
    { wave, vol: 0.075, gate: 0.85, vibrato: 4, release: 0.08, pattern: lead },
    { wave: 'drums', vol: 0.11, pattern: drumBars(8, mode) },
  ];
  if (driving) tracks.push({ wave: 'sawtooth', vol: 0.035, detune: 9, gate: 0.85, vibrato: 3, pattern: lead });
  return { bpm, steps: 4, tracks };
};

const LEAD_A = [
  'A4 - - . C5 - E5 - - - D5 - C5 - . .',
  'A4 - - . C5 - F5 - - - E5 - C5 - . .',
  'G4 - - . C5 - E5 - - - G5 - E5 - D5 -',
  'D5 - - - B4 - . . D5 - G5 - - - . .',
];
const LEAD_B = [
  'F5 - E5 - C5 - . A4 F5 - E5 - C5 - . .',
  'G5 - F5 - D5 - . B4 G5 - F5 - D5 - . .',
  'A5 - - . G5 - E5 - C5 - . . E5 - G5 -',
  'E5 - D5 - B4 - . . G4 - B4 - E5 - - -',
];
const BOSS_A = [
  'D5 - . D5 F5 - A5 - G5 - F5 - D5 - . .',
  'Bb4 - . Bb4 D5 - F5 - E5 - D5 - Bb4 - . .',
  'G4 - . G4 Bb4 - D5 - G5 - F5 - D5 - Bb4 -',
  'A4 - C#5 - E5 - A5 - G5 - E5 - C#5 - . .',
];
const BOSS_B = [
  'D5 D5 . F5 G5 - F5 D5 Bb4 - . D5 . . . .',
  'E5 E5 . G5 A5 - G5 E5 C#5 - . E5 . . . .',
  'F5 - D5 - Bb4 - . D5 F5 - A5 - Bb5 - A5 -',
  'A5 - E5 - C#5 - E5 - A4 - C#5 - E5 - . .',
];

export const songs = {
  calm: song({ bpm: 108, a: ['Am', 'F', 'C', 'G'], b: ['F', 'G', 'Am', 'Em'], leadA: LEAD_A, leadB: LEAD_B, mode: 'calm' }),
  drive: song({ bpm: 124, a: ['Am', 'F', 'C', 'G'], b: ['F', 'G', 'Am', 'Em'], leadA: LEAD_A, leadB: LEAD_B, mode: 'drive', wave: 'sawtooth' }),
  boss: song({ bpm: 142, a: ['Dm', 'Bb', 'Gm', 'A'], b: ['Gm', 'A', 'Bb', 'A'], leadA: BOSS_A, leadB: BOSS_B, mode: 'boss', wave: 'sawtooth' }),
};

export const songFor = (wave, boss) => (boss ? songs.boss : wave < 4 ? songs.calm : songs.drive);
