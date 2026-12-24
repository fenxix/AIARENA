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

const W = 480, H = 300;
// Зеркалит блок по обеим осям
const four = (x, y, w, h, hp) => [[x, y], [W - x - w, y], [x, H - y - h], [W - x - w, H - y - h]].map(([x, y]) => ({ x, y, w, h, ...(hp && { hp }) }));
const oval = y => 100 * (1 - Math.sqrt(1 - ((y - 150) / 156) ** 2));
const map = (theme, name, note, floor, wall, walls, surfaces = [], cut = () => 0) => ({ theme, name, note, floor, wall, walls, surfaces, cut, w: W, h: H });
export const ARENAS = {
  stone: map('stone', 'Тронный зал', 'Колонны, алтарь и ломаемые блоки', ['#4a4466', '#453f60'], '#8780a8',
    [...four(110, 60, 20, 26), ...four(185, 90, 18, 24), ...four(90, 135, 14, 15, 30), { x: 225, y: 137, w: 30, h: 26 }], [], y => Math.max(0, 60 - Math.min(y, H - y))),
  forest: map('forest', 'Дремучий лес', 'Деревья и пруды замедляют', ['#2f5a3f', '#2b533a'], '#1d3b2a',
    [...four(80, 55, 16, 16), ...four(155, 100, 16, 16), ...four(200, 35, 16, 16, 40), ...four(110, 130, 16, 16, 40)],
    [{ x: 195, y: 115, w: 90, h: 70, speed: .6, color: '#2d6a7a' }, ...four(40, 100, 44, 30).map(r => ({ ...r, speed: .6, color: '#2d6a7a' }))], oval),
  ice: map('ice', 'Ледяное озеро', 'Лёд ускоряет, кристаллы ломаются', ['#5d7f9e', '#577896'], '#a8e4f8',
    [...four(150, 70, 14, 20, 45), ...four(110, 140, 12, 20), { x: 232, y: 30, w: 16, h: 40 }, { x: 232, y: 230, w: 16, h: 40 }],
    [{ x: 130, y: 85, w: 220, h: 130, speed: 1.4, color: '#9fdcef' }], oval),
  lava: map('lava', 'Пепельный разлом', 'Стена делит поле, лава вязкая', ['#3a2830', '#35242c'], '#7d3b34',
    [{ x: 232, y: 0, w: 16, h: 95 }, { x: 232, y: 205, w: 16, h: 95 }, ...four(120, 85, 24, 14), ...four(175, 130, 14, 16, 40)],
    [{ x: 200, y: 0, w: 80, h: 95, speed: .6, color: '#a3401f' }, { x: 200, y: 205, w: 80, h: 95, speed: .6, color: '#a3401f' }, ...four(70, 40, 40, 30).map(r => ({ ...r, speed: .6, color: '#a3401f' }))], y => Math.abs(y - 150) * .3),
  desert: map('desert', 'Песчаные руины', 'Руины с укрытиями, стены ломаются', ['#b08a52', '#a9834d'], '#7a5c38',
    [...four(95, 70, 44, 12, 50), ...four(95, 82, 12, 26, 50), ...four(180, 50, 14, 22, 35), ...four(175, 125, 14, 18, 35), { x: 222, y: 130, w: 36, h: 40 }], [], y => y < 54 || y > 246 ? 70 : 0)
};

export function setup(world, ids) {
  const spots = [[40, 150], [440, 150], [420, 60], [420, 240]];
  ids.forEach((id, i) => world.addFighter(FIGHTERS[id], ...spots[i], i));
}
