import { logoImage } from './pixel.js';
const GAME = ['Зажигаем факелы на стенах…', 'Подметаем арену перед боем…', 'Расставляем колонны по местам…', 'Точим мечи, протираем посохи…', 'Открываем ворота арены…', 'Трибуны занимают свои места…', 'Совет: на льду бойцы быстрее.', 'Совет: часть стен можно разрушить.'];
const PHRASES = ['Проверяем, не забыл ли боец свои конечности…', 'Считаем лапы. На всякий случай ещё раз.', 'Уговариваем физику не сходить с ума…', 'Смотрим, в ту ли сторону повёрнута голова…', 'Подбираем характер. Скучные нам не нужны.', 'Учимся красиво проигрывать… шутка!', 'Заряжаем боевой дух…', 'Проверяем, не слишком ли опасен этот товарищ.', 'Ищем слабые места. Надеемся, их нет.', 'Анатомия одобрена! Наверное…', 'Надеваем виртуальные доспехи…', 'Проверяем, умеет ли он держать удар.', 'Объясняем новичку правила арены…', 'Собираем пиксели в правильном порядке…', 'Последняя проверка перед славой!', 'Совет: каждый боец думает по-своему.', 'Совет: новый боец не требует менять движок.'];
const HERO = ['...###...', '...###...', '....#....', '.#######.', '#.#####.#', '#.#####.#', '..##.##..', '..#...#..', '.##...##.'].join('');
const make = (tag, props = {}, kids = []) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
let current;

// Единый LoadingManager: на экране всегда не больше одной полной загрузки
export function loading({ title = '', logo, hero, cancel, limit = 30000 } = {}) {
  current?.close();
  const head = make('h2', { textContent: title }), step = make('p', { role: 'status' }), pct = make('p'), fill = make('i'),
    track = make('div', { className: 'track unknown' }, [fill]), note = make('small'), actions = make('div', { className: 'row' }),
    el = make('div', { className: 'load' });
  if (logo) el.append(logoImage());
  if (hero) el.append(make('div', { className: 'hero' }, [...HERO].map(c => {
    const dot = make(c === '#' ? 'b' : 'span');
    dot.style.cssText = `--x:${Math.random() * 60 - 30}px;--y:${Math.random() * 60 - 30}px;animation-delay:${Math.random()}s`;
    return dot;
  })));
  for (let i = 0; i < 14; i++) { const s = make('span', { className: 'spark' }); s.style.cssText = `left:${Math.random() * 100}%;animation-delay:${-Math.random() * 6}s`; el.append(s); }
  el.append(head, step, track, pct, note, actions);
  document.body.append(el);
  const list = hero ? PHRASES : GAME;
  const say = () => (note.textContent = list[Math.random() * list.length | 0]);
  say();
  const phrases = setInterval(say, 2800);
  let watchdog, api;
  const stop = () => { clearInterval(phrases); clearTimeout(watchdog); };
  const button = (label, fn) => make('button', { textContent: label, onclick: fn });
  const arm = () => { clearTimeout(watchdog); if (limit) watchdog = setTimeout(() => api.fail('Операция заняла слишком много времени.'), limit); };
  return current = api = {
    stage(text, value) {
      step.textContent = text;
      track.classList.toggle('unknown', value == null);
      fill.style.width = value == null ? '' : `${value * 100}%`;
      pct.textContent = value == null ? '' : `${Math.round(value * 100)}%`;
      arm();
    },
    ask(text, buttons) { stop(); step.textContent = text; track.hidden = pct.hidden = true; note.textContent = ''; actions.replaceChildren(...buttons.map(([l, f]) => button(l, f))); actions.firstChild?.focus(); },
    fail(message, retry) { api.ask(message, [...(retry ? [['Повторить', retry]] : []), ['Закрыть', () => api.close()]]); cancel?.(); },
    done(text, ms = 900) { api.ask(text, []); api.stage(text, 1); track.hidden = false; clearTimeout(watchdog); return new Promise(ok => setTimeout(() => { api.close(); ok(); }, ms)); },
    close() { stop(); el.remove(); },
    start() { if (cancel) actions.append(button('Отменить', () => { cancel(); api.close(); })); arm(); }
  };
}
