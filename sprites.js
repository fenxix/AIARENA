// 16-bit: крупные блоки "цвет,x,y,w,h" на сетке 22×22, лицом вправо. Контур и свет добавляются кодом
export const SPRITES = {
  knight: { size: 6, pal: { a:'#aab6d6', r:'#d63a52', g:'#f4b83a', d:'#39406a', w:'#e8eefc' }, parts: {
    back: 'r,4,9,4,9', legs: ['d,8,17,3,4', 'd,13,17,3,4'],
    body: 'a,7,10,9,7;g,7,15,9,1;r,10,10,3,5', head: 'r,8,1,4,2;a,8,3,8,7;d,11,6,5,2',
    arm: 'w,18,2,2,10;g,16,12,6,1;a,16,13,3,2', off: 'r,4,11,5,7;g,6,13,1,3' } },
  mage: { size: 5, pal: { p:'#6a4bd0', q:'#45309a', g:'#f4b83a', s:'#f0bc90', w:'#eceaff', c:'#4fe0ea', b:'#8a5a30' }, parts: {
    legs: ['q,8,19,3,2', 'q,12,19,3,2'],
    body: 'p,7,12,9,7;q,6,17,11,2;w,10,11,4,5', head: 's,9,8,6,4;q,13,9,1,1;p,9,1,5,3;p,8,4,8,3;g,5,7,14,2',
    arm: 'b,18,6,2,15;c,17,3,4,4;s,16,13,3,2' } },
  assassin: { size: 5, pal: { h:'#2f7a5c', d:'#1f4438', s:'#f0bc90', e:'#8dffac', m:'#dfe6f5', r:'#b8405e' }, parts: {
    back: 'r,3,10,6,2', legs: ['d,8,17,3,4', 'd,12,17,3,4'],
    body: 'h,8,12,7,5;d,8,15,7,1', head: 'h,8,6,8,6;d,11,8,5,3;e,13,9,2,1',
    arm: 's,15,13,2,2;m,17,13,5,2', off: 's,6,14,2,2;m,3,16,4,2' } },
  golem: { size: 8, pal: { a:'#a09686', b:'#70665a', c:'#ffc247', m:'#5f9a4a' }, parts: {
    legs: ['b,6,16,4,5', 'b,13,16,4,5'],
    body: 'a,5,7,13,10;c,11,9,2,4;c,9,12,3,1;m,5,7,4,2', head: 'b,8,2,8,5;c,10,4,2,1;c,14,4,2,1',
    arm: 'a,17,8,4,6;b,17,14,5,5', off: 'a,2,8,4,6;b,1,14,4,5' } }
};

const shade = (hex, k) => '#' + [1, 3, 5].map(i => Math.min(255, parseInt(hex.slice(i, i + 2), 16) * k | 0).toString(16).padStart(2, '0')).join('');
const POSE = { attack: [[-3, -2], [3, 2], [2, 2]], cast: [[0, -3], [0, -4]], hit: [[-2, 1]], run: [[1, 0], [-1, 1]], walk: [[0, 0], [1, 0]] };
const cache = new Map();
// Возвращает список пикселей [x, y, цвет] для позы
export function sprite(def, state = 'idle', frame = 0, leg = 0) {
  if (def.art) return [];
  const arm = POSE[state]?.[frame % POSE[state].length] || [0, frame % 2], key = `${def.id || def.name}|${arm}|${leg}|${state}`;
  if (cache.has(key)) return cache.get(key);
  const grid = new Map(), P = def.parts;
  const put = (str, dx = 0, dy = 0) => str?.split(';').forEach(rect => {
    const [c, x, y, w, h] = rect.split(',').map((v, i) => i ? +v : v);
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++)
      grid.set(`${x + i + dx},${y + j + dy}`, shade(def.pal[c], j === 0 && h > 2 ? 1.2 : i === 0 && w > 2 || j === h - 1 && h > 2 ? .75 : 1));
  });
  const lean = state === 'run' ? 1 : state === 'attack' && frame ? 2 : state === 'hit' ? -1 : 0;
  put(P.back, state === 'run' || state === 'walk' ? -(leg % 2) : 0);
  put(P.legs[0], leg === 1 ? 2 : 0, leg === 1 ? -1 : 0); put(P.legs[1], leg === 2 ? -2 : 0, leg === 2 ? -1 : 0);
  put(P.body, lean); put(P.head, lean, state === 'cast' ? -1 : 0);
  put(P.off, lean - (leg === 1 ? 1 : 0)); put(P.arm, arm[0], arm[1]);
  const out = [];
  for (const [k, color] of grid) {
    const [x, y] = k.split(',').map(Number); out.push([x, y, color]);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!grid.has(`${x + a},${y + b}`)) out.push([x + a, y + b, '#151226']);
  }
  cache.set(key, out); return out;
}
