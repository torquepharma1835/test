import { api } from './api'

/* Saved copies of every screen's data, so a screen opens at once (and after a page refresh too) and then updates itself in the background.
   Copies are kept per signed-in person and are wiped when that person signs out. */
const mem = new Map(), fresh = new Map(), inflight = new Map(), bus = new EventTarget()
let scope = 'anon', timer = null
export const setScope = id => { if (String(id) !== scope) { scope = String(id); fresh.clear() } }
const K = key => 'sd2:' + scope + ':' + key   // sd2: = data shapes of backend v52 (older saved copies are ignored and removed)
const ping = () => { if (timer) return; timer = setTimeout(() => { timer = null; bus.dispatchEvent(new Event('fresh')) }, 1500) }
/* Refresh button: forget the 20 second memory and tell every open screen to read again */
export const refreshAll = () => { fresh.clear(); bus.dispatchEvent(new Event('refresh')) }
export const onRefresh = fn => { bus.addEventListener('refresh', fn); return () => bus.removeEventListener('refresh', fn) }
export const onFresh = fn => { bus.addEventListener('fresh', fn); return () => bus.removeEventListener('fresh', fn) }

export function getCached(key) {
  const k = K(key)
  if (mem.has(k)) return mem.get(k)
  try { const raw = localStorage.getItem(k); if (raw) { const v = JSON.parse(raw); mem.set(k, v); return v } } catch { /* ignore */ }
}
export function putCached(key, data) {
  const k = K(key), v = { t: Date.now(), data }
  mem.set(k, v)
  try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage full: the copy in memory still works */ }
  ping()
}
export function removeCached(key) {
  mem.delete(K(key))
  fresh.clear()
  try { localStorage.removeItem(K(key)) } catch { /* private mode */ }
}
export function clearCache() {
  mem.clear(); fresh.clear(); inflight.clear()
  try { Object.keys(localStorage).filter(k => k.startsWith('sd:') || k.startsWith('sd2:')).forEach(k => localStorage.removeItem(k)) } catch { /* ignore */ }
}

/* one request at a time per address, plus a 20 second memory: screens that ask for the same thing share a single call */
export function fetchOnce(path, ttl = 20000, { retainOnError = true } = {}) {
  const hit = fresh.get(path)
  if (hit && Date.now() - hit.t < ttl) return Promise.resolve(hit.v)
  const requestScope = scope, key = 'api:' + path
  const p = inflight.get(path) || api(path).then(v => {
    if (scope === requestScope) {
      fresh.set(path, { t: Date.now(), v })
      putCached(key, v)
    }
    return v
  }, e => {
    if (scope === requestScope) {
      if (e.status === 401 || e.status === 403) removeCached(key)
    }
    throw e
  }).finally(() => { if (inflight.get(path) === p) inflight.delete(path) })
  inflight.set(path, p)
  return retainOnError ? p.catch(e => {
    if (scope === requestScope && e.status !== 401 && e.status !== 403) {
      const saved = getCached(key)
      if (saved) return saved.data     // do not mark a failed call fresh: the next poll retries it
    }
    throw e
  }) : p
}

/* saved copies from the older data shapes (sd:<id>:...) are no longer used: remove them once, but keep the saved profile */
try { Object.keys(localStorage).filter(k => k.startsWith('sd:') && k !== 'sd:me').forEach(k => localStorage.removeItem(k)) } catch { /* ignore */ }

/* the signed-in profile is kept too, so the dashboard can paint before the server answers */
export const readMe = () => { try { return JSON.parse(localStorage.getItem('sd:me')) } catch { return null } }
export const writeMe = m => { try { localStorage.setItem('sd:me', JSON.stringify(m)) } catch { /* ignore */ } }
