import { BUILDINGS, ACHIEVEMENTS } from './data.js';
import { fmt } from './economy.js';
import { BUILDING_IDS, icon, beanSprite } from './sprites.js';
import { sfx } from './sfx.js';

const TABS = [
  ['shop', 'Boutique'],
  ['upgrades', 'Améliorations'],
  ['achievements', 'Succès'],
  ['stats', 'Stats'],
];

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const iconCanvas = (img, className = 'cc-icon') => {
  const canvas = el('canvas', className);
  canvas.width = img.width;
  canvas.height = img.height;
  canvas.getContext('2d').drawImage(img, 0, 0);
  canvas.setAttribute('aria-hidden', 'true');
  return canvas;
};

const duration = (seconds) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min ${Math.floor(seconds % 60)} s`;
};

const upgradeIcon = (u) => (u.kind === 'building' ? icon(BUILDING_IDS[u.target], 3) : u.kind === 'global' ? beanSprite(3) : icon('barista', 3));

export const createUi = (stage, eco, { onBuy, onUpgrade }) => {
  stage.classList.add('cc');
  const sceneBox = el('div', 'cc-scene');
  const canvas = el('canvas', 'cc-canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'button');
  canvas.setAttribute('aria-label', 'Servir un café : cliquer sur la tasse');
  const hud = el('div', 'cc-hud');
  const countEl = el('b', 'cc-count', '0');
  const rateEl = el('span', 'cc-rate', '0 par seconde');
  const bonusEl = el('span', 'cc-bonus');
  bonusEl.hidden = true;
  hud.append(el('span', 'cc-label', 'Cafés'), countEl, rateEl, bonusEl);
  const toasts = el('div', 'cc-toasts');
  toasts.setAttribute('role', 'status');
  sceneBox.append(canvas, hud, toasts);

  const shop = el('section', 'cc-shop');
  const tabs = el('div', 'cc-tabs');
  tabs.setAttribute('role', 'tablist');
  const panels = {};
  const tabButtons = {};
  let current = 'shop';
  let qty = 1;

  const select = (id, silent) => {
    current = id;
    Object.entries(panels).forEach(([key, panel]) => (panel.hidden = key !== id));
    Object.entries(tabButtons).forEach(([key, btn]) => btn.setAttribute('aria-selected', String(key === id)));
    if (!silent) sfx.tab();
    refresh(true);
  };

  TABS.forEach(([id, label]) => {
    const button = el('button', 'cc-tab', label);
    button.type = 'button';
    button.setAttribute('role', 'tab');
    button.addEventListener('click', () => select(id));
    tabButtons[id] = button;
    tabs.append(button);
    const panel = el('div', 'cc-panel');
    panel.setAttribute('role', 'tabpanel');
    panels[id] = panel;
  });
  shop.append(tabs, ...Object.values(panels));
  stage.append(sceneBox, shop);

  const qtyBar = el('div', 'cc-qty');
  qtyBar.append(el('span', '', 'Acheter'));
  const qtyButtons = [1, 10].map((n) => {
    const button = el('button', 'cc-qty-btn', `×${n}`);
    button.type = 'button';
    button.addEventListener('click', () => {
      qty = n;
      sfx.tab();
      refresh(true);
    });
    qtyBar.append(button);
    return [n, button];
  });
  const list = el('div', 'cc-list');
  panels.shop.append(qtyBar, list);

  const rows = BUILDINGS.map((b, i) => {
    const button = el('button', 'cc-row');
    button.type = 'button';
    const info = el('span', 'cc-info');
    const name = el('strong', '', b.name);
    const cost = el('span', 'cc-cost');
    const detail = el('small', '', b.desc);
    info.append(name, cost, detail);
    const owned = el('span', 'cc-owned');
    button.append(iconCanvas(icon(BUILDING_IDS[i], 3)), info, owned);
    button.addEventListener('click', () => onBuy(i, qty));
    list.append(button);
    return { button, cost, detail, owned };
  });

  const upgradeList = el('div', 'cc-list');
  const upgradeEmpty = el('p', 'cc-empty', 'Rien à acheter pour le moment. Continue à servir !');
  panels.upgrades.append(upgradeList, upgradeEmpty);
  let upgradeKey = '';
  let upgradeRows = [];

  const trophyGrid = el('div', 'cc-trophies');
  const trophyCount = el('p', 'cc-empty');
  panels.achievements.append(trophyCount, trophyGrid);
  const trophies = ACHIEVEMENTS.map((a) => {
    const tile = el('div', 'cc-trophy');
    tile.append(el('strong', '', a.name), el('small', '', a.desc));
    trophyGrid.append(tile);
    return tile;
  });

  const statsList = el('dl', 'cc-stats');
  panels.stats.append(statsList);

  const reset = el('div', 'cc-modal');
  reset.hidden = true;
  reset.setAttribute('role', 'dialog');
  stage.append(reset);

  const refreshShop = () => {
    const s = eco.state;
    qtyButtons.forEach(([n, button]) => button.setAttribute('aria-pressed', String(n === qty)));
    rows.forEach((row, i) => {
      const price = eco.price(i, qty);
      row.cost.textContent = `${fmt(price)} café${price > 1 ? 's' : ''}${qty > 1 ? ` (×${qty})` : ''}`;
      row.button.classList.toggle('is-afford', s.cafes >= price);
      row.owned.textContent = s.counts[i] || '';
      const each = eco.buildingCps(i);
      const share = s.counts[i] ? ` · total ${fmt(each * s.counts[i], 1)}/s` : '';
      row.detail.textContent = `${BUILDINGS[i].desc} +${fmt(each, 1)}/s chacun${share}`;
      row.button.disabled = false;
      row.button.setAttribute('aria-disabled', String(s.cafes < price));
    });
  };

  const refreshUpgrades = (force) => {
    const available = eco.upgrades();
    const key = available.map((u) => u.id).join(',');
    if (key !== upgradeKey || force) {
      upgradeKey = key;
      upgradeList.replaceChildren();
      upgradeRows = available.map((u) => {
        const button = el('button', 'cc-row');
        button.type = 'button';
        const info = el('span', 'cc-info');
        const cost = el('span', 'cc-cost', `${fmt(u.cost)} cafés`);
        info.append(el('strong', '', u.name), cost, el('small', '', u.desc));
        button.append(iconCanvas(upgradeIcon(u)), info);
        button.addEventListener('click', () => onUpgrade(u.id));
        upgradeList.append(button);
        return { button, cost: u.cost };
      });
      upgradeEmpty.hidden = available.length > 0;
    }
    upgradeRows.forEach((row) => {
      const afford = eco.state.cafes >= row.cost;
      row.button.classList.toggle('is-afford', afford);
      row.button.setAttribute('aria-disabled', String(!afford));
    });
    tabButtons.upgrades.dataset.count = available.length ? String(available.length) : '';
  };

  const refreshTrophies = () => {
    const have = new Set(eco.state.achievements);
    trophies.forEach((tile, i) => tile.classList.toggle('is-done', have.has(ACHIEVEMENTS[i].id)));
    trophyCount.textContent = `${have.size} / ${ACHIEVEMENTS.length} succès · chaque succès ajoute +1 % de production.`;
  };

  const refreshStats = () => {
    const s = eco.state;
    const entries = [
      ['Cafés produits (total)', fmt(s.total)],
      ['Cafés en stock', fmt(s.cafes)],
      ['Production', `${fmt(eco.cps, 1)} / s`],
      ['Valeur d’un clic', fmt(eco.clickValue, 1)],
      ['Clics', fmt(s.clicks)],
      ['Bâtiments', fmt(eco.totalBuildings)],
      ['Améliorations', `${s.upgrades.length}`],
      ['Succès', `${s.achievements.length} / ${ACHIEVEMENTS.length}`],
      ['Grains d’or attrapés', fmt(s.golden)],
      ['Temps de jeu', duration(s.playTime)],
      ['Gagné hors ligne (dernière fois)', fmt(s.offline)],
      ['Ouverture du café', new Date(s.started).toLocaleDateString('fr-FR')],
    ];
    statsList.replaceChildren(...entries.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', v)]));
  };

  function refresh(force = false) {
    const s = eco.state;
    countEl.textContent = fmt(s.cafes);
    rateEl.textContent = `${fmt(eco.cps, 1)} par seconde`;
    bonusEl.hidden = s.bonus <= 0;
    if (s.bonus > 0) bonusEl.textContent = `Grain d’or ×7 · ${Math.ceil(s.bonus)} s`;
    if (current === 'shop') refreshShop();
    if (current === 'upgrades' || force) refreshUpgrades(force);
    if (current === 'achievements' || force) refreshTrophies();
    if (current === 'stats') refreshStats();
    if (current !== 'upgrades') tabButtons.upgrades.dataset.count = String(eco.upgrades().length || '');
  }

  const toast = (title, text, kind = 'success') => {
    const node = el('div', `cc-toast is-${kind}`);
    node.append(el('strong', '', title), el('span', '', text));
    toasts.append(node);
    setTimeout(() => node.classList.add('is-out'), 4200);
    setTimeout(() => node.remove(), 4800);
    while (toasts.children.length > 4) toasts.firstElementChild.remove();
  };

  const confirmReset = (onYes) => {
    const title = el('h2', '', 'Fermer le café ?');
    const text = el('p', '', 'Toute ta progression (cafés, bâtiments, améliorations, succès) sera effacée. Ton record de cafés produits est conservé.');
    const actions = el('div', 'cc-modal-actions');
    const no = el('button', 'cc-btn is-ghost', 'Garder mon café');
    const yes = el('button', 'cc-btn', 'Tout effacer');
    [no, yes].forEach((b) => (b.type = 'button'));
    no.addEventListener('click', () => (reset.hidden = true));
    yes.addEventListener('click', () => {
      reset.hidden = true;
      onYes();
    });
    actions.append(no, yes);
    const box = el('div', 'cc-modal-box');
    box.append(title, text, actions);
    reset.replaceChildren(box);
    reset.hidden = false;
    no.focus({ preventScroll: true });
  };

  select('shop', true);

  return { canvas, refresh, toast, confirmReset, select };
};
