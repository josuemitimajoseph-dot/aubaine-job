/**
 * Service Worker AUBAINE JOB — cache applicatif et page hors-ligne.
 *
 * Stratégies :
 * - navigations (HTML) : réseau d'abord, puis coquille applicative en cache, puis /offline.html ;
 * - assets versionnés /assets/* : cache d'abord (noms hachés par Vite) ;
 * - autres fichiers same-origin (icônes, manifeste, guide) : réseau puis cache ;
 * - /api/*, /sw.js, requêtes non-GET et requêtes cross-origin (Supabase, Google) : jamais interceptés.
 *
 * Aucune donnée utilisateur n'est mise en cache par le Service Worker : seuls les fichiers
 * statiques de l'application et la page HTML publique le sont.
 */
"use strict";

const CACHE_VERSION = "aubaine-job-shell-v1";
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const ASSET_CACHE = `${CACHE_VERSION}-assets`;
const OFFLINE_URL = "/offline.html";
const PRECACHE_URLS = [
  "/",
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/aubaine-service-mark.png",
  "/aubaine-service-mark.svg",
  "/favicon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await Promise.all(PRECACHE_URLS.map(async (url) => {
      try {
        const response = await fetch(new Request(new URL(url, self.location.origin), { cache: "reload" }));
        if (isCacheable(response)) await cache.put(url, response);
      } catch {
        // Ressource facultative : le reste du cache reste utilisable.
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((key) => !key.startsWith(CACHE_VERSION)).map((key) => caches.delete(key)),
    );
    await self.clients.claim();
  })());
});

function isCacheable(response) {
  return Boolean(response) && response.ok && response.type === "basic";
}

function offlineFallback() {
  return new Response("Hors ligne", {
    status: 503,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request);
        if (isCacheable(fresh)) {
          const cache = await caches.open(SHELL_CACHE);
          await cache.put("/", fresh.clone());
        }
        return fresh;
      } catch {
        const cache = await caches.open(SHELL_CACHE);
        const cached = (await cache.match("/")) || (await cache.match(request)) || (await cache.match(OFFLINE_URL));
        return cached || offlineFallback();
      }
    })());
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith((async () => {
      const cache = await caches.open(ASSET_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const fresh = await fetch(request);
        if (isCacheable(fresh)) await cache.put(request, fresh.clone());
        return fresh;
      } catch {
        return offlineFallback();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(SHELL_CACHE);
    try {
      const fresh = await fetch(request);
      if (isCacheable(fresh)) await cache.put(request, fresh.clone());
      return fresh;
    } catch {
      const cached = await cache.match(request);
      return cached || offlineFallback();
    }
  })());
});
