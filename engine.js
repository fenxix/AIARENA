import { spaceApi, tickFighter } from './timespace.js';
import { manualStep } from './manual.js';
import { findPath, lineClear } from './nav.js';
// Чистая логика без DOM: фиксированный шаг, один seed = один и тот же бой
export const STEP = 1 / 60;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class World {
  constructor(arena, seed = 1) {
    this.arena = arena; this.walls = arena.walls.map(w => ({ ...w }));
    this.gravities = []; this.effects = []; this.entities = new Map(); this.events = []; this.nextId = 1; this.time = 0; this.seed = seed;
  }
  // Сумма всех действующих гравитаций, не сильнее 80
  get gravity() {
    const x = this.gravities.reduce((n, g) => n + g.x, 0), y = this.gravities.reduce((n, g) => n + g.y, 0), k = Math.min(1, 80 / (Math.hypot(x, y) || 1));
    return x || y ? { x: x * k, y: y * k } : null;
  }
  random() { return (this.seed = this.seed * 16807 % 2147483647) / 2147483647; }
  spawn(props) {
    const e = { id: this.nextId++, x: 0, y: 0, vx: 0, vy: 0, r: 4, active: true, ...props };
    this.entities.set(e.id, e); return e;
  }
  addFighter(def, x, y, team) {
    return this.spawn({ kind: 'fighter', def, x, y, team, r: def.size, hp: def.hp, cd: {}, status: {}, state: 'idle', stateT: 0, kx: 0, ky: 0, detour: 0, face: 1, pending: null, memory: {}, energy: 100, mod: null });
  }
  fighters() { return [...this.entities.values()].filter(e => e.kind === 'fighter'); }
  fx(type, x, y, color, size = 8, angle = 0) { this.events.push({ type, x, y, color, size, angle }); }
  get over() { return new Set(this.fighters().filter(f => f.hp > 0).map(f => f.team)).size <= 1; }

  setState(e, state, t = 0) { if (e.state !== state) e.animT = 0; e.state = state; e.stateT = t; }
  damage(e, amount, { from, push = 0, crit = 0 } = {}) {
    if (!e || e.hp <= 0 || e.status.dodge) return false;
    if (e.phase && this.random() < e.phase.chance) { this.fx('ring', e.x, e.y, '#f4f0ea', 10); return false; }
    if (e.status.fly && (from?.kind === 'minion' || from?.kind === 'fighter' && !from.status.fly)) return false; // до летящего не дотянуться
    if (from?.manual) from.ult = Math.min(100, from.ult + amount * 1.5);
    if (this.night && from?.team === this.night.team) amount *= 1.25;
    const r = from?.memory?.results?.[from.acting]; if (r) r.hits++;
    const critical = crit > 0 && this.random() < crit;
    e.hp = Math.max(0, e.hp - Math.max(1, amount * (critical ? 2 : 1) * (1 - (e.mod?.defense ?? e.def.defense ?? 0))));
    if (from && push) { const d = dist(from, e) || 1; e.kx += (e.x - from.x) / d * push; e.ky += (e.y - from.y) / d * push; }
    this.fx(critical ? 'burst' : 'hit', e.x, e.y, critical ? '#fff' : '#ff6b6b', 8);
    if (e.hp === 0) { this.setState(e, 'death'); e.pending = null; this.fx('death', e.x, e.y, e.def.color, 30); }
    else if (!e.pending) this.setState(e, 'hit', .12);
    if (e.hp > 0) try { e.def.on?.hit?.(this.api(e), Object.freeze({ amount, critical })); } catch (x) { this.fail(e, x); }
    return true;
  }
  area(owner, x, y, r, amount, opts = {}) {
    for (const f of this.fighters()) if (f.team !== owner.team && !f.status.fly && Math.hypot(f.x - x, f.y - y) <= r + f.r) this.damage(f, amount, { from: { x, y }, ...opts });
    for (const c of this.entities.values()) if (c.kind === 'clone' && c.team !== owner.team && Math.hypot(c.x - x, c.y - y) <= r + c.r) c.hp -= amount;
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
  echoes(f) { return [...this.entities.values()].filter(e => e.kind === 'echo' && e.owner === f); }
  // силуэты повторяют прямой удар через 0.8 с; отложенная зона сама эхо не вызывает
  repeat(f, p, amount) { if (p && amount > 0) this.echoes(f).forEach((e, i) => this.spawn({ kind: 'zone', owner: f, x: p.x, y: p.y, r: 8, damage: amount * .25, color: '#f4f0ea', life: .8 + i * .15 })); }
  fail(f, error) { f.error = error.message; f.hp = 0; this.setState(f, 'death'); }
  view(f) {
    return Object.freeze({ id: f.id, x: f.x, y: f.y, hp: f.hp, maxHp: f.def.hp, state: f.state, energy: f.energy, boosted: !!f.mod, casting: f.pending?.name, status: Object.keys(f.status) });
  }
  // Единственное, что видит код способностей
  api(f) {
    const get = id => this.entities.get(id);
    return Object.freeze({
      ...spaceApi(this, f),
      self: () => this.view(f),
      fly: s => { f.status.fly = Math.min(s, 5); },
      night: s => { this.night = { team: f.team, t: Math.min(s, 8) }; },
      gravity: (x, y, power, s) => { this.gravities.push({ x: x * Math.min(power, 80), y: y * Math.min(power, 80), t: Math.min(s, 6) }); },
      effect: ({ time, tick, end }) => { this.effects.push({ t: Math.min(time, 10), tick, end }); },
      rewind: s => {
        const p = f.past?.findLast(q => q.t <= this.time - s);
        if (!p) return;
        this.fx('burst', f.x, f.y, '#f3bd62', 14);
        f.x = p.x; f.y = p.y; f.kx = f.ky = 0; f.way = null; this.collide(f);
        this.fx('ring', f.x, f.y, '#62d6c5', 18);
      },
      terrain: ({ x, y, r, type, life, color }) => { this.spawn({ kind: 'terrain', team: f.team, owner: f, x, y, r, type, life: Math.min(life, 10), color, tick: 0 }); },
      sweep: ({ angle, arc, len, damage, color }) => { this.spawn({ kind: 'blade', owner: f, team: f.team, angle, arc, len, damage, color, t: 0, done: new Set() }); },
      heal: n => { if (f.hp > 0) f.hp = Math.min(f.def.hp, f.hp + Math.min(n, 60)); },
      summon: ({ x = f.x, y = f.y, speed = 40, damage = 2, life = 3 }) => {
        if ([...this.entities.values()].filter(e => e.kind === 'minion' && e.owner === f).length >= 6) return;
        this.spawn({ kind: 'minion', owner: f, team: f.team, x, y, speed, damage, life: Math.min(life, 10), hitT: 0, def: f.def });
      },
      barrier: ({ x, y, w, h, hp = 20, life = 3 }) => { this.walls.push({ x, y, w: Math.min(w, 60), h: Math.min(h, 60), hp, life: Math.min(life, 10) }); },
      field: ({ x, y, r, pull, life, color }) => { this.spawn({ kind: 'field', team: f.team, x, y, r, pull, life: Math.min(life, 10), color }); },
      transform: ({ speed = 1, defense, scale = 1 }, seconds) => { f.mod = { speed, defense, scale, t: seconds }; f.r = f.def.size * scale; },
      damage: (id, n, o) => { const e = get(id); this.repeat(f, e, n); return this.damage(e, n, { from: f, ...o }); },
      area: (x, y, r, n, o) => { this.repeat(f, { x, y }, n); this.area(f, x, y, r, n, o); },
      echo: (count, seconds) => { for (let i = 0; i < count && this.echoes(f).length < 6; i++) { const a = i * 2.1; this.spawn({ kind: 'echo', owner: f, team: f.team, def: f.def, x: clamp(f.x + (i ? Math.cos(a) * 24 : 0), 8, this.arena.w - 8), y: clamp(f.y + (i ? Math.sin(a) * 24 : 0), 8, this.arena.h - 8), life: Math.min(seconds, 10) }); } },
      collapse: (t, amount) => this.echoes(f).forEach(e => { this.fx('burst', e.x, e.y, '#f4f0ea', 12); this.area(f, t.x, t.y, 14, amount); this.entities.delete(e.id); }),
      phase: (chance, seconds) => { f.phase = { chance, t: seconds }; },
      shoot: ({ dx, dy, speed = 150, damage = 8, r = 2, color = '#fff', push = 0 }) =>
        this.spawn({ kind: 'shot', src: f, act: f.acting, team: f.team, x: f.x, y: f.y, vx: dx * speed, vy: dy * speed, r, damage, color, push, life: 3 }),
      zone: ({ x, y, delay, r, damage, color }) => this.spawn({ kind: 'zone', owner: f, x, y, r, damage, color, life: delay }),
      move: (x, y) => { f.x = x; f.y = y; this.collide(f); },
      dash: (dx, dy, power = 1) => { f.kx += dx * power; f.ky += dy * power; },
      status: (id, name, seconds) => { const e = get(id); if (e?.status && !e.status.dodge) e.status[name] = seconds; },
      fx: (type, x, y, color, size, angle) => this.fx(type, x, y, color, size, angle)
    });
  }
  collide(f) {
    const { w, h } = this.arena; let hit = false;
    for (const o of f.status?.fly ? [] : this.walls) {
      const px = clamp(f.x, o.x, o.x + o.w), py = clamp(f.y, o.y, o.y + o.h), d = Math.hypot(f.x - px, f.y - py);
      if (d >= f.r) continue;
      hit = true;
      if (d > 0) { f.x = px + (f.x - px) / d * f.r; f.y = py + (f.y - py) / d * f.r; }
      else f.y = f.y < o.y + o.h / 2 ? o.y - f.r : o.y + o.h + f.r;
    }
    f.y = clamp(f.y, f.r, h - f.r);
    const c = this.arena.cut?.(f.y) || 0; f.x = clamp(f.x, c + f.r, w - c - f.r);
    return hit;
  }
  think(f) {
    const foe = this.fighters().filter(o => o.team !== f.team && o.hp > 0).sort((a, b) => dist(f, a) - dist(f, b))[0];
    if (!foe) return this.setState(f, 'idle');
    const d = dist(f, foe) || 1;
    const blind = this.night && this.night.team !== f.team && d > 70; // ночью чужие видят только рядом
    if (!blind) f.seen = { x: foe.x, y: foe.y };
    const target = blind ? { ...this.view(foe), ...(f.seen || { x: this.arena.w / 2, y: this.arena.h / 2 }) } : this.view(foe);
    const dir = { x: (foe.x - f.x) / d, y: (foe.y - f.y) / d };
    if (Math.abs(dir.x) > .3) f.face = dir.x < 0 ? -1 : 1;
    const ready = n => !(f.cd[n] > 0);
    const info = d => Object.fromEntries(Object.entries(d.abilities).map(([n, a]) => [n, { ...a.info, cost: a.cost || 0, cast: a.cast || 0 }]));
    const foeAbilities = info(foe.def);
    const intent = f.def.think({ abilities: info(f.def), foeAbilities, sight: !blind && lineClear(this, f, foe),
      foeMelee: Object.values(foeAbilities).every(a => a.type !== 'damage' || a.max < 40),
      minions: [...this.entities.values()].filter(e => e.kind === 'minion' && e.owner === f).length,
      echoes: this.echoes(f).length, path: (to) => findPath(this, f, to, f.r), self: this.view(f), gravity: this.gravity, foe: target, dist: d, dir, ready, random: () => this.random(), time: this.time, memory: f.memory,
      allies: this.fighters().filter(o => o !== f && o.team === f.team && o.hp > 0).map(o => this.view(o)),
      zones: [...this.entities.values()].filter(e => (e.kind === 'zone' || e.kind === 'terrain' && e.type === 'lava') && e.owner.team !== f.team).map(({ x, y, r }) => ({ x, y, r })),
      shots: [...this.entities.values()].filter(e => e.kind === 'shot' && e.team !== f.team).map(({ x, y, vx, vy }) => ({ x, y, vx, vy })),
      walls: this.walls.map(w => ({ ...w })), arena: { w: this.arena.w, h: this.arena.h } }) || {};
    const a = f.def.abilities[intent.use];
    if (a && ready(intent.use) && f.energy >= (a.cost || 0)) {
      f.energy -= a.cost || 0;
      f.cd[intent.use] = a.cooldown; f.pending = { a, name: intent.use, target: foe.id };
      for (const o of this.fighters()) if (o.team !== f.team) { const m = o.memory.foe ||= {}; m[intent.use] = (m[intent.use] || 0) + 1; }
      return this.setState(f, a.cast ? 'cast' : 'attack', a.cast || .25);
    }
    let { x = 0, y = 0 } = intent.move || {};
    if (intent.goto) {
      if (!(f.repath > this.time) || !f.way || Math.hypot(f.way.x - f.x, f.way.y - f.y) < 3) { const g = f.status.fly ? null : this.gravity; // идём с поправкой против сноса
        f.way = findPath(this, f, g ? { x: clamp(intent.goto.x - g.x * .7, f.r, this.arena.w - f.r), y: clamp(intent.goto.y - g.y * .7, f.r, this.arena.h - f.r) } : intent.goto, f.r)[0]; f.repath = this.time + .25; }
      x = f.way.x - f.x; y = f.way.y - f.y;
      if (Math.hypot(x, y) < 2) x = y = 0;
      f.detour = 0;
    }
    const len = Math.hypot(x, y);
    if (!len) return this.setState(f, 'idle');
    x /= len; y /= len;
    if (f.detour > 0) [x, y] = [-y, x];
    const ground = this.arena.surfaces.find(s => f.x > s.x && f.x < s.x + s.w && f.y > s.y && f.y < s.y + s.h);
    const speed = f.def.speed * (intent.run ? 1.35 : 1) * (f.status.slow ? .5 : 1) * (ground?.speed || 1) * (f.mod?.speed || 1);
    if (intent.run && this.random() < .2) this.fx('trail', f.x, f.y + 3, f.def.color, 2);
    f.x += x * speed * STEP; f.y += y * speed * STEP;
    this.setState(f, intent.run ? 'run' : 'walk');
  }
  updateFighter(f) {
    f.animT = (f.animT || 0) + STEP;
    for (const k in f.cd) f.cd[k] -= STEP;
    for (const k in f.status) if ((f.status[k] -= STEP) <= 0) delete f.status[k];
    if (f.hp <= 0) return;
    if (f.phase && (f.phase.t -= STEP) <= 0) f.phase = null;
    if (!(f.mark > this.time)) { (f.past ||= []).push({ t: this.time, x: f.x, y: f.y }); if (f.past.length > 24) f.past.shift(); f.mark = this.time + .2; }
    f.energy = Math.min(100, f.energy + 8 * STEP);
    if (f.mod && (f.mod.t -= STEP) <= 0) { f.mod = null; f.r = f.def.size; }
    f.x += f.kx * STEP; f.y += f.ky * STEP; f.kx *= .88; f.ky *= .88;
    f.detour -= STEP; f.stateT -= STEP;
    try {
      if (f.manual) manualStep(this, f);
      else if (f.status.stun) { f.pending = null; this.setState(f, 'hit'); }
      else if (f.stateT <= 0) {
        if (f.pending) {
          const { a, name, target } = f.pending, t = this.entities.get(target);
          f.pending = null;
          if (t?.hp > 0 && !(a.info?.sight && !lineClear(this, f, t))) {
            const r = (f.memory.results ||= {})[name] ||= { tries: 0, hits: 0 };
            r.tries++; f.acting = name; a.run(this.api(f), this.view(t));
          }
          this.setState(f, 'idle');
        } else this.think(f);
      }
    } catch (error) {
      // Ошибка в коде бойца выключает только его
      this.fail(f, error);
    }
    if (this.collide(f) && f.detour < -.5) f.detour = .6;
  }
  update() {
    this.time += STEP;
    this.walls = this.walls.filter(w => !w.life || (w.life -= STEP) > 0);
    if (this.night && (this.night.t -= STEP) <= 0) this.night = null;
    this.gravities = this.gravities.filter(g => (g.t -= STEP) > 0);
    this.effects = this.effects.filter(x => { x.tick?.(this, STEP); if ((x.t -= STEP) > 0) return true; x.end?.(this); return false; });
    const g = this.gravity;
    if (g) for (const e of this.entities.values()) {
      if (e.kind === 'shot') { e.vx += g.x * 3 * STEP; e.vy += g.y * 3 * STEP; }
      else if (e.kind === 'minion' || e.kind === 'fighter' && e.hp > 0 && !e.status.fly && e.warp?.k !== 0) {
        e.x += g.x * STEP; e.y += g.y * STEP; if (e.kind === 'fighter') this.collide(e);
        if (this.random() < .08) this.fx('trail', e.x, e.y, '#b06bff', 2);
      }
    }
    for (const e of [...this.entities.values()]) {
      if (e.kind === 'fighter') tickFighter(this, e);
      else if (e.kind === 'shot') {
        e.x += e.vx * STEP; e.y += e.vy * STEP; e.life -= STEP;
        this.fx('trail', e.x, e.y, e.color, e.r);
        const foe = this.fighters().find(f => f.team !== e.team && f.hp > 0 && dist(e, f) < e.r + f.r);
        const c = this.arena.cut?.(e.y) || 0;
        const wall = e.x < c || e.x > this.arena.w - c || this.walls.some(w => e.x > w.x && e.x < w.x + w.w && e.y > w.y && e.y < w.y + w.h);
        if (foe && e.src?.memory.results?.[e.act] && !foe.status.dodge) e.src.memory.results[e.act].hits++;
        if (foe) this.damage(foe, e.damage, { from: { x: e.x - e.vx, y: e.y - e.vy }, push: e.push });
        if (wall) this.breakWalls(e.x, e.y, e.r, e.damage);
        e.active = !foe && !wall && e.life > 0;
      } else if (e.kind === 'zone') {
        this.fx('aura', e.x, e.y, e.color, e.r);
        if ((e.life -= STEP) <= 0) { this.area(e.owner, e.x, e.y, e.r, e.damage); this.fx('burst', e.x, e.y, e.color, e.r); e.active = false; }
      }
      else if (e.kind === 'terrain') {
        this.fx('aura', e.x, e.y, e.color, e.r);
        const hurt = (e.tick -= STEP) <= 0; if (hurt) e.tick = .5;
        for (const f of this.fighters()) if (f.team !== e.team && f.hp > 0 && !f.status.fly && dist(e, f) < e.r) {
          if (e.type === 'mire') f.status.slow = Math.max(f.status.slow || 0, .2);
          else if (hurt) this.damage(f, 3, { from: e });
        }
        e.active = (e.life -= STEP) > 0;
      } else if (e.kind === 'blade') {
        const o = e.owner; e.t += STEP;
        const now = e.angle - e.arc / 2 + e.arc * Math.min(1, e.t / .45);
        if (this.random() < .25) this.fx('slash', o.x, o.y, e.color, e.len, now);
        for (const f of this.fighters()) {
          const diff = Math.atan2(f.y - o.y, f.x - o.x) - now;
          if (f.team !== e.team && f.hp > 0 && !e.done.has(f.id) && dist(o, f) <= e.len + f.r && Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff))) < .35) { e.done.add(f.id); this.damage(f, e.damage, { from: o, push: 90 }); }
        }
        e.active = e.t < .45 && o.hp > 0;
      }
      else if (e.kind === 'field') {
        this.fx('aura', e.x, e.y, e.color, e.r * (e.life % .5 + .3));
        for (const f of this.fighters()) { const d = dist(e, f); if (f.team !== e.team && f.hp > 0 && d < e.r && d > 2) { f.x += (e.x - f.x) / d * e.pull * STEP; f.y += (e.y - f.y) / d * e.pull * STEP; this.collide(f); } }
        e.active = (e.life -= STEP) > 0;
      } else if (e.kind === 'minion') {
        const foe = this.fighters().find(f => f.team !== e.team && f.hp > 0), d = foe ? dist(e, foe) || 1 : 0;
        if (foe && d > foe.r + 4) { e.x += (foe.x - e.x) / d * e.speed * STEP; e.y += (foe.y - e.y) / d * e.speed * STEP; }
        else if (foe && (e.hitT -= STEP) <= 0) { this.damage(foe, e.damage, { from: e }); e.hitT = .8; }
        e.active = (e.life -= STEP) > 0 && e.owner.hp > 0;
      }
      else if (e.kind === 'echo') e.active = (e.life -= STEP) > 0 && e.owner.hp > 0;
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

export const API_VERSION = 1;
export function validateFighter(d) {
  const errors = [];
  if (d?.apiVersion !== API_VERSION) errors.push('apiVersion');
  for (const k of ['name', 'color', 'hp', 'speed', 'size', 'pal', 'parts', 'abilities']) if (!d?.[k]) errors.push(k);
  if (typeof d?.think !== 'function') errors.push('think');
  for (const [n, a] of Object.entries(d?.abilities || {})) if (typeof a.run !== 'function' || !(a.cooldown >= 0)) errors.push('abilities.' + n);
  return errors;
}
