// Интеллект и новые способности. s.memory живёт весь бой и принадлежит только этому бойцу
const norm = (x, y) => { const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; };
const to = (s, p) => norm(p.x - s.self.x, p.y - s.self.y);
const from = (s, p) => norm(s.self.x - p.x, s.self.y - p.y);
const side = (s, k = 1) => ({ x: -s.dir.y * k, y: s.dir.x * k });
const pick = (s, list) => list.find(([n, ok]) => ok && s.ready(n))?.[0];
// Опасная зона или летящий снаряд рядом
const threat = s => s.zones.find(z => Math.hypot(z.x - s.self.x, z.y - s.self.y) < z.r + 6)
  || s.shots.find(p => Math.hypot(p.x - s.self.x, p.y - s.self.y) < 45 && (s.self.x - p.x) * p.vx + (s.self.y - p.y) * p.vy > 0);

export const BRAINS = {
  // Напор: не отступает, при низком HP впадает в ярость
  knight: s => ({ move: s.dir, run: s.dist > 55 || s.self.boosted,
    use: pick(s, [['rage', s.self.hp < s.self.maxHp * .5], ['spin', s.dist < 27], ['slash', s.dist < 19], ['charge', s.dist > 40 && s.dist < 110]]) }),
  // Тактик: уходит из зон, держит дистанцию, бьёт тех, кто застыл в касте
  mage: s => {
    const danger = threat(s);
    return { move: danger ? from(s, danger) : s.dist < 75 ? norm(-s.dir.x - s.dir.y, -s.dir.y + s.dir.x) : s.dist > 120 ? s.dir : side(s), run: !!danger,
      use: pick(s, [['blink', s.dist < 32], ['well', s.dist < 90], ['meteor', s.foe.state === 'cast' || s.foe.state === 'hit' || s.dist > 70], ['bolt', s.dist < 160]]) };
  },
  // Хитрец: ложные сближения, ждёт, пока противник потратит приём
  assassin: s => {
    const m = s.memory;
    if (s.time > (m.until || 0)) { m.feint = !m.feint; m.until = s.time + .6 + s.random(); m.k = s.random() < .5 ? -1 : 1; }
    const open = s.foe.state === 'attack' || s.foe.state === 'hit' || s.foe.hp < 30;
    return { move: open || !m.feint ? s.dir : s.dist < 45 ? from(s, s.foe) : side(s, m.k), run: true,
      use: pick(s, [['evade', !!threat(s) || (s.foe.state === 'cast' && s.dist < 40)], ['decoys', s.dist < 60], ['stab', s.dist < 16], ['shadow', open && s.dist > 30], ['knives', s.dist > 30]]) };
  },
  // Защитник: занимает центр, ставит стену, контратакует
  golem: s => {
    const center = { x: s.arena.w / 2, y: s.arena.h / 2 };
    const counter = s.foe.state === 'attack' && s.dist < 30;
    return { move: s.dist < 80 ? s.dir : to(s, center),
      use: pick(s, [['stone', counter || s.self.hp < s.self.maxHp * .35], ['quake', s.dist < 50], ['smash', s.dist < 26], ['wall', s.shots.length > 0 && s.dist > 60], ['boulder', s.dist > 45]]) };
  }
};

export const ABILITIES = {
  knight: { rage: { cooldown: 14, cost: 40, run: api => { api.transform({ speed: 1.4, defense: .4, scale: 1.25 }, 5); const s = api.self(); api.fx('rune', s.x, s.y, '#e0475b', 18); } } },
  mage: { well: { cooldown: 9, cost: 45, cast: .4, run: (api, t) => api.field({ x: t.x, y: t.y, r: 45, pull: 38, life: 2, color: '#b06bff' }) } },
  assassin: { decoys: { cooldown: 11, cost: 40, run: api => { const s = api.self(); [-14, 14].forEach(d => api.summon({ x: s.x, y: s.y + d, speed: 55, damage: 3, life: 4 })); api.fx('rune', s.x, s.y, '#7dff9b', 16); } } },
  golem: {
    wall: { cooldown: 10, cost: 30, cast: .4, run: (api, t) => { const s = api.self(); api.barrier({ x: (s.x + t.x) / 2 - 4, y: (s.y + t.y) / 2 - 14, w: 8, h: 28, hp: 30, life: 4 }); } },
    stone: { cooldown: 12, cost: 30, run: api => { api.transform({ speed: .5, defense: .75 }, 3); const s = api.self(); api.fx('rune', s.x, s.y, '#ffc247', 20); } }
  }
};
