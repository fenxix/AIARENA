// Реестр действий. Новое действие: один registerAction, импортёр и промпт менять не нужно.
// params: [мин, макс, по умолчанию] | список значений (первое по умолчанию) | 'color'
// run(o, api, target, dist, ability); длительные эффекты: api.effect({ time, tick(world, dt), end(world) })
const num = (v, min, max, d = min) => Math.min(max, Math.max(min, Number.isFinite(v) ? v : d));
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const ACTIONS = Object.create(null);
export function registerAction(name, spec) {
  if (ACTIONS[name]) throw new Error(`Действие ${name} уже есть`);
  ACTIONS[name] = spec;
}
// Понимает {op:'x', ...} и {x:{...}}
export function normalize(o) {
  if (typeof o?.op === 'string') return o;
  const keys = o && typeof o === 'object' ? Object.keys(o) : [];
  return keys.length === 1 && o[keys[0]] && typeof o[keys[0]] === 'object' ? { ...o[keys[0]], op: keys[0] } : { op: undefined };
}
export function check(o, id, strict) {
  if (!Object.hasOwn(ACTIONS, o.op)) return `Неизвестное действие ${o.op ?? '(без названия)'} в способности ${id}`;
  for (const [k, rule] of Object.entries(ACTIONS[o.op].params)) {
    const v = o[k];
    if (v === undefined) continue;
    const ok = rule === 'color' ? /^#[0-9a-f]{6}$/i.test(v) : typeof rule[0] === 'string' ? !strict || rule.includes(v) : !strict || Number.isFinite(v) && (rule[0] < 0 || v >= 0);
    if (!ok) return `Некорректное значение ${k} в ${o.op} (способность ${id})`;
  }
}
// Значения вне диапазона прижимаются к границам
export const clean = o => ({ op: o.op, ...Object.fromEntries(Object.entries(ACTIONS[o.op].params).map(([k, r]) =>
  [k, r === 'color' ? o[k] : typeof r[0] === 'string' ? (r.includes(o[k]) ? o[k] : r[0]) : num(o[k], ...r)])) });
export const describe = () => Object.entries(ACTIONS).map(([n, a]) => `${n}{${Object.entries(a.params).map(([k, r]) => r === 'color' ? k : typeof r[0] === 'string' ? `${k}:${r.join('|')}` : `${k} ${r[0]}–${r[1] >= 1e6 ? '∞' : r[1]}`).join(', ')}}${a.help ? ' — ' + a.help : ''}`).join('\n');
const add = (name, params, run, extra = {}) => registerAction(name, { params, run, ...extra });
add('fly', { seconds: [0.5, 5, 3] }, (o, api) => api.fly(num(o.seconds, .5, 5, 3)), { v2: true, help: 'полёт над стенами и ближними атаками' });
add('night', { seconds: [1, 8, 5] }, (o, api) => api.night(num(o.seconds, 1, 8, 5)), { v2: true, help: 'темнота для врагов' });
add('gravity', { dir: ['up', 'down', 'left', 'right'], power: [10, 80, 40], seconds: [1, 6, 3] }, (o, api) => api.gravity(...(Object.hasOwn(DIRS, o.dir) ? DIRS[o.dir] : DIRS.up), num(o.power, 10, 80, 40), num(o.seconds, 1, 6, 3)), { v2: true, help: 'сносит нелетающих и снаряды' });
add('rewind', { seconds: [0.5, 4, 2] }, (o, api) => api.rewind(num(o.seconds, .5, 4, 2)), { v2: true, help: 'возврат на прежнюю позицию' });
add('terrain', { type: ['lava', 'mire'], at: ['target', 'self'], r: [8, 60, 28], seconds: [1, 10, 5], color: 'color' }, (o, api, t) => { const p = o.at === 'self' ? api.self() : t; api.terrain({ x: p.x, y: p.y, r: num(o.r, 8, 60, 28), type: o.type === 'mire' ? 'mire' : 'lava', life: num(o.seconds, 1, 10, 5), color: o.color }); }, { v2: true, help: 'лава ранит, топь замедляет' });
add('sweep', { arc: [0.5, 6.3, 3], length: [10, 70, 32], amount: [0, 1e6, 10], color: 'color' }, (o, api, t) => { const s = api.self(); api.sweep({ angle: Math.atan2(t.y - s.y, t.x - s.x), arc: num(o.arc, .5, 6.3, 3), len: num(o.length, 10, 70, 32), damage: num(o.amount, 0, 1e6, 10), color: o.color }); }, { v2: true, help: 'гигантское оружие с хитбоксом' });
add('damage', { amount: [0, 1e6, 0], push: [0, 500, 0], crit: [0, 1, 0] }, (o, api, t, d, a) => d <= a.range[1] + 6 && api.damage(t.id, num(o.amount, 0, 1e6), { push: num(o.push, 0, 500), crit: num(o.crit, 0, 1) }));
add('area', { at: ['self', 'target'], r: [1, 200, 20], amount: [0, 1e6, 0], push: [0, 500, 0], color: 'color' }, (o, api, t) => { const p = o.at === 'target' ? t : api.self(), r = num(o.r, 1, 200, 20); api.fx('ring', p.x, p.y, o.color, r); api.area(p.x, p.y, r, num(o.amount, 0, 1e6), { push: num(o.push, 0, 500) }); });
add('shoot', { damage: [0, 1e6, 0], speed: [20, 300, 150], r: [1, 8, 2], count: [1, 8, 1], color: 'color' }, (o, api, t, d) => { const s = api.self(), n = num(o.count, 1, 8, 1), aim = Math.atan2(t.y - s.y, t.x - s.x); for (let i = 0; i < n; i++) { const g = aim + (i - (n - 1) / 2) * .22; api.shoot({ dx: Math.cos(g), dy: Math.sin(g), speed: num(o.speed, 20, 300, 150), damage: num(o.damage, 0, 1e6), r: num(o.r, 1, 8, 2), color: o.color }); } });
add('zone', { r: [4, 100, 20], damage: [0, 1e6, 0], delay: [0.1, 5, 0.8], color: 'color' }, (o, api, t) => api.zone({ x: t.x, y: t.y, delay: num(o.delay, .1, 5, .8), r: num(o.r, 4, 100, 20), damage: num(o.damage, 0, 1e6), color: o.color }));
add('field', { r: [4, 100, 40], pull: [-100, 100, 30], life: [0.1, 10, 2], color: 'color' }, (o, api, t) => api.field({ x: t.x, y: t.y, r: num(o.r, 4, 100, 40), pull: num(o.pull, -100, 100, 30), life: num(o.life, .1, 10, 2), color: o.color }));
add('barrier', { w: [4, 60, 8], h: [4, 60, 24], hp: [1, 1e6, 20], life: [0.1, 10, 3] }, (o, api, t) => { const s = api.self(), w = num(o.w, 4, 60, 8), h = num(o.h, 4, 60, 24); api.barrier({ x: (s.x + t.x - w) / 2, y: (s.y + t.y - h) / 2, w, h, hp: num(o.hp, 1, 1e6, 20), life: num(o.life, .1, 10, 3) }); });
add('summon', { count: [1, 6, 1], speed: [0, 200, 40], damage: [0, 1e6, 2], life: [0.1, 10, 3] }, (o, api) => { for (let i = 0, s = api.self(); i < num(o.count, 1, 6, 1); i++) api.summon({ x: s.x, y: s.y + (i - 1) * 12, speed: num(o.speed, 0, 200, 40), damage: num(o.damage, 0, 1e6, 2), life: num(o.life, .1, 10, 3) }); });
add('transform', { speed: [0, 3, 1], defense: [0, 1, 0], scale: [0.5, 2, 1], seconds: [0.1, 30, 3] }, (o, api) => api.transform({ speed: num(o.speed, 0, 3, 1), defense: num(o.defense, 0, 1, 0), scale: num(o.scale, .5, 2, 1) }, num(o.seconds, .1, 30, 3)));
add('heal', { amount: [0, 1e6, 0] }, (o, api) => api.heal(num(o.amount, 0, 1e6)));
add('dash', { power: [-600, 600, 300] }, (o, api, t, d) => { const s = api.self(), k = num(o.power, -600, 600, 300) / (d || 1); api.dash((t.x - s.x) * k, (t.y - s.y) * k); });
add('teleport', { offset: [-80, 80, 12] }, (o, api, t, d) => { const s = api.self(), k = num(o.offset, -80, 80, 12) / (d || 1); api.move(t.x + (t.x - s.x) * k, t.y + (t.y - s.y) * k); });
add('status', { who: ['target', 'self'], name: ['slow', 'stun', 'dodge'], seconds: [0.1, 10, 1] }, (o, api, t) => api.status(o.who === 'self' ? api.self().id : t.id, ['stun', 'slow', 'dodge'].includes(o.name) ? o.name : 'slow', num(o.seconds, .1, 10, 1)));
add('fx', { type: ['burst', 'ring', 'rune'], size: [1, 60, 14], color: 'color' }, (o, api) => api.fx(['burst', 'ring', 'rune'].includes(o.type) ? o.type : 'burst', api.self().x, api.self().y, o.color, num(o.size, 1, 60, 14)));
add('echo', { count: [1, 6, 1], seconds: [1, 10, 6] }, (o, api) => api.echo(num(o.count, 1, 6, 1), num(o.seconds, 1, 10, 6)), { v2: true, help: 'силуэты из прошлого повторяют ваши удары с задержкой' });
add('collapse', { amount: [0, 60, 10] }, (o, api, t) => api.collapse(t, num(o.amount, 0, 60, 10)), { v2: true, help: 'все силуэты бьют в точку врага и исчезают' });
add('phase', { chance: [0.1, 0.8, 0.5], seconds: [0.5, 6, 3] }, (o, api) => api.phase(num(o.chance, .1, .8, .5), num(o.seconds, .5, 6, 3)), { v2: true, help: 'часть атак проходит сквозь бойца' });
