import { register, go, button } from './screens.js';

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

function offerUpdate(worker) {
  if (document.querySelector('.toast')) return;
  const t = button('Вышло обновление. Перезапустить', () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    worker.postMessage('update');
  });
  t.className = 'toast';
  document.body.append(t);
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
  const check = w => w?.addEventListener('statechange', () => w.state === 'installed' && navigator.serviceWorker.controller && offerUpdate(w));
  if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
  check(reg.installing);
  reg.addEventListener('updatefound', () => check(reg.installing));
  document.addEventListener('visibilitychange', () => !document.hidden && reg.update().catch(() => {}));
}).catch(e => console.warn('SW', e));
