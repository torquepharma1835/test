import { useId, useState, cloneElement } from 'react'
import { ComposedChart, Bar, Line, Cell, XAxis, YAxis, CartesianGrid, ResponsiveContainer, ReferenceLine } from 'recharts'
import { anim, fmt, tip, axis, grid, Grad, ml, mshort, allows, cap, short } from './ui'
import { salesDates } from './salesDates'

/* change in percent of a against b (null when there is nothing to compare with) */
export const ch = (a, b) => a != null && b > 0 ? Math.round((a - b) / b * 1000) / 10 : null
export const Delta = ({ v, tail = '' }) => v == null ? null : <span className={'dl ' + (v >= 0 ? 'pos' : 'neg')}>{v >= 0 ? '▲' : '▼'} {cap(Math.abs(v))}%{tail}</span>
const ptip = cloneElement(tip, { formatter: v => v == null ? '–' : v + '%' })

/* a flat line (today, month, lastMonth, fy, last, mg, mr ...) as periods with net / gross / returns */
const per = x => ({
  today: { n: x.today, g: x.tg, r: x.tr }, month: { n: x.month, g: x.mg, r: x.mr }, last: { n: x.lastMonth, g: x.lg, r: x.lr },
  fy: { n: x.fy, g: x.fg, r: x.fr }, ly: { n: x.last, g: x.lfg, r: x.lfr }, py: { n: x.pf, g: x.pfg, r: x.pfr },
})
/* day of the month of the data (as_of) and the length of this and the last month */
export function clock(asOf) {
  const n = new Date(), t = /^\d{4}-\d\d-\d\d/.test(asOf || '') ? asOf.slice(0, 10).split('-').map(Number) : [n.getFullYear(), n.getMonth() + 1, n.getDate()]
  return { day: Math.max(t[2], 1), dim: new Date(t[0], t[1], 0).getDate(), pdim: new Date(t[0], t[1] - 1, 0).getDate() }
}

/* Net, Gross and Returns of one period, side by side */
const NGR = ({ p }) => {
  const gr = p && (p.g != null || p.r != null)
  return <div className={'ngr' + (gr ? '' : ' one')}><span className="n"><small>Net sales</small><b>{fmt(p?.n)}</b></span>
    {gr && <><span><small>Gross sales</small><b>{fmt(p.g)}</b></span><span className="rt"><small>Returns</small><b>{fmt(p.r)}</b></span></>}</div>
}

/* horizontal bars to compare a few figures; the first one is the current one */
export function Bars({ items, color }) {
  const list = items.filter(i => i.v != null), max = Math.max(...list.map(i => i.v || 0), 1)
  return <div className="vsb">{list.map((i, k) => <div key={i.label} className="vrow"><span>{i.label}</span>
    <div className="vtrack"><i style={{ width: Math.max((i.v || 0) / max * 100, 1.5) + '%', background: k === 0 ? color : 'rgba(255,255,255,.38)' }} /></div><b>{fmt(i.v)}</b></div>)}</div>
}

/* ---------- Today, this month and this year, each with Net / Gross / Returns and the comparison with last month and last year ---------- */
export function Pulse({ x, color = '#34D399' }) {
  const A = p => allows(x.periods, p), P = per(x), { day, dim, pdim } = clock(x.asOf)
  const avg = x.month > 0 ? x.month / day : 0, lastAvg = x.lastMonth > 0 ? x.lastMonth / pdim : 0
  const pace = avg > 0 && lastAvg > 0 ? ch(avg, lastAvg) : null, proj = avg > 0 ? avg * dim : null
  const base = A('YEARS') && x.lytd > 0 ? x.lytd : null
  const yd = base ? ch(x.fy, base) : x.growthNote === 'vs same period last year' ? x.growth : null
  return <div className="pulse">
    {A('CURRENT') && <div className="pc today"><h4>Today<small>{day > 1 && avg > 0 && x.today != null ? <Delta v={ch(x.today, avg)} tail=" vs daily average" /> : ''}</small></h4>
      <NGR p={P.today} />
      {avg > 0 && <div className="pnote">Average day this month <b>{fmt(avg)}</b></div>}</div>}
    {A('CURRENT') && <div className="pc mon"><h4>This month<small>vs last month</small></h4>
      <div className="rowp"><label>This month so far</label><NGR p={P.month} /></div>
      {A('MONTHS') && <div className="rowp dim"><label>Last month (full)</label><NGR p={P.last} /></div>}
      {A('MONTHS') && <Bars color={color} items={[{ label: 'This month', v: x.month }, { label: 'Last month', v: x.lastMonth }]} />}
      <div className="pnote">{pace != null && <><Delta v={pace} /> daily pace vs last month. </>}{proj != null && <>On pace for <b>{fmt(proj)}</b> this month.</>}</div></div>}
    {(A('CURRENT') || A('YEARS')) && <div className="pc yr"><h4>This year<small>{yd != null ? <Delta v={yd} tail=" vs same months last year" /> : 'vs last year'}</small></h4>
      {A('CURRENT') && <div className="rowp"><label>This year so far</label><NGR p={P.fy} /></div>}
      {A('YEARS') && <div className="rowp dim"><label>Last year (full)</label><NGR p={P.ly} /></div>}
      {A('YEARS') && P.py.n != null && <div className="rowp dim"><label>Year before last (full)</label><NGR p={P.py} /></div>}
      <Bars color={color} items={[...(A('CURRENT') ? [{ label: 'This year so far', v: x.fy }] : []), ...(base ? [{ label: 'Last yr, same months', v: base }] : []), ...(A('YEARS') ? [{ label: 'Last year, full', v: x.last }] : [])]} />
      {yd == null && x.growth != null && <div className="pnote">Last year grew <b>{cap(x.growth)}%</b> ({x.growthNote}).</div>}</div>}
  </div>
}

/* ---------- compact table for the cards on the overview ---------- */
export function Mini({ x }) {
  const A = p => allows(x.periods, p), P = per(x), { day, pdim } = clock(x.asOf)
  const pace = x.month > 0 && x.lastMonth > 0 ? ch(x.month / day, x.lastMonth / pdim) : null
  const base = A('YEARS') && x.lytd > 0 ? x.lytd : null, yd = base ? ch(x.fy, base) : x.growthNote === 'vs same period last year' ? x.growth : null
  const dates = salesDates(x.asOf)
  const rows = [[dates.today, 'today', A('CURRENT'), null], [dates.month, 'month', A('CURRENT'), pace], [dates.last, 'last', A('MONTHS'), null], ['This year', 'fy', A('CURRENT'), yd], ['Last year', 'ly', A('YEARS'), null], ['Year before last', 'py', A('YEARS'), null]]
    .filter(r => r[2] && !(P[r[1]].n === undefined && P[r[1]].g === undefined))
  const gr = rows.some(([, k]) => P[k].g != null || P[k].r != null)
  return <div className="scroll"><table className="mini"><thead><tr><th />{gr && <><th>Gross</th><th>Returns</th></>}<th>Net</th><th>Change</th></tr></thead><tbody>
    {rows.map(([l, k, , d]) => <tr key={k}><td>{l}{k === 'month' && x.packing !== undefined && <small className="hint">Packing Slip · current month <b>{x.packing == null ? '--' : fmt(x.packing)}</b></small>}</td>{gr && <><td>{fmt(P[k].g)}</td><td className="rt">{P[k].r == null ? '–' : '− ' + fmt(P[k].r)}</td></>}<td><b>{fmt(P[k].n)}</b></td><td>{d == null ? '' : <Delta v={d} />}</td></tr>)}
  </tbody></table><small className="hint">Net = gross − returns. Change: daily pace against last month, and this year against the same months last year.</small></div>
}

/* ---------- 24-month trend: every month next to the month before and the same month last year ---------- */
const prevYear = k => (+k.slice(0, 4) - 1) + k.slice(4)
const fyOf = k => { const y = +k.slice(0, 4), m = +k.slice(5, 7); return m >= 4 ? y : y - 1 }
const St = ({ l, v, sub }) => <div className="st"><small>{l}</small><b>{v}</b>{sub && <small>{sub}</small>}</div>
const sum = a => a.reduce((t, p) => t + (p.n || 0), 0)

export function Trend24({ pts, name, color }) {
  const id = useId().replace(/:/g, ''), [tab, setTab] = useState('m')
  const s = (pts || []).filter(p => p && p.n != null)
  if (s.length < 2) return <div className="note">Monthly history isn’t available for {name} yet.</div>
  const live = s[s.length - 1].live, closed = live ? s.slice(0, -1) : s, at = new Map(s.map((p, i) => [p.k, i]))
  const data = s.map((p, i) => {
    const ly = at.has(prevYear(p.k)) ? s[at.get(prevYear(p.k))] : null, win = s.slice(Math.max(i - 2, 0), i + 1)
    return { ...p, m: mshort(p.k), full: ml(p.k) + (p.live ? ' (so far)' : ''), recent: i >= s.length - 12,
      mom: !p.live && i > 0 ? ch(p.n, s[i - 1].n) : null, yoy: !p.live && ly ? ch(p.n, ly.n) : null, lyn: ly ? ly.n : null,
      ma: !p.live && i >= 2 && win.every(w => !w.live) ? Math.round(sum(win) / 3) : null, rp: p.g > 0 ? Math.round((p.r || 0) / p.g * 1000) / 10 : null }
  })
  const hasYoY = data.some(d => d.yoy != null), hasGR = s.some(p => p.g != null), hasT = s.some(p => p.t > 0), hasRP = data.some(d => d.rp != null)
  const lastC = data[closed.length - 1], best = closed.reduce((a, p) => p.n > a.n ? p : a, closed[0]), worst = closed.reduce((a, p) => p.n < a.n ? p : a, closed[0])
  const nc = Math.min(12, closed.length - 12), cmp = nc >= 3 ? ch(sum(closed.slice(-nc)), sum(closed.slice(closed.length - nc - 12, closed.length - 12))) : null
  const mom3 = closed.length >= 6 ? ch(sum(closed.slice(-3)) / 3, sum(closed.slice(-6, -3)) / 3) : null
  const avg = closed.length ? sum(closed) / closed.length : 0

  /* year against year: April to March, this financial year beside the last one */
  const cy = fyOf(s[s.length - 1].k), key = (y, m) => (m >= 4 ? y : y + 1) + '-' + String(m).padStart(2, '0')
  const yy = Array.from({ length: 12 }, (_, j) => { const m = (j + 3) % 12 + 1, c = s[at.get(key(cy, m))], p = s[at.get(key(cy - 1, m))]
    return { m: mshort(key(cy, m)), cur: c?.n, prev: p?.n, live: !!c?.live, full: ml(key(cy, m)) } })
  const tabs = [['m', s.length + ' months'], ...(hasYoY ? [['y', 'Year vs year'], ['g', 'Growth %']] : []), ...(hasRP ? [['r', 'Returns %']] : [])]
  const t = tabs.some(x => x[0] === tab) ? tab : 'm'
  const xa = <XAxis dataKey="m" {...axis} interval={0} fontSize={10} />
  const ya = <YAxis tickFormatter={short} {...axis} width={44} fontSize={11} />
  const m0 = { top: 8, right: 4, left: -6, bottom: 0 }
  const chart = t === 'm'
    ? <ComposedChart data={data} margin={m0}><defs><Grad id={id} from={color} o1={1} o2={.55} /></defs><CartesianGrid stroke={grid} vertical={false} />
      <XAxis dataKey="k" {...axis} fontSize={10} interval={0} angle={data.length > 14 ? -60 : 0} textAnchor={data.length > 14 ? 'end' : 'middle'} height={data.length > 14 ? 44 : 30} tickFormatter={(k, i) => i === 0 || k.endsWith('-01') ? ml(k) : mshort(k)} />{ya}{tip}
      <Bar dataKey="n" name="Net sales" radius={[5, 5, 0, 0]} isAnimationActive={anim}>{data.map(d => <Cell key={d.k} fill={`url(#${id})`} fillOpacity={d.live ? .4 : d.recent ? 1 : .45} stroke={d.live ? color : 'none'} strokeDasharray="4 3" strokeWidth={2} />)}</Bar>
      <Line type="monotone" dataKey="ma" name="3-month average" stroke="#fff" strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls isAnimationActive={anim} />{hasT && <Line type="stepAfter" dataKey="t" name="Month target" stroke="#FBBF24" strokeWidth={2} dot={false} connectNulls isAnimationActive={anim} />}</ComposedChart>
    : t === 'y'
      ? <ComposedChart data={yy} margin={m0}><CartesianGrid stroke={grid} vertical={false} />{xa}{ya}{tip}
        <Bar dataKey="prev" name="Last year" fill="rgba(255,255,255,.38)" radius={[4, 4, 0, 0]} isAnimationActive={anim} /><Bar dataKey="cur" name="This year" fill={color} radius={[4, 4, 0, 0]} isAnimationActive={anim} /></ComposedChart>
      : t === 'g'
        ? <ComposedChart data={data.filter(d => d.yoy != null)} margin={m0}><CartesianGrid stroke={grid} vertical={false} />{xa}<YAxis tickFormatter={v => v + '%'} {...axis} width={44} fontSize={11} />{ptip}<ReferenceLine y={0} stroke="#fff" strokeOpacity={.5} />
          <Bar dataKey="yoy" name="Against same month last year" radius={[4, 4, 0, 0]} isAnimationActive={anim}>{data.filter(d => d.yoy != null).map(d => <Cell key={d.k} fill={d.yoy >= 0 ? '#34D399' : '#FB5C7C'} />)}</Bar></ComposedChart>
        : <ComposedChart data={data.filter(d => d.rp != null)} margin={m0}><CartesianGrid stroke={grid} vertical={false} />{xa}<YAxis tickFormatter={v => v + '%'} {...axis} width={44} fontSize={11} />{ptip}
          <Line type="monotone" dataKey="rp" name="Returns of gross" stroke="#FB5C7C" strokeWidth={3} dot={{ r: 3 }} isAnimationActive={anim} /></ComposedChart>
  const legend = { m: 'Faded bars are the earlier year. Dashed bar is this running month. White dashed line is the 3-month average.' + (hasT ? ' Yellow line is the month target.' : ''), y: 'Each month of this financial year (April to March) beside the same month last year.',
    g: 'Green: the month beat the same month last year. Red: it was lower.', r: 'Share of gross sales that came back as returns. Lower is better.' }[t]
  return <div className="card tcard" style={{ '--c': color }}>
    <div className="th2"><h3>{name}: {s.length}-month trend</h3>{tabs.length > 1 && <div className="seg">{tabs.map(([k, l]) => <button key={k} className={t === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>}</div>
    <small className="hint">{ml(s[0].k)} to {ml(s[s.length - 1].k)}: {s.length} months{live ? ', the last one is still running' : ''}</small>
    <div className="tst">
      {lastC && <St l={'Last closed month, ' + ml(lastC.k)} v={fmt(lastC.n)} sub={<>{lastC.mom != null && <><Delta v={lastC.mom} /> vs month before </>}{lastC.yoy != null && <><Delta v={lastC.yoy} /> vs last year</>}</>} />}
      {cmp != null && <St l={'Last ' + nc + ' months'} v={<Delta v={cmp} />} sub="against the same months a year before" />}
      {mom3 != null && <St l="Momentum" v={mom3 > 3 ? 'Rising' : mom3 < -3 ? 'Falling' : 'Steady'} sub={<>last 3 months <Delta v={mom3} /> vs the 3 before</>} />}
      <St l="Best month" v={fmt(best.n)} sub={ml(best.k)} /><St l="Weakest month" v={fmt(worst.n)} sub={ml(worst.k)} /><St l="Average month" v={fmt(avg)} sub={closed.length + ' closed months'} />
    </div>
    <div className="chart"><ResponsiveContainer>{chart}</ResponsiveContainer></div>
    <small className="hint">{legend}</small>
    <details className="mt" open><summary>Month by month</summary><div className="scroll"><table><thead><tr><th>Month</th>{hasGR && <><th>Gross</th><th>Returns</th></>}<th>Net</th>{hasT && <><th>Target</th><th>Achieved</th></>}<th>vs month before</th>{hasYoY && <><th>Same month last year</th><th>Change</th></>}</tr></thead><tbody>
      {[...data].reverse().map(d => <tr key={d.k}><td>{d.full}</td>{hasGR && <><td>{fmt(d.g)}</td><td className="rt">{fmt(d.r)}</td></>}<td><b>{fmt(d.n)}</b></td>{hasT && <><td>{d.t > 0 ? fmt(d.t) : '–'}</td><td>{d.t > 0 ? Math.round(d.ap ?? d.n / d.t * 100) + '%' : '–'}</td></>}<td>{d.mom == null ? '–' : <Delta v={d.mom} />}</td>
        {hasYoY && <><td>{fmt(d.lyn)}</td><td>{d.yoy == null ? '–' : <Delta v={d.yoy} />}</td></>}</tr>)}</tbody></table></div></details>
  </div>
}
