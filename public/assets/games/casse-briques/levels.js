export const LEVELS = [
  {
    name: 'AUBE',
    rows: ['..........', '.rrrrrrrr.', '.oooooooo.', '.yyyyyyyy.', '.gggggggg.', '.cccccccc.', '..........'],
  },
  {
    name: 'SOLEIL',
    rows: ['..oooooo..', '.oyyyyyyo.', 'oyyrrrryyo', 'oyy2rr2yyo', '.oyyyyyyo.', '..oooooo..', '#.#....#.#'],
  },
  {
    name: 'PALMIER',
    rows: ['..gg..gg..', '.gggggggg.', 'gg.gggg.gg', 'g...nn...g', '....nn....', '....2n....', '....nn....', '.yyyyyyyy.'],
  },
  {
    name: 'CŒUR',
    rows: ['.rr....rr.', 'rrrr..rrrr', 'rrrrrrrrrr', 'rr222222rr', '.rr2222rr.', '..rrrrrr..', '...rrrr...', '....rr....'],
  },
  {
    name: 'VAGUE',
    rows: ['cc..cc..cc', '.cc..cc..c', '..cc..cc..', 'pp..pp..pp', '.pp..pp..p', '*#..**..#*', '2222222222'],
  },
  {
    name: 'GRILLE',
    rows: ['#r#r33r#r#', 'r2r2**2r2r', '2r2r33r2r2', 'o2o2oo2o2o', '#y#y33y#y#', '.c.c..c.c.'],
  },
  {
    name: 'PYRAMIDE',
    rows: ['....33....', '...3**3...', '..222222..', '.oooooooo.', 'yyyyyyyyyy', '#gggggggg#', '2pppppppp2', '..........', '#........#'],
  },
];

const FILL = 'roygcpn';

const seeded = (seed) => {
  let a = seed * 7919 + 17;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const generate = (index) => {
  const rng = seeded(index);
  const depth = Math.min(10, 6 + Math.floor((index - LEVELS.length) / 2));
  const hard = Math.min(0.6, 0.18 + (index - LEVELS.length) * 0.04);
  const rows = [];
  for (let r = 0; r < depth; r++) {
    const half = Array.from({ length: 5 }, () => {
      const roll = rng();
      if (roll < 0.14) return '.';
      if (roll < 0.14 + hard * 0.5) return '2';
      if (roll < 0.14 + hard * 0.75) return '3';
      if (roll < 0.14 + hard * 0.75 + 0.05) return '*';
      if (roll < 0.14 + hard * 0.75 + 0.08 && r > 1) return '#';
      return FILL[(r + Math.floor(rng() * 2)) % FILL.length];
    });
    rows.push([...half, ...[...half].reverse()].join(''));
  }
  return { name: `ZONE ${index + 1}`, rows };
};

export const levelAt = (index) => (index < LEVELS.length ? LEVELS[index] : generate(index));
