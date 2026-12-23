export const PALETTES = {
  scout: { p: '#ff4fa3', d: '#9c1d66', e: '#fff3a8', w: '#ffc2e3' },
  diver: { p: '#ff8a3d', d: '#b9400c', e: '#ffffff', f: '#fff27a' },
  gunner: { c: '#7a5cff', d: '#3b2a9c', p: '#a78bfa', e: '#ff3b6b', w: '#7df9ff' },
  ufo: { b: '#8b5cf6', w: '#c4f1ff', m: '#d946ef', l: '#fff27a' },
  player: { w: '#ffffff', b: '#7dd3fc', c: '#ffb347', d: '#2563eb', r: '#ff4d6d' },
  boss: { d: '#3b1478', p: '#7c3aed', c: '#fb7185', e: '#fff27a', o: '#ff4d6d', w: '#e9d5ff', g: '#22d3ee' },
  station: { h: '#aab4d6', d: '#4b5578', w: '#ffd36b', s: '#3b6cff', t: '#7df9ff' },
  shot: { y: '#fff27a', o: '#ff6a3d' },
};

export const HALVES = {
  scout: [
    ['..p...', '...p..', '..pppp', '.pp.pe', 'pppppp', 'p.pppp', 'p.p...', '...pp.'],
    ['..p...', '...p..', 'p.pppp', 'ppp.pe', 'pppppp', '..pppp', '..p.p.', '.p....'],
  ],
  diver: [
    ['....d', '...dd', '..dpp', '..dpe', '.ddpp', 'dd.pp', 'd..pp', '...p.', '...f.'],
    ['....d', '...dd', '..dpp', '..dpe', '.ddpp', 'dd.pp', 'd..pp', '...p.', '..f..'],
  ],
  gunner: [
    ['.c.....', '.c..ddd', '.cc.dpp', '..cddpe', '..dpppp', '.dpppdp', '.dp.ppp', '.d..p.p', '....w..'],
    ['.c.....', '.c..ddd', '.cc.dpp', '..cddpe', '..dpppp', '.dpppdp', '.dp.ppp', '.d.p.pp', '...w...'],
  ],
  ufo: [
    ['......bbbb', '....bbwwww', '..bbbbbbbb', '.mmmmmmmmm', 'mlmmlmmlmm', '.mmmmmmmmm', '..mm...mmm'],
    ['......bbbb', '....bbwwww', '..bbbbbbbb', '.mmmmmmmmm', 'mmlmmlmmlm', '.mmmmmmmmm', '..mm...mmm'],
  ],
  player: [
    ['......w', '.....bw', '.....bc', '....bbc', '....bbc', '.b..bbb', '.bb.bbb', '.bbbbbb', 'bbbbbbb', 'bb.bbbb', 'rb..bdd', 'r...bdd'],
  ],
  boss: [
    [
      '............dddd',
      '........ddddpppp',
      '......ddpppppppp',
      '..cc.dpppwwwwppp',
      '.cccdpppppppppoo',
      '.cddpppdddppooee',
      'cc.dppdoooooeeee',
      'c..dppdooooeeeee',
      'c..dpppdoooooeee',
      '.c.dppppdddooooo',
      '...dpppppppppooo',
      '...ddpppdpppdppp',
      '....dpp.dppp.ddd',
      '.....dd..ddd.ggg',
    ],
    [
      '............dddd',
      '........ddddpppp',
      '......ddpppppppp',
      '..cc.dpppwwwwppp',
      '.cccdpppppppppoo',
      '.cddpppdddppooee',
      'cc.dppdoooooeeee',
      'c..dppdooooeeeee',
      'c..dpppdoooooeee',
      '.c.dppppdddooooo',
      '...dpppppppppooo',
      '...ddpppdpppdppp',
      '....dpp.dppp.ddd',
      '....dd..ddd.gggg',
    ],
  ],
  station: [
    [
      '....................h',
      '....................h',
      'ssssssss.....hhhhhhhh',
      'sdsdsdsd..hhhhwhwhhhh',
      'ssssssss.dhhhhhhhhhhh',
      'sdsdsdsd..hhhhwhwhhhh',
      'ssssssss.....hhhhhhhh',
      '....................h',
      '....................t',
    ],
  ],
};

export const SHOT = [
  ['.y.', 'yoy', 'yoy', '.o.'],
  ['oyo', '.y.', 'yoy', '.o.'],
];
