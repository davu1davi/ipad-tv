// Couch moved into v3/. This retires the offline copy of the first version.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('couch-v')).map(k => caches.delete(k)))).then(() => self.registration.unregister())));
