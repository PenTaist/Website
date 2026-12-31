import { skins } from './skins.js';

export const games = [
  {
    slug: 'cafe-clicker',
    shot: [1065, 640],
    name: 'Café Clicker',
    universe: 'Un petit café parisien, la nuit',
    genre: 'Incrémental',
    summary: 'Clique sur la tasse, embauche des baristas et bâtis un empire du café.',
    description:
      "Café Clicker est un jeu incrémental : chaque clic prépare un café, et chaque café sert à embaucher du personnel, acheter des machines et ouvrir de nouvelles boutiques. La production continue même quand tu ne cliques pas.",
    controls: { desktop: 'Clic sur la tasse (ou Espace), achats dans la boutique.', mobile: 'Tape sur la tasse.' },
    theme: { bg: '#1b120d', accent: '#e8a25a' },
    canvas: false,
  },
  {
    slug: 'snake',
    shot: [864, 640],
    name: 'Snake',
    universe: 'Le tombeau des sables',
    genre: 'Arcade',
    summary: 'Un serpent dans un tombeau oublié : mange les scarabées, évite les murs et ta propre queue.',
    description:
      "Snake revisité dans un tombeau égyptien : guide le serpent à travers les dalles, dévore des scarabées dorés et évite les pièges. Plus tu grandis, plus tu vas vite.",
    controls: { desktop: 'Flèches ou ZQSD. P pour la pause, M pour le son.', mobile: 'Glisse ou utilise la croix directionnelle.' },
    theme: { bg: '#20140b', accent: '#f2b84b' },
    canvas: true,
    pad: {
      layout: 'dpad',
      buttons: [
        { action: 'up', label: '▲' },
        { action: 'left', label: '◀' },
        { action: 'right', label: '▶' },
        { action: 'down', label: '▼' },
      ],
    },
  },
  {
    slug: 'invasion',
    shot: [478, 640],
    name: 'Invasion',
    universe: 'Orbite basse, 2087',
    genre: 'Shoot them up',
    summary: 'Des vagues de drones descendent sur ta station orbitale. Défends-la.',
    description:
      "Invasion est un shoot them up rétro : pilote ton vaisseau, abats des vagues de drones de plus en plus rapides, détruis le vaisseau-mère et ramasse des bonus pour survivre.",
    controls: { desktop: '← → ou Q D pour bouger, Espace pour tirer (maintenu : tir auto).', mobile: 'Boutons à l’écran, ou glisse le doigt pour déplacer le vaisseau.' },
    theme: { bg: '#07060f', accent: '#ff4d6d' },
    canvas: true,
    pad: {
      layout: 'row',
      buttons: [
        { action: 'left', label: '◀' },
        { action: 'action', label: 'TIR' },
        { action: 'right', label: '▶' },
      ],
    },
  },
  {
    slug: 'blocs',
    shot: [416, 640],
    name: 'Blocs',
    universe: 'Néo-Tokyo sous la pluie',
    genre: 'Puzzle',
    summary: 'Empile les pièces néon qui tombent et complète des lignes, sous la pluie de Néo-Tokyo.',
    description:
      "Blocs est un jeu de puzzle où des pièces tombent dans un puits : déplace-les et fais-les pivoter pour compléter des lignes. Chaque niveau accélère la chute.",
    controls: { desktop: '← → bouger, ↑ ou X tourner, Z tourner à l’envers, ↓ descendre, Espace chute directe, C ou Shift réserve.', mobile: 'Boutons à l’écran, ou glisse et tape sur le plateau.' },
    theme: { bg: '#0b0a1a', accent: '#ff3fa4' },
    canvas: true,
    pad: {
      layout: 'row',
      buttons: [
        { action: 'left', label: '◀', area: 'l' },
        { action: 'up', label: '⟳', area: 'rot', name: 'Tourner' },
        { action: 'down', label: '▼', area: 'd' },
        { action: 'right', label: '▶', area: 'r' },
        { action: 'action', label: '⤓', area: 'drop', name: 'Chute rapide' },
        { action: 'hold', label: '⇄', area: 'hold' },
      ],
    },
  },
  {
    slug: 'envol',
    shot: [416, 640],
    name: 'Envol',
    universe: 'Les toits enneigés, une nuit d’hiver',
    genre: 'Arcade',
    summary: 'Guide une petite flamme au-dessus des toits enneigés sans t’éteindre.',
    description:
      "Envol est un jeu d'arcade où tu guides une flamme entre les cheminées d'un village enneigé. Un toucher pour monter, attention à la gravité et aux bourrasques.",
    controls: { desktop: 'Espace, ↑ ou clic pour monter.', mobile: 'Tape sur l’écran.' },
    theme: { bg: '#0d1424', accent: '#ff9d3d' },
    canvas: true,
  },
  {
    slug: 'fusion',
    shot: [454, 640],
    name: 'Fusion',
    universe: 'La forge du nain',
    genre: 'Puzzle',
    summary: 'Fusionne les lingots identiques dans la forge jusqu’à créer le lingot 2048.',
    description:
      "Fusion est un puzzle de glissement : fais glisser les lingots sur l'enclume, fusionne les identiques pour forger des métaux plus précieux, jusqu'à atteindre 2048.",
    controls: { desktop: 'Flèches ou ZQSD, U pour annuler un coup.', mobile: 'Glisse dans une direction.' },
    theme: { bg: '#170d08', accent: '#ff7a1a' },
    canvas: false,
  },
  {
    slug: 'casse-briques',
    shot: [546, 640],
    name: 'Casse-briques',
    universe: 'Coucher de soleil rétro',
    genre: 'Arcade',
    summary: 'Renvoie la balle sous un soleil couchant et pulvérise toutes les briques.',
    description:
      "Casse-briques en ambiance rétro : renvoie la balle avec ta raquette, casse toutes les briques et attrape les bonus (multi-balle, raquette géante, laser) pour franchir les niveaux.",
    controls: { desktop: 'Souris ou ← →. Clic ou Espace pour lancer et tirer au laser.', mobile: 'Glisse le doigt, tape pour lancer et tirer.' },
    theme: { bg: '#1a0b1f', accent: '#ffb347' },
    canvas: true,
  },
].map((game) => ({ ...game, skin: skins[game.slug] }));
