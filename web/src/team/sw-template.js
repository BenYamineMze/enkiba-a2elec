// Ouverture sans réseau de l'app de l'équipe. Généré au build (voir vite.config.ts) :
// la liste des fichiers et la version viennent du contenu compilé.
const CACHE = 'enkiba-app-__VERSION__'
const FILES = __FILES__

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('enkiba-app-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()))
})

// Mise à jour acceptée par l'utilisateur : jamais au milieu d'une vente
self.addEventListener('message', (event) => { if (event.data === 'update') self.skipWaiting() })

// Photos des articles : gardées à la première vue, pour les revoir sans réseau. Leur nom ne sert qu'une fois
const PHOTOS = 'enkiba-photos'
const MAX_PHOTOS = 600

async function photo(event) {
  const cache = await caches.open(PHOTOS)
  const hit = await cache.match(event.request.url)
  if (hit) return hit
  const res = await fetch(event.request)
  if (res.ok) {
    const copy = res.clone()
    event.waitUntil(cache.put(event.request.url, copy)
      .then(() => cache.keys())
      .then((keys) => Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_PHOTOS)).map((k) => cache.delete(k))))
      .catch(() => undefined)) // stockage plein : la photo reste lue en ligne
  }
  return res
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method === 'GET' && event.request.mode === 'cors' && url.pathname.startsWith('/storage/v1/object/public/products/')) {
    event.respondWith(photo(event))
    return
  }
  // La base n'est jamais mise en cache ici : ses données sont dans IndexedDB
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  const key = event.request.mode === 'navigate' ? '/app/' : url.pathname
  event.respondWith(caches.open(CACHE).then((c) => c.match(key)).then((hit) => hit ?? fetch(event.request)))
})
