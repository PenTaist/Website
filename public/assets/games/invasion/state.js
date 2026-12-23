import { W, PLAYER_Y } from './config.js';

export const S = {};

export const resetState = (api, shields) => {
  Object.assign(S, {
    api,
    shields,
    wave: 0,
    phase: 'intro',
    phaseTime: 0,
    time: 0,
    warp: 2.5,
    player: { x: W / 2, y: PLAYER_Y, lives: 3, invuln: 0, cool: 0, double: 0, rapid: 0, shield: 0, thrust: 0 },
    enemies: [],
    boss: null,
    ufo: null,
    ufoTimer: 14,
    pBullets: [],
    eBullets: [],
    bonuses: [],
    formation: { x: W / 2, y: -240, dir: 1, mode: 'march', t: 0, total: 1, amp: 0 },
    hull: 100,
    hullFlash: 0,
    combo: 0,
    comboTime: 0,
    aberration: 0,
    banner: null,
  });
};
