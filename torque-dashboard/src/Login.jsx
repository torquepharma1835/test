import { useEffect, useRef, useState } from 'react'
import { api, setTokens, API_BASE } from './api'
import { Ico } from './ui'

/* Sign-in page: soft pharma colours, capsules and tablets that stay still, and calm upward trend lines.
   ONE clock draws each line and moves its arrow, so they can never drift apart. */
const LINES = [["#14B8A6", 0, "M-20 820 L120 720 L230 790 L370 610 L470 680 L630 480 L740 560 L900 350 L1010 430 L1170 230 L1280 300 L1450 110 L1520 150"],
  ["#3B82F6", 6, "M-20 640 L110 570 L210 620 L340 470 L430 520 L570 380 L670 440 L810 300 L900 350 L1010 270 L1110 320 L1260 180 L1340 220"],
  ["#F59E0B", 12, "M520 900 L640 800 L740 850 L880 700 L980 760 L1120 600 L1220 660 L1380 480 L1470 530 L1620 340"],
  ["#FB7185", 9, "M-20 380 L100 300 L200 350 L320 210 L420 260 L540 130 L640 180 L780 40 L840 70"]]   // [colour, seconds ahead, path]
const CAPS = [{x: "7%", y: "16%", w: 132, r: "-32deg", a: "#14B8A6", b: "#FFFFFF"},
  {x: "82%", y: "10%", w: 110, r: "28deg", a: "#3B82F6", b: "#FFFFFF"},
  {x: "12%", y: "72%", w: 96, r: "18deg", a: "#FB7185", b: "#FFFFFF"},
  {x: "84%", y: "68%", w: 140, r: "-24deg", a: "#14B8A6", b: "#3B82F6"},
  {x: "44%", y: "5%", w: 84, r: "62deg", a: "#F59E0B", b: "#FFFFFF"},
  {x: "60%", y: "88%", w: 100, r: "-58deg", a: "#3B82F6", b: "#FFFFFF"},
  {x: "27%", y: "42%", w: 70, r: "-14deg", a: "#A78BFA", b: "#FFFFFF"},
  {x: "36%", y: "84%", w: 112, r: "24deg", a: "#FACC15", b: "#FFFFFF"},
  {x: "68%", y: "20%", w: 96, r: "-36deg", a: "#FACC15", b: "#F59E0B"}]
const TABS = [{x: "22%", y: "11%", s: 46, c: "#14B8A6"},
  {x: "74%", y: "34%", s: 38, c: "#FB7185"},
  {x: "92%", y: "86%", s: 54, c: "#F59E0B"},
  {x: "4%", y: "48%", s: 40, c: "#3B82F6"}]
const CYCLE = 18, DRAW = .62, FADE = .88   // seconds per round, share spent drawing, share before it fades

function Backdrop() {
  const box = useRef(null)
  useEffect(() => {
    const lines = [...box.current.querySelectorAll('.lg-trend')].map(p => ({ p, a: p.nextElementSibling, len: p.getTotalLength(), ahead: +p.dataset.ahead }))
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { lines.forEach(L => { L.p.style.strokeDashoffset = 0; L.a.style.display = 'none' }); return }
    let raf = 0
    const frame = now => {
      const t = now / 1000
      for (const L of lines) {
        const ph = ((((t + L.ahead) % CYCLE) + CYCLE) % CYCLE) / CYCLE
        const prog = Math.min(ph / DRAW, 1), op = ph < FADE ? 1 : Math.max(0, 1 - (ph - FADE) / (1 - FADE))
        const d = prog * L.len, pt = L.p.getPointAtLength(d), bk = L.p.getPointAtLength(Math.max(0, d - 30))
        L.p.style.strokeDashoffset = 1 - prog; L.p.style.opacity = op
        L.a.setAttribute('transform', `translate(${pt.x} ${pt.y}) rotate(${Math.atan2(pt.y - bk.y, pt.x - bk.x) * 180 / Math.PI})`)
        L.a.style.opacity = prog > .004 ? op : 0
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])
  const Mol = ({ cls, nodes, paths }) => <svg className={'lg-mol ' + cls} viewBox="0 0 200 200"><g fill="none" stroke="currentColor" strokeWidth="2.5">{paths.map((d, i) => <path key={i} d={d} />)}</g><g fill="currentColor">{nodes.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="6" />)}</g></svg>
  return <div className="lg-bg" ref={box} aria-hidden="true">
    <Mol cls="m1" paths={['M60 40l35-20 35 20v40l-35 20-35-20z', 'M130 80l35 20v40l-35 20-35-20', 'M60 80v40l35 20']} nodes={[[60, 40], [95, 20], [130, 40], [130, 80], [95, 100], [60, 80], [165, 100], [165, 140], [130, 160], [95, 140], [60, 120]]} />
    <Mol cls="m2" paths={['M40 60l40-25 40 25v50l-40 25-40-25z', 'M120 110l45 20', 'M80 135v35']} nodes={[[40, 60], [80, 35], [120, 60], [120, 110], [80, 135], [40, 110], [165, 130], [80, 170]]} />
    <svg className="lg-lines" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
      <g className="lg-grid">{[180, 360, 540, 720].map(y => <line key={y} x1="0" y1={y} x2="1600" y2={y} />)}</g>
      {LINES.map(([c, ahead, d]) => [<path key={c} className="lg-trend" pathLength="1" data-ahead={ahead} style={{ '--c': c }} d={d} />, <polygon key={c + 'a'} className="lg-arr" style={{ '--c': c }} points="0,0 -21,-9 -21,9" opacity="0" />])}
    </svg>
    {CAPS.map((c, i) => <div key={'c' + i} className="lg-cap" style={{ '--x': c.x, '--y': c.y, '--w': c.w + 'px', '--r': c.r, '--a': c.a, '--b': c.b }} />)}
    {TABS.map((c, i) => <div key={'t' + i} className="lg-tab" style={{ '--x': c.x, '--y': c.y, '--s': c.s + 'px', '--c': c.c }} />)}
  </div>
}

/* The code: ONE real input holds the whole code (invisible, laid over six boxes) and the boxes only draw what is typed.
   So typing, pasting ("123 456" or "G-123456" are cleaned up), autofill and phone keyboards all work, select-all and delete work,
   and no digit can ever be replaced by the next one, because there is no focus jumping between separate fields. */
function OtpBoxes({ value, onChange }) {
  const ref = useRef(null), [on, setOn] = useState(true)
  const toEnd = e => { const n = e.target.value.length; try { e.target.setSelectionRange(n, n) } catch { /* ignore */ } }
  return <div className="lg-otp" onClick={() => ref.current?.focus()}>
    <input ref={ref} className="lg-otp-in" value={value} inputMode="numeric" autoComplete="one-time-code" maxLength={12} autoFocus aria-label="6 digit code"
      onChange={e => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))} onFocus={e => { setOn(true); toEnd(e) }} onClick={toEnd} onBlur={() => setOn(false)} />
    {[0, 1, 2, 3, 4, 5].map(i => <span key={i} className={'lg-box' + (value[i] ? ' f' : '') + (on && i === Math.min(value.length, 5) ? ' cur' : '')} aria-hidden="true">{value[i] || ''}</span>)}
  </div>
}

const MS = <svg viewBox="0 0 21 21" width="18" height="18" aria-hidden="true"><rect width="10" height="10" fill="#F25022" /><rect x="11" width="10" height="10" fill="#7FBA00" /><rect y="11" width="10" height="10" fill="#00A4EF" /><rect x="11" y="11" width="10" height="10" fill="#FFB900" /></svg>
export const LOGO = <svg viewBox="0 0 48 48" width="30" height="30" aria-hidden="true"><g transform="rotate(-40 24 24)"><rect x="6" y="14" width="36" height="20" rx="10" fill="#fff" /><path d="M24 14h8a10 10 0 0 1 0 20h-8z" fill="#FDE68A" /><rect x="9" y="17" width="12" height="3.4" rx="1.7" fill="#fff" opacity=".7" /></g></svg>
const fmtMobile = d => d.length > 5 ? d.slice(0, 5) + ' ' + d.slice(5) : d

export default function Login({ onDone, ssoError, onShown }) {
  const [opt, setOpt] = useState(null), [optErr, setOptErr] = useState('')
  const [mobile, setMobile] = useState(''), [otp, setOtp] = useState(''), [sent, setSent] = useState(false), [wait, setWait] = useState(0)
  const [err, setErr] = useState(ssoError || ''), [busy, setBusy] = useState(false)
  const loadOpts = () => { setOptErr(''); api('/auth/options').then(setOpt).catch(e => setOptErr(e.message)) }
  useEffect(() => { loadOpts(); if (onShown) onShown() }, []) // eslint-disable-line
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(w => w - 1), 1000); return () => clearTimeout(t) }, [wait])
  const digits = mobile.replace(/\D/g, '').slice(-10)
  const microsoft = () => { window.location.href = API_BASE + '/auth/microsoft/login?return_to=' + encodeURIComponent(window.location.origin) }

  async function request(e) {
    e && e.preventDefault(); setBusy(true); setErr('')
    try { await api('/auth/otp/request', { method: 'POST', body: JSON.stringify({ mobile: digits }) }); setSent(true); setOtp(''); setWait(opt?.resend_seconds || 30) } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  async function verify(e) {
    e.preventDefault(); setBusy(true); setErr('')
    try { setTokens(await api('/auth/otp/verify', { method: 'POST', body: JSON.stringify({ mobile: digits, otp }) })); onDone() } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  const ms = opt?.microsoft, ot = opt?.otp
  return <div className="login">
    <Backdrop />
    <div className="lg-wrap">
      <div className="lg-card">
        <div className="lg-brand"><span className="lg-mark">{LOGO}</span><div><b>Torque Pharmaceuticals Pvt. Ltd.</b><small>Sales Dashboard</small></div></div>
        {!opt && !optErr && <p className="lg-sub"><span className="lg-spin" />Checking sign-in options…</p>}
        {optErr && <div className="err" role="alert">Could not reach the server ({API_BASE.replace('/api/v1', '')}): {optErr}. If this stays, the backend setting CORS_ORIGINS must include {window.location.origin}. <button type="button" className="lg-link" onClick={loadOpts}>Try again</button></div>}
        {opt && !ms && !ot && <div className="err" role="alert">Sign-in is not set up yet. Please contact your administrator.</div>}
        {ms && <button type="button" className="lg-ms" onClick={microsoft}>{MS}Sign in with Microsoft</button>}
        {ms && ot && <div className="lg-or"><span>or</span></div>}
        {ot && (!sent
          ? <form className="lg-form" onSubmit={request}>
              <label>Mobile number<span className={'lg-field' + (digits.length === 10 ? ' ok' : '')}><Ico n="phone" /><b className="lg-cc">+91</b><input autoFocus={!ms} inputMode="numeric" autoComplete="tel" placeholder="98765 43210" value={fmtMobile(digits)} onChange={e => setMobile(e.target.value.replace(/\D/g, '').slice(-10))} required />{digits.length === 10 && <i className="lg-tick" aria-hidden="true">✓</i>}</span></label>
              <button className="lg-btn" disabled={busy || digits.length !== 10}>{busy ? 'Sending…' : 'Send code'}</button>
            </form>
          : <form className="lg-form" onSubmit={verify}>
              <label>Code sent to +91 {digits.slice(0, 2)}••••••{digits.slice(-2)}<OtpBoxes value={otp} onChange={setOtp} /></label>
              <button className="lg-btn" disabled={busy || otp.length !== 6}>{busy ? 'Checking…' : 'Verify'}</button>
              <div className="lg-acts"><button type="button" className="lg-link" disabled={wait > 0 || busy} onClick={request}>{wait > 0 ? 'Resend in ' + wait + 's' : 'Resend code'}</button><button type="button" className="lg-link" onClick={() => { setSent(false); setErr(''); setOtp('') }}>Change number</button></div>
            </form>)}
        {err && <div className="err" role="alert">{err}</div>}
      </div>
    </div>
  </div>
}
