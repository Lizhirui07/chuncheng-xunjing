'use strict'
// 春城寻境 · 离线缓存。修改资源后请更新 VERSION，让旧缓存自动失效。
const VERSION = 'v1.18.0'
const CACHE = 'chuncheng-xunjing-' + VERSION

const SHELL = [
  './', './index.html', './style.css', './app.js', './data.js', './photos.js', './icons.js',
  './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png',
  './apple-touch-icon.png', './app.ico', './download.html', './ChunchengXunjing.lnk', './cr-summer.jpg', './cr-winter.jpg'
]
const ART = [
  'atlas', 'brand', 'portrait', 'park', 'garden', 'panorama',
  'motif0', 'motif1', 'motif2', 'motif3',
  'lake0', 'lake1', 'lake2', 'lake3',
  'C01', 'C02', 'C03', 'C04', 'C05', 'C06', 'C07', 'C08', 'C09', 'C10',
  'C11', 'C12', 'C13', 'C14', 'C15', 'C16', 'C17', 'C18', 'C19', 'C20'
].map(n => './' + n + '.webp')
const PARK = Array.from({ length: 19 }, (_, i) => './gen-park/park-C' + String(i + 2).padStart(2, '0') + '.jpg')

// 缩略图先缓存，原图在浏览时按需缓存
async function photoThumbs() {
  try {
    const res = await fetch('./photos.js', { cache: 'no-store' })
    const text = await res.text()
    return [...text.matchAll(/th:\s*'([^']+)'/g)].map(m => m[1])
  } catch (error) {
    return []
  }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    await Promise.allSettled([...SHELL, ...ART, ...PARK].map(url => cache.add(url)))
    const thumbs = await photoThumbs()
    await Promise.allSettled(thumbs.map(url => cache.add(url)))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    await self.clients.claim()
  })())
})

self.addEventListener('message', event => {
  if (event.data === 'skip-waiting') self.skipWaiting()
})

const isArt = path => /\.(?:webp|png|ico|jpg|jpeg|svg)$/i.test(path)
const isCode = path => /\.(?:js|css|json|webmanifest)$/i.test(path) || path.endsWith('/')

async function networkFirst(request, fallback) {
  const cache = await caches.open(CACHE)
  try {
    const response = await fetch(request)
    if (response && response.ok) cache.put(request, response.clone())
    return response
  } catch (error) {
    const hit = await cache.match(request, { ignoreSearch: true }) || (fallback && await cache.match(fallback))
    if (hit) return hit
    throw error
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(request, { ignoreSearch: true })
  if (hit) return hit
  const response = await fetch(request)
  if (response && response.ok) cache.put(request, response.clone())
  return response
}

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, './index.html'))
    return
  }
  if (isArt(url.pathname)) {
    event.respondWith(cacheFirst(request))
    return
  }
  if (isCode(url.pathname)) {
    event.respondWith(networkFirst(request))
  }
})
