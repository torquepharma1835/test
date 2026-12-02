import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const workerSource = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8')
function worker() {
  const origin = 'https://dashboard.test', listeners = {}, stores = new Map(), requests = []
  const key = request => new URL(typeof request === 'string' ? request : request.url, origin).href
  const cacheFor = name => {
    if (!stores.has(name)) stores.set(name, new Map())
    const data = stores.get(name)
    return { put: async (request, response) => data.set(key(request), response.clone()), match: async request => data.get(key(request))?.clone() }
  }
  let offline = false, navigationStatus = 200, skipped = 0
  const fetch = async request => {
    const url = key(request)
    requests.push(url)
    if (offline) throw new Error('offline')
    if (url.endsWith('/index.html') || request.mode === 'navigate') return new Response('<html><script src="/assets/app-abc.js"></script><link rel="stylesheet" href="/assets/app-abc.css"></html>', { status: navigationStatus, headers: { 'Content-Type': 'text/html' } })
    return new Response('asset', { headers: { 'Content-Type': url.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' } })
  }
  vm.runInNewContext(workerSource, { URL, Response, fetch, caches: { open: async name => cacheFor(name), keys: async () => [...stores.keys()], delete: async name => stores.delete(name) }, self: { location: { origin }, addEventListener: (name, listener) => { listeners[name] = listener }, skipWaiting: () => { skipped++ }, clients: { claim: async () => {} } } })
  const event = async (name, data = {}) => {
    const waiting = [], e = { ...data, waitUntil: p => waiting.push(p), respondWith: p => { e.answer = p } }
    listeners[name](e)
    const response = e.answer && await e.answer
    await Promise.all(waiting)
    return response
  }
  const request = (path, extra = {}) => ({ url: new URL(path, origin).href, method: 'GET', mode: 'cors', headers: new Headers(), ...extra })
  return { event, request, stores, requests, cacheFor, offline: value => { offline = value }, status: value => { navigationStatus = value }, skipped: () => skipped }
}

test('offline reopening has the HTML, built scripts, styles and icons; server errors do not replace the saved shell', async () => {
  const w = worker()
  await w.event('install')
  assert.ok(w.requests.some(url => url.endsWith('/assets/app-abc.js')))
  assert.ok(w.requests.some(url => url.endsWith('/assets/app-abc.css')))
  assert.ok(w.requests.some(url => url.endsWith('/icons/icon-192.png')))
  w.status(503)
  assert.equal((await w.event('fetch', { request: w.request('/', { mode: 'navigate' }) })).status, 200)
  w.offline(true)
  const page = await w.event('fetch', { request: w.request('/', { mode: 'navigate' }) })
  assert.ok((await page.text()).includes('app-abc.js'))
  assert.equal(await (await w.event('fetch', { request: w.request('/assets/app-abc.js') })).text(), 'asset')
  assert.equal(await (await w.event('fetch', { request: w.request('/assets/app-abc.css') })).text(), 'asset')
  const fresh = worker()
  fresh.offline(true)
  assert.equal((await fresh.event('fetch', { request: fresh.request('/', { mode: 'navigate' }) })).status, 503)
})

test('worker bypasses authentication, API calls, writes and other origins; updates require an explicit message', async () => {
  const w = worker()
  for (const request of [w.request('/api/v1/sales'), w.request('/auth/microsoft/callback', { mode: 'navigate' }), w.request('/health'), w.request('/assets/private.js', { headers: new Headers({ Authorization: 'Bearer example' }) }), w.request('/assets/file.js', { method: 'POST' }), w.request('https://api.test/sales'), w.request('/uploads/customer.pdf')]) {
    assert.equal(await w.event('fetch', { request }), undefined)
  }
  assert.equal(w.requests.length, 0)
  await w.cacheFor('other-app').put('/keep', new Response('keep'))
  await w.cacheFor('torque-v1').put('/old', new Response('old'))
  await w.event('install')
  assert.equal(w.skipped(), 0)
  await w.event('activate')
  assert.ok(w.stores.has('other-app'))
  assert.equal(w.stores.has('torque-v1'), false)
  await w.event('message', { data: { type: 'SKIP_WAITING' } })
  assert.equal(w.skipped(), 1)
})

test('install prompts are single use, platform detection supports iPads and updates reload only on user request', async () => {
  const originals = Object.fromEntries(['window', 'document', 'navigator'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]))
  const listeners = {}, workerListeners = {}, sent = [], registered = []
  let reloads = 0
  const waiting = { postMessage: message => sent.push(message) }
  const registration = { waiting, addEventListener: () => {}, update: async () => {} }
  const navigator = { userAgent: 'Android Chrome', platform: 'Linux', maxTouchPoints: 1, onLine: true, serviceWorker: { controller: {}, addEventListener: (name, fn) => { workerListeners[name] = fn }, register: async (...args) => { registered.push(args); return registration } } }
  const window = { navigator, matchMedia: () => ({ matches: false }), addEventListener: (name, fn) => { listeners[name] = fn }, location: { reload: () => { reloads++ } } }
  const document = { readyState: 'complete', visibilityState: 'visible', addEventListener: () => {} }
  for (const [k, value] of Object.entries({ window, navigator, document })) Object.defineProperty(globalThis, k, { configurable: true, writable: true, value })
  try {
    const source = (await readFile(new URL('../src/pwa.js', import.meta.url), 'utf8')).replace("import { useEffect, useState } from 'react'", 'const useState = () => [0, () => {}]; const useEffect = () => {};').replaceAll('import.meta.env.PROD', 'true')
    const pwa = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))
    assert.equal(pwa.installPlatform(), 'android')
    navigator.userAgent = 'Macintosh'; navigator.platform = 'MacIntel'; navigator.maxTouchPoints = 5
    assert.equal(pwa.installPlatform(), 'ios')
    navigator.userAgent = 'Windows'; navigator.platform = 'Win32'; navigator.maxTouchPoints = 0
    assert.equal(pwa.installPlatform(), 'desktop')
    let prompts = 0, prevented = false
    listeners.beforeinstallprompt({ preventDefault: () => { prevented = true }, prompt: async () => { prompts++ }, userChoice: Promise.resolve({ outcome: 'dismissed' }) })
    assert.equal(prevented, true)
    assert.equal(pwa.useInstall().canPrompt, true)
    assert.equal(await pwa.useInstall().install(), 'dismissed')
    assert.equal(await pwa.useInstall().install(), 'unavailable')
    assert.equal(prompts, 1)
    assert.equal(pwa.useInstall().canPrompt, false)
    window.matchMedia = () => ({ matches: true })
    assert.equal(pwa.useInstall().standalone, true)
    pwa.registerWorker()
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(registered[0][0], '/sw.js')
    assert.deepEqual(registered[0][1], { updateViaCache: 'none' })
    assert.equal(pwa.useAppStatus().updateReady, true)
    workerListeners.controllerchange()
    assert.equal(reloads, 0)
    navigator.onLine = false
    pwa.useAppStatus().update()
    assert.equal(sent.length, 0)
    navigator.onLine = true
    pwa.useAppStatus().update()
    assert.deepEqual(sent, [{ type: 'SKIP_WAITING' }])
    workerListeners.controllerchange()
    assert.equal(reloads, 1)
    workerListeners.controllerchange()
    assert.equal(reloads, 1)
  } finally {
    for (const [k, descriptor] of Object.entries(originals)) descriptor ? Object.defineProperty(globalThis, k, descriptor) : delete globalThis[k]
  }
})

test('dialog focus wraps, Escape closes and focus returns to the opener', async () => {
  const source = await readFile(new URL('../src/ui.jsx', import.meta.url), 'utf8')
  const hook = source.slice(source.indexOf('export function useDialogFocus'), source.indexOf('export class Boundary')).replace('export function', 'function')
  const listeners = {}, document = { body: { style: { overflow: 'auto' } }, addEventListener: (name, fn) => { listeners[name] = fn }, removeEventListener: name => { delete listeners[name] } }
  const element = () => ({ focus() { document.activeElement = this }, getClientRects: () => [1] })
  const opener = element(), first = element(), last = element()
  document.activeElement = opener
  let cleanup, closed = false
  const dialog = { querySelectorAll: () => [first, last], contains: el => [first, last].includes(el), focus: () => {} }
  const context = { document, requestAnimationFrame: fn => { fn(); return 1 }, cancelAnimationFrame: () => {}, useEffect: fn => { cleanup = fn() }, ref: { current: dialog }, close: () => { closed = true } }
  vm.runInNewContext(hook + '\nuseDialogFocus(ref, true, close)', context)
  assert.equal(document.body.style.overflow, 'hidden')
  assert.equal(document.activeElement, first)
  listeners.keydown({ key: 'Tab', shiftKey: true, preventDefault: () => {} })
  assert.equal(document.activeElement, last)
  listeners.keydown({ key: 'Tab', shiftKey: false, preventDefault: () => {} })
  assert.equal(document.activeElement, first)
  listeners.keydown({ key: 'Escape', preventDefault: () => {} })
  assert.equal(closed, true)
  cleanup()
  assert.equal(document.activeElement, opener)
  assert.equal(document.body.style.overflow, 'auto')
})
