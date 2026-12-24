// Характеры: веса оценок и выбор позиции. s.memory живёт только в этом бою
import { choose, incoming } from './utility.js';
const norm = (x, y) => { const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; };
// Точка в стороне от угрозы, в пределах арены
export function flee(s, p, turn = 0) {
  const a = Math.atan2(s.self.y - p.y, s.self.x - p.x);
  for (const k of [turn, turn + .8, turn - .8, turn + 1.6, turn - 1.6, turn + 2.4]) {
    const q = { x: s.self.x + Math.cos(a + k) * 45, y: s.self.y + Math.sin(a + k) * 45 };
    if (q.x > 10 && q.y > 10 && q.x < s.arena.w - 10 && q.y < s.arena.h - 10 && !s.walls.some(w => q.x > w.x - 6 && q.x < w.x + w.w + 6 && q.y > w.y - 6 && q.y < w.y + w.h + 6)) return q;
  }
  return { x: s.arena.w / 2, y: s.arena.h / 2 };
}
const zone = s => s.zones.find(z => Math.hypot(z.x - s.self.x, z.y - s.self.y) < z.r + 8);

export const BRAINS = {
  knight: s => ({ goto: s.foe, run: s.dist > 55, use: choose(s, { damage: 1.4, gap: 1.3, buff: 1.2 }) }),
  mage: s => {
    const z = zone(s), keep = s.foeMelee ? 85 : 65;
    const goto = z ? flee(s, z) : !s.sight ? s.foe : s.dist < keep ? flee(s, s.foe) : s.dist > 130 ? s.foe : flee(s, s.foe, 1.6);
    return { goto, run: !!z, use: choose(s, { control: 1.3, escape: 1.2 }) };
  },
  assassin: s => {
    const m = s.memory;
    if (s.time > (m.until || 0)) { m.feint = !m.feint; m.until = s.time + .6 + s.random(); m.k = s.random() < .5 ? -1.6 : 1.6; }
    const z = zone(s), open = s.foe.state === 'attack' || s.foe.state === 'hit' || s.foe.hp < 30;
    return { goto: z ? flee(s, z) : open || !m.feint || !s.sight ? s.foe : flee(s, s.foe, m.k), run: true, use: choose(s, { defend: 1.4, gap: open ? 1.6 : .7, summon: 1.2 }) };
  },
  golem: s => {
    const z = zone(s), center = { x: s.arena.w / 2, y: s.arena.h / 2 };
    return { goto: z ? flee(s, z) : s.dist < 90 || !s.sight ? s.foe : center, use: choose(s, { defend: incoming(s) > 10 ? 1.6 : 1, block: 1.3 }) };
  }
};

export const ABILITIES = {
  knight: { rage: { cooldown: 14, cost: 40, run: api => { api.transform({ speed: 1.4, defense: .4, scale: 1.2 }, 5); const s = api.self(); api.fx('rune', s.x, s.y, '#e0475b', 18); } } },
  mage: {
    well: { cooldown: 9, cost: 45, cast: .4, run: (api, t) => api.field({ x: t.x, y: t.y, r: 45, pull: 38, life: 2, color: '#b06bff' }) },
    mend: { cooldown: 12, cost: 40, cast: .8, run: api => { api.heal(25); const s = api.self(); api.fx('rune', s.x, s.y, '#7dff9b', 14); } }
  },
  assassin: { decoys: { cooldown: 11, cost: 40, run: api => { const s = api.self(); [-14, 14].forEach(d => api.summon({ x: s.x, y: s.y + d, speed: 55, damage: 3, life: 4 })); api.fx('rune', s.x, s.y, '#7dff9b', 16); } } },
  golem: {
    wall: { cooldown: 10, cost: 30, cast: .4, run: (api, t) => { const s = api.self(); api.barrier({ x: (s.x + t.x) / 2 - 4, y: (s.y + t.y) / 2 - 14, w: 8, h: 28, hp: 30, life: 4 }); } },
    stone: { cooldown: 12, cost: 30, run: api => { api.transform({ speed: .5, defense: .75 }, 3); const s = api.self(); api.fx('rune', s.x, s.y, '#ffc247', 20); } }
  }
};

// [тип эффекта, мин. дальность, макс. дальность, сила, нужна прямая видимость]
export const INFO = {
  slash: ['damage', 0, 19, 11, 1], charge: ['gap', 40, 110, 0, 1], spin: ['damage', 0, 28, 18], rage: ['buff'],
  bolt: ['damage', 0, 160, 9, 1], blink: ['escape', 0, 35], meteor: ['damage', 40, 170, 22], well: ['control', 0, 90], mend: ['heal', 0, 0, 25],
  stab: ['damage', 0, 16, 7, 1], shadow: ['gap', 30, 200], knives: ['damage', 25, 140, 12, 1], evade: ['defend'], decoys: ['summon'],
  smash: ['damage', 0, 27, 17, 1], boulder: ['damage', 40, 200, 16, 1], quake: ['control', 0, 52, 14], wall: ['block'], stone: ['defend']
};
