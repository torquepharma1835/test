import { Component, useEffect, useState } from 'react'
import { getCached, putCached, removeCached, onRefresh } from './cache'
import { Tooltip } from 'recharts'

/* ---------- colour tokens (mirrored in styles.css) ---------- */
export const C = { yel: '#FBBF24', grn: '#34D399', red: '#FB5C7C', sky: '#38BDF8', vio: '#A78BFA', org: '#FB923C', cyn: '#22D3EE', pnk: '#F472B6' }
export const PAL = [C.yel, C.grn, C.red, C.sky, C.vio, C.org, C.cyn, C.pnk]
export const DIV_COLORS = [C.cyn, C.pnk, C.org, C.sky]

export const anim = !window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* ---------- formatting ---------- */
/* Every amount on every screen is shown in ONE unit, chosen with the Lakh / Crore switch in the top bar (remembered on this device).
   Before, each figure picked its own unit by size (Cr, L, or a plain number), which made rows hard to compare. */
let UNIT = (() => { try { return localStorage.getItem('ui:unit') === 'l' ? 'l' : 'cr' } catch { return 'cr' } })()
const PER = { cr: 1e7, l: 1e5 }, TAG = { cr: 'Cr', l: 'L' }
export const getUnit = () => UNIT
export const setUnit = u => { UNIT = u === 'l' ? 'l' : 'cr'; try { localStorage.setItem('ui:unit', UNIT) } catch { /* ignore */ } }
export const unitName = () => UNIT === 'l' ? 'Lakh' : 'Crore'
/* rupees -> "1.65 Cr" or "165.00 L". Small amounts get more decimals in Crore so they never show as 0.00. */
export const fmt = n => {
  if (n == null) return '–'
  const x = n / PER[UNIT], a = Math.abs(x), d = UNIT === 'l' ? 2 : a >= 1 || a === 0 ? 2 : a >= .01 ? 3 : 4
  return x.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }) + ' ' + TAG[UNIT]
}
/* short form for chart axes and heat-map cells: "2.5Cr" or "250L" */
export const short = v => { if (v == null) return '–'; const x = v / PER[UNIT], a = Math.abs(x); return +x.toFixed(a >= 100 ? 0 : a >= 10 ? 1 : 2) + TAG[UNIT] }
/* a growth figure can be huge or odd when last year's figure was tiny: cap it on screen (backend guide, growth_pct) */
export const cap = n => n == null ? null : n > 999 ? '>999' : n < -999 ? '<-999' : String(Math.round(n * 10) / 10)
export const pct = n => n == null ? '–' : <span className={n >= 0 ? 'pos' : 'neg'}>{n > 0 ? '▲ ' : n < 0 ? '▼ ' : ''}{cap(Math.abs(n))}%</span>
export const ml = k => { if (!k.includes('-')) return k; const [y, m] = k.split('-'); return new Date(+y, +m - 1).toLocaleString('en', { month: 'short' }) + " '" + y.slice(2) }
export const mshort = k => { const [y, m] = k.split('-'); return new Date(+y, +m - 1).toLocaleString('en', { month: 'short' }) }
export const monthKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')

/* ---------- shared chart styling ---------- */
export const tip = <Tooltip formatter={v => fmt(v)} labelFormatter={(l, p) => p?.[0]?.payload?.full ?? l}
  contentStyle={{ background: '#0A0A23', border: '1px solid rgba(255,255,255,.2)', borderRadius: 12, color: '#fff', boxShadow: '0 12px 32px rgba(0,0,0,.45)' }}
  itemStyle={{ color: '#fff' }} labelStyle={{ color: '#FFC800', fontWeight: 700 }} cursor={{ fill: 'rgba(255,255,255,.08)', stroke: 'rgba(255,255,255,.3)' }} />
export const axis = { stroke: '#B6B3E0', fontSize: 12, tickLine: false, axisLine: false }
export const grid = 'rgba(255,255,255,.1)'
export const Grad = ({ id, from, to = from, o1 = 1, o2 = .25, horizontal = false }) =>
  <linearGradient id={id} x1="0" y1="0" x2={horizontal ? 1 : 0} y2={horizontal ? 0 : 1}><stop offset="0" stopColor={from} stopOpacity={o1} /><stop offset="1" stopColor={to} stopOpacity={o2} /></linearGradient>

/* ---------- data loading ---------- */
/* fn() loads the data. With a key the result is saved: the next visit (even after a page refresh) shows the saved copy at once, then the
   screen updates itself quietly every minute and whenever the tab comes back. Temporary failures keep the saved data; 403 removes it. */
const REFRESH_MS = 60000
export function useLoad(fn, deps, key) {
  const [s, set] = useState(() => { const c = key && getCached(key); return c ? { data: c.data, at: c.t } : { loading: true } })
  useEffect(() => {
    let ok = true, request = 0
    const c = key && getCached(key)
    let last = c ? JSON.stringify(c.data) : null, denied = false      // 403 = no permission: show it once and do not keep asking
    set(c ? { data: c.data, at: c.t } : { loading: true })
    const run = () => { const id = ++request; return fn().then(d => {
      if (!ok || id !== request) return
      denied = false
      const str = JSON.stringify(d)
      if (key) putCached(key, d)
      if (ok && str !== last) { last = str; set({ data: d, at: Date.now() }) }       // same numbers: leave the screen alone, no flicker
    }, e => {
      if (!ok || id !== request) return
      if (e.status === 403) {
        denied = true; last = null
        if (key) removeCached(key)
        set({ err: e.message, status: e.status })
      } else set(p => p.data !== undefined ? p : { err: e.message, status: e.status })
    }) }
    run()
    const off = onRefresh(run)                                  // the Refresh button
    const tick = () => { if (document.visibilityState === 'visible' && !denied) run() }
    const iv = setInterval(tick, REFRESH_MS)
    document.addEventListener('visibilitychange', tick)
    return () => { ok = false; off(); clearInterval(iv); document.removeEventListener('visibilitychange', tick) }
  }, deps) // eslint-disable-line
  return s
}
export const Note = ({ s, children }) => s.loading ? <div className="note">Loading…</div> : s.err ? <div className="note lock">{s.status === 403 ? 'No access: ' : ''}{s.err}</div> : children

/* Keep keyboard focus in an open mobile menu or install dialog, then return it to its opener. */
export function useDialogFocus(ref, open, onClose, returnFocus) {
  useEffect(() => {
    if (!open || !ref.current) return
    const previous = returnFocus?.current || document.activeElement, overflow = document.body.style.overflow
    const focusable = () => [...ref.current.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),[tabindex="0"]')].filter(el => el.getClientRects().length)
    document.body.style.overflow = 'hidden'
    const frame = requestAnimationFrame(() => (focusable()[0] || ref.current)?.focus())
    const keys = e => {
      if (e.key === 'Escape') { e.preventDefault(); onClose() }
      if (e.key !== 'Tab') return
      const items = focusable(), first = items[0], last = items[items.length - 1]
      if (!items.length) { e.preventDefault(); ref.current.focus(); return }
      if (e.shiftKey && (document.activeElement === first || !ref.current.contains(document.activeElement))) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (document.activeElement === last || !ref.current.contains(document.activeElement))) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', keys)
    return () => { cancelAnimationFrame(frame); document.body.style.overflow = overflow; document.removeEventListener('keydown', keys); previous?.focus?.() }
  }, [ref, open, onClose, returnFocus])
}
export class Boundary extends Component {
  state = { e: null }
  static getDerivedStateFromError(e) { return { e } }
  render() { return this.state.e ? <div className="note lock">This page hit an error: {String(this.state.e.message || this.state.e)}</div> : this.props.children }
}
export const Kpi = ({ c, label, value, sub }) => <div className={'kpi ' + c}><span>{label}</span><b>{value}</b><small>{sub}</small></div>

/* ---------- icons (24px stroke icons) ---------- */
const ICONS = {
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  overview: <><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" /></>,
  erp: <path d="M5 20V11M12 20V4M19 20v-6" />,
  heart: <path d="M12 20.5S3 15.2 3 9.2A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 9 2.2c0 6-9 11.3-9 11.3z" />,
  flask: <><path d="M9 3h6M10 3v6.2L4.8 18.2A2 2 0 0 0 6.5 21h11a2 2 0 0 0 1.7-2.8L14 9.2V3" /><path d="M7.5 15h9" /></>,
  layers: <><path d="M12 3 3 8l9 5 9-5-9-5z" /><path d="m3 13 9 5 9-5" /></>,
  shield: <><path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6L12 3z" /><path d="m9 12 2.2 2.2L15.5 10" /></>,
  logout: <><path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" /><path d="m16 8 4 4-4 4M20 12H9" /></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeoff: <><path d="M3 3l18 18" /><path d="M6.6 7.6C3.8 9.4 2 12 2 12s3.5 7 10 7c1.4 0 2.7-.3 3.8-.8M10.6 5.1A9.8 9.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 3.8" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></>,
  lock: <><rect x="4" y="10.5" width="16" height="10.5" rx="3" /><path d="M8 10.5v-3a4 4 0 0 1 8 0v3" /></>,
  chev: <path d="m15 5-7 7 7 7" />,
  pin: <><path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
  box: <><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z" /><path d="M3 7.5 12 12l9-4.5M12 12v9" /></>,
  download: <><path d="M12 3v12" /><path d="M7 11l5 5 5-5" /><path d="M4 20h16" /></>,
  expand: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8" /></>,
  moon: <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></>,
  team: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" /><circle cx="17.5" cy="9" r="2.8" /><path d="M17 14.2c2.6.2 4.5 2 4.5 5.3" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.8 2.6 4 5.6 4 9s-1.2 6.4-4 9c-2.8-2.6-4-5.6-4-9s1.2-6.4 4-9z" /></>,
  cart: <><circle cx="9" cy="20" r="1.6" /><circle cx="18" cy="20" r="1.6" /><path d="M2.5 3.5h3l2.4 11.2h10.2l2-8H6.5" /></>,
  refresh: <><path d="M20 11a8 8 0 0 0-14.5-4M4 4v4h4" /><path d="M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4" /></>,
  cal: <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
}
export const Ico = ({ n, size = 20 }) => <svg className="ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[n] || ICONS.layers}</svg>
export const divIcon = d => /care|health/i.test(d.slug + d.name) ? 'heart' : /science|lab/i.test(d.slug + d.name) ? 'flask' : 'layers'

/* the API says which blocks of data a person may use in `allowed_periods` (CURRENT, MONTHS, YEARS); null or missing means all of them */
export const allows = (periods, p) => !Array.isArray(periods) || periods.includes(p)
