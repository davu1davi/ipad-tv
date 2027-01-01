// Opens from the device's own copy straight away. A new release is fetched as one complete set, then every open Couch page reloads into it.
// Bump the number here and VERSION in js/ui.js with each release.
const CACHE = 'couchapp-38';
const FILES = ['index.html', 'remote.html', 'setup.html', 'css/base.css', 'css/tv.css', 'css/remote.css', 'js/ui.js', 'js/link.js', 'js/catalog.js', 'js/logos.js', 'js/sky.js', 'js/sync.js', 'js/spotify.js', 'js/players.js', 'js/speaker.js', 'js/tv.js', 'js/remote.js',
  'games/kit.js', 'games/hockey.js', 'games/trails.js', 'games/trailbots.js', 'games/tanks.js', 'games/quiz.js', 'games/sketch.js', 'games/race.js', 'games/jump.js', 'games/bricks.js', 'games/four.js', 'games/words.js', 'games/rather.js', 'games/scenes.js',
  'vendor/geist.woff2', 'vendor/qr.mjs', 'icons/grain.png', 'icons/tv-180.png', 'icons/remote-180.png', 'tv.webmanifest'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); }); // past the browser's own ten-minute copy
self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => /^couch(-v|app-)/.test(k) && k !== CACHE);
  await Promise.all(old.map(k => caches.delete(k))); await clients.claim();
  if (old.length) for (const c of await clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => c.postMessage('reload'));
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(registration.scope)) return;
  const key = u.origin + (u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname);
  e.respondWith(caches.open(CACHE).then(async c => await c.match(key) || fetch(e.request).then(r => { if (r.ok && r.status === 200 && e.request.mode !== 'navigate') c.put(key, r.clone()); return r; })));
});
