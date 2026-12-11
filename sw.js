const VERSION = 'tori-v0.44';
const SOUND_CACHE = 'tori-sounds';   // sound packs, kept across app versions
const SHELL = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'js/app.js', 'js/song.js', 'js/gm.js', 'js/synth.js', 'js/player.js', 'js/pianoroll.js', 'js/midi.js', 'js/store.js', 'js/extra.js', 'js/version.js', 'js/packs.js', 'js/vendor/spessa.js', 'js/vendor/spessasynth_processor.min.js', 'js/vendor/spessa-core.js', 'js/vendor/lame.min.js', 'js/render-worker.js', 'js/patterns.js', 'js/demo.js', 'js/keepalive.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  // fetch fresh copies (skip the HTTP cache) so a new version never mixes with old files
  e.waitUntil(caches.open(VERSION)
    .then(c => Promise.all(SHELL.map(u => fetch(u, { cache: 'reload' }).then(r => { if (r.ok) return c.put(u, r); }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== SOUND_CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

function timeout(ms) { return new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)); }

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // sound packs: from the device once downloaded; the download itself goes straight to the network
  if (url.pathname.includes('/sounds/')) {
    e.respondWith(caches.open(SOUND_CACHE).then(c => c.match(req, { ignoreSearch: true })).then(hit => hit || fetch(req)));
    return;
  }
  // app files: network first (always newest version), cache when offline or slow
  e.respondWith(caches.open(VERSION).then(async c => {
    try {
      const res = await Promise.race([fetch(req, { cache: 'no-cache' }), timeout(4000)]);
      if (res.ok) c.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  }));
});
