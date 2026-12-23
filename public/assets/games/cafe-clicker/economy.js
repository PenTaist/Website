import { BUILDINGS, UPGRADES, ACHIEVEMENTS } from './data.js';
import { store } from '../engine/storage.js';

export const GROWTH = 1.15;
export const GOLD_MULT = 7;
export const GOLD_TIME = 30;
const OFFLINE_CAP = 4 * 3600;
const OFFLINE_RATE = 0.5;
const SAVE_KEY = 'game:cafe-clicker:save';

const blank = () => ({
  total: 0,
  cafes: 0,
  clicks: 0,
  counts: BUILDINGS.map(() => 0),
  upgrades: [],
  achievements: [],
  golden: 0,
  bonus: 0,
  playTime: 0,
  started: Date.now(),
  offline: 0,
});

export const createEconomy = () => {
  let s = blank();
  let mult;

  const recalc = () => {
    const have = new Set(s.upgrades);
    mult = { building: BUILDINGS.map(() => 1), click: 1, pct: 0, global: 1 };
    UPGRADES.filter((u) => have.has(u.id)).forEach((u) => {
      if (u.kind === 'building') mult.building[u.target] *= u.mult;
      else if (u.kind === 'click') mult.click *= u.mult;
      else if (u.kind === 'pct') mult.pct += u.pct;
      else mult.global *= u.mult;
    });
  };

  const baseCps = () =>
    s.counts.reduce((sum, n, i) => sum + n * BUILDINGS[i].cps * mult.building[i], 0) * mult.global * (1 + 0.01 * s.achievements.length);

  const price = (i, qty = 1) => Math.ceil((BUILDINGS[i].base * GROWTH ** s.counts[i] * (GROWTH ** qty - 1)) / (GROWTH - 1));

  const available = (u) => !s.upgrades.includes(u.id) && (u.kind === 'building' ? s.counts[u.target] >= u.at : s.total >= u.unlock);

  recalc();

  return {
    get state() {
      return s;
    },
    get cps() {
      return baseCps() * (s.bonus > 0 ? GOLD_MULT : 1);
    },
    get baseCps() {
      return baseCps();
    },
    get clickValue() {
      return (mult.click + baseCps() * mult.pct) * (s.bonus > 0 ? GOLD_MULT : 1);
    },
    get totalBuildings() {
      return s.counts.reduce((a, b) => a + b, 0);
    },
    buildingCps: (i) => BUILDINGS[i].cps * mult.building[i] * mult.global * (1 + 0.01 * s.achievements.length),
    price,
    available,
    upgrades: () => UPGRADES.filter(available).sort((a, b) => a.cost - b.cost),

    earn(amount) {
      s.total += amount;
      s.cafes += amount;
    },

    click() {
      const value = this.clickValue;
      s.clicks += 1;
      this.earn(value);
      return value;
    },

    tick(dt) {
      this.earn(this.cps * dt);
      s.playTime += dt;
      if (s.bonus > 0) s.bonus = Math.max(0, s.bonus - dt);
    },

    buy(i, qty) {
      const cost = price(i, qty);
      if (s.cafes < cost) return false;
      s.cafes -= cost;
      s.counts[i] += qty;
      return true;
    },

    buyUpgrade(id) {
      const u = UPGRADES.find((x) => x.id === id);
      if (!u || !available(u) || s.cafes < u.cost) return false;
      s.cafes -= u.cost;
      s.upgrades.push(id);
      recalc();
      return true;
    },

    catchGolden() {
      s.golden += 1;
      s.bonus = Math.min(s.bonus + GOLD_TIME, GOLD_TIME * 3);
    },

    unlockAchievements() {
      const fresh = ACHIEVEMENTS.filter((a) => !s.achievements.includes(a.id) && a.test(s, baseCps()));
      fresh.forEach((a) => s.achievements.push(a.id));
      return fresh;
    },

    catchUp(elapsedMs) {
      const seconds = Math.min(Math.max(elapsedMs / 1000, 0), OFFLINE_CAP);
      const gained = baseCps() * seconds * OFFLINE_RATE;
      if (gained > 0) this.earn(gained);
      return { gained, seconds };
    },

    save() {
      store.set(SAVE_KEY, { ...s, savedAt: Date.now() });
    },

    load() {
      const data = store.get(SAVE_KEY);
      if (!data || !Array.isArray(data.counts)) return null;
      s = { ...blank(), ...data, counts: BUILDINGS.map((_, i) => Number(data.counts[i]) || 0) };
      recalc();
      return Math.max(0, Date.now() - (data.savedAt ?? Date.now()));
    },

    reset() {
      s = blank();
      recalc();
      store.set(SAVE_KEY, null);
    },
  };
};

const UNITS = ['k', 'M', 'Md', 'Bn', 'Bd', 'Tn', 'Td'];

export const fmt = (n, decimals = 0) => {
  if (n < 1000) return n.toLocaleString('fr-FR', { maximumFractionDigits: n < 100 ? decimals : 0 });
  const i = Math.min(Math.floor(Math.log10(n) / 3) - 1, UNITS.length - 1);
  const value = n / 1000 ** (i + 1);
  return `${value.toLocaleString('fr-FR', { maximumFractionDigits: value < 10 ? 2 : 1 })} ${UNITS[i]}`;
};
