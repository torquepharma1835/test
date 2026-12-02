import { useId } from 'react'
import { ComposedChart, Area, Bar, Line, Cell, XAxis, YAxis, CartesianGrid, ResponsiveContainer, ReferenceDot } from 'recharts'
import { anim, fmt, tip, axis, grid, Grad, Kpi, allows, cap, short } from './ui'
import { salesDates } from './salesDates'

const ach = (v, t) => t ? Math.round((v || 0) / t * 100) + '%' : '–'
const tsub = (t, v) => t > 0 ? ach(v, t) + ' of ' + fmt(t) : ' '

/* Semicircle gauge: how far a figure is towards its target (or, with no target, towards last month / last year) */
function Gauge({ title, value, ratio, caption, from, to }) {
  const id = useId().replace(/:/g, ''), p = ratio == null ? 0 : Math.max(0, Math.min(ratio, 100))
  return <div className="gcard"><small className="gt">{title}</small>
    <svg viewBox="0 0 120 70" className="gsvg" role="img" aria-label={title + ': ' + (ratio == null ? 'no figure to compare' : Math.round(ratio) + ' percent')}>
      <defs><linearGradient id={id} x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor={from} /><stop offset="1" stopColor={to} /></linearGradient></defs>
      <path d="M12 60 A48 48 0 0 1 108 60" pathLength="100" className="gbg" />
      <path d="M12 60 A48 48 0 0 1 108 60" pathLength="100" className="gp" stroke={`url(#${id})`} style={{ strokeDasharray: p + ' 100' }} />
      <text x="60" y="52" className="gpct">{ratio == null ? '–' : Math.round(ratio) + '%'}</text>
    </svg>
    <b className="gv">{value}</b><small className="gc">{caption}</small></div>
}

/* ring: how much of this month's gross went back as returns */
function Donut({ g, r, n }) {
  const share = g > 0 ? Math.max(0, Math.min((r || 0) / g * 100, 100)) : 0
  return <div className="gcard"><small className="gt">Net and returns, this month</small>
    <svg viewBox="0 0 120 70" className="gsvg" role="img" aria-label={'Returns are ' + Math.round(share) + ' percent of gross'}>
      <circle cx="60" cy="35" r="27" className="dnet" /><circle cx="60" cy="35" r="27" pathLength="100" className="dret" style={{ strokeDasharray: share + ' 100' }} transform="rotate(-90 60 35)" />
      <text x="60" y="33" className="gpct sm">{Math.round(share)}%</text><text x="60" y="46" className="gsub">returned</text>
    </svg>
    <b className="gv">{fmt(n)}</b><small className="gc">Gross {fmt(g)} · Returns {fmt(r)}</small></div>
}

/* today, this month, last month, this year, last year as gauges and coloured chips; full = also the net / returns ring */
export function Tiles({ x, full }) {
  const pc = (v, t) => t > 0 ? (v || 0) / t * 100 : null
  const mRatio = x.mt > 0 ? pc(x.month, x.mt) : pc(x.month, x.lastMonth), mCap = x.mt > 0 ? 'of target ' + fmt(x.mt) : x.lastMonth > 0 ? 'of last month' : 'no target set'
  const yRatio = x.yt > 0 ? pc(x.fy, x.yt) : pc(x.fy, x.last), yCap = x.yt > 0 ? 'of target ' + fmt(x.yt) : x.last > 0 ? 'of last year' : 'no target set'
  const avg = x.month > 0 ? x.month / new Date().getDate() : 0, ring = full && x.mg > 0
  const gr = x.growth != null ? (x.growth >= 0 ? '▲ ' : '▼ ') + cap(Math.abs(x.growth)) + '% ' + (x.growthNote || 'vs last year') : (x.lastNote || ' ')
  const A = p => allows(x.periods, p)                       // CURRENT = today and this month, MONTHS = last month and the monthly history, YEARS = last year
  const chips = [A('CURRENT'), A('MONTHS'), A('YEARS')].filter(Boolean).length
  return <div className="mtx">
    <div className={'gauges' + (ring && A('CURRENT') ? ' three' : '')}>
      {A('CURRENT') && <Gauge title="This month" value={fmt(x.month)} ratio={mRatio} caption={mCap} from="#10B981" to="#A7F3D0" />}
      {A('CURRENT') && (A('MONTHS') || A('YEARS')) && <Gauge title="This year" value={fmt(x.fy)} ratio={yRatio} caption={yCap} from="#F59E0B" to="#FDE68A" />}
      {ring && A('CURRENT') && <Donut g={x.mg} r={x.mr} n={x.month} />}
    </div>
    {chips > 0 && <div className="chips3" style={{ gridTemplateColumns: `repeat(${chips},minmax(0,1fr))` }}>
      {A('CURRENT') && <Kpi c="r" label="Today" value={fmt(x.today)} sub={avg > 0 ? 'avg day ' + fmt(avg) : ' '} />}
      {A('MONTHS') && <Kpi c="v" label="Last month" value={fmt(x.lastMonth)} sub={x.lastMonth > 0 && x.month != null ? 'this month ' + Math.round(x.month / x.lastMonth * 100) + '%' : ' '} />}
      {A('YEARS') && <Kpi c="b" label="Last year" value={fmt(x.last)} sub={gr} />}
    </div>}
    {x.mg != null && A('CURRENT') && <div className="gstrip" aria-label="This month: gross, returns and net"><small>This month</small>
      <span><i style={{ background: '#38BDF8' }} />Gross<b>{fmt(x.mg)}</b></span><span><i style={{ background: '#FB5C7C' }} />Returns<b>{fmt(x.mr)}</b></span><span><i style={{ background: '#34D399' }} />Net<b>{fmt(x.month)}</b></span></div>}
  </div>
}

/* gross, returns and net for each period (Life Science / Life Care overview) */
export const GRN = ({ rows, note }) => <div className="card scroll"><h3>Gross, returns and net</h3><table><thead><tr><th>Period</th><th>Gross</th><th>Returns</th><th>Net</th><th className="hm">Invoices</th></tr></thead><tbody>
  {rows.map(x => <tr key={x.label}><td>{x.label}</td><td>{fmt(x.g)}</td><td>{fmt(x.r)}</td><td><b>{fmt(x.n)}</b></td><td className="hm">{x.inv ?? '–'}</td></tr>)}</tbody></table>{note && <small className="hint">{note}</small>}</div>

/* 12-month trend of one line: actual against the dashed target, plus a month-wise target table.
   bare = no card around it (used inside a line card). */
export function LineTrend({ l, bare, big }) {
  const id = useId().replace(/:/g, ''), s = l.series || [], last = s[s.length - 1]
  if (s.length < 2) return <div className="note">Monthly history isn’t available for {l.name} yet.</div>
  const total = s.reduce((a, x) => a + (x.v || 0), 0), peak = s.reduce((a, x) => x.v > a.v ? x : a, s[0])
  const hasT = s.some(p => p.t != null), area = l.kind !== 'bar' && l.kind !== 'line'
  const main = l.kind === 'bar'
    ? <Bar dataKey="v" name="Sales" radius={[6, 6, 0, 0]} isAnimationActive={anim}>{s.map((x, i) => <Cell key={i} fill={`url(#${id})`} fillOpacity={x.live ? .45 : 1} stroke={x.live ? l.color : 'none'} strokeDasharray="4 3" strokeWidth={2} />)}</Bar>
    : l.kind === 'line'
      ? <Line type="monotone" dataKey="v" name="Sales" stroke={l.color} strokeWidth={3} dot={{ r: 3, fill: '#0A0A23', stroke: l.color, strokeWidth: 2.5 }} activeDot={{ r: 6 }} isAnimationActive={anim} />
      : <Area type="monotone" dataKey="v" name="Sales" stroke={l.color} strokeWidth={3} fill={`url(#${id})`} isAnimationActive={anim} />
  const body = <>
    <div className="tsum"><span>Last {s.length} months <b>{fmt(total)}</b></span><span>Best <b>{peak.full.replace(' (so far)', '')}</b></span></div>
    <div className={'chart' + (big ? '' : ' sm')}><ResponsiveContainer><ComposedChart data={s} margin={{ top: 8, right: 4, left: -6, bottom: 0 }}>
      <defs><Grad id={id} from={l.color} o1={area ? .8 : 1} o2={area ? 0 : .5} /></defs>
      <CartesianGrid stroke={grid} vertical={false} /><XAxis dataKey="m" {...axis} interval={0} angle={s.length > 13 ? -60 : 0} textAnchor={s.length > 13 ? 'end' : 'middle'} height={s.length > 13 ? 38 : 30} fontSize={s.length > 13 ? 9 : 11} /><YAxis tickFormatter={short} {...axis} width={44} fontSize={11} />{tip}
      {main}{hasT && <Line type="monotone" dataKey="t" name="Target" stroke="#fff" strokeOpacity={.8} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={anim} />}
      {last && <ReferenceDot x={last.m} y={last.v} r={5} fill="#fff" stroke={l.color} strokeWidth={3} />}
    </ComposedChart></ResponsiveContainer></div>
    {hasT && <details className="mt"><summary>Month-wise target<span className="chip">Sample</span></summary><div className="scroll"><table><thead><tr><th>Month</th><th>Sales</th><th>Target</th><th>Done</th></tr></thead><tbody>
      {[...s].reverse().map(p => <tr key={p.k}><td>{p.full}</td><td>{fmt(p.v)}</td><td>{fmt(p.t)}</td><td><span className={p.v >= p.t ? 'pos' : 'neg'}>{ach(p.v, p.t)}</span></td></tr>)}</tbody></table></div></details>}
  </>
  return bare ? <div className="tbare">{body}</div> : <div className="card tcard" style={{ '--c': l.color }}>{body}</div>
}

/* month and year targets as two progress bars; the targets come from the API and are 0 until someone sets them */
const Prog = ({ label, v, t, color }) => { const x = t > 0 ? Math.round((v || 0) / t * 100) : null
  return <div className="tgt"><div className="tl"><span>{label}</span><b>{t > 0 ? fmt(v) + ' of ' + fmt(t) : 'No target set'}</b></div>
    <div className="tb"><i style={{ width: Math.min(x ?? 0, 100) + '%', background: color }} /></div>{x != null && <small>{x}% reached</small>}</div> }
export const Targets = ({ x }) => <div className="card"><h3>Targets</h3><div className="tgrid2"><Prog label={salesDates(x.asOf).month} v={x.month} t={x.mt} color="linear-gradient(90deg,#00E07A,#5CFFB2)" /><Prog label="This year" v={x.fy} t={x.yt} color="linear-gradient(90deg,#FFB400,#FFE63D)" /></div></div>
