// Действия времени и пространства: регистрация, выполнение и объекты арены
import { registerAction } from './actions.js';

const STEP = 1 / 60;
const num = (v, [min, max, d = min]) => Math.min(max, Math.max(min, Number.isFinite(v) ? v : d));
const near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) < r;
function add(name, params, help, run) {
  registerAction(name, { params, help, v2: true, run: (o, api, t) => run(Object.fromEntries(Object.entries(params).map(([k, r]) => [k, num(o[k], r)])), api, t) });
}
add('time_stop', { seconds: [0.3, 2, 1] }, 'враг застывает; после этого 4 с неуязвим к остановке', (o, api, t) => api.warp(t.id, 0, o.seconds));
add('time_slow', { seconds: [0.5, 6, 3], factor: [0.25, 0.8, 0.5] }, 'замедляет все действия врага', (o, api, t) => api.warp(t.id, o.factor, o.seconds));
add('time_accelerate', { seconds: [0.5, 6, 3], factor: [1.2, 2, 1.5] }, 'ускоряет свои действия', (o, api) => api.warp(api.self().id, o.factor, o.seconds));
add('portal', { seconds: [2, 10, 6] }, 'пара порталов: у себя и у врага, переносит бойцов и снаряды', (o, api, t) => api.portal(t, o.seconds));
add('swap', {}, 'меняется местами с врагом', (o, api, t) => api.swap(t.id));
add('push', { power: [50, 400, 220] }, 'отталкивает врага', (o, api, t) => api.knock(t.id, o.power));
add('pull', { power: [50, 400, 220] }, 'притягивает врага', (o, api, t) => api.knock(t.id, -o.power));
add('clone', { count: [1, 4, 2], seconds: [2, 10, 6], hp: [5, 60, 20] }, 'копии со своим здоровьем, ходят и стреляют, ловят снаряды', (o, api) => api.clone(o.count, o.seconds, o.hp));

function portalTick(w, p) {
  p.active = (p.life -= STEP) > 0;
  for (const [x, y] of [[p.x, p.y], [p.ex, p.ey]]) w.fx('aura', x, y, '#5ce1e6', 9);
  for (const e of w.entities.values()) {
    if (!['fighter', 'shot', 'clone'].includes(e.kind) || e.hp <= 0) continue;
    const out = near(e, p, 9) ? [p.ex, p.ey] : near(e, { x: p.ex, y: p.ey }, 9) ? [p.x, p.y] : null;
    if (!out) { if (e.stuck === p.id) e.stuck = null; continue; }
    if (e.stuck === p.id) continue; // сначала выйти из портала
    [e.x, e.y] = out; e.stuck = p.id; e.way = null; w.fx('burst', e.x, e.y, '#5ce1e6', 12);
    if (e.kind !== 'shot') w.collide(e);
  }
}
function cloneTick(w, c) {
  c.active = (c.life -= STEP) > 0 && c.hp > 0 && c.owner.hp > 0;
  for (const s of w.entities.values()) if (s.kind === 'shot' && s.team !== c.team && near(s, c, s.r + c.r)) { c.hp -= s.damage; w.entities.delete(s.id); }
  const foe = w.fighters().find(f => f.team !== c.team && f.hp > 0);
  if (!foe || !c.active) return;
  // своё поведение: кружит вокруг врага на расстоянии и стреляет
  const dx = foe.x - c.x, dy = foe.y - c.y, d = Math.hypot(dx, dy) || 1, k = d > 75 ? 1 : d < 45 ? -1 : 0;
  c.x += (dx * k - dy * c.side) / d * 35 * STEP; c.y += (dy * k + dx * c.side) / d * 35 * STEP; w.collide(c);
  if ((c.wait -= STEP) <= 0) { c.wait = 1.4; w.spawn({ kind: 'shot', team: c.team, x: c.x, y: c.y, vx: dx / d * 120, vy: dy / d * 120, r: 2, damage: 4, color: c.def.color, push: 0, life: 2 }); }
}
export function spaceApi(w, f) {
  const enemy = id => { const e = w.entities.get(id); return e && e.hp > 0 && !e.status.dodge ? e : null; };
  const own = kind => [...w.entities.values()].filter(e => e.kind === kind && e.owner === f);
  return {
    // конфликт эффектов: остановку нельзя перебить, в остальном действует последний
    warp: (id, k, seconds) => {
      const e = enemy(id);
      if (!e || e.warp?.k === 0 || k === 0 && e.noStop > w.time) return;
      e.warp = { k, t: seconds, clock: 0 };
      if (k === 0) e.noStop = w.time + seconds + 4;
      w.fx('rune', e.x, e.y, k < 1 ? '#5ce1e6' : '#ffc247', 14);
    },
    portal: (t, seconds) => {
      own('portal').forEach(p => w.entities.delete(p.id));
      f.stuck = w.spawn({ kind: 'portal', owner: f, team: f.team, x: f.x, y: f.y, ex: t.x, ey: t.y, life: seconds, update: portalTick }).id;
    },
    swap: id => { const e = enemy(id); if (!e) return; [f.x, f.y, e.x, e.y] = [e.x, e.y, f.x, f.y]; f.way = e.way = null; w.collide(f); w.collide(e); },
    knock: (id, power) => { const e = enemy(id); if (!e) return; const d = Math.hypot(e.x - f.x, e.y - f.y) || 1; e.kx += (e.x - f.x) / d * power; e.ky += (e.y - f.y) / d * power; },
    clone: (count, seconds, hp) => {
      for (let i = own('clone').length, n = 0; i < 4 && n < count; i++, n++) w.spawn({ kind: 'clone', owner: f, team: f.team, def: f.def, hp, x: f.x, y: f.y + (i % 2 ? 14 : -14) * (1 + (i > 1)), side: i % 2 ? .6 : -.6, wait: .5 + i * .3, life: seconds, update: cloneTick });
    }
  };
}
// Ход бойца с учётом его личного времени: 0 — стоит, 0.5 — каждый второй тик
export function tickFighter(w, f) {
  if (!f.warp) return w.updateFighter(f);
  const warp = f.warp;
  for (warp.clock += warp.k; warp.clock >= 1; warp.clock--) w.updateFighter(f);
  if ((warp.t -= STEP) <= 0 || f.hp <= 0) f.warp = null;
}
