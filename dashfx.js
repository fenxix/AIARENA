// Рывок в пять слоёв: сжатие, вытягивание, 4 силуэта, волна с ветром и толчком камеры, искра в конце
import { sprite } from './sprites.js';
const seen = new WeakMap(), worlds = new WeakMap();
export const kick = world => world.time - (worlds.get(world) ?? -9) < .1 ? 2.5 : 0;
export function dashFx(ctx, box, world, f) {
  const now = world.time;
  let s = seen.get(f);
  if (!s) seen.set(f, s = { x: f.x, y: f.y, t: now, ghosts: [], start: -9, last: -9, end: -9, on: false });
  const dt = now - s.t;
  if (dt > 0) {
    const dx = f.x - s.x, dy = f.y - s.y, dist = Math.hypot(dx, dy);
    const fast = f.hp > 0 && f.state !== 'hit' && dt < .2 && dist / dt > (f.status.dodge ? 90 : 190);
    if (fast) {
      if (!s.on) { s.start = now; s.from = [s.x, s.y]; s.angle = Math.atan2(dy, dx); worlds.set(world, now); }
      for (let i = 0, n = dist > 24 ? 4 : 1; i < n; i++) s.ghosts.push({ x: s.x + dx * i / n, y: s.y + dy * i / n, t: now });
      s.last = now;
    }
    const on = now - s.last < .07;
    if (s.on && !on) s.end = now;
    Object.assign(s, { on, x: f.x, y: f.y, t: now, ghosts: s.ghosts.filter(g => now - g.t < .24).slice(-4) });
  }
  const color = f.def.color, age = now - s.start, landed = now - s.end;
  for (const g of s.ghosts) {
    ctx.globalAlpha = Math.max(0, .45 * (1 - (now - g.t) / .24));
    for (const [px, py] of sprite(f.def)) box(color, g.x + f.face * (px - 11), g.y + py - 19, 1, 1);
  }
  if (age >= 0 && age < .25) {
    ctx.globalAlpha = 1 - age / .25;
    const [x, y] = s.from, r = 5 + age * 80, c = Math.cos(s.angle), n = Math.sin(s.angle);
    for (let a = 0; a < 6.28; a += .35) box(color, x + Math.cos(a) * r, y - 6 + Math.sin(a) * r * .6, 2, 2);
    for (const k of [-10, -4, 4, 9]) for (let i = 0; i < 14; i += 2) box('#fff', f.x - c * (14 + i + Math.abs(k)) - n * k, f.y - 8 - n * (14 + i) + c * k, 2, 1);
  }
  if (landed >= 0 && landed < .3) {
    ctx.globalAlpha = 1 - landed / .3;
    const r = 6 + landed * 40;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) box('#ffd166', f.x + a * r, f.y - 8 + b * r, a ? 5 : 2, b ? 5 : 2);
    ctx.fillStyle = color; ctx.font = "7px 'Pixelify Sans', monospace"; ctx.textAlign = 'center'; ctx.fillText('Динь!', f.x, f.y - 30 - landed * 20);
  }
  ctx.globalAlpha = 1;
  return age >= 0 && age < .06 ? [1.35, .65] : s.on ? [1.3, .78] : landed >= 0 && landed < .08 ? [1.2, .82] : [1, 1];
}
