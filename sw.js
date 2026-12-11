/* Service worker: сохраняет файлы планера в телефоне, чтобы он открывался без интернета.
   Как работает: если есть интернет — берём свежую версию с сайта (и обновляем сохранённую копию);
   если интернета нет или он очень медленный (дольше 3 секунд) — открываем сохранённую копию.
   Поменяла файлы планера — увеличь номер в CACHE (calm-v8, calm-v9…). */
var CACHE = 'calm-v10';
var FILES = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  // cache: 'reload' — не брать старые файлы из памяти браузера, а скачать заново
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(function (cache) {
    var fromNet = fetch(e.request, { cache: 'no-cache' }).then(function (res) {
      if (res && res.ok) cache.put(e.request, res.clone());
      return res;
    });
    var timeout = new Promise(function (resolve) { setTimeout(resolve, 3000); });
    // Кто первый: сеть или 3 секунды. Не успела сеть — отдаём сохранённое.
    return Promise.race([fromNet, timeout]).then(function (res) {
      return res || cache.match(e.request, { ignoreSearch: true }).then(function (saved) { return saved || fromNet; });
    }, function () {
      return cache.match(e.request, { ignoreSearch: true });
    });
  }));
});
