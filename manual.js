import { category } from './skills.js';
// Ручное управление бойцом. Команды не содержат урона: всё считает движок хоста
import { lineClear } from './nav.js';
const STEP = 1 / 60;
// Каждая категория всегда на своей кнопке: q (внизу) — рывок, r — ульта, e/1 — урон, 2 — контроль, 3 — защита
export function slots(def) {
  const ids = Object.keys(def.abilities), cat = i => category(def.abilities[i]);
  const longest = list => [...list].sort((a, b) => def.abilities[b].cooldown - def.abilities[a].cooldown)[0];
  const out = { q: ids.find(i => cat(i) === 'dash'), r: ids.find(i => cat(i) === 'ult') };
  if (!out.r && ids.length > 1) out.r = longest(ids.filter(i => i !== out.q));
  const left = ids.filter(i => i !== out.q && i !== out.r);
  const take = c => { const n = left.findIndex(i => cat(i) === c); return n < 0 ? undefined : left.splice(n, 1)[0]; };
  out.e = take('damage'); out[2] = take('control'); out[3] = take('support'); out[1] = take('damage');
  for (const k of ['e', '1', '2', '3']) out[k] ??= left.shift();
  return out;
}
export const isMelee = def => Object.values(def.abilities).every(a => a.info?.type !== 'damage' || a.info.max < 40);
export function control(f) { Object.assign(f, { manual: true, input: { mx: 0, my: 0 }, ult: 0, atkCd: 0, dodgeCd: 0, casts: [], aimDir: { x: f.team ? -1 : 1, y: 0 } }); }

function aim(w, f, cmd, range, sight) {
  const foes = w.fighters().filter(o => o.team !== f.team && o.hp > 0).map(o => ({ o, d: Math.hypot(o.x - f.x, o.y - f.y) || 1 })).sort((a, b) => a.d - b.d);
  const len = Math.hypot(cmd.ax, cmd.ay);
  let dir = len > 0 && Number.isFinite(len) ? { x: cmd.ax / len, y: cmd.ay / len } : null, hit;
  if (dir) hit = foes.find(({ o, d }) => d <= range + o.r && ((o.x - f.x) * dir.x + (o.y - f.y) * dir.y) / d > .93 && (!sight || lineClear(w, f, o)));
  else {
    hit = foes.find(({ o, d }) => d <= range + o.r && (!sight || lineClear(w, f, o)));
    dir = hit ? { x: (hit.o.x - f.x) / hit.d, y: (hit.o.y - f.y) / hit.d } : foes[0] ? { x: (foes[0].o.x - f.x) / foes[0].d, y: (foes[0].o.y - f.y) / foes[0].d } : f.aimDir;
  }
  f.aimDir = dir; if (Math.abs(dir.x) > .15) f.face = dir.x < 0 ? -1 : 1;
  const d = hit ? hit.d : Math.min(range, 90);
  return { dir, target: hit ? w.view(hit.o) : { id: -1, x: f.x + dir.x * d, y: f.y + dir.y * d, status: [] } };
}
export function press(w, f, cmd) {
  if (!f.manual || f.hp <= 0 || f.status.stun || f.warp?.k === 0 || w.over) return false;
  if (cmd.slot === 'dodge') {
    if (f.dodgeCd > 0) return false;
    const { mx, my } = f.input, d = mx || my ? { x: mx, y: my } : f.aimDir;
    f.dodgeCd = 2.5; f.status.dodge = .35; f.kx += d.x * 260; f.ky += d.y * 260;
    return true;
  }
  if (cmd.slot === 'attack') {
    if (f.atkCd > 0) return false;
    f.atkCd = .55;
    const melee = isMelee(f.def), { dir } = aim(w, f, cmd, melee ? 26 : 130, !melee), api = w.api(f);
    if (melee) api.sweep({ angle: Math.atan2(dir.y, dir.x), arc: 1.8, len: 26, damage: 9, color: f.def.color });
    else w.spawn({ kind: 'shot', src: f, team: f.team, x: f.x, y: f.y, vx: dir.x * 200, vy: dir.y * 200, r: 2, damage: 7, color: f.def.color, push: 0, life: .65 });
    w.setState(f, 'attack', .2);
    return true;
  }
  const name = ['q', 'e', 'r', '1', '2', '3'].includes(cmd.slot) ? slots(f.def)[cmd.slot] : null, a = f.def.abilities[name];
  if (!a) return false;
  if (cmd.slot === 'r') { if (f.ult < 100) return false; f.ult = 0; }
  else { if (f.cd[name] > 0 || f.energy < (a.cost || 0)) return false; f.energy -= a.cost || 0; f.cd[name] = a.cooldown; }
  const max = a.info?.max ?? 120;
  const { target } = aim(w, f, cmd, max < 20 ? 150 : max, !!a.info?.sight);
  f.casts.push({ t: a.cast || 0, a, name, target });
  w.setState(f, a.cast ? 'cast' : 'attack', a.cast || .25);
  return true;
}
export function manualStep(w, f) {
  f.atkCd -= STEP; f.dodgeCd -= STEP; f.ult = Math.min(100, f.ult + 3 * STEP);
  if (f.status.stun) { f.casts = []; return w.setState(f, 'hit'); }
  f.casts = f.casts.filter(c => {
    if ((c.t -= STEP) > 0) return true;
    const live = w.entities.get(c.target.id);
    f.acting = c.name; c.a.run(w.api(f), live ? w.view(live) : c.target);
    return false;
  });
  const len = Math.hypot(f.input.mx, f.input.my);
  if (len > .05) {
    const k = Math.min(1, len) / len, speed = Math.max(30, f.def.speed) * (f.status.slow ? .5 : 1) * (f.mod?.speed || 1)
      * (w.arena.surfaces.find(s => f.x > s.x && f.x < s.x + s.w && f.y > s.y && f.y < s.y + s.h)?.speed || 1);
    f.x += f.input.mx * k * speed * STEP; f.y += f.input.my * k * speed * STEP;
    if (f.stateT <= 0) { if (Math.abs(f.input.mx) > len * .3) f.face = f.input.mx < 0 ? -1 : 1; f.aimDir = { x: f.input.mx / len, y: f.input.my / len }; w.setState(f, 'run'); }
  } else if (f.stateT <= 0) w.setState(f, 'idle');
}
