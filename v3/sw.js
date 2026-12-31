// Opens from the device's own copy straight away, then refreshes that copy quietly in the background.
const CACHE = 'couchapp-6';
const FILES = ['index.html', 'remote.html', 'setup.html', 'css/base.css', 'css/tv.css', 'css/remote.css', 'js/ui.js', 'js/link.js', 'js/catalog.js', 'js/logos.js', 'js/sky.js', 'js/sync.js', 'js/spotify.js', 'js/players.js', 'js/tv.js', 'js/remote.js',
  'games/kit.js', 'games/hockey.js', 'games/trails.js', 'games/trailbots.js', 'games/tanks.js', 'games/quiz.js', 'games/sketch.js', 'games/scenes.js',
  'vendor/geist.woff2', 'vendor/qr.mjs', 'icons/tv-180.png', 'icons/remote-180.png', 'tv.webmanifest'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^couch(-v|app-)/.test(k) && k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(registration.scope)) return;
  const key = u.origin + (u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname);
  e.respondWith(caches.open(CACHE).then(async c => {
    const have = await c.match(key);
    const fresh = fetch(e.request.mode === 'navigate' ? key : e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(key, r.clone()); return r; });
    if (have) { e.waitUntil(fresh.catch(() => {})); return have; }
    return fresh;
  }));
});
