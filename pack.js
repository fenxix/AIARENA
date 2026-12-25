// Импорт без исполнения кода: боец = manifest.json + fighter.json (только данные)
import { SCORERS, choose } from './utility.js';
import { adapt, isTyped } from './legacy.js';
import { flee } from './brains.js';
import { makeArt } from './art.js';

import { ACTIONS, normalize, check, clean, describe } from './actions.js';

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
  if (files.has(base + 'character.svg')) pack.art = { svg: await files.get(base + 'character.svg')(), anim: files.has(base + 'animation.json') ? await json('animation.json') : {} };
  fixId(pack.manifest);
  build(pack, true);
  return pack;
}

// ID бойца: только a-z, 0-9, - и _, в начале и конце буква или цифра, до 40 знаков
export const ID_OK = /^[a-z0-9]([a-z0-9_-]{0,38}[a-z0-9])?$/;
const LETTERS = Object.fromEntries('а:a б:b в:v г:g д:d е:e ё:e ж:zh з:z и:i й:y к:k л:l м:m н:n о:o п:p р:r с:s т:t у:u ф:f х:kh ц:ts ч:ch ш:sh щ:shch ъ: ы:y ь: э:e ю:yu я:ya ә:a і:i ң:ng ғ:g ү:u ұ:u қ:q ө:o һ:h є:ye ї:yi ґ:g ў:u'.split(' ').map(p => p.split(':')));
export const slug = (text, max = 40) => (typeof text === 'string' ? text : '').normalize('NFC').toLowerCase()
  .replace(/[\u0400-\u04ff]/g, c => LETTERS[c] ?? '').normalize('NFKD').replace(/[\u0300-\u036f'’`]/g, '')
  .replace(/[^a-z0-9_-]+/g, '_').replace(/_{2,}/g, '_').replace(/^[_-]+/, '').slice(0, max).replace(/[_-]+$/, '');

export function fixId(m, random = Math.random) {
  if (typeof m.id !== 'string' || !ID_OK.test(m.id)) m.id = [slug(m.id), slug(m.name)].find(id => /[a-z]/.test(id)) || `fighter_${random().toString(36).slice(2, 8).padEnd(6, '0')}`;
}

// Чинит ответ генератора до проверки и сборки ZIP. Отображаемые имена не меняются
export function fixReply(r, random = Math.random) {
  const m = r.manifest ||= {};
  fixId(m, random);
  if (m.apiVersion !== 1) m.apiVersion = 2;
  const used = new Set();
  (Array.isArray(r.fighter?.abilities) ? r.fighter.abilities : []).forEach((a, i) => {
    if (!a) return;
    const base = slug(a.id, 26) || slug(a.name, 26) || 'ability';
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}_${n}`;
    used.add(a.id = id);
    // импорт строже генерации: лишние поля действий игра всё равно не читает
    if (m.apiVersion === 2 && Array.isArray(a.do)) a.do = a.do.map(o => {
      const x = normalize(o);
      return Object.hasOwn(ACTIONS, x.op) ? Object.fromEntries(Object.entries(x).filter(([k]) => k === 'op' || Object.hasOwn(ACTIONS[x.op].params, k))) : o;
    });
  });
  return r;
}

// ИИ часто не экранирует кавычки внутри "svg" — тогда весь JSON не читается
export const parseReply = text => JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
  .replace(/("svg"\s*:\s*")(<svg[\s\S]*?<\/svg>)(?=")/, (_, key, svg) => key + svg.replace(/(?<!\\)"/g, "'")));

export function build({ manifest: m, data: d, art }, strict = false) {
  need(m && typeof m.id === 'string' && /^[\w-]{1,40}$/.test(m.id), 'manifest.json', 'id: латиница, цифры, - и _');
  need(typeof m.name === 'string' && m.name.length <= 40, 'manifest.json', 'name: строка до 40 знаков');
  need(m.apiVersion === 1 || m.apiVersion === 2, 'manifest.json', `Версия API ${m.apiVersion} не поддерживается. Игра поддерживает API 1 и 2`);
  const F = 'fighter.json';
  need(d, F, 'нет данных');
  if (art) d = { ...d, pal: {}, parts: { body: 'a,0,0,1,1' } }, d.pal.a = '#000000';
  need(d.pal && Object.values(d.pal).every(c => COLOR.test(c)), F, 'pal: цвета вида #rrggbb');
  const P = d.parts, list = [P?.back, ...(P?.legs || []), P?.body, P?.head, P?.arm, P?.off].filter(Boolean);
  need(P?.body && (!P.legs || Array.isArray(P.legs) && P.legs.length <= 2), F, 'parts: нужен body; legs — не больше двух');
  let total = 0;
  for (const [part, value] of Object.entries({ back: P.back, body: P.body, head: P.head, arm: P.arm, off: P.off, 'legs[0]': P.legs?.[0], 'legs[1]': P.legs?.[1] })) {
    if (!value) continue;
    need(typeof value === 'string', F, `parts.${part}: нужна строка блоков`);
    for (const r of value.split(';')) {
      total++;
      need(RECT.test(r) && r.split(',').slice(3).every(n => n <= 24), F, `Неверный блок «${r.slice(0, 30)}» в parts.${part}`);
      need(Object.hasOwn(d.pal, r[0]), F, `Неизвестный цветовой ключ ${r[0]} в parts.${part}`);
    }
  }
  need(total <= 200 && Object.keys(d.pal).length <= 26, F, 'не больше 200 блоков и 26 цветов');
  need(Array.isArray(d.abilities) && d.abilities.length && d.abilities.length <= 20, F, 'abilities: от 1 до 20');
  const abilities = {};
  for (const a of d.abilities) {
    need(a && /^[\w-]{1,30}$/.test(a.id), F, 'у способности нет id');
    need(Object.hasOwn(SCORERS, a.type), F, `${a.id}: type один из ${Object.keys(SCORERS)}`);
    need(Array.isArray(a.do) && a.do.length <= 8, F, `${a.id}: do — список до 8 действий`);
    const typed = a.do.some(isTyped);
    const acts = a.do.flatMap(o => { try { return adapt(o, a); } catch (e) { need(false, F, `${a.id}: ${e.message}`); } }).map(normalize);
    for (const o of acts) {
      const error = check(o, a.id, m.apiVersion === 2);
      need(!error, F, error);
      const extra = strict && m.apiVersion === 2 && Object.keys(o).find(k => k !== 'op' && !Object.hasOwn(ACTIONS[o.op].params, k));
      need(!extra, F, `${a.id}: неизвестное поле ${extra} в действии ${o.op}`);
      need(m.apiVersion === 2 || !ACTIONS[o.op].v2, F, `${a.id}: действие ${o.op} требует apiVersion 2`);
    }
    const steps = acts.map(clean), back = steps.find(o => o.op === 'rewind'), flips = steps.some(o => o.op === 'gravity'), echo = steps.some(o => o.op === 'echo'), pop = steps.some(o => o.op === 'collapse');
    const range = [num(a.range?.[0], 0, 999), num(a.range?.[1], 0, 999, 999)];
    const own = echo && a.type === 'summon' ? (s, i) => s.echoes < 2 && s.dist >= i.min && s.dist <= i.max ? 3 : 0 : pop ? (s, i) => SCORERS[a.type](s, i) * (1 + s.echoes * .3) : null;
    abilities[a.id] = {
      name: a.name, description: a.description, ops: a.do.map(o => o.op),
      category: a.category || (a.do.some(o => /dash|blink|teleport|leap/.test(o.op)) ? 'dash' : undefined),
      cooldown: num(a.cooldown, .2, 600, 2), cost: num(a.cost, 0, 100), cast: num(typed ? a.cast / 10 : a.cast, 0, 5),
      info: { type: a.type, min: range[0], max: range[1], power: num(a.power, 0, 1e6), sight: !!a.sight,
        // не тратить зря: гравитация уже действует или ещё нет истории для возврата
        ...((back || flips) && { score: (s, i) => flips && s.gravity || back && s.time < back.seconds ? 0 : SCORERS[a.type](s, i) }), ...(own && { score: own }) },
      run: (api, t) => { const s = api.self(), dist = Math.hypot(t.x - s.x, t.y - s.y); steps.forEach(o => ACTIONS[o.op].run({ ...o, color: o.color ?? (COLOR.test(d.color) ? d.color : '#ffc247') }, api, t, dist, { range })); }
    };
  }
  const keep = num(d.brain?.keep, 0, 200), weights = d.brain?.weights || {};
  return {
    apiVersion: 1, ...(art && { art: makeArt(art.svg, art.anim) }), id: m.id, name: m.name, color: COLOR.test(d.color) ? d.color : '#ffc247',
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
const ops = data => [...new Set((data.abilities || []).flatMap(a => (a.do || []).map(o => normalize(o).op)))];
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
Способность: {"id","name","description","type","cooldown","cost" (энергия 0–100),"cast","range":[мин,макс],"power","sight":true|false,"category":"ult|damage|control|support|dash","do":[до 8 действий]}
ОБЯЗАТЕЛЬНО для каждой способности: category (ровно одна ult; рывки и прыжки — dash). Иконку игра подбирает сама по типу способности.
type (когда ИИ применяет): ${Object.keys(SCORERS).join(', ')}.
Действия, других нет (запись {"op":"название",...параметры}):
${describe()}`;
}
