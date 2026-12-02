import { useState } from 'react'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip } from 'recharts'
import { get, K } from './loaders'
import { useLoad, Note, fmt, cap, unitName } from './ui'
import { salesDates } from './salesDates'

const nf = n => n == null ? '–' : Math.round(n).toLocaleString('en-IN')
const norm = n => String(n || '').toLowerCase().replace(/\s+sales$/, '').trim()
const dmy = a => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(a || ''); return m ? Number(m[3]) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[2]) - 1] + ' ' + m[1] : '' }
const clamp = v => Math.max(0, Math.min(100, v))

/* ======================= Life Science / Life Care: best and slowest selling products (by quantity) =======================
   GET /sales/{division}/top-products: saved nightly, recalculated when stale or missing. Whole-division access only. */
const PER = [['MONTH', 'This month', 'month_qty'], ['LAST_MONTH', 'Last month', 'last_month_qty'], ['THIS_YEAR', 'This year', 'this_year_qty'], ['LAST_YEAR', 'Last year', 'last_year_qty']]
export const rankingPeriods = (periods, asOf, erp = false) => PER.map(([k, label, field]) => [erp && k === 'THIS_YEAR' ? 'YEAR' : k, label, field])
  .filter(([k]) => periods?.[k] !== null)
  .map(([k, label, field]) => [k, k === 'MONTH' ? salesDates(asOf).month : k === 'LAST_MONTH' ? salesDates(asOf).last : label, field])

/* Two reported periods, with the exact figures beside the chart. No invented daily trend. */
export function ProductComparison({ rows, beforeLabel, afterLabel, quantity = false }) {
  const [code, setCode] = useState('')
  const items = [...new Map(rows.filter(x => typeof x.before === 'number' && typeof x.after === 'number').map(x => [x.code, x])).values()]
  const item = items.find(x => x.code === code) || items[0]
  if (!item) return null
  const format = quantity ? nf : fmt
  return <div className="product-comparison"><div className="th2"><h4>Performance comparison</h4>
    <select value={item.code} onChange={e => setCode(e.target.value)} aria-label="Product to compare">{items.map(x => <option key={x.code} value={x.code}>{x.name || x.code}</option>)}</select></div>
    <small className="hint">{item.name || item.code}: {beforeLabel} <b>{format(item.before)}</b> · {afterLabel} <b>{format(item.after)}</b>{quantity ? ' units' : ''}</small>
    <div className="chart" role="img" aria-label={`${item.name || item.code}: ${beforeLabel} ${format(item.before)}, ${afterLabel} ${format(item.after)}`}>
      <ResponsiveContainer><LineChart data={[{ label: beforeLabel, value: item.before }, { label: afterLabel, value: item.after }]} margin={{ top: 18, right: 28, bottom: 12, left: 12 }}>
        <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" /><XAxis dataKey="label" stroke="var(--muted)" tick={{ fontSize: 11 }} /><YAxis stroke="var(--muted)" tick={{ fontSize: 11 }} tickFormatter={format} width={85} />
        <Tooltip formatter={v => [format(v), quantity ? 'Units sold' : 'Sales value']} contentStyle={{ background: 'var(--ink)', color: 'var(--bone)', border: '1px solid var(--line)', borderRadius: 12 }} />
        <Line type="linear" dataKey="value" stroke="#14B8A6" strokeWidth={3} dot={{ r: 5 }} isAnimationActive={false} />
      </LineChart></ResponsiveContainer>
    </div></div>
}

function Rank({ kind, rows, field, max, others }) {
  const good = kind === 'good'
  return <div className={'pl ' + (good ? 'good' : 'bad')}>
    <div className="pl-h"><span className="pl-ic">{good ? '▲' : '▼'}</span><div><b>{good ? 'Top Performers' : 'Underperformers'}</b><small>{good ? 'Top 5 by quantity sold' : '5 lowest that still sold something'}</small></div></div>
    {rows.length === 0 ? <div className="pl-none">{good ? 'No eligible invoice quantities were found for this period.' : 'No additional products outside the top performers for this period.'}</div>
      : <ol>{rows.map(p => <li key={p.product_code + p.rank} className="pl-row">
        <span className={'pl-no r' + p.rank}>{p.rank}</span>
        <div className="pl-mid"><b title={p.product_name}>{p.product_name}</b><small>{p.product_code}</small>
          <span className="pl-bar"><i style={{ width: Math.max(clamp(p[field] / max * 100), p[field] > 0 ? 2 : 0) + '%' }} /></span>
          <span className="pl-ctx">{others.map(([l, f]) => <span key={f}>{l} <b>{nf(p[f])}</b></span>)}</span></div>
        <div className="pl-q"><b>{nf(p[field])}</b><small>units</small></div>
      </li>)}</ol>}
  </div>
}

export function TopProducts({ d, asOf }) {
  const r = useLoad(get.top(d), [d.slug], K.top(d.slug)), [pk, setPk] = useState('MONTH')
  const dates = salesDates(r.data?.as_of || asOf), P = r.data?.periods
  const periods = rankingPeriods(P, r.data?.as_of || asOf)
  const per = periods.find(p => p[0] === pk) || periods[0] || PER[0], key = per[0], field = per[2], others = periods.filter(p => p[0] !== key).map(p => [p[1], p[2]])
  const cur = P?.[key], compared = [...(cur?.good || []), ...(cur?.bad || [])].map(p => ({ code: p.product_code, name: p.product_name, before: p.last_month_qty, after: p.month_qty }))
  const max = cur ? Math.max(1, ...[...(cur.good || []), ...(cur.bad || [])].map(p => p[field] || 0)) : 1
  return <div className="card tp"><div className="th2"><h3>Product performance</h3>
    <div className="seg" role="tablist" aria-label="Period">{periods.map(([k, l]) => <button key={k} role="tab" aria-selected={k === key} className={k === key ? 'on' : ''} onClick={() => setPk(k)}>{l}</button>)}</div></div>
    <small className="hint">Counted by quantity sold, gift items left out. {r.data?.recalculated ? 'Recalculated from invoice data for this billing period.' : 'Saved rankings updated every night.'}{r.data?.computed_on ? ' Last calculated on ' + dmy(r.data.computed_on) + '.' : ''}</small>
    <Note s={r}>{!cur ? <div className="note">{cur === null ? 'This period is not part of your access.' : 'Rankings for this period have not been prepared yet. Refresh product rankings in the admin panel after updating the backend.'}</div>
      : <><div className="tp-grid"><Rank kind="good" rows={cur.good || []} field={field} max={max} others={others} /><Rank kind="bad" rows={cur.bad || []} field={field} max={max} others={others} /></div>
        <ProductComparison rows={compared} beforeLabel={dates.last + ' · full month'} afterLabel={dates.month + ' · so far'} quantity /></>}</Note></div>
}

/* ======================= ERP departments: top gainers and losers (in rupees) =======================
   GET /sales/erp/top-products: for the departments chosen by the backend (Exports, Institutional, Online) */
function Movers({ kind, rows, max }) {
  const up = kind === 'up'
  return <div className={'pl ' + (up ? 'good' : 'bad')}>
    <div className="pl-h"><span className="pl-ic">{up ? '▲' : '▼'}</span><div><b>{up ? 'Top Performers' : 'Underperformers'}</b><small>{up ? 'Biggest gains in sales value' : 'Biggest drops in sales value'}</small></div></div>
    {rows.length === 0 ? <div className="pl-none">{up ? 'No product grew in this period.' : 'No product fell in this period.'}</div>
      : <ol>{rows.map(p => <li key={p.item_code + p.rank} className="pl-row">
        <span className={'pl-no r' + p.rank}>{p.rank}</span>
        <div className="pl-mid"><b title={p.product}>{p.product}</b><small>{p.item_code}</small>
          <span className="pl-pair"><span className="pl-bar prev"><i style={{ width: clamp(p.previous / max * 100) + '%' }} /></span><em>Before {fmt(p.previous)}</em></span>
          <span className="pl-pair"><span className="pl-bar"><i style={{ width: Math.max(clamp(p.current / max * 100), p.current > 0 ? 2 : 0) + '%' }} /></span><em>Now {fmt(p.current)}</em></span></div>
        <div className="pl-q"><b>{up ? '+' : '−'} {fmt(Math.abs(p.change))}</b><small>{p.change_pct == null ? 'new' : (up ? '▲ ' : '▼ ') + cap(Math.abs(p.change_pct)) + '%'}</small></div>
      </li>)}</ol>}
  </div>
}

export function TopMovers({ name, asOf }) {
  const r = useLoad(get.erpTop, [], K.erpTop), [pk, setPk] = useState('MONTH')
  const seg = (r.data?.segments || []).find(s => norm(s.segment) === norm(name))
  if (!seg) return null
  const P = seg.periods || {}, periodList = rankingPeriods(P, r.data?.as_of || asOf, true), key = periodList.some(([k]) => k === pk) ? pk : periodList[0]?.[0], cur = P[key]
  const all = cur ? [...(cur.gainers || []), ...(cur.losers || [])] : [], max = Math.max(1, ...all.flatMap(p => [p.previous || 0, p.current || 0]))
  const reportDate = r.data?.as_of || asOf || new Date().toISOString().slice(0, 10), dates = salesDates(reportDate), [year, month] = reportDate.split('-').map(Number)
  const previousMonth = salesDates(`${month === 1 ? year - 1 : year}-${String(month === 1 ? 12 : month - 1).padStart(2, '0')}-01`).last
  const beforeLabel = key === 'LAST_YEAR' ? 'Year before last · full FY' : key === 'YEAR' ? 'Last FY · same dates' : key === 'LAST_MONTH' ? previousMonth + ' · full month' : dates.last + ' · same days'
  const afterLabel = key === 'LAST_YEAR' ? 'Last year · full FY' : key === 'YEAR' ? 'This FY · so far' : key === 'LAST_MONTH' ? dates.last + ' · full month' : dates.month + ' · so far'
  return <div className="card tp"><div className="th2"><h3>Product performance</h3>
    <div className="seg" role="tablist" aria-label="Period">{periodList.map(([k, l]) => <button key={k} role="tab" aria-selected={k === key} className={k === key ? 'on' : ''} onClick={() => setPk(k)}>{l}</button>)}</div></div>
    <small className="hint">{cur?.label ? cur.label + '. ' : ''}Amounts in ₹ {unitName()}. {r.data?.recalculated ? 'Recalculated from ERP invoice data.' : 'Saved rankings updated every night.'}{r.data?.computed_on ? ' Last calculated on ' + dmy(r.data.computed_on) + '.' : ''}</small>
    {cur ? <><div className="tp-grid"><Movers kind="up" rows={cur.gainers || []} max={max} /><Movers kind="down" rows={cur.losers || []} max={max} /></div>
      <ProductComparison rows={all.map(p => ({ code: p.item_code, name: p.product, before: p.previous, after: p.current }))} beforeLabel={beforeLabel} afterLabel={afterLabel} /></> : <div className="note">{cur === null ? 'This period is not part of your access.' : 'Rankings for this period have not been prepared yet. Refresh product rankings in the admin panel after updating the backend.'}</div>}</div>
}
