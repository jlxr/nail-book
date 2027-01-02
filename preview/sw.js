/* Nail Book offline cache. Same-site files only; nothing is sent anywhere.
   Online, every file is checked with the site each time (so an update shows on the next open);
   offline, the copy on the phone is used. Her visits are never in this cache, and no update touches them. */
var VERSION = '2027.01.02-9';
var CACHE = 'nail-book-' + VERSION;
var FILES = ['./', 'index.html', 'styles.css', 'parse.js', 'model.js', 'app.js'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  var url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Icons, the manifest and the version check go straight to the site.
  if (/\/icons\/|manifest\.webmanifest$|version\.json$/.test(url.pathname)) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    // 'no-cache' asks the site whether the file changed (a tiny check when it hasn't),
    // so the phone's browser cache can never hand back an old file while online.
    var fresh = req.mode === 'navigate' ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(req, { cache: 'no-cache' });
    return fetch(fresh).then(function (res) {
      if (res && res.ok) c.put(req, res.clone());
      return res;
    }).catch(function () {
      return c.match(req, { ignoreSearch: true }).then(function (hit) { return hit || c.match('index.html'); });
    });
  }));
});
