import { createBackground } from './background.js';
import { go } from './screens.js';
import './menu.js';
import { checkUpdate } from './pwa.js';
import './online.js';
import './battle.js';
import './picker.js';
import './genart.js';
import { loadCollection } from './collection.js';
import { loading } from './loading.js';

const limit = (p, ms = 8000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
const screen = loading({ logo: true, limit: 0 });
// Этапы соответствуют реальным операциям
const tasks = [
  ['Пробуждаем арену…', () => limit(document.fonts.load("18px 'Tiny5'"), 3000)],
  ['Проверяем библиотеку бойцов и сохранения…', () => limit(loadCollection())],
  ['Подготавливаем арену…', () => createBackground(document.getElementById('bg'))]
];
for (const [i, [name, run]] of tasks.entries()) {
  screen.stage(name, i / tasks.length);
  try { await run(); } catch (e) { console.warn(name, e); }
}
screen.stage('Проверяем обновления…');
const result = await checkUpdate(screen);
if (result !== 'update') {
  await screen.done({ latest: 'Арена уже обновлена! Все системы работают отлично.', offline: 'Нет сети. Запускаем установленную версию.' }[result] || 'Арена готова.', 1100);
  go(location.hash === '#login' ? 'profile' : 'menu');
}
