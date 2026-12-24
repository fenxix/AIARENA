import { SPRITES } from './sprites.js';
import { BRAINS, ABILITIES, INFO } from './brains.js';
// Тестовые бойцы. Новый боец: те же поля, движок не меняется
const aim = (api, t) => { const s = api.self(), d = Math.hypot(t.x - s.x, t.y - s.y) || 1; return { x: (t.x - s.x) / d, y: (t.y - s.y) / d, d }; };
const melee = (range, dmg, color, opts) => (api, t) => {
  const a = aim(api, t);
  api.fx('slash', api.self().x, api.self().y, color, range, Math.atan2(a.y, a.x));
  if (a.d <= range + 6) api.damage(t.id, dmg, opts);
};

export const FIGHTERS = {
  knight: {
    name: 'Рыцарь', color: '#e0475b', hp: 130, speed: 42, defense: .2, size: 5,
    abilities: {
      slash: { cooldown: .8, run: melee(16, 11, '#f2f6ff', { push: 70 }) },
      charge: { cooldown: 5, cast: .3, run: (api, t) => { const a = aim(api, t); api.dash(a.x, a.y, a.d * 7); api.status(t.id, 'stun', .7); api.fx('ring', t.x, t.y, '#ffc247', 14); } },
      spin: { cooldown: 7, cast: .4, run: api => { const s = api.self(); api.fx('ring', s.x, s.y, '#e0475b', 30); api.area(s.x, s.y, 30, 18, { push: 160 }); } }
    },
  },
  mage: {
    name: 'Маг', color: '#5ce1e6', hp: 85, speed: 40, size: 4,
    abilities: {
      bolt: { cooldown: .9, run: (api, t) => { const a = aim(api, t); api.shoot({ dx: a.x, dy: a.y, damage: 9, color: '#5ce1e6' }); } },
      blink: { cooldown: 5, run: (api, t) => { const s = api.self(), a = aim(api, t); api.fx('burst', s.x, s.y, '#6b4fd1', 14); api.move(s.x - a.y * 60, s.y + a.x * 60); } },
      meteor: { cooldown: 7, cast: .5, run: (api, t) => api.zone({ x: t.x, y: t.y, delay: .8, r: 22, damage: 22, color: '#ff8a3d' }) }
    },
  },
  assassin: {
    name: 'Ассасин', color: '#7dff9b', hp: 80, speed: 62, size: 4,
    abilities: {
      stab: { cooldown: .55, run: melee(13, 7, '#7dff9b', { crit: .25 }) },
      shadow: { cooldown: 5, cast: .2, run: (api, t) => { const s = api.self(), a = aim(api, t); api.fx('burst', s.x, s.y, '#2f6b55', 14); api.move(t.x + a.x * 11, t.y + a.y * 11); } },
      knives: { cooldown: 4, run: (api, t) => { const a = aim(api, t); [-.25, 0, .25].forEach(k => api.shoot({ dx: a.x - a.y * k, dy: a.y + a.x * k, speed: 190, damage: 5, r: 1, color: '#dfe6f5' })); } },
      evade: { cooldown: 3, run: (api, t) => { const s = api.self(), a = aim(api, t); api.status(s.id, 'dodge', .45); api.dash(-a.y, a.x, 220); api.fx('ring', s.x, s.y, '#7dff9b', 10); } }
    },
  },
  golem: {
    name: 'Голем', color: '#ffc247', hp: 180, speed: 26, defense: .25,
    abilities: {
      smash: { cooldown: 1.8, cast: .35, run: (api, t) => { const s = api.self(), a = aim(api, t), x = s.x + a.x * 12, y = s.y + a.y * 12; api.fx('burst', x, y, '#b9a88f', 18); api.area(x, y, 16, 17, { push: 180 }); } },
      boulder: { cooldown: 4, cast: .5, run: (api, t) => { const a = aim(api, t); api.shoot({ dx: a.x, dy: a.y, speed: 90, damage: 16, r: 5, color: '#8c8478', push: 130 }); } },
      quake: { cooldown: 9, cast: .7, run: (api, t) => { const s = api.self(), a = aim(api, t); api.fx('ring', s.x, s.y, '#ffc247', 50); if (a.d < 55) { api.damage(t.id, 14); api.status(t.id, 'stun', .9); } } }
    },
  }
};

for (const [id, f] of Object.entries(FIGHTERS)) {
  Object.assign(f, SPRITES[id], { apiVersion: 1, think: BRAINS[id] });
  Object.assign(f.abilities, ABILITIES[id]);
  for (const [n, a] of Object.entries(f.abilities)) { const [type, min = 0, max = 999, power = 0, sight] = INFO[n]; a.info = { type, min, max, power, sight: !!sight }; }
}

export const ARENAS = {
  stone: { name: 'Каменная арена', cut: y => Math.max(0, 44 - Math.min(y, 200 - y)), note: 'Колонны и разрушаемые блоки', w: 320, h: 200, floor: ['#4a4466', '#453f60'], wall: '#8780a8', surfaces: [],
    walls: [{ x: 150, y: 40, w: 20, h: 30 }, { x: 150, y: 130, w: 20, h: 30 }, { x: 80, y: 92, w: 14, h: 16, hp: 30 }, { x: 226, y: 92, w: 14, h: 16, hp: 30 }] },
  forest: { name: 'Лесная поляна', cut: y => 90 * (1 - Math.sqrt(1 - ((y - 100) / 104) ** 2)), note: 'Пруд замедляет бойцов', w: 320, h: 200, floor: ['#2f5a3f', '#2b533a'], wall: '#1d3b2a',
    surfaces: [{ x: 120, y: 75, w: 80, h: 50, speed: .6, color: '#2d6a7a' }],
    walls: [{ x: 60, y: 40, w: 16, h: 16 }, { x: 244, y: 40, w: 16, h: 16 }, { x: 60, y: 144, w: 16, h: 16, hp: 40 }, { x: 244, y: 144, w: 16, h: 16, hp: 40 }] },
  ice: { name: 'Ледяное озеро', cut: y => 90 * (1 - Math.sqrt(1 - ((y - 100) / 104) ** 2)), note: 'Лёд в центре ускоряет', w: 320, h: 200, floor: ['#5d7f9e', '#577896'], wall: '#d6f1ff',
    surfaces: [{ x: 70, y: 55, w: 180, h: 90, speed: 1.4, color: '#9fdcef' }],
    walls: [{ x: 154, y: 20, w: 12, h: 22 }, { x: 154, y: 158, w: 12, h: 22 }] },
  lava: { name: 'Пепельный разлом', cut: y => Math.abs(y - 100) * .45, note: 'Вязкий пепел и узкий проход', w: 320, h: 200, floor: ['#3a2830', '#35242c'], wall: '#c4553a',
    surfaces: [{ x: 130, y: 0, w: 60, h: 70, speed: .6, color: '#7a3a2c' }, { x: 130, y: 130, w: 60, h: 70, speed: .6, color: '#7a3a2c' }],
    walls: [{ x: 152, y: 0, w: 16, h: 62 }, { x: 152, y: 138, w: 16, h: 62 }] },
  desert: { name: 'Песчаные руины', cut: y => y < 36 || y > 164 ? 52 : 0, note: 'Много укрытий, стены ломаются', w: 320, h: 200, floor: ['#b08a52', '#a9834d'], wall: '#6e5234', surfaces: [],
    walls: [70, 236].flatMap(x => [35, 92, 149].map(y => ({ x, y, w: 14, h: 16, hp: 35 }))).concat({ x: 148, y: 86, w: 24, h: 28 }) }
};

export function setup(world, ids) {
  const spots = [[35, 100], [285, 100], [110, 25], [210, 175]];
  ids.forEach((id, i) => world.addFighter(FIGHTERS[id], ...spots[i], i));
}
