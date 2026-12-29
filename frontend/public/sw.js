const SHELL_CACHE = "controlaguas-shell-v5";
const ASSET_CACHE = "controlaguas-assets-v5";
const APP_CACHES = [SHELL_CACHE, ASSET_CACHE];
const MAX_ASSET_ENTRIES = 160;
// Lo pesado y de oficina (PDF, planos, SIG con MapLibre) no se guarda de antemano:
// se baja la primera vez que se abre con señal. Lo demás de la app queda listo sin red.
const NO_PRECARGAR = /^(pdf\.worker|pdf-|jspdf|html2canvas|maplibre-gl|PlanosWorkspace)/;
const SHELL_FILES = [
  "/manifest.webmanifest",
  "/icons/icon-192.png?v=2",
  "/icons/icon-512.png?v=2",
  "/icons/apple-touch-icon.png?v=2",
  "/icons/favicon.svg?v=2",
  "/icons/favicon-32.png?v=2",
  "/icons/badge-96.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(cacheAppShell());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("controlaguas-") && !APP_CACHES.includes(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(purgeHtmlAssets)
      .then(() => self.clients.claim())
  );
});

// Un archivo con hash que ya no existía en el servidor se respondía con index.html
// (200): quedaba guardado como si fuera el código y esa pantalla no abría más.
// Lo que sea de /assets/ y venga como HTML se borra al activar esta versión.
const isHtml = (response) => /text\/html/i.test(response?.headers?.get("Content-Type") || "");
const isUsableAsset = (response) => Boolean(response) && response.ok && response.type === "basic" && !isHtml(response);

async function purgeHtmlAssets() {
  for (const name of APP_CACHES) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      if (!new URL(request.url).pathname.startsWith("/assets/")) continue;
      if (isHtml(await cache.match(request))) await cache.delete(request);
    }
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (/^\/(api|uploads|planos-pdf)(\/|$)/.test(url.pathname) || request.headers?.has("Authorization")) return;

  if (request.mode === "navigate") {
    event.respondWith(fetchNavigation(request, event));
    return;
  }

  if (!url.pathname.startsWith("/assets/") && !url.pathname.startsWith("/icons/")) return;
  if (["script", "style", "image", "font"].includes(request.destination)) {
    event.respondWith(fetchAsset(request));
  }
});

// Avisos con la app cerrada (Web Push). El servidor manda { title, body, url, tag }.
// Si la app está a la vista, la campana ya lo muestra y no se repite en el sistema.
self.addEventListener("push", (event) => {
  let aviso = {};
  try {
    aviso = event.data ? event.data.json() : {};
  } catch {
    aviso = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (ventanas.some((ventana) => ventana.focused && ventana.visibilityState === "visible")) return;
    await self.registration.showNotification(aviso.title || "Control Aguas", {
      body: aviso.body || "Tienes un aviso nuevo.",
      icon: "/icons/icon-192.png?v=2",
      // Silueta blanca para la barra de estado de Android; sin ella sale la campana de Chrome.
      badge: "/icons/badge-96.png",
      tag: aviso.tag || undefined,
      // Lo nuevo del mismo lote o reclamo reemplaza a lo anterior, y vuelve a sonar.
      renotify: Boolean(aviso.tag),
      lang: "es",
      timestamp: Date.now(),
      data: { url: aviso.url || "/" }
    });
  })());
});

// Tocar el aviso enfoca la app si ya está abierta (y la lleva a la pantalla del aviso)
// o la abre en esa dirección.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = new URL(event.notification.data?.url || "/", self.location.origin);
  const url = destino.origin === self.location.origin ? destino.href : self.location.origin + "/";
  event.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const app = ventanas.find((ventana) => new URL(ventana.url).origin === self.location.origin);
    if (app) {
      const enfocada = await app.focus().catch(() => app);
      (enfocada || app).postMessage({ type: "controlaguas:abrir-aviso", url });
      return;
    }
    await self.clients.openWindow(url);
  })());
});

async function cacheAppShell() {
  const response = await fetch("/", { cache: "reload" });
  if (!response.ok) throw new Error("No fue posible guardar la app para uso sin conexión.");
  const switched = await precacheAndSwitch(await response.text());
  // Sin una copia completa, la instalación falla y sigue la versión anterior (si la hay).
  if (!switched && (await caches.match("/"))) throw new Error("La versión nueva no quedó completa en el celular.");
  await self.skipWaiting();
}

// Una versión nueva se guarda de una en una: dos guardados a la vez (dos despliegues
// seguidos) se borraban los archivos el uno al otro.
let precacheQueue = Promise.resolve(false);
const queuePrecache = (html) => {
  precacheQueue = precacheQueue.catch(() => false).then(() => precacheAndSwitch(html));
  return precacheQueue;
};

// Guarda todo lo que la versión publicada necesita para abrir sin red: el arranque y
// también los módulos que se cargan al entrar a cada pantalla (import() dinámico).
// Se repite cuando llega un index.html nuevo, porque cada despliegue cambia los
// nombres con hash sin cambiar este archivo.
// Solo cuando todos sus archivos quedaron guardados, el index.html nuevo reemplaza al
// anterior y se borra lo de versiones viejas. Si la descarga se corta (poca señal, el
// celular se apaga), la copia anterior queda intacta y sigue abriendo sin red; el
// próximo uso con señal completa lo que falte.
async function precacheAndSwitch(html) {
  const cache = await caches.open(SHELL_CACHE);
  const entryAssets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((match) => new URL(match[1], self.location.origin))
    .filter((url) => url.origin === self.location.origin && url.pathname.startsWith("/assets/"));
  const visitedAssets = new Set();

  await Promise.all([
    ...SHELL_FILES.map((url) => cacheAsset(cache, url, visitedAssets)),
    ...entryAssets.map((url) => cacheAsset(cache, url.href, visitedAssets))
  ]);

  const required = [...visitedAssets].filter((href) => new URL(href).pathname.startsWith("/assets/"));
  const present = await Promise.all(required.map(async (href) => {
    const stored = await cache.match(href);
    return Boolean(stored) && !isHtml(stored);
  }));
  if (!entryAssets.length || present.includes(false)) return false;

  await cache.put("/", new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" }
  }));

  const keys = await cache.keys();
  await Promise.all(keys
    .filter((request) => new URL(request.url).pathname.startsWith("/assets/") && !visitedAssets.has(request.url))
    .map((request) => cache.delete(request)));
  return true;
}

const assetReferences = (source, isScript) => isScript
  // Importaciones estáticas, import("./x.js") y la lista de dependencias de Vite ("assets/x.css").
  ? [...source.matchAll(/["'`]((?:\.\.?\/|\/?assets\/)[\w.@~-]+\.(?:js|css|woff2?|webp|png|svg))["'`]/g)].map((match) => match[1])
  : [...source.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((match) => match[1]);

async function cacheAsset(cache, url, visitedAssets) {
  const assetUrl = new URL(url, self.location.origin);
  if (visitedAssets.has(assetUrl.href)) return;
  if (assetUrl.pathname.startsWith("/assets/") && NO_PRECARGAR.test(assetUrl.pathname.slice("/assets/".length))) return;
  visitedAssets.add(assetUrl.href);

  try {
    // Lo ya guardado no se vuelve a bajar: solo se lee para seguir sus dependencias.
    let response = await cache.match(assetUrl.href);
    const stored = Boolean(response);
    // Lo que la pantalla ya bajó al usarse no se descarga dos veces.
    if (response && isHtml(response)) {
      await cache.delete(assetUrl.href);
      response = null;
    }
    if (!response) {
      const used = await (await caches.open(ASSET_CACHE)).match(assetUrl.href);
      response = isUsableAsset(used) ? used : null;
    }
    if (!response) {
      response = await fetch(assetUrl.href);
      if (!isUsableAsset(response)) return;
    }

    const isScript = assetUrl.pathname.endsWith(".js");
    const isStyle = assetUrl.pathname.endsWith(".css");
    const source = isScript || isStyle ? await response.clone().text() : "";
    const dependencies = (isScript || isStyle ? assetReferences(source, isScript) : []).flatMap((reference) => {
      try {
        // Las rutas "assets/x" de Vite son desde la raíz; las "./x" desde el propio archivo.
        const dependency = /^assets\//.test(reference) ? new URL(`/${reference}`, self.location.origin) : new URL(reference, assetUrl);
        return dependency.origin === self.location.origin &&
          (dependency.pathname.startsWith("/assets/") || dependency.pathname.startsWith("/icons/"))
          ? [dependency.href]
          : [];
      } catch {
        return [];
      }
    });

    if (!stored) await cache.put(assetUrl.href, response);
    await Promise.all(dependencies.map((dependency) => cacheAsset(cache, dependency, visitedAssets)));
  } catch {
    // Los recursos opcionales se guardan al cargarse cuando vuelve la conexión.
  }
}

// Con poca señal (barras pero sin datos) la red puede tardar minutos en fallar y la
// pantalla quedaba en blanco esperando. Si hay copia guardada, se espera a la red solo
// NAVIGATION_TIMEOUT_MS; después abre la copia y la red sigue en segundo plano.
const NAVIGATION_TIMEOUT_MS = 3500;

async function fetchNavigation(request, event) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match("/");
  let precache = Promise.resolve();

  const network = fetch(request).then(async (response) => {
    if (response.ok && !/private|no-store/i.test(response.headers.get("Cache-Control") || "")) {
      const html = await response.clone().text();
      const current = await cache.match("/");
      // Versión nueva publicada: guarda sus archivos y, al tenerlos todos, la deja
      // como copia para el próximo uso sin señal.
      if (!current || (await current.text()) !== html) precache = queuePrecache(html).catch(() => false);
    }
    return response;
  });
  event.waitUntil(network.then(() => precache, () => {}));

  if (!cached) return network.catch(() => Response.error());

  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NAVIGATION_TIMEOUT_MS));
  try {
    const response = await Promise.race([network, timeout]);
    // Un 502/503 (servidor reiniciando) tampoco debe dejar al técnico sin app.
    if (response && response.status < 500) return response;
  } catch {
    // Sin red: se usa la copia guardada.
  }
  return cached;
}

async function fetchAsset(request) {
  const cache = await caches.open(ASSET_CACHE);
  const shell = await caches.open(SHELL_CACHE);
  const findCached = async () => (await cache.match(request)) || (await shell.match(request));

  // Los iconos no llevan hash: se piden a la red y la copia guardada solo cubre el modo sin conexión.
  if (new URL(request.url).pathname.startsWith("/icons/")) {
    try {
      const response = await fetch(request);
      if (isUsableAsset(response)) await cache.put(request, response.clone());
      return response;
    } catch {
      return (await findCached()) || Response.error();
    }
  }

  const cached = await findCached();
  if (cached && !isHtml(cached)) return cached;

  const response = await fetch(request);
  if (isUsableAsset(response)) {
    await cache.put(request, response.clone());
    await trimAssetCache(cache);
  }
  return response;
}

// Cada versión publicada trae archivos con hash nuevo; se descartan los más antiguos para no crecer sin límite.
async function trimAssetCache(cache) {
  const keys = await cache.keys();
  const excess = keys.length - MAX_ASSET_ENTRIES;
  if (excess > 0) await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
}
