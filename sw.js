// Service worker: makes the app open and work with no internet.
// When you publish a new version, change VERSION so phones fetch the update.
// Only old app-shell caches are removed; the library's device copies are kept.
const VERSION = 'css-prep-v3.0.0-ui';
const SHELL = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './js/app.js?v=3ui', './js/data.js?v=3ui', './js/db.js?v=3ui', './js/logic.js?v=3ui', './js/sync.js?v=3ui', './js/practice.js?v=3ui', './js/qbank.js?v=3ui', './js/mock.js?v=3ui', './js/revision.js?v=3ui', './js/english.js?v=3ui', './js/ai.js?v=3ui', './js/library.js?v=3ui', './js/chat.js?v=3ui', './js/feed.js?v=3ui',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('css-prep-v') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Never cache Supabase (live sync) or Gemini API calls
  if (url.hostname.endsWith('supabase.co') || url.hostname.endsWith('googleapis.com')) return;
  // App files: network first (get updates), fall back to cache when offline
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(req, { cache: 'no-cache' }).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return res; })
        .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
    );
    return;
  }
  // Sync library from CDN: cache first
  if (url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return res; })));
  }
});
