const CACHE_NAME = "bancafija-shell-v4.9";
const SHELL_ASSETS = [
  "/",
  "/index.html",
  "/dolar.html",
  "/bancos.html",
  "/banco.html",
  "/calculadora.html",
  "/uso-de-datos.html",
  "/legales.html",
  "/contacto.html",
  "/css/styles.css",
  "/js/config.js",
  "/js/ticker.js",
  "/js/app.js",
  "/assets/favicon.svg",
  "/assets/icon-192.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // No interceptar analíticas ni peticiones externas (dolarapi, web3forms, favicons)
  if (url.origin !== self.location.origin || url.pathname.startsWith("/_vercel/")) {
    return;
  }

  // Network-first estricto para datos del BCRA (siempre valores actualizados)
  if (url.pathname.endsWith("bcra_data.json")) {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, clone)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Network-first con respaldo en caché para archivos estáticos
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(request))
  );
});
