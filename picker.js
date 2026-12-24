import { button } from './screens.js';
import { FIGHTERS, ARENAS } from './fighters.js';
import { paintEdge } from './view.js';
import { portrait } from './collection.js';
const make = (tag, props) => Object.assign(document.createElement(tag), props);

export function openMenu(title, items) {
  const d = make('dialog', { className: 'gmenu' }), list = make('div', { className: 'gmenu-list' });
  for (const it of items) {
    const b = button(it.label, () => { d.close(); it.run(); });
    if (it.icon) b.prepend(it.icon);
    if (it.info) b.append(make('small', { textContent: it.info }));
    if (it.active) b.classList.add('active');
    list.append(b);
  }
  d.append(make('h2', { textContent: title }), list, button('Закрыть', () => d.close()));
  d.onclose = () => d.remove();
  d.onkeydown = e => e.stopPropagation();
  document.body.append(d); d.showModal();
  list.querySelector('.active')?.focus();
}
function preview(a) {
  const c = make('canvas', { width: a.w, height: a.h, className: 'map' }), x = c.getContext('2d');
  const box = (color, r) => { x.fillStyle = color; x.fillRect(r.x, r.y, r.w, r.h); };
  box(a.floor[0], { x: 0, y: 0, w: a.w, h: a.h });
  a.surfaces.forEach(s => box(s.color, s));
  a.walls.forEach(w => box(a.wall, w));
  paintEdge((color, bx, y, w, h) => box(color, { x: bx, y, w, h }), a);
  return c;
}
function card(value) {
  const f = FIGHTERS[value], a = ARENAS[value];
  if (f) return { icon: portrait(f), info: `HP ${f.hp} · скорость ${f.speed} · умений ${Object.keys(f.abilities).length}` };
  return a ? { icon: preview(a), info: a.note } : {};
}
// Все системные списки заменяются игровым меню; сам select хранит значение
function enhance(s) {
  s.dataset.game = 1;
  const title = () => FIGHTERS[s.value] ? 'Выбери бойца' : ARENAS[s.value] ? 'Выбери карту' : 'Сколько бойцов';
  const b = button('', () => openMenu(title(), [...s.options].map(o => ({
    label: o.text, active: o.value === s.value, ...card(o.value),
    run: () => { s.value = o.value; sync(); s.dispatchEvent(new Event('change')); }
  }))));
  b.className = 'choice';
  const sync = () => {
    const icon = card(s.value).icon;
    b.replaceChildren(...(icon ? [icon] : []), `${s.selectedOptions[0]?.text ?? ''} ▾`);
    b.hidden = s.hidden;
  };
  s.addEventListener('change', sync);
  s.style.display = 'none'; s.after(b); sync();
  new MutationObserver(sync).observe(s, { attributes: true, attributeFilter: ['hidden'] });
}
new MutationObserver(() => {
  document.querySelectorAll('select:not([data-game])').forEach(enhance);
  if (document.querySelector('.match')) document.querySelector('.gmenu')?.close();
}).observe(document.body, { childList: true, subtree: true });
