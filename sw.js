const VERSION = '22ec2cc4c7';
const CACHE = 'ai-arena-' + VERSION;
const FILES = ['./', 'index.html', 'confirm.html', 'style.css', 'confirm.css', 'manifest.webmanifest', 'logo.webp', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png',
  ...'actions background battle brains collection confirm decor engine fighters legacy controls main manual menu nav online snapshot supabase-client supabase-config pack pixel pwa screens sprites timespace utility view'.split(' ').map(n => n + '.js')];
const FONT = 'https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@400;700&display=swap';

async function install() {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
  try {
    const res = await fetch(FONT), css = await res.clone().text();
    await cache.put(FONT, res);
    await cache.addAll([...css.matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]));
  } catch {} // без шрифта игра всё равно запустится
}
self.addEventListener('install', e => e.waitUntil(install()));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys =>
  Promise.all(keys.filter(k => k.startsWith('ai-arena-') && k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('message', e => e.data === 'update' && self.skipWaiting());
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreVary: true })) || fetch(e.request)));
});
