// Тестовые бойцы. Новый боец: те же поля, движок не меняется
const toward = s => ({ x: s.dir.x, y: s.dir.y });
const away = s => ({ x: -s.dir.x - s.dir.y * .6, y: -s.dir.y + s.dir.x * .6 });
const aim = (api, t) => { const s = api.self(), d = Math.hypot(t.x - s.x, t.y - s.y) || 1; return { x: (t.x - s.x) / d, y: (t.y - s.y) / d, d }; };
const melee = (range, dmg, color, opts) => (api, t) => {
  const a = aim(api, t);
  api.fx('slash', api.self().x, api.self().y, color, range, Math.atan2(a.y, a.x));
  if (a.d <= range + 6) api.damage(t.id, dmg, opts);
};
const first = (s, list) => list.find(([name, ok]) => ok && s.ready(name))?.[0];

export const FIGHTERS = {
  knight: {
    name: 'Рыцарь', color: '#e0475b', hp: 130, speed: 42, defense: .2, size: 5,
    pal: { a: '#aeb8d0', b: '#e0475b', c: '#2a2440', d: '#ffc247' },
    body: ['...bb...', '..aaaa..', '..acca.a', 'dbbaab.a', 'dbbddbaa', 'd.bbbb..'],
    abilities: {
      slash: { cooldown: .8, run: melee(16, 11, '#f2f6ff', { push: 70 }) },
      charge: { cooldown: 5, cast: .3, run: (api, t) => { const a = aim(api, t); api.dash(a.x, a.y, a.d * 7); api.status(t.id, 'stun', .7); api.fx('ring', t.x, t.y, '#ffc247', 14); } },
      spin: { cooldown: 7, cast: .4, run: api => { const s = api.self(); api.fx('ring', s.x, s.y, '#e0475b', 30); api.area(s.x, s.y, 30, 18, { push: 160 }); } }
    },
    think: s => ({ move: toward(s), run: s.dist > 60, use: first(s, [['spin', s.dist < 26], ['slash', s.dist < 18], ['charge', s.dist > 40 && s.dist < 100]]) })
  },
  mage: {
    name: 'Маг', color: '#5ce1e6', hp: 85, speed: 40, size: 4,
    pal: { a: '#6b4fd1', b: '#e8b48c', c: '#5ce1e6', d: '#7a4a2a' },
    body: ['...aa...', '..aaaa..', 'aaaaaaac', '..bbbb.d', '.aacaabd', '.aaaaa.d'],
    abilities: {
      bolt: { cooldown: .9, run: (api, t) => { const a = aim(api, t); api.shoot({ dx: a.x, dy: a.y, damage: 9, color: '#5ce1e6' }); } },
      blink: { cooldown: 5, run: (api, t) => { const s = api.self(), a = aim(api, t); api.fx('burst', s.x, s.y, '#6b4fd1', 14); api.move(s.x - a.y * 60, s.y + a.x * 60); } },
      meteor: { cooldown: 7, cast: .5, run: (api, t) => api.zone({ x: t.x, y: t.y, delay: .8, r: 22, damage: 22, color: '#ff8a3d' }) }
    },
    think: s => ({ move: s.dist < 70 ? away(s) : s.dist > 110 ? toward(s) : { x: -s.dir.y, y: s.dir.x }, use: first(s, [['blink', s.dist < 30], ['meteor', true], ['bolt', s.dist < 150]]) })
  },
  assassin: {
    name: 'Ассасин', color: '#7dff9b', hp: 80, speed: 62, size: 4,
    pal: { a: '#2f6b55', b: '#e8b48c', c: '#7dff9b', d: '#dfe6f5' },
    body: ['..aaa...', '.aaaaa..', '.aabcb..', '..aaa..d', 'd.acaadd', 'dd.aaa..'],
    abilities: {
      stab: { cooldown: .55, run: melee(13, 7, '#7dff9b', { crit: .25 }) },
      shadow: { cooldown: 5, cast: .2, run: (api, t) => { const s = api.self(), a = aim(api, t); api.fx('burst', s.x, s.y, '#2f6b55', 14); api.move(t.x + a.x * 11, t.y + a.y * 11); } },
      knives: { cooldown: 4, run: (api, t) => { const a = aim(api, t); [-.25, 0, .25].forEach(k => api.shoot({ dx: a.x - a.y * k, dy: a.y + a.x * k, speed: 190, damage: 5, r: 1, color: '#dfe6f5' })); } },
      evade: { cooldown: 3, run: (api, t) => { const s = api.self(), a = aim(api, t); api.status(s.id, 'dodge', .45); api.dash(-a.y, a.x, 220); api.fx('ring', s.x, s.y, '#7dff9b', 10); } }
    },
    think: s => ({ move: toward(s), run: true, use: first(s, [['evade', s.dist < 30 && s.foe.state === 'cast'], ['stab', s.dist < 14], ['shadow', s.dist > 35], ['knives', s.dist > 25]]) })
  },
  golem: {
    name: 'Голем', color: '#ffc247', hp: 180, speed: 26, defense: .25, size: 7,
    pal: { a: '#8c8478', b: '#5d564f', c: '#ffc247' },
    body: ['...aaaaaa...', '...acaaca...', '.aaaabbaaaa.', 'aaaaaccaaaaa', 'aab.aaaa.baa', 'aa..bbbb..aa', 'bb..aaaa..bb'],
    abilities: {
      smash: { cooldown: 1.8, cast: .35, run: (api, t) => { const s = api.self(), a = aim(api, t), x = s.x + a.x * 12, y = s.y + a.y * 12; api.fx('burst', x, y, '#b9a88f', 18); api.area(x, y, 16, 17, { push: 180 }); } },
      boulder: { cooldown: 4, cast: .5, run: (api, t) => { const a = aim(api, t); api.shoot({ dx: a.x, dy: a.y, speed: 90, damage: 16, r: 5, color: '#8c8478', push: 130 }); } },
      quake: { cooldown: 9, cast: .7, run: (api, t) => { const s = api.self(), a = aim(api, t); api.fx('ring', s.x, s.y, '#ffc247', 50); if (a.d < 55) { api.damage(t.id, 14); api.status(t.id, 'stun', .9); } } }
    },
    think: s => ({ move: toward(s), use: first(s, [['quake', s.dist < 50], ['smash', s.dist < 24], ['boulder', s.dist > 40]]) })
  }
};

export const ARENAS = {
  stone: { name: 'Каменная арена', w: 320, h: 200, floor: ['#4a4466', '#453f60'], wall: '#8780a8', surfaces: [],
    walls: [{ x: 150, y: 40, w: 20, h: 30 }, { x: 150, y: 130, w: 20, h: 30 }, { x: 80, y: 92, w: 14, h: 16, hp: 30 }, { x: 226, y: 92, w: 14, h: 16, hp: 30 }] },
  forest: { name: 'Лесная поляна', w: 320, h: 200, floor: ['#2f5a3f', '#2b533a'], wall: '#1d3b2a',
    surfaces: [{ x: 120, y: 75, w: 80, h: 50, speed: .6, color: '#2d6a7a' }],
    walls: [{ x: 60, y: 40, w: 16, h: 16 }, { x: 244, y: 40, w: 16, h: 16 }, { x: 60, y: 144, w: 16, h: 16, hp: 40 }, { x: 244, y: 144, w: 16, h: 16, hp: 40 }] }
};

export function setup(world, ids) {
  const spots = [[35, 100], [285, 100], [110, 25], [210, 175]];
  ids.forEach((id, i) => world.addFighter(FIGHTERS[id], ...spots[i], i));
}
