const VERSION = 'd70def03de';
const CACHE = 'ai-arena-' + VERSION;
const FILES = ['./', 'index.html', 'confirm.html', 'style.css', 'loading.css', 'confirm.css', 'manifest.webmanifest', 'logo.webp', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png',
  ...'genart generate-error art aim actions dashfx background battle brains collection confirm loading matchui picker skills decor engine fighters legacy controls main manual menu nav online snapshot supabase-client supabase-config pack pixel pwa screens sprites timespace utility view'.split(' ').map(n => n + '.js')];
const FONT = 'https://fonts.googleapis.com/css2?family=Tiny5&display=swap';

async function install() {
  const cache = await caches.open(CACHE);
  const pages = await self.clients.matchAll({ includeUncontrolled: true });
  let done = 0;
  await Promise.all(FILES.map(async file => {
    await cache.add(new Request(file, { cache: 'reload' }));
    done++;
    pages.forEach(p => p.postMessage({ file, done, total: FILES.length }));
  }));
  try {
    const res = await fetch(FONT), css = await res.clone().text();
    await cache.put(FONT, res);
    await cache.addAll([...css.matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]));
  } catch {} // без шрифта игра всё равно запустится
}
self.addEventListener('install', e => e.waitUntil(install()));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys =>
  Promise.all(keys.filter(k => k.startsWith('ai-arena-') && k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('message', e => {
  if (e.data === 'update') self.skipWaiting();
  if (e.data === 'version') e.ports[0].postMessage(VERSION);
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreVary: true })) || fetch(e.request)));
});
