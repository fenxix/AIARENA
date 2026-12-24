import { createBackground } from './background.js';
import { logoImage } from './pixel.js';
import { go } from './screens.js';
import './menu.js';
import './pwa.js';
import './online.js';
import './battle.js';
import { loadCollection } from './collection.js';

const TIPS = ['Каждый боец думает по-своему.', 'Баланс не ограничивает фантазию.', 'Новый боец не требует менять движок.'];
const ui = document.getElementById('ui');
const el = document.createElement('section');
el.className = 'panel';
el.innerHTML = '<div class="bar" role="progressbar"><i></i></div><p></p><p></p>';
el.prepend(logoImage());
ui.append(el);
const [status, tip] = el.querySelectorAll('p');
tip.textContent = TIPS[Math.random() * TIPS.length | 0];

// Прогресс отражает реально выполненные задачи
const tasks = [
  ['Шрифт', () => Promise.race([document.fonts.load("18px 'Pixelify Sans'"), new Promise(r => setTimeout(r, 3000))])],
  ['Коллекция', () => loadCollection()],
  ['Арена', () => createBackground(document.getElementById('bg'))]
];
for (const [i, [name, run]] of tasks.entries()) {
  status.textContent = `Загрузка: ${name}`;
  try { await run(); } catch (e) { console.warn(name, e); }
  el.querySelector('i').style.width = `${(i + 1) / tasks.length * 100}%`;
}
status.textContent = 'Готово';
el.append(Object.assign(document.createElement('button'), { textContent: 'Войти на арену', onclick: () => go(location.hash === '#login' ? 'profile' : 'menu') }));
el.querySelector('button').focus();
