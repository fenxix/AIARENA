// Чистая логика без DOM: фиксированный шаг, один seed = один и тот же бой
export const STEP = 1 / 60;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class World {
  constructor(arena, seed = 1) {
    this.arena = arena; this.walls = arena.walls.map(w => ({ ...w }));
    this.entities = new Map(); this.events = []; this.nextId = 1; this.time = 0; this.seed = seed;
  }
  random() { return (this.seed = this.seed * 16807 % 2147483647) / 2147483647; }
  spawn(props) {
    const e = { id: this.nextId++, x: 0, y: 0, vx: 0, vy: 0, r: 4, active: true, ...props };
    this.entities.set(e.id, e); return e;
  }
  addFighter(def, x, y, team) {
    return this.spawn({ kind: 'fighter', def, x, y, team, r: def.size, hp: def.hp, cd: {}, status: {}, state: 'idle', stateT: 0, kx: 0, ky: 0, detour: 0, face: 1, pending: null });
  }
  fighters() { return [...this.entities.values()].filter(e => e.kind === 'fighter'); }
  fx(type, x, y, color, size = 8, angle = 0) { this.events.push({ type, x, y, color, size, angle }); }
  get over() { return new Set(this.fighters().filter(f => f.hp > 0).map(f => f.team)).size <= 1; }

  setState(e, state, t = 0) { if (e.state !== state) e.animT = 0; e.state = state; e.stateT = t; }
  damage(e, amount, { from, push = 0, crit = 0 } = {}) {
    if (!e || e.hp <= 0 || e.status.dodge) return false;
    const critical = crit > 0 && this.random() < crit;
    e.hp = Math.max(0, e.hp - Math.max(1, amount * (critical ? 2 : 1) * (1 - (e.def.defense || 0))));
    if (from && push) { const d = dist(from, e) || 1; e.kx += (e.x - from.x) / d * push; e.ky += (e.y - from.y) / d * push; }
    this.fx(critical ? 'burst' : 'hit', e.x, e.y, critical ? '#fff' : '#ff6b6b', 8);
    if (e.hp === 0) { this.setState(e, 'death'); e.pending = null; this.fx('death', e.x, e.y, e.def.color, 30); }
    else if (!e.pending) this.setState(e, 'hit', .12);
    return true;
  }
  area(owner, x, y, r, amount, opts = {}) {
    for (const f of this.fighters()) if (f.team !== owner.team && Math.hypot(f.x - x, f.y - y) <= r + f.r) this.damage(f, amount, { from: { x, y }, ...opts });
    this.breakWalls(x, y, r, amount);
  }
  breakWalls(x, y, r, amount) {
    this.walls = this.walls.filter(w => {
      if (!w.hp || Math.hypot(x - clamp(x, w.x, w.x + w.w), y - clamp(y, w.y, w.y + w.h)) > r) return true;
      w.hp -= amount;
      if (w.hp > 0) return true;
      this.fx('burst', w.x + w.w / 2, w.y + w.h / 2, '#b9b2d6', 20); return false;
    });
  }
  view(f) {
    return Object.freeze({ id: f.id, x: f.x, y: f.y, hp: f.hp, maxHp: f.def.hp, state: f.state });
  }
  // Единственное, что видит код способностей
  api(f) {
    const get = id => this.entities.get(id);
    return Object.freeze({
      self: () => this.view(f),
      damage: (id, n, o) => this.damage(get(id), n, { from: f, ...o }),
      area: (x, y, r, n, o) => this.area(f, x, y, r, n, o),
      shoot: ({ dx, dy, speed = 150, damage = 8, r = 2, color = '#fff', push = 0 }) =>
        this.spawn({ kind: 'shot', team: f.team, x: f.x, y: f.y, vx: dx * speed, vy: dy * speed, r, damage, color, push, life: 3 }),
      zone: ({ x, y, delay, r, damage, color }) => this.spawn({ kind: 'zone', owner: f, x, y, r, damage, color, life: delay }),
      move: (x, y) => { f.x = x; f.y = y; this.collide(f); },
      dash: (dx, dy, power) => { f.kx += dx * power; f.ky += dy * power; },
      status: (id, name, seconds) => { const e = get(id); if (e?.status && !e.status.dodge) e.status[name] = seconds; },
      fx: (type, x, y, color, size, angle) => this.fx(type, x, y, color, size, angle)
    });
  }
  collide(f) {
    const { w, h } = this.arena; let hit = false;
    for (const o of this.walls) {
      const px = clamp(f.x, o.x, o.x + o.w), py = clamp(f.y, o.y, o.y + o.h), d = Math.hypot(f.x - px, f.y - py);
      if (d >= f.r) continue;
      hit = true;
      if (d > 0) { f.x = px + (f.x - px) / d * f.r; f.y = py + (f.y - py) / d * f.r; }
      else f.y = f.y < o.y + o.h / 2 ? o.y - f.r : o.y + o.h + f.r;
    }
    f.x = clamp(f.x, f.r, w - f.r); f.y = clamp(f.y, f.r, h - f.r);
    return hit;
  }
  think(f) {
    const foe = this.fighters().filter(o => o.team !== f.team && o.hp > 0).sort((a, b) => dist(f, a) - dist(f, b))[0];
    if (!foe) return this.setState(f, 'idle');
    const d = dist(f, foe) || 1, dir = { x: (foe.x - f.x) / d, y: (foe.y - f.y) / d };
    f.face = dir.x < 0 ? -1 : 1;
    const ready = n => !(f.cd[n] > 0);
    const intent = f.def.think({ self: this.view(f), foe: this.view(foe), dist: d, dir, ready, random: () => this.random() }) || {};
    const a = f.def.abilities[intent.use];
    if (a && ready(intent.use)) {
      f.cd[intent.use] = a.cooldown; f.pending = { a, target: foe.id };
      return this.setState(f, a.cast ? 'cast' : 'attack', a.cast || .25);
    }
    let { x = 0, y = 0 } = intent.move || {};
    const len = Math.hypot(x, y);
    if (!len) return this.setState(f, 'idle');
    x /= len; y /= len;
    if (f.detour > 0) [x, y] = [-y, x];
    const ground = this.arena.surfaces.find(s => f.x > s.x && f.x < s.x + s.w && f.y > s.y && f.y < s.y + s.h);
    const speed = f.def.speed * (intent.run ? 1.35 : 1) * (f.status.slow ? .5 : 1) * (ground?.speed || 1);
    f.x += x * speed * STEP; f.y += y * speed * STEP;
    this.setState(f, intent.run ? 'run' : 'walk');
  }
  updateFighter(f) {
    f.animT = (f.animT || 0) + STEP;
    for (const k in f.cd) f.cd[k] -= STEP;
    for (const k in f.status) if ((f.status[k] -= STEP) <= 0) delete f.status[k];
    if (f.hp <= 0) return;
    f.x += f.kx * STEP; f.y += f.ky * STEP; f.kx *= .88; f.ky *= .88;
    f.detour -= STEP; f.stateT -= STEP;
    try {
      if (f.status.stun) { f.pending = null; this.setState(f, 'hit'); }
      else if (f.stateT <= 0) {
        if (f.pending) {
          const { a, target } = f.pending, t = this.entities.get(target);
          f.pending = null;
          if (t?.hp > 0) a.run(this.api(f), this.view(t));
          this.setState(f, 'idle');
        } else this.think(f);
      }
    } catch (error) {
      // Ошибка в коде бойца выключает только его
      f.error = error.message; f.hp = 0; this.setState(f, 'death');
    }
    if (this.collide(f) && f.detour < -.5) f.detour = .6;
  }
  update() {
    this.time += STEP;
    for (const e of [...this.entities.values()]) {
      if (e.kind === 'fighter') this.updateFighter(e);
      else if (e.kind === 'shot') {
        e.x += e.vx * STEP; e.y += e.vy * STEP; e.life -= STEP;
        this.fx('trail', e.x, e.y, e.color, e.r);
        const foe = this.fighters().find(f => f.team !== e.team && f.hp > 0 && dist(e, f) < e.r + f.r);
        const wall = this.walls.some(w => e.x > w.x && e.x < w.x + w.w && e.y > w.y && e.y < w.y + w.h);
        if (foe) this.damage(foe, e.damage, { from: { x: e.x - e.vx, y: e.y - e.vy }, push: e.push });
        if (wall) this.breakWalls(e.x, e.y, e.r, e.damage);
        e.active = !foe && !wall && e.life > 0;
      } else if (e.kind === 'zone') {
        this.fx('aura', e.x, e.y, e.color, e.r);
        if ((e.life -= STEP) <= 0) { this.area(e.owner, e.x, e.y, e.r, e.damage); this.fx('burst', e.x, e.y, e.color, e.r); e.active = false; }
      }
      e.update?.(this, e);
      if (!e.active) this.entities.delete(e.id);
    }
    const alive = this.fighters().filter(f => f.hp > 0);
    alive.forEach((a, i) => alive.slice(i + 1).forEach(b => {
      const same = a.x === b.x && a.y === b.y, dx = same ? .01 : b.x - a.x, d = Math.hypot(dx, b.y - a.y), o = a.r + b.r - d;
      if (o <= 0) return;
      const x = dx / d * o / 2, y = (b.y - a.y) / d * o / 2;
      a.x -= x; a.y -= y; b.x += x; b.y += y; this.collide(a); this.collide(b);
    }));
  }
}
