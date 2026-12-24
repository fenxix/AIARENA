import { register, go, button } from './screens.js';
import { loading } from './loading.js';

let prompt = null;
const standalone = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
const onSettings = () => document.querySelector('.settings') && go('settings');
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; onSettings(); });
addEventListener('appinstalled', () => { prompt = null; onSettings(); });
addEventListener('online', onSettings);
addEventListener('offline', onSettings);
addEventListener('pointerup', () => { if (standalone()) screen.orientation?.lock?.('landscape').catch(() => {}); });

register('settings', el => {
  el.classList.add('settings');
  const p = t => el.append(Object.assign(document.createElement('p'), { textContent: t }));
  if (standalone()) p('Приложение уже установлено.');
  else if (prompt) el.append(button('Установить приложение', async () => { const e = prompt; prompt = null; await e.prompt(); go('settings'); }));
  else if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent))) p('Установка: в Safari нажмите «Поделиться», затем «На экран „Домой“».');
  else p('Установка: откройте меню браузера и выберите «Установить приложение» или «Добавить на главный экран», если такой пункт есть. Если приложение уже установлено, запустите его с главного экрана.');
  p(navigator.onLine ? 'Сеть есть.' : 'Нет соединения. Бои и коллекция работают офлайн.');
  el.append(button('В меню', () => go('menu')));
});

const sw = navigator.serviceWorker;
let offered, progress;
const ask = worker => new Promise(ok => {
  const c = new MessageChannel();
  c.port1.onmessage = e => ok(e.data);
  setTimeout(ok, 1000, '');
  worker.postMessage('version', [c.port2]);
});
async function offerUpdate(worker, screen) {
  if (offered) return;
  offered = true;
  const next = await ask(worker), names = await caches.keys();
  const old = names.find(n => n.startsWith('ai-arena-') && !n.endsWith(next))?.slice(9) || 'неизвестна';
  let size = 0;
  if (next) { const c = await caches.open('ai-arena-' + next); for (const r of await c.keys()) size += (await (await c.match(r)).blob()).size; }
  screen ||= loading({ limit: 0 });
  const later = () => { screen.close(); if (document.querySelector('#ui:empty')) go('menu'); };
  screen.ask(`Доступно обновление! Текущая версия: ${old}. Новая: ${next || 'неизвестна'}.${size ? ` Файлы скачаны: ${Math.round(size / 1024)} КБ.` : ''}`, [
    ['Перейти в новую версию', () => {
      sw.addEventListener('controllerchange', () => location.reload(), { once: true });
      screen = loading({ title: 'Обновляем арену' }); screen.stage('Включаем новую версию…');
      worker.postMessage('update');
    }],
    ['Позже', later]
  ]);
}
sw?.addEventListener('message', e => e.data?.total && progress?.stage(`Скачиваем обновление: ${e.data.file}`, e.data.done / e.data.total));
const installed = w => new Promise(ok => {
  const test = () => ['installed', 'activated', 'redundant'].includes(w.state) && ok(w.state === 'installed');
  w.addEventListener('statechange', test); test(); setTimeout(ok, 20000, false);
});
const registration = sw?.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
  reg.addEventListener('updatefound', () => { const w = reg.installing; installed(w).then(yes => yes && sw.controller && !progress && offerUpdate(w)); });
  document.addEventListener('visibilitychange', () => !document.hidden && reg.update().catch(() => {}));
  return reg;
}).catch(e => console.warn('SW', e));

// 'latest' | 'offline' | 'update' | 'unknown'; запуск игры никогда не блокируется
export async function checkUpdate(screen) {
  if (!navigator.onLine) return 'offline';
  const reg = await Promise.race([registration, new Promise(r => setTimeout(r, 4000))]);
  if (!reg || !sw.controller) return 'unknown';
  progress = screen;
  try {
    if (!reg.waiting) await Promise.race([reg.update(), new Promise((_, no) => setTimeout(no, 5000))]);
    const w = reg.waiting || reg.installing;
    if (!w) return 'latest';
    if (!await installed(w)) return 'unknown';
    await offerUpdate(w, screen);
    return 'update';
  } catch { return 'offline'; }
  finally { progress = null; }
}
