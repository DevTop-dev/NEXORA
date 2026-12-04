/* EREZULTE service worker: static cache-first, pages network-first with offline fallback to the last loaded copy.
   Cached pages are wiped on logout (message 'clear'). Never caches /files, /export, /api or POSTs. */
const V = "erz-v1", STATIC = V + "-static", PAGES = V + "-pages";
self.addEventListener("install", e => { e.waitUntil(caches.open(STATIC).then(c => c.addAll(["/static/app.css", "/static/app.js", "/static/charts.js", "/static/theme.js", "/static/logo.svg", "/static/offline.html"])).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => !k.startsWith(V)).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("message", e => { if (e.data === "clear") caches.delete(PAGES); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  if (/^\/(files|export|api|logout|login|reset|forgot)/.test(u.pathname)) return;
  if (u.pathname.startsWith("/static/")) {
    e.respondWith(caches.match(r).then(hit => { const net = fetch(r).then(res => { if (res.ok) caches.open(STATIC).then(c => c.put(r, res.clone())); return res; }).catch(() => hit); return hit || net; }));
    return;
  }
  if (r.mode === "navigate") {
    e.respondWith(new Promise(resolve => {
      let done = false;
      const t = setTimeout(() => caches.match(r).then(h => { if (h && !done) { done = true; resolve(h); } }), 4000);
      fetch(r).then(res => { clearTimeout(t); if (done) return; done = true;
        if (res.ok && res.headers.get("content-type")?.includes("text/html") && !res.redirected) { const cp = res.clone(); caches.open(PAGES).then(c => c.put(r, cp)); }
        resolve(res); })
      .catch(() => { clearTimeout(t); if (done) return; done = true; caches.match(r).then(h => resolve(h || caches.match("/static/offline.html"))); });
    }));
  }
});
