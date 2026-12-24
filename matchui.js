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
