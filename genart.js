// Экран создания бойца
import { register, go, button } from './screens.js';
import { supabase } from './supabase-client.js';
import { loading } from './loading.js';
import { build, makePrompt, fixReply, parseReply } from './pack.js';

import { cleanSvg, drawArt, zip } from './art.js';
import { generateError } from './generate-error.js';
const prompt = idea => makePrompt([]).replace(/ВНЕШНОСТЬ:[\s\S]*?fighter\.json:/, 'fighter:') + `

ИДЕЯ ИГРОКА (главная, следуй ей): ${idea}
ФОРМАТ ОТВЕТА заменяет всё сказанное выше о файлах: один JSON без пояснений {"manifest":{...},"fighter":{... без pal и parts},"svg":"<svg ...>","animation":{"type":"biped|quadruped|spider|fly|slime|snake|golem","parts":[{"id","role":"body|head|arm|leg|wing|tail|segment","pivot":[x,y]}]}}
SVG: профессиональный пиксельный спрайт, viewBox 0 0 96 96, лицом вправо, низ ног на y=90, прозрачный фон. Цельный силуэт, тёмный контур, 3 тона на материал, свет сверху слева. Каждая часть тела — отдельная группа <g id> верхнего уровня в порядке от дальней к ближней; pivot — сустав. Только path, rect, circle, ellipse, polygon, g и градиенты; без style, text, image, ссылок.
manifest: {"id":"stone_golem","name":"до 40 знаков, можно по-русски","author":"","model":"твоя модель","description":"суть идеи","story":"","version":"1.0","apiVersion":2}
ID: manifest.id — это короткий АНГЛИЙСКИЙ перевод имени (не транслит): только a-z, 0-9, _ и -, начинается и заканчивается буквой или цифрой, до 40 знаков. «Каменный голем» → stone_golem, «Демон пустоты» → void_demon, «Три лягушки» → three_frogs. id способностей — тоже на английском, до 26 знаков. name на английский не переводи.`;

// для стороннего ИИ: просим готовый файл, а не текст
const filePrompt = idea => prompt(idea) + `\n\nОТДАЙ ФАЙЛ. Это заменяет формат ответа выше: создай и отдай мне для скачивания готовый ZIP-архив, в корне которого четыре файла: manifest.json, fighter.json, character.svg, animation.json (содержимое полей manifest, fighter, svg, animation). Не добавляй в действия полей, которых нет в списке выше. Только если ты не умеешь создавать файлы, пришли вместо архива один JSON в блоке кода, а внутри svg используй только одинарные кавычки.`;

async function generate(idea) {
  const sb = await supabase();
  // getSession сам обновляет истёкший токен; invoke передаёт его в заголовке Authorization
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error('Не выполнен вход. Открой профиль и войди в аккаунт');
  let timer;
  const limit = new Promise((_, no) => { timer = setTimeout(() => no(new Error('Превышено время ожидания ответа генератора')), 155000); });
  const { data, error } = await Promise.race([sb.functions.invoke('generate', { body: { prompt: prompt(idea) } }), limit]).finally(() => clearTimeout(timer));
  if (error) throw new Error(await generateError(error));
  if (typeof data?.text !== 'string') throw new Error('Ошибка обработки ответа: сервер не прислал текст бойца');
  return data.text;
}

async function assemble(reply) {
  let r;
  try { r = parseReply(reply); } catch { throw new Error('Ответ ИИ не является корректным JSON'); }
  fixReply(r);
  const art = { svg: cleanSvg(r.svg), anim: r.animation || {} };
  // та же строгая проверка, что и при импорте, — до упаковки ZIP
  const def = build({ manifest: r.manifest, data: r.fighter, art }, true);
  await def.art.ready;
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), x = c.getContext('2d');
  x.imageSmoothingEnabled = false; x.translate(128, 232); drawArt(x, def.art, 'idle', 0, 240);
  const png = new Uint8Array(await (await new Promise(ok => c.toBlob(ok))).arrayBuffer());
  const blob = zip({ 'manifest.json': JSON.stringify(r.manifest), 'fighter.json': JSON.stringify(r.fighter), 'character.svg': art.svg, 'animation.json': JSON.stringify(art.anim), 'preview.png': png });
  return { r, def, blob };
}

const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);
register('creator', el => {
  el.classList.add('wide');
  const idea = make('textarea', { rows: 3, maxLength: 1500, placeholder: 'Опиши своего бойца' });
  const reply = make('textarea', { rows: 3, placeholder: 'Без генератора: вставь сюда ответ ИИ на скопированный промпт' });
  const status = make('p'), result = make('div', { className: 'form' });
  async function run(source) {
    let cancelled = false;
    const screen = loading({ title: 'Создаём нового бойца', hero: true, limit: 170000, cancel: () => (cancelled = true) });
    screen.start();
    try {
      screen.stage(source ? 'Проверяем бойца…' : 'Придумываем необычное существо и его облик…');
      const text = source || await generate(idea.value.trim());
      if (cancelled) return;
      screen.stage('Создаём графику и упаковываем файлы…');
      const made = await assemble(text);
      if (cancelled) return;
      await screen.done('Почти готово!'); show(made);
    } catch (e) { if (!cancelled) { status.textContent = e.message; screen.fail(e.message, () => run(source)); } }
  }
  function show({ r, def, blob }) {
    const c = make('canvas', { width: 256, height: 256, className: 'preview' }), x = c.getContext('2d'), start = performance.now();
    const states = ['idle', 'walk', 'run', 'attack', 'cast', 'hit'];
    const frame = ms => {
      if (!c.isConnected) return;
      const t = (ms - start) / 1000;
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 256, 256); x.imageSmoothingEnabled = false; x.translate(128, 225);
      drawArt(x, def.art, states[Math.floor(t / 1.5) % states.length], t % 1.5, 200);
      requestAnimationFrame(frame);
    };
    const name = def.name.replace(/[\\/:*?"<>|]/g, '_');
    result.replaceChildren(c, make('h2', { textContent: def.name }),
      make('p', { textContent: `${r.manifest.description || ''}\nHP ${def.hp} · скорость ${def.speed} · защита ${def.defense}\n` + Object.values(def.abilities).map(a => `${a.name}: ${a.description || ''}`).join('\n') }),
      button('Скачать ZIP', () => { const a = make('a', { href: URL.createObjectURL(blob), download: name + '.zip' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }),
      button('Создать заново', () => { result.replaceChildren(); idea.focus(); }));
    requestAnimationFrame(frame);
  }
  const need = fn => () => (idea.value.trim() ? fn() : (status.textContent = 'Сначала опиши бойца'));
  el.append(button('В меню', () => go('menu')), idea, button('Создать', need(() => run())),
    button('Скопировать промпт', need(() => navigator.clipboard.writeText(filePrompt(idea.value.trim())).then(() => (status.textContent = 'Промпт скопирован. ZIP от ИИ добавь в коллекцию кнопкой «+»')))),
    reply, button('Собрать из ответа', () => run(reply.value)), status, result);
});
