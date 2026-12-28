/** Keeps a full copy of the app on the phone, so it opens with no connection. */
const VERSION = '210b721c70ec';
const FILES = [
  "./",
  "manifest.webmanifest",
  "css/app.css",
  "css/forms.css",
  "css/intro.css",
  "css/lock.css",
  "css/motion.css",
  "css/scene.css",
  "fonts/anybody-latin-standard-normal.woff2",
  "fonts/onest-latin-wght-normal.woff2",
  "icons/add-96.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png",
  "icons/tab-96.png",
  "js/actions.js",
  "js/app-lock.js",
  "js/app.js",
  "js/backup.js",
  "js/budget.js",
  "js/compare.js",
  "js/dates.js",
  "js/device.js",
  "js/dom.js",
  "js/errors.js",
  "js/export.js",
  "js/fingerprint.js",
  "js/forms/entry-form.js",
  "js/forms/month-form.js",
  "js/forms/setup-forms.js",
  "js/forms/sheet.js",
  "js/intro.js",
  "js/lock-screen.js",
  "js/lock.js",
  "js/log.js",
  "js/money.js",
  "js/motion/flip.js",
  "js/motion/motion.js",
  "js/motion/screens.js",
  "js/motion/sheet-drag.js",
  "js/motion/swipe.js",
  "js/payday.js",
  "js/scene/bubbles.js",
  "js/scene/moon-shape.js",
  "js/scene/moon.js",
  "js/scene/scene.js",
  "js/scene/sea.js",
  "js/scene/water.js",
  "js/scene/world.js",
  "js/state.js",
  "js/store.js",
  "js/views/compare.js",
  "js/views/home.js",
  "js/views/lists.js",
  "js/views/parts.js",
  "js/views/setup.js"
];
const CACHE = `duit-bulan-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(
    FILES.map((file) => new Request(file, { cache: 'reload' })),
  )));
});

self.addEventListener('activate', (event) => {
  const removeOldCopies = async () => {
    const names = await caches.keys();
    const old = names.filter((name) => name.startsWith('duit-bulan-') && name !== CACHE);
    await Promise.all(old.map((name) => caches.delete(name)));
    await self.clients.claim();
  };
  event.waitUntil(removeOldCopies());
});

self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const wanted = request.mode === 'navigate' ? './' : request;
  const answer = async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(wanted, { ignoreSearch: true })) ?? fetch(request);
  };
  event.respondWith(answer());
});
