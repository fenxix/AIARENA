import { register, go, button } from './screens.js';
import { logoImage } from './pixel.js';

const ITEMS = [['ARENA', 5], ['FIGHTERS', 4], ['TOURNAMENTS', 6], ['CREATOR', 4], ['BATTLE HISTORY', 6], ['SETTINGS', 6]];
const routes = { ARENA: 'battle', FIGHTERS: 'fighters', CREATOR: 'creator', SETTINGS: 'settings' };
const count = key => { try { return JSON.parse(localStorage.getItem(key))?.length || 0; } catch { return 0; } };

register('menu', el => {
  el.classList.add('menu');
  const stats = document.createElement('p');
  stats.textContent = `Бойцов: ${count('arena.fighters')}. Боёв: ${count('arena.battles')}.`;
  el.append(logoImage(), ...ITEMS.map(([name, stage]) => button(name, () => routes[name] ? go(routes[name]) : go('soon', { name, stage }))), stats);
});

register('soon', (el, { name, stage }) => {
  const box = document.createElement('div');
  box.className = 'box';
  box.textContent = `${name}: раздел ещё не реализован. Запланирован на этап ${stage}.`;
  el.append(box, button('В меню', () => go('menu')));
});

addEventListener('keydown', e => {
  if (e.key === 'Escape') return go('menu');
  if (e.target.tagName === 'SELECT') return;
  const list = [...document.querySelectorAll('#ui button')];
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step || !list.length) return;
  e.preventDefault();
  list[(list.indexOf(document.activeElement) + step + list.length) % list.length].focus();
});
