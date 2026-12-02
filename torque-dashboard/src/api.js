/* Where the backend lives. Change it with VITE_API_URL in a .env file (empty = same site, which the dev server forwards to localhost:8000). */
const ROOT = String(import.meta.env.VITE_API_URL ?? 'https://salesdashboardapi.torquepharma.com').replace(/\/+$/, '')
export const API_BASE = ROOT + '/api/v1'
const BASE = API_BASE
let tokens = (() => { try { return JSON.parse(localStorage.getItem('tk') || 'null') } catch { return null } })()
export const hasToken = () => !!tokens
export const setTokens = t => { tokens = t; t ? localStorage.setItem('tk', JSON.stringify(t)) : localStorage.removeItem('tk') }
const auth = () => tokens ? { Authorization: 'Bearer ' + tokens.access_token } : {}
const send = (path, opt = {}) => fetch(BASE + path, { ...opt, headers: { 'Content-Type': 'application/json', ...auth() } })
  .catch(() => { throw Object.assign(new Error('Cannot reach the server. Please check your connection.'), { status: 0 }) })
const FRIENDLY = { 403: 'You do not have access to this.', 404: 'Not found.', 503: 'The server could not read the data just now. Please try again in a little while.' }   // 503 = database problem

/* A refresh token works only once, and a page asks for many things at the same moment. So all callers share ONE refresh:
   the first one refreshes, the others wait for it and then simply retry with the new token. */
let refreshing = null
function refresh() {
  if (!refreshing) refreshing = (async () => {
    let rr
    try {
      rr = await fetch(BASE + '/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: tokens.refresh_token }) })
    } catch {
      throw Object.assign(new Error('Cannot reach the server. Your sign-in is saved; please try again when connected.'), { status: 0 })
    }
    if (rr.ok) { setTokens(await rr.json()); return true }
    if ([400, 401, 403].includes(rr.status)) {
      setTokens(null); window.dispatchEvent(new Event('logout')); return false
    }
    throw Object.assign(new Error('The server could not renew your sign-in just now. Please try again.'), { status: rr.status })
  })().finally(() => { refreshing = null })
  return refreshing
}
/* these answer 401 for their own reasons (wrong code, no token yet), a refresh would not help */
const OPEN = ['/auth/login', '/auth/refresh', '/auth/logout', '/auth/options', '/auth/otp/']
const canRefresh = path => tokens?.refresh_token && !OPEN.some(p => path.startsWith(p))

export async function api(path, opt) {
  let r = await send(path, opt)
  if (r.status === 401 && canRefresh(path) && await refresh()) r = await send(path, opt)
  const body = await r.json().catch(() => null)
  if (!r.ok) { const d = body?.detail, msg = r.status === 503 ? FRIENDLY[503] : (typeof d === 'string' ? d : d?.message) || body?.message || FRIENDLY[r.status] || 'Request failed (' + r.status + ')'; throw Object.assign(new Error(msg), { status: r.status }) }
  return body
}

/* files (scheme images and documents) need the login token, so they are fetched as a blob instead of an <img src> */
export async function apiBlob(path) {
  const get = () => fetch(BASE + path, { headers: auth() })
  let r = await get()
  if (r.status === 401 && canRefresh(path) && await refresh()) r = await get()
  if (!r.ok) throw new Error('Request failed (' + r.status + ')')
  return r.blob()
}

export async function logout() {
  try { await api('/auth/logout', { method: 'POST', body: JSON.stringify({ refresh_token: tokens?.refresh_token }) }) } catch { /* ignore */ }
  setTokens(null)
}
