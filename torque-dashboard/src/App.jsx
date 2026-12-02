import { useEffect, useState, useCallback, useRef } from 'react'
import { api, setTokens, hasToken, logout } from './api'
import { C, DIV_COLORS, Boundary, Ico, divIcon, useLoad, getUnit, setUnit, useDialogFocus } from './ui'
import Login from './Login'
import Overview from './Overview'
import Breakdown from './Breakdown'
import Secondary from './Secondary'
import Segment from './Segment'
import { AppStatus } from './Install'
import { applyTheme, useAppStatus } from './pwa'
import { viewsOf, VIEW, slug, ERP_COLORS, secondaryDivisions } from './data'
import { get, K, prefetch } from './loaders'
import { onFresh, setScope, clearCache, readMe, writeMe, refreshAll } from './cache'

/* Microsoft 365 sends the browser back here with #sso_access=..&sso_refresh=.. (or #sso_error=..): keep the tokens and clean the address */
let pendingSso = (() => {
  const h = new URLSearchParams(window.location.hash.replace(/^#/, '')), a = h.get('sso_access'), r = h.get('sso_refresh'), e = h.get('sso_error')
  if (a || e) window.history.replaceState(null, '', window.location.pathname + window.location.search)
  if (a) { clearCache(); setTokens({ access_token: a, refresh_token: r }) }   // a new sign-in: never show the previous person's saved screens
  return e || ''
})()

/* a saved profile lets the dashboard paint at once after a page refresh; it is checked with the server in the background */
const boot = hasToken() ? readMe() : null
if (boot) setScope(boot.id)

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }

/* small "Live" light with the time of the last background refresh */
function Updated() {
  const [t, setT] = useState(Date.now())
  const { online } = useAppStatus()
  useEffect(() => onFresh(() => setT(Date.now())), [])
  return <span className={'upd' + (!online ? ' offline' : '')} title={online ? 'The numbers refresh by themselves every minute' : 'Reconnect to refresh the numbers'}><i />{online ? 'Live' : 'Offline'} · {new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
}

const SUB = { overview: 'Today, this month and this year for every line of business', erp: 'Departments, countries and customers', me: 'Your role and the data you can see' }
const initials = n => (n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()
const store = { get: () => { try { const v = localStorage.getItem('navmini'); return v === null ? window.innerWidth > 900 && window.innerWidth <= 1100 : v === '1' /* tablets start with the slim side panel */ } catch { return false } }, set: v => { try { localStorage.setItem('navmini', v ? '1' : '0') } catch { /* ignore */ } } }

function Shell({ me, onOut }) {
  const can = p => me.is_super_admin || me.permissions.includes(p), sales = can('sales:read')
  const divs = useLoad(() => sales ? get.divs() : Promise.resolve([]), [], K.divs)
  const list = Array.isArray(divs.data) ? divs.data : []
  const secondary = useLoad(() => sales ? get.secondaryAccess(list) : Promise.resolve([]), [sales, list.map(d => d.slug).join('|')])
  const [mini, setMini] = useState(store.get)
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 900px)').matches), [menuOpen, setMenuOpen] = useState(false)
  const menu = useRef(null), menuButton = useRef(null), closeMenu = useCallback(() => setMenuOpen(false), [])
  useDialogFocus(menu, mobile && menuOpen, closeMenu, menuButton)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 900px)'), resize = () => { setMobile(media.matches); setMenuOpen(false) }
    media.addEventListener('change', resize)
    return () => media.removeEventListener('change', resize)
  }, [])
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'light')
  const flip = () => { const t = theme === 'dark' ? 'light' : 'dark'; applyTheme(t); setTheme(t) }
  const segs = useLoad(() => sales ? get.segs() : Promise.resolve([]), [], K.segs)
  const segList = Array.isArray(segs.data) ? segs.data : []
  const VI = { state: 'pin', zone: 'grid', depot: 'box' }, segIcon = n => /export/i.test(n) ? 'globe' : /online/i.test(n) ? 'cart' : 'layers'
  const nav = [
    ...(sales ? [{ id: 'overview', label: 'Overview', icon: 'overview', color: C.sky, g: 'Dashboard' }] : []),
    ...(sales ? [...segList.map((s, i) => { const nm = s.name.replace(/ Sales$/, ''); return { id: 'seg:' + slug(nm), seg: s.name, has: s.has_detail, label: nm, title: nm, sub: 'Today, this month, last month, this year, 12-month trend and heat map', icon: segIcon(nm), color: ERP_COLORS[i % ERP_COLORS.length], g: 'ERP' } }),
    ] : []),
    ...list.flatMap((d, i) => { const color = DIV_COLORS[i % DIV_COLORS.length]; return [
      { id: 'div:' + d.slug, label: d.name, title: d.name, sub: 'Today, this month, last month, this year, targets and the 24-month trend', icon: d.code === 'LIFE_CARE' ? 'pin' : 'grid', color, g: 'Divisions', d },
      ...viewsOf(d).map(v => ({ id: 'v:' + d.slug + ':' + v, label: VIEW[v], child: true, title: d.name + ' · ' + VIEW[v], sub: 'Today, this month, last month, this year, last year and targets', icon: VI[v], color, g: 'Divisions', d, view: v })),
      ...(secondary.data?.some(s => s.slug === d.slug && s.allowed) ? [{ id: 'secondary:' + d.slug, label: 'Secondary sale', child: true, title: d.name + ' · Secondary sale', sub: 'Stockists, field officers and combined sales reports', icon: 'team', color, g: 'Divisions', d, secondary: true }] : [])] }),
    ...secondaryDivisions(list).filter(d => !list.some(x => x.code === d.code) && secondary.data?.some(s => s.slug === d.slug && s.allowed)).map((d, i) => ({ id: 'secondary:' + d.slug, label: d.name + ' · Secondary sale', title: d.name + ' · Secondary sale', sub: 'Stockists, field officers and combined sales reports', icon: 'team', color: DIV_COLORS[i % DIV_COLORS.length], g: 'Secondary sales', d, secondary: true })),
  ]
  const [page, setPage] = useState(sales ? 'overview' : 'none')
  /* Lakh / Crore: every amount on every screen follows this one choice (see fmt in ui.jsx). Changing it re-draws the page with the new unit. */
  const [unit, setU] = useState(getUnit)
  const pickUnit = u => { setUnit(u); setU(u) }
  const cur = nav.find(n => n.id === page) || nav[0] || { id: 'none', label: 'Dashboard' }
  useEffect(() => {   // warm every screen in the background, now and every 10 minutes, so each click opens at once
    if (!sales || divs.loading || segs.loading) return
    const run = () => { if (document.visibilityState === 'visible') prefetch(list, segList) }
    const t = setTimeout(run, 1200), iv = setInterval(run, 10 * 60 * 1000)
    return () => { clearTimeout(t); clearInterval(iv) }
  }, [sales, divs.loading, segs.loading, list.map(d => d.slug).join('|'), segList.map(s => s.name).join('|')]) // eslint-disable-line
  const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen()
  const goPage = id => { setPage(id); setMenuOpen(false); window.scrollTo({ top: 0 }) }
  const go = n => goPage(n.id)
  const on = n => n.id === cur.id
  const toggle = () => { setMini(!mini); store.set(!mini) }
  const name = me.full_name || me.username
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  return <div className={'shell' + (mini ? ' mini' : '')}>
    {mobile && menuOpen && <div className="menu-backdrop" onClick={closeMenu} aria-hidden="true" />}
    <aside ref={menu} id="reports-menu" className={'reports-menu' + (menuOpen ? ' open' : '')} role={mobile && menuOpen ? 'dialog' : undefined} aria-modal={mobile && menuOpen ? true : undefined} aria-label="Reports menu" aria-hidden={mobile && !menuOpen ? true : undefined} tabIndex={-1} {...(mobile && !menuOpen ? { inert: '' } : {})}>
      <button className="menu-close" onClick={closeMenu} aria-label="Close reports menu">×</button>
      <div className="brandrow"><div className="brand"><span className="logo" /><span className="bt"><b>Torque</b><small>Sales</small></span></div>
        <button className="collapse" onClick={toggle} aria-label={mini ? 'Expand menu' : 'Collapse menu'} aria-expanded={!mini}><Ico n="chev" size={16} /></button></div>
      <div className="wel"><span className="av">{initials(name)}</span><span className="wt"><small>Welcome</small><b>{name}</b></span></div>
      <nav aria-label="Sales reports">{nav.map((n, i) => <div key={n.id} className="ni">
        {n.g !== nav[i - 1]?.g && <div className="grp">{n.g}</div>}
        <button className={'nav' + (on(n) ? ' on' : '') + (n.child ? ' child' : '')} style={{ '--c': n.color }} onClick={() => go(n)} title={n.label} aria-current={on(n) ? 'page' : undefined}><span className="ic"><Ico n={n.icon} /></span><span className="nl">{n.label}</span>{n.tag && <em className="nbadge">{n.tag}</em>}</button></div>)}</nav>
      <div className="who"><span className="av">{initials(name)}</span><span className="wt"><b>{name}</b><small>{me.role?.name}</small></span>
        <button className="out" onClick={onOut} aria-label="Sign out" title="Sign out"><Ico n="logout" size={18} /></button></div>
    </aside>
    <main {...(mobile && menuOpen ? { inert: '', 'aria-hidden': true } : {})}>
      <header className="topbar"><div><h1>{cur.id === 'overview' ? greet() + ', ' + name.split(' ')[0] : cur.title || cur.label}</h1><p>{cur.id === 'overview' ? 'Here is how every line of business is doing.' : cur.sub || SUB[cur.id] || ''}</p></div>
        <div className="tbr"><div className="usw" role="tablist" aria-label="Show amounts in"><button role="tab" aria-selected={unit === 'l'} className={unit === 'l' ? 'on' : ''} onClick={() => pickUnit('l')} title="Show all amounts in lakh">Lakh</button><button role="tab" aria-selected={unit === 'cr'} className={unit === 'cr' ? 'on' : ''} onClick={() => pickUnit('cr')} title="Show all amounts in crore">Crore</button></div><Updated /><button className="theme rfbtn" onClick={refreshAll} aria-label="Refresh the numbers now" title="Refresh now"><Ico n="refresh" size={18} /></button><span className="pill"><Ico n="cal" size={16} />{today}</span>
          <button className="theme fsbtn" onClick={full} aria-label="Full screen" title="Full screen"><Ico n="expand" size={18} /></button>
          <button className="theme" onClick={flip} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} title="Light or dark"><Ico n={theme === 'dark' ? 'sun' : 'moon'} size={18} /></button></div></header>
      <AppStatus />
      <Boundary key={cur.id}>{cur.id === 'overview' ? <Overview divisions={list} ready={!divs.loading} onGo={goPage} canAll={can('schemes:read')} /> : cur.id === 'none' ? <div className="note lock">No dashboards are assigned to your account yet. Please ask an administrator for access.</div> : cur.secondary ? <Secondary key={cur.id} d={cur.d} /> : cur.seg ? <Segment key={cur.id} name={cur.seg} color={cur.color} has={cur.has} /> : <Breakdown key={cur.id} d={cur.d} color={cur.color} view={cur.view} onGo={goPage} />}</Boundary>
    </main>
    <div className="mobilebar" {...(mobile && menuOpen ? { inert: '', 'aria-hidden': true } : {})}>
      {nav.some(n => n.id === 'overview') && <button className={cur.id === 'overview' ? 'on' : ''} aria-current={cur.id === 'overview' ? 'page' : undefined} onClick={() => goPage('overview')}><Ico n="overview" size={21} /><span>Overview</span></button>}
      <button ref={menuButton} className={cur.id !== 'overview' ? 'on' : ''} onClick={() => setMenuOpen(true)} aria-expanded={menuOpen} aria-controls="reports-menu" aria-label={'Open reports menu. Current report: ' + (cur.title || cur.label)}><Ico n="menu" size={21} /><span>Menu</span></button>
      <button onClick={refreshAll} aria-label="Refresh the numbers now"><Ico n="refresh" size={21} /><span>Refresh</span></button>
    </div></div>
}

export default function App() {
  const [me, setMe] = useState(boot), [ready, setReady] = useState(!hasToken() || !!boot), [loginMsg, setLoginMsg] = useState(() => { const e = pendingSso; pendingSso = ''; return e })
  const load = useCallback(() => api('/auth/me').then(m => { setScope(m.id); writeMe(m); setMe(m) }).catch(e => {
    if (e.status === 401 || e.status === 403 || !readMe()) { setTokens(null); clearCache(); setMe(null); setLoginMsg('You were signed in, but your profile could not be loaded: ' + e.message) }   // otherwise keep the saved profile (for example while offline)
  }).finally(() => setReady(true)), [])
  useEffect(() => { if (hasToken()) load(); const o = () => { clearCache(); setMe(null) }; window.addEventListener('logout', o); return () => window.removeEventListener('logout', o) }, [load])
  if (!ready) return <div className="note">Loading…</div>
  return <Boundary>{me ? <Shell me={me} onOut={async () => { await logout(); clearCache(); setMe(null) }} /> : <Login ssoError={loginMsg} onShown={() => setLoginMsg('')} onDone={() => { clearCache(); setReady(false); load() }} />}</Boundary>
}
