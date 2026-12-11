// Service worker de la caja: hace que la app ABRA sin internet (Issue #13).
// - Páginas (navegación): red primero; sin red, la copia guardada de index.html.
// - /assets/* (JS/CSS con hash), íconos y manifest: caché primero.
// - Las llamadas a la API van a otro origen (Render): NO se tocan; de eso se
//   encarga la cola de ventas de la app (src/cola.ts).
// Al cambiar este archivo, sube la versión para que se borren las cachés viejas.

const CACHE = 'caja-v2'
// Los JS/CSS llegan con "Vary: Origin" y el navegador los pide con cabecera Origin
// (crossorigin): sin ignoreVary la copia guardada no coincide y sin red no carga.
const SIN_VARY = { ignoreVary: true }
const BASE = ['/', '/index.html', '/manifest.webmanifest', '/icono.svg', '/icono-192.png', '/icono-512.png']

// Guarda index.html y también los JS/CSS que enlaza: en la primera visita ya
// se descargaron antes de que existiera el service worker.
async function precargar() {
  const cache = await caches.open(CACHE)
  await cache.addAll(BASE)
  const html = await (await cache.match('/index.html', SIN_VARY)).text()
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1])
  await cache.addAll(assets)
}

self.addEventListener('install', (event) => {
  event.waitUntil(precargar().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  )
})

async function redPrimero(request) {
  const cache = await caches.open(CACHE)
  try {
    const respuesta = await fetch(request)
    if (respuesta.ok) cache.put('/index.html', respuesta.clone())
    return respuesta
  } catch {
    return (await cache.match('/index.html', SIN_VARY)) || Response.error()
  }
}

async function cachePrimero(request) {
  const cache = await caches.open(CACHE)
  const guardada = await cache.match(request, SIN_VARY)
  if (guardada) return guardada
  const respuesta = await fetch(request)
  if (respuesta.ok) cache.put(request, respuesta.clone())
  return respuesta
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(redPrimero(request))
  } else if (
    url.pathname.startsWith('/assets/') ||
    /\.(png|svg|ico|webmanifest|woff2?)$/.test(url.pathname)
  ) {
    event.respondWith(cachePrimero(request))
  }
})
