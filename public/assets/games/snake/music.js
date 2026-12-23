const bars = (list) => list.join(' ');

const MELODY = bars([
  'D5 - . Eb5 F#5 - - Eb5 D5 - . C5 Bb4 - A4 -',
  'G4 - A4 Bb4 A4 - G4 F#4 Eb4 - F#4 G4 A4 - - .',
  'F#4 G4 A4 - Bb4 - C5 D5 Eb5 - - D5 C5 - Bb4 A4',
  'G4 - F#4 Eb4 D4 - - . . . D4 Eb4 F#4 G4 A4 Bb4',
  'A5 - G5 F#5 G5 - A5 - Bb5 - A5 G5 F#5 - Eb5 -',
  'D5 - . Eb5 F#5 G5 F#5 Eb5 D5 - C5 - Bb4 - A4 .',
  'Bb4 C5 D5 - Eb5 - F#5 - G5 - - F#5 Eb5 D5 C5 Bb4',
  'A4 - - . Bb4 A4 G4 F#4 Eb4 - D4 - - - . .',
]);

const BASS = 'D2 - . D2 . . A2 . D2 - . D2 . Eb2 . A2';
const ARP = 'D4 . A4 . D4 . A4 . Eb4 . A4 . Eb4 . A4 .';
const DRONE = 'D3+A3 - - - - - - - - - - - - - - -';
const DRUMS = bars([
  'k . h . s . h k k . h . s . h .',
  'k . h . s . k . k h s . s . ks h',
]);

const build = (bpm) => ({
  bpm,
  steps: 4,
  tracks: [
    { wave: 'sawtooth', vol: 0.075, gate: 0.85, attack: 0.012, release: 0.12, vibrato: 5, pattern: MELODY },
    { wave: 'sine', vol: 0.09, gate: 1, attack: 0.4, release: 0.3, pattern: DRONE },
    { wave: 'triangle', vol: 0.2, gate: 0.8, pattern: BASS },
    { wave: 'square', vol: 0.04, gate: 0.4, pattern: ARP },
    { wave: 'drums', vol: 0.16, pattern: DRUMS },
  ],
});

export const songs = { calm: build(104), fast: build(126) };
