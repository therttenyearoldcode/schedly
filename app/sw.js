// Makes the planner open with no internet. Change the version to force every device to refresh its saved copy.
const CACHE = 'planner-v2';
const SHELL = ['./', 'config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(f => c.add(f).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const keep = (req, res) => {
  if (res && (res.ok || res.type === 'opaque')) {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(req, copy));
  }
  return res;
};

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith('http')) return;

  // The page itself and its settings: newest version when online, saved copy when offline or the network is too slow.
  if (req.mode === 'navigate' || req.url.endsWith('/config.js')) {
    e.respondWith((async () => {
      const saved = (await caches.match(req)) || (req.mode === 'navigate' && await caches.match('./'));
      const fresh = fetch(req).then(res => keep(req, res));
      if (!saved) return fresh;
      const slow = new Promise(done => setTimeout(() => done(saved), 3000));
      return Promise.race([fresh.catch(() => saved), slow]);
    })());
    return;
  }

  // Everything else (icons, fonts, sign-in scripts): saved copy first, refreshed in the background.
  e.respondWith((async () => {
    const saved = await caches.match(req);
    const fresh = fetch(req).then(res => keep(req, res)).catch(() => saved);
    return saved || fresh;
  })());
});
