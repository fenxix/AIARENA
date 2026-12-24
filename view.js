import { dashFx, kick } from './dashfx.js';
import { sprite } from './sprites.js';
import { drawArt } from './art.js';
import { drawDecor } from './decor.js';

// frames: [dx, dy, шаг ног]; любое число кадров
export const ANIMS = {
  idle: { fps: 2, loop: true, frames: [[0, 0, 0], [0, 1, 0]] },
  walk: { fps: 7, loop: true, frames: [[0, 0, 1], [0, -1, 0], [0, 0, 2], [0, -1, 0]] },
  run: { fps: 12, loop: true, frames: [[0, 0, 1], [0, -2, 0], [0, 0, 2], [0, -2, 0]] },
  attack: { fps: 14, frames: [[-1, 0, 0], [3, 0, 1], [2, 0, 1]] },
  cast: { fps: 8, loop: true, frames: [[0, -1, 0], [0, -2, 0]] },
  hit: { fps: 16, loop: true, frames: [[-1, 0, 0], [1, 0, 0]] },
  dodge: { fps: 12, loop: true, frames: [[0, 2, 1], [0, 2, 2]] },
  death: { fps: 6, frames: [[0, 1, 0], [0, 3, 0], [0, 5, 0]] }
};
export function frameAt(anim, t) {
  const i = Math.floor(t * anim.fps);
  return anim.frames[anim.loop ? i % anim.frames.length : Math.min(i, anim.frames.length - 1)];
}

export function fitCamera(points, vw, vh, arena) {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const min = Math.min(vw / arena.w, vh / arena.h);
  const zoom = Math.max(min, Math.min(min * 2.6, vw / (Math.max(...xs) - Math.min(...xs) + 60), vh / (Math.max(...ys) - Math.min(...ys) + 60)));
  return { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2, zoom };
}

export function addFx(list, e) {
  if (e.type === 'rune') list.push({ ...e, life: .9, max: .9 });
  else if (e.type === 'ring' || e.type === 'slash' || e.type === 'aura') list.push({ ...e, life: e.type === 'aura' ? .05 : .3, max: .3 });
  else {
    const n = { hit: 6, trail: 1, burst: 18, death: 50 }[e.type];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 7, v = e.type === 'trail' ? 3 : 15 + Math.random() * e.size * 4, life = .2 + Math.random() * (e.type === 'death' ? 1 : .3);
      list.push({ type: 'dot', x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: e.color, life, max: life });
    }
  }
}
export function stepFx(list, dt) {
  return list.filter(p => { p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt; return (p.life -= dt) > 0; });
}

// Фигурный край арены: пустота снаружи, каменная кромка, обрыв и факелы
export function paintEdge(box, a, time = 0) {
  const cut = y => Math.round((a.cut?.(y) || 0) / 4) * 4;
  for (let y = 0; y < a.h; y += 4) {
    const c = cut(y + 2), rim = Math.max(4, Math.abs(cut(y + 6) - c), Math.abs(cut(y - 2) - c));
    box('#17132b', 0, y, c, 4); box('#17132b', a.w - c, y, c, 4);
    box(a.wall, c, y, rim, 4); box(a.wall, a.w - c - rim, y, rim, 4);
  }
  const top = cut(2), low = cut(a.h - 2);
  box(a.wall, top, 0, a.w - top * 2, 4); box(a.wall, low, a.h - 4, a.w - low * 2, 4);
  box('#0b0818', low, a.h, a.w - low * 2, 9); box(a.wall, low + 12, a.h, 6, 6); box(a.wall, a.w - low - 18, a.h, 6, 6);
  for (const y of [a.h * .26, a.h * .74]) for (const x of [cut(y), a.w - cut(y) - 4]) {
    const k = Math.floor(time * 8 + x + y) % 2;
    box('#53301c', x, y - 4, 4, 10); box('#ff7a3d', x - 1, y - 10 - k, 6, 6 + k); box('#ffd166', x + 1, y - 8, 2, 4);
  }
}
export function draw(ctx, world, fx, cam, shake) {
  const { width: W, height: H } = ctx.canvas, a = world.arena;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#17132b'; ctx.fillRect(0, 0, W, H);
  shake = Math.max(shake, kick(world));
  const jitter = () => (Math.random() - .5) * shake;
  const z = cam.zoom >= 1 ? Math.round(cam.zoom) : cam.zoom;
  ctx.setTransform(z, 0, 0, z, Math.round(W / 2 - Math.round(cam.x) * z + jitter()), Math.round(H / 2 - Math.round(cam.y) * z + jitter()));
  const box = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  for (let y = 0; y < a.h; y += 20) for (let x = 0; x < a.w; x += 20) {
    box(a.floor[(x + y) / 20 % 2], x, y, 20, 20); box('#0002', x + (x * 7 + y) % 17, y + (y * 3 + x) % 15, 2, 1);
  }
  a.surfaces.forEach(s => box(s.color, s.x, s.y, s.w, s.h));
  drawDecor(box, world, 'floor');
  world.walls.forEach(w => { box('#0005', w.x + 3, w.y + 3, w.w, w.h); box(a.wall, w.x, w.y, w.w, w.h); box('#fff3', w.x, w.y, w.w, 3); if (w.hp) box('#0006', w.x + w.w / 2, w.y + 3, 1, w.h - 5); });
  drawDecor(box, world, 'props');
  paintEdge(box, a, world.time);
  if (world.night) box('#050314c0', 0, 0, a.w, a.h);
  for (const f of world.fighters().sort((p, q) => p.y - q.y)) {
    const d = f.def, state = f.status.dodge ? 'dodge' : f.state, anim = ANIMS[state], [dx, dy, leg] = frameAt(anim, f.animT || 0);
    const lift = f.status.fly ? 12 : 0, y = Math.round(f.y) - 19 - lift, frame = Math.floor((f.animT || 0) * anim.fps);
    box('#0006', f.x - 8, f.y + 2, 16, 3);
    const [sx, sy] = dashFx(ctx, box, world, f);
    ctx.save(); ctx.translate(Math.round(f.x), Math.round(f.y) - lift);
    if (f.hp <= 0) ctx.rotate(-f.face * Math.min(1.57, f.animT * 5));
    ctx.scale(f.face * sx, sy);
    ctx.globalAlpha = f.hp <= 0 ? .6 : f.status.dodge ? .5 : 1;
    if (d.art) drawArt(ctx, d.art, state, f.animT || 0);
    const flash = state === 'hit' && world.time * 20 % 2 < 1;
    for (const [px, py, c] of sprite(d, state, state === 'death' ? 0 : frame, leg)) box(flash ? '#fff' : c, px - 11 + dx, py - 19 + dy, 1, 1);
    ctx.restore(); ctx.globalAlpha = 1;
    if (f.mod) box(d.color, f.x - 9 + world.time * 20 % 18, f.y - 22, 2, 2);
    if (f.hp > 0) { box('#000', f.x - 8, y - 6, 16, 3); box(d.color, f.x - 8, y - 6, Math.ceil(16 * f.hp / d.hp), 3); }
    if (f.status.stun) box('#ffc247', f.x - 1 + Math.sin(world.time * 10) * 5, y - 9, 2, 2);
  }
  for (const e of world.entities.values()) if (e.kind === 'shot') { box(e.color, e.x - e.r, e.y - e.r, e.r * 2, e.r * 2); box('#fff', e.x, e.y, 1, 1); }
  for (const e of world.entities.values()) if (e.kind === 'minion' || e.kind === 'echo' || e.kind === 'clone') { ctx.globalAlpha = .55; if (e.def.art) { ctx.save(); ctx.translate(e.x, e.y); drawArt(ctx, e.def.art, 'walk', world.time); ctx.restore(); } for (const [px, py, c] of sprite(e.def)) box(c, e.x - 11 + px, e.y - 19 + py, 1, 1); }
  ctx.globalAlpha = 1;
  drawDecor(box, world, 'air');
  for (const p of fx) {
    ctx.globalAlpha = Math.min(1, p.life / p.max);
    if (p.type === 'dot') box(p.color, p.x, p.y, 2, 2);
    else if (p.type === 'rune') for (let k = 0; k < 10; k++) box(p.color, p.x + Math.cos(k * .628 + p.life * 4) * p.size, p.y + Math.sin(k * .628 + p.life * 4) * p.size * .6, 2, 2);
    else {
      ctx.strokeStyle = p.color; ctx.lineWidth = p.type === 'slash' ? 3 : 1.5; ctx.beginPath();
      const slash = p.type === 'slash';
      ctx.arc(p.x, p.y, p.type === 'ring' ? p.size * (1 - p.life / p.max) : p.size, slash ? p.angle - 1 : 0, slash ? p.angle + 1 : 7);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
