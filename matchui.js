import { button, go } from './screens.js';
import { skillRow, ordered } from './skills.js';
function dialog(box, className, title, kids, actions) {
  const d = document.createElement('dialog'), row = document.createElement('div');
  d.className = className; row.className = 'row';
  d.append(Object.assign(document.createElement('h2'), { textContent: title }), ...kids, row);
  row.append(...actions.map(([label, fn]) => button(label, () => { d.close(); fn?.(); })));
  d.onclose = () => d.remove();
  box.append(d); d.showModal();
}
export const skillMenu = (box, def, exit) => dialog(box, 'mdialog', 'Способности', ordered(def).map(id => skillRow(def, id)), [['Продолжить'], ['Выйти из боя', exit]]);
export function ending(box, kind, exit, again) {
  box.querySelector('dialog')?.close();
  const list = [['В меню', () => { exit(); go('menu'); }]];
  if (again) list.unshift(['Ещё раз', again]);
  if (kind === 'dead-watch') list.push(['Наблюдать']);
  const look = kind === 'dead-watch' ? 'dead' : kind, colors = { win: ['#ffc247', '#5ce1e6', '#7dff9b', '#ff6bcb'], dead: ['#c8364a', '#6e1424'] }[look];
  const sparks = colors ? Array.from({ length: 60 }, (_, i) => {
    const p = document.createElement('span'); p.className = 'spark';
    p.style.cssText = `left:${Math.random() * 100}%;--c:${colors[i % colors.length]};--t:${1.8 + Math.random() * 2}s;--d:${-Math.random() * 3}s`;
    return p;
  }) : [];
  dialog(box, `mdialog end ${look}`, { win: 'Победа!', dead: kind === 'dead' ? 'Поражение' : 'Вы погибли', draw: 'Ничья' }[look], sparks, list);
}
// Состояния кнопки способности: перезарядка, заряд ульты, нет энергии, недоступна, готова
export function paint(b, url, cd, max, off, poor, ult) {
  const charging = ult != null && ult < 100, wait = cd > 0;
  const left = charging ? 1 - ult / 100 : wait ? Math.min(1, cd / max) : 0;
  const image = (left ? `conic-gradient(#000c ${Math.round(left * 60) * 6}deg,#0000 0),` : '') + `url("${url}")`;
  if (b.shown !== image) b.style.backgroundImage = b.shown = image;
  const label = charging ? `${ult}%` : wait ? String(Math.ceil(cd)) : '';
  if (b.textContent !== label) b.textContent = label;
  b.classList.toggle('off', !!off);
  b.classList.toggle('poor', !!poor);
  b.classList.toggle('ready', !off && !poor && !left);
}
