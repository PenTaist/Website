import { W, PLAYER_Y } from './config.js';
import { rand } from '../engine/fx.js';
import { drawSprite } from '../engine/sprites.js';
import { art } from './sprites.js';
import { drawShip } from './player.js';
import { particles, explode } from './effects.js';

const ROWS = ['gunner', 'diver', 'scout'];

export const createTitle = () => {
  const drones = ROWS.flatMap((type, r) =>
    Array.from({ length: 7 }, (_, c) => ({ type, x: W / 2 + (c - 3) * 52, y: 96 + r * 46, phase: c * 0.7 + r, hidden: 0 })),
  );
  const ship = { x: W / 2, target: W / 2, cool: 1 };
  const shots = [];
  let t = 0;

  return {
    update(dt) {
      t += dt;
      ship.x += (ship.target - ship.x) * Math.min(1, dt * 3);
      ship.cool -= dt;
      if (ship.cool <= 0 && Math.abs(ship.target - ship.x) < 6) {
        shots.push({ x: ship.x, y: PLAYER_Y - 22 });
        const live = drones.filter((d) => !d.hidden);
        const next = live[Math.floor(Math.random() * live.length)];
        ship.target = next ? next.x : W / 2;
        ship.cool = rand(0.5, 1.1);
      }
      shots.forEach((s) => (s.y -= 560 * dt));
      shots.forEach((s) => {
        const d = drones.filter((o) => !o.hidden && Math.abs(o.x - s.x) < 22).sort((a, b) => b.y - a.y)[0];
        if (d && s.y < d.y + 14) {
          s.y = -99;
          d.hidden = 2.5;
          explode(d.x, d.y + Math.sin(t * 2 + d.phase) * 4, 0.9);
        }
      });
      shots.splice(0, shots.length, ...shots.filter((s) => s.y > -20));
      drones.forEach((d) => (d.hidden = Math.max(0, d.hidden - dt)));
      particles.update(dt);
    },
    draw(ctx) {
      drones.forEach((d) => {
        if (d.hidden) return;
        const set = art[d.type].frames;
        const x = d.x + Math.sin(t * 0.9 + d.phase) * 8;
        drawSprite(ctx, set[Math.floor(t * 3 + d.phase) & 1], Math.round(x), Math.round(d.y + Math.sin(t * 2 + d.phase) * 4));
      });
      ctx.fillStyle = '#d9fdff';
      shots.forEach((s) => ctx.fillRect(Math.round(s.x) - 1, Math.round(s.y) - 8, 3, 16));
      drawShip(ctx, ship.x, PLAYER_Y, t, 0.5);
      particles.draw(ctx);
    },
  };
};
