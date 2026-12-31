/* Service worker simples: guarda os arquivos do jogo para funcionar offline. */
const CACHE = "adivinha-testa-v11";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./editor.css",
  "./games.css",
  "./app.js",
  "./data.js",
  "./party-data.js",
  "./store.js",
  "./editor.js",
  "./games.js",
  "./manifest.webmanifest",
  "./icon.svg",
  "./icon-180.png",
  "./icon-192.png",
  "./icon-512.png",
  "./img/logo.webp",
  "./img/bg.webp",
  "./img/cat-desenhos.webp",
  "./img/cat-herois.webp",
  "./img/cat-animais.webp",
  "./img/cat-futebol.webp",
  "./img/cat-filmes.webp",
  "./img/cat-games.webp",
  "./img/cat-profissoes.webp",
  "./img/cat-objetos.webp",
];

self.addEventListener("install", (event) => {
  // cache: "reload" pula o cache HTTP do navegador: a versão nova nunca guarda arquivos antigos.
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  // Só arquivos do próprio jogo. Outras origens (ex.: query.wikidata.org) passam direto, sem cache.
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === "basic") {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => {
          if (req.mode === "navigate") return caches.match("./index.html");
          return undefined;
        });
      // Cache primeiro (rápido/offline); atualiza em segundo plano.
      return cached || network.then((res) => res || Response.error());
    })
  );
});
