const CACHE_NAME = "mytina-po-m-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./game.js",
  "./manifest.json",
  "./images/myval-pruvodce.jpg",
  "./images/mapa-mytiny.jpg",
  "./images/stanoviste-1.jpg",
  "./images/stanoviste-2.jpg",
  "./images/stanoviste-3.jpg",
  "./images/stanoviste-4.jpg",
  "./images/stanoviste-5.jpg",
  "./images/ikona-1.png",
  "./images/ikona-2.png",
  "./images/ikona-3.png",
  "./images/ikona-4.png",
  "./images/ikona-5.png",
  "./images/ikona-6.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => Promise.allSettled(ASSETS.map((url) => cache.add(url)))),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)),
        ),
      ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  if (e.request.url.includes("script.google.com")) return;
  e.respondWith(
    caches.match(e.request).then((cached) => cached || fetch(e.request)),
  );
});
