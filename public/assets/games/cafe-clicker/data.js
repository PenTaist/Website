export const BUILDINGS = [
  { id: 'barista', name: 'Apprenti barista', base: 12, cps: 0.2, desc: 'Un stagiaire qui rêve de latte art.' },
  { id: 'moulin', name: 'Moulin à grains', base: 90, cps: 1.2, desc: 'Il moud sans relâche, même sous la pluie.' },
  { id: 'percolateur', name: 'Percolateur', base: 800, cps: 7, desc: 'Un classique qui gargouille toute la nuit.' },
  { id: 'expresso', name: 'Machine à expresso', base: 9000, cps: 38, desc: 'Neuf bars de pression, zéro compromis.' },
  { id: 'terrasse', name: 'Terrasse', base: 100000, cps: 210, desc: 'Des clients courageux, même en décembre.' },
  { id: 'torrefacteur', name: 'Torréfacteur', base: 1.2e6, cps: 1200, desc: 'Ça sent le grain grillé jusqu’au pont.' },
  { id: 'camion', name: 'Camion livreur', base: 1.6e7, cps: 6500, desc: 'Livre des sacs de grains en pleine nuit.' },
  { id: 'chaine', name: 'Chaîne de cafés', base: 2.2e8, cps: 36000, desc: 'Un café à chaque coin de rue.' },
  { id: 'plantation', name: 'Plantation', base: 3.5e9, cps: 210000, desc: 'Des hectares de caféiers au soleil.' },
  { id: 'satellite', name: 'Satellite caféiné', base: 6e10, cps: 1.3e6, desc: 'Infuse du café en orbite basse.' },
];

const TIER_NAMES = [
  ['Tablier brodé', 'Formation latte art', 'Équipe de nuit', 'Barista champion', 'Académie du café'],
  ['Meules en acier', 'Moulin à billes', 'Mouture micrométrique', 'Moulin à vapeur', 'Cadence folle'],
  ['Filtre en cuivre', 'Double bouilloire', 'Sifflet à pression', 'Percolateur en argent', 'Percolateur ancestral'],
  ['Pompe rotative', 'Chaudière double', 'Bras à pression', 'Sonde de température', 'Machine à levier d’or'],
  ['Chauffages d’appoint', 'Parasols rayés', 'Guirlandes lumineuses', 'Menu à l’ardoise', 'Terrasse panoramique'],
  ['Tambour en fonte', 'Courbe de torréfaction', 'Flamme maîtrisée', 'Fumée parfumée', 'Grand maître torréfacteur'],
  ['Pneus neige', 'Navigation GPS', 'Livraison express', 'Flotte de nuit', 'Convoi automatisé'],
  ['Enseigne lumineuse', 'Carte de fidélité', 'Franchise', 'Charte graphique', 'Fusion internationale'],
  ['Engrais volcanique', 'Goutte-à-goutte', 'Ombre de bananiers', 'Cueillette mécanisée', 'Grand cru d’altitude'],
  ['Panneaux solaires', 'Lentille de précision', 'Antenne haut débit', 'Réacteur à caféine', 'Orbite géostationnaire'],
];

const TIERS = [
  { at: 1, cost: 10 },
  { at: 5, cost: 50 },
  { at: 25, cost: 500 },
  { at: 50, cost: 5000 },
  { at: 100, cost: 50000 },
];

const buildingUpgrades = BUILDINGS.flatMap((building, target) =>
  TIERS.map((tier, i) => ({
    id: `${building.id}-${i + 1}`,
    kind: 'building',
    target,
    at: tier.at,
    name: TIER_NAMES[target][i],
    desc: `${building.name} : production ×2.`,
    cost: building.base * tier.cost,
    mult: 2,
  })),
);

const clickUpgrades = [
  ['Main ferme', 100, 50],
  ['Tasse isolante', 500, 300],
  ['Pichet précis', 5000, 3000],
  ['Doigts de fée', 50000, 30000],
  ['Geste de maître', 5e5, 3e5],
  ['Poignet de platine', 5e6, 3e6],
].map(([name, cost, unlock], i) => ({
  id: `click-${i + 1}`,
  kind: 'click',
  name,
  desc: 'Chaque clic rapporte ×2.',
  cost,
  unlock,
  mult: 2,
}));

const percentUpgrades = [
  ['Barista intérieur', 2e5, 1e5, 0.01],
  ['Esprit du café', 5e7, 2.5e7, 0.02],
].map(([name, cost, unlock, pct], i) => ({
  id: `pct-${i + 1}`,
  kind: 'pct',
  name,
  desc: `Chaque clic ajoute ${pct * 100} % de ta production par seconde.`,
  cost,
  unlock,
  pct,
}));

const globalUpgrades = [
  ['Grains d’altitude', 2e4, 5e3, 1.1],
  ['Lait d’avoine', 3e6, 2e6, 1.15],
  ['Lumière du lampadaire', 3e8, 2e8, 1.25],
  ['Café doré', 2e10, 1e10, 1.5],
].map(([name, cost, unlock, mult], i) => ({
  id: `global-${i + 1}`,
  kind: 'global',
  name,
  desc: `Toute la production : ×${String(mult).replace('.', ',')}.`,
  cost,
  unlock,
  mult,
}));

export const UPGRADES = [...buildingUpgrades, ...clickUpgrades, ...percentUpgrades, ...globalUpgrades];

const sum = (state) => state.counts.reduce((a, b) => a + b, 0);

export const ACHIEVEMENTS = [
  ['Première tasse', 'Produire 1 café.', (s) => s.total >= 1],
  ['Service du soir', 'Produire 100 cafés.', (s) => s.total >= 100],
  ['Café de quartier', 'Produire 1 000 cafés.', (s) => s.total >= 1e3],
  ['Les habitués', 'Produire 10 000 cafés.', (s) => s.total >= 1e4],
  ['Institution parisienne', 'Produire 100 000 cafés.', (s) => s.total >= 1e5],
  ['Légende du comptoir', 'Produire 1 million de cafés.', (s) => s.total >= 1e6],
  ['Empire de la nuit', 'Produire 100 millions de cafés.', (s) => s.total >= 1e8],
  ['Plus de café que d’eau', 'Produire 10 milliards de cafés.', (s) => s.total >= 1e10],
  ['Poignet souple', 'Cliquer 100 fois.', (s) => s.clicks >= 100],
  ['Tendinite', 'Cliquer 1 000 fois.', (s) => s.clicks >= 1e3],
  ['Machine à clics', 'Cliquer 10 000 fois.', (s) => s.clicks >= 1e4],
  ['Dix baristas', 'Embaucher 10 apprentis baristas.', (s) => s.counts[0] >= 10],
  ['Moulin à paroles', 'Posséder 25 moulins.', (s) => s.counts[1] >= 25],
  ['Équipe au complet', 'Posséder au moins un bâtiment de chaque type.', (s) => s.counts.every((n) => n > 0)],
  ['Brigade', 'Posséder 50 bâtiments.', (s) => sum(s) >= 50],
  ['Armée du café', 'Posséder 150 bâtiments.', (s) => sum(s) >= 150],
  ['Ça coule de source', 'Atteindre 10 cafés par seconde.', (s, cps) => cps >= 10],
  ['Fontaine', 'Atteindre 1 000 cafés par seconde.', (s, cps) => cps >= 1e3],
  ['Cascade', 'Atteindre 100 000 cafés par seconde.', (s, cps) => cps >= 1e5],
  ['Déluge', 'Atteindre 10 millions de cafés par seconde.', (s, cps) => cps >= 1e7],
  ['Éclat doré', 'Attraper un grain d’or.', (s) => s.golden >= 1],
  ['Chasseur de grains', 'Attraper 7 grains d’or.', (s) => s.golden >= 7],
  ['Orfèvre', 'Attraper 27 grains d’or.', (s) => s.golden >= 27],
  ['Collectionneur', 'Acheter 10 améliorations.', (s) => s.upgrades.length >= 10],
  ['Perfectionniste', 'Acheter 25 améliorations.', (s) => s.upgrades.length >= 25],
  ['Noctambule', 'Jouer pendant 30 minutes.', (s) => s.playTime >= 1800],
].map(([name, desc, test], i) => ({ id: `a${i + 1}`, name, desc, test }));
