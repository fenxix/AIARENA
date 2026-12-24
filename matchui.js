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
export function ending(box, kind, exit) {
  box.querySelector('dialog')?.close();
  const toMenu = ['В меню', () => { exit(); go('menu'); }];
  dialog(box, `mdialog end ${kind}`, { win: 'Вы победили!', dead: 'Вы умерли', draw: 'Ничья' }[kind], [], kind === 'win' ? [toMenu] : [toMenu, ['Наблюдать']]);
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
