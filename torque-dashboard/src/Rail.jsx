import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts'
import { anim, fmt, tip, cap, allows, monthKey } from './ui'
import { periodsOf, fyLabels } from './Periods'
import { salesDates } from './salesDates'
import { salesTotal, salesMonthTotal } from './salesTotals'

const PILL = ['#FFA400', '#7C4DFF', '#FF5A5F', '#FF8FD0']
const pctOf = (v, t) => t > 0 ? Math.round((v || 0) / t * 100) : null

/* four headline cards: the year so far, this month and one coloured pill */
export function Highlights({ lines, onGo }) {
  return <div className="hl">{lines.map((l, i) => {
    const m = pctOf(l.month, l.mt), dates = salesDates(l.asOf)
    const pill = m != null ? m + '% of month target' : l.growth != null ? (l.growth >= 0 ? '▲ ' : '▼ ') + cap(Math.abs(l.growth)) + '% growth' : dates.month + ' ' + fmt(l.month)
    return <button key={l.id} className="hcard" onClick={() => l.go && onGo(l.go)}>
      <b>{fmt(l.fy)}</b><span>{l.name}, this year</span><small>{dates.month} {fmt(l.month)}</small>{allows(l.periods, 'CURRENT') && l.packing !== undefined && <small>Packing Slip · current month {l.packing == null ? '--' : fmt(l.packing)}</small>}<em className="hpill" style={{ background: PILL[i % PILL.length] }}>{pill}</em></button>
  })}</div>
}

const Row = ({ l, delta, onGo }) => <li><button className="rrow" onClick={() => l.go && onGo(l.go)}>
  <span className="avl" style={{ background: l.color }}>{l.name[0]}</span><span className="rn2"><b>{l.name}</b><small>{salesDates(l.asOf).month} {fmt(l.month)}</small>{allows(l.periods, 'CURRENT') && l.packing !== undefined && <small>Packing Slip · current month {l.packing == null ? '--' : fmt(l.packing)}</small>}</span>
  <span className="ra"><b>{fmt(l.fy)}</b><em className="rd">{delta}</em></span></button></li>

/* All accessible divisions plus the ERP grand total, counted once. */
function TotalCard({ x, data, total }) {
  const fy = fyLabels(x.asOf, x.fyl), rows = periodsOf(fy, x.asOf).filter(p => p.k !== 'today' && allows(x.periods, p.need) && !(x[p.n] === undefined && x[p.g] === undefined))
  const monthDates = salesDates(x.monthAsOf || x.asOf)
  const mp = x.mt > 0 && x.month != null ? Math.round(x.month / x.mt * 100) : null, yp = x.yt > 0 && x.fy != null ? Math.round(x.fy / x.yt * 100) : null
  const Tile = ({ label, n, pc, t, c }) => <div className="tt" style={{ '--c': c }}><small>{label}</small><b>{fmt(n)}</b>{pc != null && <em>{pc}% of {fmt(t)} target</em>}</div>
  return <div className="card tcard2"><h3>All segments total</h3>
    {data.length > 0 && <><div className="rdon"><ResponsiveContainer><PieChart>
      <Pie data={data} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="96%" paddingAngle={2} cornerRadius={6} stroke="none" isAnimationActive={anim}>{data.map((d, i) => <Cell key={i} fill={d.color} />)}</Pie>{tip}</PieChart></ResponsiveContainer>
      <div className="rdc"><small>Current year</small><b>{fmt(total)}</b></div></div>
      <ul className="rleg">{data.map(d => <li key={d.name}><i style={{ background: d.color }} />{d.name}<b>{total > 0 ? Math.round(d.value / total * 100) : 0}%</b></li>)}</ul></>}
    <div className="tts"><Tile label="Current year" n={x.fy} pc={yp} t={x.yt} c="#6366F1" /><Tile label="Current month" n={x.month} pc={mp} t={x.mt} c="#10B981" /></div>
    <ul className="tpl">{rows.map(p => { const g = x[p.g], r = x[p.r]
      return <li key={p.k}><span className="tpl-l"><b>{p.k === 'month' ? 'Current month' : p.k === 'last' ? monthDates.last : p.k === 'fy' ? 'Current year' : p.label}</b><small>{p.k === 'month' ? monthDates.month : p.k === 'fy' || p.k === 'ly' || p.k === 'py' ? p.sub.split(',')[0] : p.sub}</small></span>
        <span className="tpl-r"><b>{fmt(x[p.n])}</b>{g != null && r != null && <small>Gross {fmt(g)} <i>−</i> <span className="rt">Returns {fmt(r)}</span></small>}</span></li> })}</ul></div>
}

/* right-hand column: combined share ring, then divisions and ERP departments */
export function Rail({ erp, erpAll, divs, onGo }) {
  const erpTotal = erpAll || salesTotal(erp)
  const lines = [...divs.filter(l => !l.err).map(l => ({ ...l, yt: l.yt ?? l.at })), ...(erpTotal ? [{ ...erpTotal, name: 'ERP', color: '#F59E0B' }] : [])]
  const combined = salesTotal(lines)
  const datedDivs = divs.filter(l => !l.err && l.asOf)
  const monthAsOf = (datedDivs.find(l => l.d?.code === 'LIFE_SCIENCE') || datedDivs.find(l => l.d?.code === 'LIFE_CARE') || datedDivs[0])?.asOf || combined?.asOf
  const [y, m] = (monthAsOf || monthKey()).slice(0, 7).split('-').map(Number)
  const monthLines = [...divs, ...(erpAll ? [erpAll] : erp)]
  const current = salesMonthTotal(monthLines, monthKey(new Date(y, m - 1, 1)), { currentMonth: true })
  const previous = salesMonthTotal(monthLines, monthKey(new Date(y, m - 2, 1)))
  const all = combined && { ...combined, ...current, ...previous, monthAsOf }, total = all?.fy
  const data = total != null ? lines.map(l => ({ name: l.name, value: Math.max(l.fy || 0, 0), color: l.color })).filter(l => l.value > 0) : []
  return <aside className="rail" aria-label="Summary">
    {all && <TotalCard x={all} data={data} total={total} />}
    {divs.length > 0 && <div className="card"><h3>Divisions</h3><ul className="rlist">{divs.filter(l => !l.err).map(l => <Row key={l.id} l={l} onGo={onGo} delta={pctOf(l.month, l.mt) != null ? pctOf(l.month, l.mt) + '% of target' : l.growth != null ? (l.growth >= 0 ? '+' : '') + cap(l.growth) + '%' : ' '} />)}</ul></div>}
    {erp.length > 0 && <div className="card"><h3>ERP departments</h3><ul className="rlist">{erp.map(l => <Row key={l.id} l={l} onGo={onGo} delta={erpTotal?.fy > 0 && l.fy > 0 ? Math.round(l.fy / erpTotal.fy * 100) + '% of ERP' : ' '} />)}</ul></div>}
  </aside>
}
