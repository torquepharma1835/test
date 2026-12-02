/* Cache only the app shell and public assets. The dashboard manages its own saved reports.
   New versions wait for the user to press Update app, so an open report is not interrupted. */
const VERSION = 'torque-v2'
const SHELL = ['/index.html', '/manifest.webmanifest', '/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/maskable-512.png', '/icons/apple-touch-icon.png']
const publicAsset = url => url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || ['/manifest.webmanifest', '/icon.svg'].includes(url.pathname)
const usable = (response, html = false) => response?.ok && (html ? response.headers.get('content-type')?.includes('text/html') : !response.headers.get('content-type')?.includes('text/html'))

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION)
    // Always read the latest HTML, even when an older worker controls the page.
    const page = await fetch('/index.html', { cache: 'reload' })
    if (!usable(page, true)) throw new Error('App shell unavailable')
    const html = await page.clone().text()
    const assets = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(m => new URL(m[1], self.location.origin)).filter(url => url.origin === self.location.origin && url.pathname.startsWith('/assets/')).map(url => url.href)
    const files = [...new Set([...SHELL.filter(path => path !== '/index.html'), ...assets])]
    await Promise.all(files.map(async path => {
      const response = await fetch(path, { cache: 'reload' })
      if (!usable(response)) throw new Error('App asset unavailable')
      await cache.put(path, response)
    }))
    await cache.put('/index.html', page)
  })())
})
self.addEventListener('message', e => { if (e.data?.type === 'SKIP_WAITING') self.skipWaiting() })
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('torque-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url)
  if (r.method !== 'GET' || u.origin !== self.location.origin || r.headers.has('Authorization') || /^\/(api|auth|health)(\/|$)/.test(u.pathname)) return
  if (r.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(VERSION)
      try {
        const response = await fetch(r)
        if (usable(response, true)) { await cache.put('/index.html', response.clone()); return response }
        return await cache.match('/index.html') || response
      } catch {
        return await cache.match('/index.html') || new Response('Reconnect to open Torque Sales for the first time.', { status: 503, headers: { 'Content-Type': 'text/plain' } })
      }
    })())
    return
  }
  if (!publicAsset(u)) return
  const network = caches.open(VERSION).then(async cache => {
    const response = await fetch(r)
    if (usable(response)) await cache.put(r, response.clone())
    return response
  })
  e.waitUntil(network.catch(() => {}))
  e.respondWith(caches.open(VERSION).then(async cache => await cache.match(r) || network).catch(() => new Response('Asset unavailable offline.', { status: 503 })))
})
