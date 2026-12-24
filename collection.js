import { skillRow, ordered } from './skills.js';
import { register, go, button } from './screens.js';
import { FIGHTERS } from './fighters.js';
import { sprite } from './sprites.js';
import { unzip, readPack, build, makePrompt, similar } from './pack.js';
import { loading } from './loading.js';
import { openMenu } from './picker.js';

const make = (tag, props = {}, kids = []) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
let db;
const open = () => db ||= new Promise((ok, fail) => { const r = indexedDB.open('ai-arena', 1); r.onupgradeneeded = () => r.result.createObjectStore('fighters', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
const tx = async (mode, act) => { const d = await open(); return new Promise((ok, fail) => { const t = d.transaction('fighters', mode), r = act(t.objectStore('fighters')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => fail(t.error); }); };

export async function loadCollection() {
  const all = await tx('readonly', s => s.getAll());
  Object.keys(FIGHTERS).filter(k => k.startsWith('u:')).forEach(k => delete FIGHTERS[k]);
  const items = all.map(item => {
    try { const def = build(item); def.id = `${item.id}@${item.added}`; FIGHTERS['u:' + item.id] = def; return { ...item, def }; }
    catch (e) { return { ...item, error: e.message }; }
  });
  try { localStorage.setItem('arena.fighters', JSON.stringify(Object.keys(FIGHTERS))); } catch {}
  return items.sort((a, b) => !!b.favorite - !!a.favorite);
}

async function importFiles(list, step, check) {
  step('Изучаем задумку: читаем файлы…', 0);
  const zip = list.length === 1 && /\.zip$/i.test(list[0].name);
  if (zip && list[0].size > 2e6) throw new Error('ZIP больше 2 МБ');
  const files = zip ? await unzip(await list[0].arrayBuffer()) : new Map(list.map(f => [f.webkitRelativePath || f.name, () => f.text()]));
  step('Определяем сущность: проверяем бойца…', .25);
  const pack = await readPack(files), id = pack.manifest.id;
  step('Проверяем боевые характеристики и похожих бойцов…', .5);
  const old = await tx('readonly', s => s.get(id));
  if (old && !confirm(`«${old.manifest.name}» уже есть. Заменить?`)) return 'Импорт отменён';
  const twin = (await tx('readonly', s => s.getAll())).find(o => o.id !== id && similar(o.data, pack.data));
  if (twin && !confirm(`По механикам боец очень похож на «${twin.manifest.name}». Всё равно добавить?`)) return 'Импорт отменён';
  check();
  step('Почти готово: сохраняем в коллекцию…', .75);
  await tx('readwrite', s => s.put({ ...pack, id, added: Date.now(), favorite: old?.favorite }));
  return `${pack.manifest.name}: проверка пройдена, боец добавлен`;
}

export function portrait(def) {
  const c = make('canvas', { width: 26, height: 26, className: 'portrait' }), x = c.getContext('2d');
  for (const [px, py, color] of sprite(def)) { x.fillStyle = color; x.fillRect(px + 2, py + 2, 1, 1); }
  return c;
}

register('fighters', (el, message = '') => {
  el.classList.add('wide');
  const status = make('p', { textContent: message }), list = make('div', { className: 'cards' });
  const picker = props => {
    const input = make('input', { type: 'file', hidden: true, ...props });
    const run = async files => {
      let cancelled = false;
      const screen = loading({ title: 'Создаём нового бойца', hero: true, cancel: () => (cancelled = true) });
      screen.start();
      try {
        const text = await importFiles(files, screen.stage, () => { if (cancelled) throw new Error('Импорт отменён'); });
        if (cancelled) return;
        await screen.done(text);
        go('fighters', text);
      } catch (e) { if (!cancelled) { status.textContent = `Не добавлен. ${e.message}`; screen.fail(status.textContent, () => run(files)); } }
    };
    input.onchange = () => { const files = [...input.files]; input.value = ''; if (files.length) run(files); };
    return input;
  };
  const inputs = [['ZIP-архив', { accept: '.zip' }], ['Файлы JSON', { accept: '.json', multiple: true }], ['Папка', { webkitdirectory: true }]].map(([label, props]) => ({ label, input: picker(props) }));
  const plus = button('+', () => openMenu('Добавить бойца', inputs.map(i => ({ label: i.label, run: () => i.input.click() }))));
  plus.className = 'plus'; plus.ariaLabel = 'Добавить бойца';
  el.append(make('div', { className: 'row' }, [plus, button('В меню', () => go('menu'))]), ...inputs.map(i => i.input), status, list);
  list.textContent = 'Открываем коллекцию…';
  loadCollection().then(items => {
    list.textContent = items.length ? '' : 'Коллекция пуста. Нажмите «+», чтобы добавить бойца.';
    for (const it of items) {
      const m = it.manifest, line = t => make('p', { textContent: t });
      const save = change => tx('readwrite', change).then(() => go('fighters'), e => (status.textContent = e.message));
      const star = button(it.favorite ? '★' : '☆', () => save(s => s.put({ id: it.id, manifest: m, data: it.data, added: it.added, favorite: !it.favorite })));
      star.className = it.favorite ? 'star on' : 'star';
      star.ariaLabel = it.favorite ? 'Убрать из избранного' : 'В избранное';
      const details = () => {
        const d = make('dialog', { className: 'mdialog' });
        d.append(make('h2', { textContent: m.name }), ...(it.def ? [portrait(it.def)] : []),
          line(it.error || `HP ${it.data.hp}, скорость ${it.data.speed}, защита ${it.data.defense || 0}`),
          line([m.description, m.story].filter(Boolean).join('\n\n')), ...(it.def ? ordered(it.def).map(id => skillRow(it.def, id)) : []),
          line(`Автор: ${m.author || 'не указан'}. Модель: ${m.model || 'не указана'}. Версия ${m.version || 'не указана'}, API ${m.apiVersion}.`),
          button('Закрыть', () => d.close()), button('Удалить', () => { if (confirm(`Удалить «${m.name}»?`)) { d.close(); save(s => s.delete(it.id)); } }));
        d.onclose = () => d.remove(); d.onkeydown = e => e.stopPropagation();
        el.append(d); d.showModal(); d.scrollTop = 0;
      };
      const open = button(m.name, details);
      open.className = 'open';
      if (it.def) open.prepend(portrait(it.def));
      list.append(make('article', { className: 'tile' }, [open, star]));
    }
  }, e => (status.textContent = `Хранилище недоступно: ${e?.message}`));
});

register('creator', el => {
  el.classList.add('wide');
  const text = make('textarea', { readOnly: true, rows: 10 });
  const copy = button('Скопировать промпт', () => navigator.clipboard.writeText(text.value).then(() => (copy.textContent = 'Скопировано'), () => text.select()));
  let mine = [];
  const fill = () => { text.value = makePrompt(mine); copy.textContent = 'Скопировать промпт'; };
  fill(); loadCollection().then(items => { mine = items; fill(); }, () => {});
  el.append(button('В меню', () => go('menu')), make('p', { textContent: 'Отправьте промпт Claude, ChatGPT или Gemini, сохраните два файла и импортируйте их в разделе «Коллекция».' }), copy, button('Другая идея', () => fill()), text);
});
