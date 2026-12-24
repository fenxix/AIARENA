// Импорт без исполнения кода: боец = manifest.json + fighter.json (только данные)
import { SCORERS, choose } from './utility.js';
import { flee } from './brains.js';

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
  need(m.apiVersion === 1, 'manifest.json', 'нужна apiVersion: 1');
  const F = 'fighter.json';
  need(d?.pal && Object.values(d.pal).every(c => COLOR.test(c)), F, 'pal: цвета вида #rrggbb');
  const P = d.parts, list = [P?.back, ...(P?.legs || []), P?.body, P?.head, P?.arm, P?.off].filter(Boolean);
  need(P?.legs?.length === 2 && P.body, F, 'parts: нужны body и две legs');
  const rects = list.flatMap(s => String(s).split(';'));
  need(rects.length <= 80 && rects.every(r => RECT.test(r) && d.pal[r[0]] && r.split(',').slice(3).every(n => n <= 24)), F, 'parts: неверный блок, цвет или больше 80 блоков');
  need(Array.isArray(d.abilities) && d.abilities.length && d.abilities.length <= 20, F, 'abilities: от 1 до 20');
  const abilities = {};
  for (const a of d.abilities) {
    need(a && /^[\w-]{1,30}$/.test(a.id), F, 'у способности нет id');
    need(Object.hasOwn(SCORERS, a.type), F, `${a.id}: type один из ${Object.keys(SCORERS)}`);
    need(Array.isArray(a.do) && a.do.length <= 8 && a.do.every(o => Object.hasOwn(OPS, o?.op) && (!o.color || COLOR.test(o.color))), F, `${a.id}: неизвестное действие или цвет`);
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
    pal: { ...d.pal }, parts: P, abilities,
    think: s => ({ goto: s.sight && s.dist < keep * .7 ? flee(s, s.foe) : s.foe, run: s.dist > 100, use: choose(s, weights) })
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

export const PROMPT = `Создай уникального бойца для AI ARENA (2D пиксельная арена, вид сверху, боец действует сам). Баланс не нужен.
Верни два файла: manifest.json и fighter.json. Только JSON, код не исполняется.
Пример:
manifest.json
${JSON.stringify(EXAMPLE.manifest)}
fighter.json
${JSON.stringify(EXAMPLE.fighter)}
parts: блоки "цвет,x,y,w,h" на сетке 22×22, лицом вправо, цвет = ключ из pal; части: back, legs[2], body, head, arm, off; всего до 80 блоков, w и h до 24.
type способности: ${Object.keys(SCORERS).join(', ')}.
do (до 8 действий): damage{amount,push,crit}, area{at:self|target,r,amount,push}, shoot{damage,speed,r,count,color}, zone{r,damage,delay,color}, field{r,pull,life}, barrier{w,h,hp,life}, summon{count,speed,damage,life}, transform{speed,defense,scale,seconds}, heal{amount (до 60 за раз)}, dash{power}, teleport{offset}, status{who:self|target,name:stun|slow|dodge,seconds}, fx{type:burst|ring|rune,color,size}.
brain: keep — желаемая дистанция (0 = ближний бой), weights — множители по type.`;
