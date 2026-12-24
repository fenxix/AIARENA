import { register, go, button } from './screens.js';
import { logoImage } from './pixel.js';

const ITEMS = ['play', 'fighters', 'creator', 'battle', 'profile', 'settings'];
const LABELS = { play: 'Играть', fighters: 'Коллекция', creator: 'Создать бойца', battle: 'Арена', profile: 'Профиль', settings: 'Настройки' };
const count = key => { try { return JSON.parse(localStorage.getItem(key))?.length || 0; } catch { return 0; } };

register('menu', el => {
  el.classList.add('menu');
  const stats = document.createElement('p');
  stats.textContent = `Бойцов: ${count('arena.fighters')}. Боёв: ${count('arena.battles')}.`;
  el.append(logoImage(), ...ITEMS.map(name => button(LABELS[name], () => go(name))), stats);
});

addEventListener('keydown', e => {
  if (document.querySelector('.match')) return;
  if (e.key === 'Escape') return go('menu');
  if (['SELECT', 'INPUT'].includes(e.target.tagName)) return;
  const list = [...document.querySelectorAll('#ui button')];
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step || !list.length) return;
  e.preventDefault();
  list[(list.indexOf(document.activeElement) + step + list.length) % list.length].focus();
});
