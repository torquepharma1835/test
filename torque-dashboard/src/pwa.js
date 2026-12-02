import { useEffect, useState } from 'react'

/* ---------- theme (also colours the phone's status bar) ---------- */
const BAR = { light: '#F6FBFF', dark: '#071426' }
const paint = t => { document.documentElement.dataset.theme = t; document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[t] || BAR.light) }
export function initTheme() { let t = 'light'; try { t = localStorage.getItem('theme') || 'light' } catch { /* ignore */ } paint(t) }
export function applyTheme(t) { paint(t); try { localStorage.setItem('theme', t) } catch { /* ignore */ } }

/* ---------- install as an app ---------- */
let deferred = null
let waitingWorker = null, reloadOnUpdate = false
const subs = new Set(), notify = () => subs.forEach(f => f())
/* the browser fires this early, so it is caught here, before any screen exists */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; notify() })
window.addEventListener('appinstalled', () => { deferred = null; notify() })
window.addEventListener('online', notify)
window.addEventListener('offline', notify)

export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const installPlatform = () => isIOS() ? 'ios' : /android/i.test(navigator.userAgent) ? 'android' : 'desktop'

export function useInstall() {
  const [, tick] = useState(0)
  useEffect(() => { const f = () => tick(x => x + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  const standalone = isStandalone()
  return {
    canPrompt: !!deferred && !standalone, ios: isIOS() && !standalone, standalone, platform: installPlatform(),
    install: async () => {
      const prompt = deferred
      if (!prompt) return 'unavailable'
      deferred = null; notify()
      try { await prompt.prompt(); return (await prompt.userChoice).outcome }
      catch { return 'unavailable' }
      finally { notify() }
    },
  }
}

export function useAppStatus() {
  const [, tick] = useState(0)
  useEffect(() => { const f = () => tick(x => x + 1); subs.add(f); return () => subs.delete(f) }, [])
  return {
    online: navigator.onLine !== false, updateReady: !!waitingWorker,
    update: () => { if (!waitingWorker || navigator.onLine === false) return; reloadOnUpdate = true; waitingWorker.postMessage({ type: 'SKIP_WAITING' }) },
  }
}

/* ---------- offline support: only in the real (built) site ---------- */
export function registerWorker() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadOnUpdate) { reloadOnUpdate = false; window.location.reload() }
  })
  const register = async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      const ready = () => { waitingWorker = navigator.serviceWorker.controller ? registration.waiting : null; notify() }
      ready()
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing
        worker?.addEventListener('statechange', () => { if (worker.state === 'installed') ready() })
      })
      const check = () => { if (navigator.onLine !== false && document.visibilityState !== 'hidden') registration.update().catch(() => {}) }
      document.addEventListener('visibilitychange', check)
      window.addEventListener('online', check)
    } catch { /* the website remains usable when a browser cannot register a worker */ }
  }
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
}
