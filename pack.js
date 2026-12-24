// Импорт без исполнения кода: боец = manifest.json + fighter.json (только данные)
import { SCORERS, choose } from './utility.js';
import { flee } from './brains.js';

const NEW = ['fly', 'gravity', 'night', 'rewind', 'terrain', 'sweep'];
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const need = (ok, file, text) => { if (!ok) throw new Error(`${file}: ${text}`); };
const num = (v, min, max, d = min) => Math.min(max, Math.max(min, Number.isFinite(v) ? v : d));
const COLOR = /^#[0-9a-f]{6}$/i, RECT = /^[a-z](,-?\d{1,2},-?\d{1,2},\d{1,2},\d{1,2})$/;

export async function unzip(buffer) {
  const v = new DataView(buffer), u16 = o => v.getUint16(o, true), u32 = o => v.getUint32(o, true);
  let end = buffer.byteLength - 22;
  while (end >= 0 && u32(end) !== 0x06054b50) end--;
  need(end >= 0, 'ZIP', 'архив повреждён');
  const files = new Map();
  for (let i = 0, p = u32(end + 16); i < u16(end + 10); i++) {
    const nlen = u16(p + 28), local = u32(p + 42), method = u16(p + 10), size = u32(p + 20);
    const name = new TextDecoder().decode(new Uint8Array(buffer, p + 46, nlen));
    files.set(name, async () => {
      const start = local + 30 + u16(local + 26) + u16(local + 28);
      let stream = new Blob([buffer.slice(start, start + size)]).stream();
      need(method === 0 || method === 8, name, 'неизвестный метод сжатия');
      if (method === 8) stream = stream.pipeThrough(new DecompressionStream('deflate-raw'));
      let out = '', total = 0;
      const text = new TextDecoder();
      for (const reader = stream.getReader(); ;) {
        const { done, value } = await reader.read();
        if (done) return out + text.decode();
        need((total += value.length) <= 200000, name, 'файл больше 200 КБ');
        out += text.decode(value, { stream: true });
      }
    });
    p += 46 + nlen + u16(p + 30) + u16(p + 32);
  }
  return files;
}

// files: Map<путь, () => Promise<string>>
export async function readPack(files) {
  const path = [...files.keys()].filter(n => /(^|\/)manifest\.json$/.test(n)).sort((a, b) => a.length - b.length)[0];
  need(path, 'manifest.json', 'не найден');
  const base = path.slice(0, -'manifest.json'.length);
  const json = async name => {
    need(files.has(base + name), name, 'не найден. Бойцы только с .js пока не поддерживаются: код не запускается');
    const text = await files.get(base + name)();
    need(text.length <= 200000, name, 'файл больше 200 КБ');
    try { return JSON.parse(text); } catch { need(false, name, 'это не корректный JSON'); }
  };
  const pack = { manifest: await json('manifest.json'), data: await json('fighter.json') };
  build(pack);
  return pack;
}

const OPS = {
  fly: (o, api) => api.fly(num(o.seconds, .5, 5, 3)),
  night: (o, api) => api.night(num(o.seconds, 1, 8, 5)),
  gravity: (o, api) => api.gravity(...(Object.hasOwn(DIRS, o.dir) ? DIRS[o.dir] : DIRS.up), num(o.power, 10, 80, 40), num(o.seconds, 1, 6, 3)),
  rewind: (o, api) => api.rewind(num(o.seconds, .5, 4, 2)),
  terrain: (o, api, t) => { const p = o.at === 'self' ? api.self() : t; api.terrain({ x: p.x, y: p.y, r: num(o.r, 8, 60, 28), type: o.type === 'mire' ? 'mire' : 'lava', life: num(o.seconds, 1, 10, 5), color: o.color }); },
  sweep: (o, api, t) => { const s = api.self(); api.sweep({ angle: Math.atan2(t.y - s.y, t.x - s.x), arc: num(o.arc, .5, 6.3, 3), len: num(o.length, 10, 70, 32), damage: num(o.amount, 0, 1e6, 10), color: o.color }); },
  damage: (o, api, t, d, a) => d <= a.range[1] + 6 && api.damage(t.id, num(o.amount, 0, 1e6), { push: num(o.push, 0, 500), crit: num(o.crit, 0, 1) }),
  area: (o, api, t) => { const p = o.at === 'target' ? t : api.self(), r = num(o.r, 1, 200, 20); api.fx('ring', p.x, p.y, o.color, r); api.area(p.x, p.y, r, num(o.amount, 0, 1e6), { push: num(o.push, 0, 500) }); },
  shoot: (o, api, t, d) => { const s = api.self(), n = num(o.count, 1, 8, 1), aim = Math.atan2(t.y - s.y, t.x - s.x); for (let i = 0; i < n; i++) { const g = aim + (i - (n - 1) / 2) * .22; api.shoot({ dx: Math.cos(g), dy: Math.sin(g), speed: num(o.speed, 20, 300, 150), damage: num(o.damage, 0, 1e6), r: num(o.r, 1, 8, 2), color: o.color }); } },
  zone: (o, api, t) => api.zone({ x: t.x, y: t.y, delay: num(o.delay, .1, 5, .8), r: num(o.r, 4, 100, 20), damage: num(o.damage, 0, 1e6), color: o.color }),
  field: (o, api, t) => api.field({ x: t.x, y: t.y, r: num(o.r, 4, 100, 40), pull: num(o.pull, -100, 100, 30), life: num(o.life, .1, 10, 2), color: o.color }),
  barrier: (o, api, t) => { const s = api.self(), w = num(o.w, 4, 60, 8), h = num(o.h, 4, 60, 24); api.barrier({ x: (s.x + t.x - w) / 2, y: (s.y + t.y - h) / 2, w, h, hp: num(o.hp, 1, 1e6, 20), life: num(o.life, .1, 10, 3) }); },
  summon: (o, api) => { for (let i = 0, s = api.self(); i < num(o.count, 1, 6, 1); i++) api.summon({ x: s.x, y: s.y + (i - 1) * 12, speed: num(o.speed, 0, 200, 40), damage: num(o.damage, 0, 1e6, 2), life: num(o.life, .1, 10, 3) }); },
  transform: (o, api) => api.transform({ speed: num(o.speed, 0, 3, 1), defense: num(o.defense, 0, 1, 0), scale: num(o.scale, .5, 2, 1) }, num(o.seconds, .1, 30, 3)),
  heal: (o, api) => api.heal(num(o.amount, 0, 1e6)),
  dash: (o, api, t, d) => { const s = api.self(), k = num(o.power, -600, 600, 300) / (d || 1); api.dash((t.x - s.x) * k, (t.y - s.y) * k); },
  teleport: (o, api, t, d) => { const s = api.self(), k = num(o.offset, -80, 80, 12) / (d || 1); api.move(t.x + (t.x - s.x) * k, t.y + (t.y - s.y) * k); },
  status: (o, api, t) => api.status(o.who === 'self' ? api.self().id : t.id, ['stun', 'slow', 'dodge'].includes(o.name) ? o.name : 'slow', num(o.seconds, .1, 10, 1)),
  fx: (o, api) => api.fx(['burst', 'ring', 'rune'].includes(o.type) ? o.type : 'burst', api.self().x, api.self().y, o.color, num(o.size, 1, 60, 14))
};

export function build({ manifest: m, data: d }) {
  need(m && typeof m.id === 'string' && /^[\w-]{1,40}$/.test(m.id), 'manifest.json', 'id: латиница, цифры, - и _');
  need(typeof m.name === 'string' && m.name.length <= 40, 'manifest.json', 'name: строка до 40 знаков');
  need(m.apiVersion === 1 || m.apiVersion === 2, 'manifest.json', 'нужна apiVersion 1 или 2');
  const F = 'fighter.json';
  need(d?.pal && Object.values(d.pal).every(c => COLOR.test(c)), F, 'pal: цвета вида #rrggbb');
  const P = d.parts, list = [P?.back, ...(P?.legs || []), P?.body, P?.head, P?.arm, P?.off].filter(Boolean);
  need(P?.body && (!P.legs || Array.isArray(P.legs) && P.legs.length <= 2), F, 'parts: нужен body; legs — не больше двух');
  const rects = list.flatMap(s => String(s).split(';'));
  need(rects.length <= 200 && rects.every(r => RECT.test(r) && d.pal[r[0]] && r.split(',').slice(3).every(n => n <= 24)), F, 'parts: неверный блок, цвет или больше 200 блоков');
  need(Array.isArray(d.abilities) && d.abilities.length && d.abilities.length <= 20, F, 'abilities: от 1 до 20');
  const abilities = {};
  for (const a of d.abilities) {
    need(a && /^[\w-]{1,30}$/.test(a.id), F, 'у способности нет id');
    need(Object.hasOwn(SCORERS, a.type), F, `${a.id}: type один из ${Object.keys(SCORERS)}`);
    need(Array.isArray(a.do) && a.do.length <= 8 && a.do.every(o => Object.hasOwn(OPS, o?.op) && (!o.color || COLOR.test(o.color))), F, `${a.id}: неизвестное действие или цвет`);
    need(m.apiVersion === 2 || !a.do.some(o => NEW.includes(o.op)), F, `${a.id}: новые действия требуют apiVersion 2`);
    const range = [num(a.range?.[0], 0, 999), num(a.range?.[1], 0, 999, 999)];
    abilities[a.id] = {
      cooldown: num(a.cooldown, .2, 600, 2), cost: num(a.cost, 0, 100), cast: num(a.cast, 0, 5),
      info: { type: a.type, min: range[0], max: range[1], power: num(a.power, 0, 1e6), sight: !!a.sight },
      run: (api, t) => { const s = api.self(), dist = Math.hypot(t.x - s.x, t.y - s.y); a.do.forEach(o => OPS[o.op]({ color: COLOR.test(d.color) ? d.color : '#ffc247', ...o }, api, t, dist, { range })); }
    };
  }
  const keep = num(d.brain?.keep, 0, 200), weights = d.brain?.weights || {};
  return {
    apiVersion: 1, id: m.id, name: m.name, color: COLOR.test(d.color) ? d.color : '#ffc247',
    hp: num(d.hp, 1, 1e6, 100), speed: num(d.speed, 0, 150, 40), size: num(d.size, 3, 12, 5), defense: num(d.defense, 0, 1),
    pal: { ...d.pal }, parts: { ...P, legs: P.legs || [] }, abilities,
    think: s => {
      const style = d.brain?.style, danger = style && s.zones.find(z => Math.hypot(z.x - s.self.x, z.y - s.self.y) < z.r + 8);
      const goto = danger ? flee(s, danger) : style === 'orbit' && s.sight && s.dist < keep + 30 ? flee(s, s.foe, 1.6)
        : s.sight && s.dist < keep * .7 ? flee(s, s.foe) : s.foe;
      return { goto, run: !!danger || s.dist > 100, use: choose(s, weights) };
    }
  };
}

export const EXAMPLE = {
  manifest: { id: 'void-reaper', name: 'Void Reaper', author: 'Ты', model: 'название модели', description: 'Жнец пустоты', story: '', version: '1.0', apiVersion: 1 },
  fighter: { color: '#b06bff', hp: 100, speed: 45, size: 5, defense: 0, pal: { a: '#3a2a66', b: '#b06bff', m: '#dfe6f5' },
    parts: { legs: ['a,8,17,3,4', 'a,12,17,3,4'], body: 'a,7,10,9,7;b,10,11,3,5', head: 'a,8,3,8,7;b,12,6,3,1', arm: 'm,18,4,2,12' },
    brain: { keep: 0, weights: { damage: 1.2 } },
    abilities: [{ id: 'reap', name: 'Жатва', description: 'Удар косой', type: 'damage', cooldown: 1, range: [0, 22], power: 12, sight: true, do: [{ op: 'damage', amount: 12 }] },
      { id: 'rift', name: 'Разлом', description: 'Взрыв под врагом', type: 'damage', cooldown: 6, cost: 40, cast: 0.5, range: [0, 160], power: 22, do: [{ op: 'zone', r: 24, damage: 22, delay: 0.7 }] }] }
};

const IMPULSES = ['нарушение физических законов', 'живой организм и мутации', 'время', 'искажение пространства', 'невозможное оружие', 'арена как оружие', 'абстрактное существо', 'машинная форма жизни', 'управление материей', 'странная биология', 'природное явление', 'полностью свободная фантазия'];
const ops = data => [...new Set((data.abilities || []).flatMap(a => (a.do || []).map(o => o.op)))];
// Похожесть механик: доля общих действий при одинаковом стиле поведения
export function similar(a, b) {
  const x = ops(a), y = ops(b), same = x.filter(o => y.includes(o)).length;
  return a.brain?.style === b.brain?.style && same / (new Set([...x, ...y]).size || 1) >= .8;
}
export function makePrompt(existing = [], random = Math.random) {
  let last;
  try { last = localStorage.getItem('arena.impulse'); } catch {}
  const list = IMPULSES.filter(i => i !== last), impulse = list[random() * list.length | 0];
  try { localStorage.setItem('arena.impulse', impulse); } catch {}
  return `Придумай бойца для AI ARENA: 2D пиксельная арена, вид сверху, боец действует сам. Баланс не нужен.

СНАЧАЛА КОНЦЕПЦИЯ. Не выбирай класс (мечник, маг, танк, ассасин, лучник, «воин огня/льда»). Реши: кто это, откуда, какое у него тело, как движется, какой странный закон с ним связан, как способности усиливают друг друга, какая у него тактика. Если идея сводится к «бьёт X», придумай другую. Не обязательно гуманоид: зверь, механизм, дух, предмет, абстракция.
Творческий импульс (можно уйти от него): ${impulse}.
${existing.length ? `Уже есть такие бойцы, не повторяй их идеи и наборы действий:\n${existing.slice(-30).map(f => `- ${f.manifest.name}: ${String(f.manifest.description || '').slice(0, 100)} [${ops(f.data)}; ${f.data.brain?.style || 'rush'}]`).join('\n')}\n` : ''}
ВНЕШНОСТЬ: чёткий узнаваемый силуэт, свои пропорции, выразительный центр, 40–120 блоков, без шума. Сетка 22×22, лицом вправо.

ОТВЕТ: два файла, только JSON (код не исполняется).
manifest.json: {"id":"латиница-и-дефис","name":"до 40 знаков","author":"","model":"твоя модель","description":"суть идеи","story":"","version":"1.0","apiVersion":2}
fighter.json: {"color":"#rrggbb","hp","speed" (0–150),"size" (3–12),"defense" (0–1),"pal":{"одна_буква":"#rrggbb"},"parts":{"body" (обязательно),"head","arm","off","back","legs":[0–2 строки]},"brain":{"keep":0–200,"style":"rush|kite|orbit","weights":{type:множитель}},"abilities":[1–20 штук]}
Часть тела — строка блоков "буква,x,y,w,h" через ";" (w и h до 24, всего до 200 блоков).
Способность: {"id","name","description","type","cooldown","cost" (энергия 0–100),"cast","range":[мин,макс],"power","sight":true|false,"do":[до 8 действий]}
type (когда ИИ применяет): ${Object.keys(SCORERS).join(', ')}.
Действия, других нет:
damage{amount,push,crit}; area{at:self|target,r,amount,push}; shoot{damage,speed,r,count,color}; zone{r,damage,delay,color}; field{r,pull,life}; barrier{w,h,hp,life}; summon{count,speed,damage,life}; transform{speed,defense,scale,seconds}; heal{amount≤60}; dash{power}; teleport{offset}; status{who:self|target,name:stun|slow|dodge,seconds}; fx{type:burst|ring|rune,color,size}
fly{seconds≤5}: полёт над стенами, ближние атаки и удары по площади не достают, снаряды достают
gravity{dir:up|down|left|right,power 10–80,seconds≤6}: сносит всех нелетающих и снаряды
night{seconds≤8}: темнота, враги не видят дальше 70, твои прямые удары сильнее
rewind{seconds≤4}: вернуться туда, где был раньше
terrain{type:lava|mire,at:self|target,r,seconds,color}: лава ранит врагов, топь замедляет
sweep{length 10–70,arc 0.5–6.3 рад,amount,color}: гигантское оружие с настоящим хитбоксом по дуге`;
}
