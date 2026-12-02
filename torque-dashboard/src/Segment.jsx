import { useState } from 'react'
import { api } from './api'
import { fmt, useLoad, Note, ml, mshort, allows } from './ui'
import { Targets } from './Sections'
import { Trend24, Bars } from './Compare'
import { PeriodCards, SalesHero } from './Periods'
import { TopMovers } from './Products'
import Heat from './Heat'
import { ShareChart } from './Charts'
import { erpLine } from './data'
import { get, K } from './loaders'
import { salesDates } from './salesDates'

const colsOf = keys => keys.map(k => ({ k, label: mshort(k), full: ml(k) }))
const Fact = ({ l, v, sub }) => <div className="fact"><small>{l}</small><b>{v}</b>{sub && <small>{sub}</small>}</div>

/* Exports only: countries from the detail already loaded, press a row to load its parties */
function Parties({ seg, rows, total, asOf }) {
  const [country, setCountry] = useState(null)
  const pd = useLoad(() => country ? api('/sales/erp/detail?segment=' + encodeURIComponent(seg) + '&country=' + encodeURIComponent(country)) : Promise.resolve(null), [seg, country])
  const list = [...(country ? pd.data?.rows || [] : rows)].sort((a, b) => (b.fy_net ?? b.month_net ?? 0) - (a.fy_net ?? a.month_net ?? 0)), tot = country ? pd.data?.total : total
  const open = x => { if (!country) setCountry(x.name) }
  return <div className="card scroll"><h3>{country ? <>{country}: parties <button className="link" onClick={() => setCountry(null)}>back to countries</button></> : 'Countries (press a row to see its parties)'}</h3>
    {country && pd.loading ? <div className="note">Loading…</div> : country && pd.err ? <div className="note lock">{pd.err}</div> :
      <table><thead><tr><th>{country ? 'Party' : 'Country'}</th><th>{salesDates(pd.data?.as_of || asOf).today}</th><th>{salesDates(pd.data?.as_of || asOf).month}</th><th>This year</th><th>Last year</th></tr></thead><tbody>
        {list.map(x => <tr key={x.name + (x.cust_code || '')} className={country ? '' : 'click'} tabIndex={country ? undefined : 0} onClick={() => open(x)} onKeyDown={e => e.key === 'Enter' && open(x)}><td>{x.name}</td><td>{fmt(x.today_net)}</td><td>{fmt(x.month_net)}</td><td>{fmt(x.fy_net)}</td><td>{fmt(x.last_fy)}</td></tr>)}
        {tot && <tr className="tot"><td>Total</td><td>{fmt(tot.today_net)}</td><td>{fmt(tot.month_net)}</td><td>{fmt(tot.fy_net)}</td><td>{fmt(tot.last_fy)}</td></tr>}
      </tbody></table>}
  </div>
}

/* One ERP department and nothing else: five tiles, 12-month trend, heat map, the detail figures and a month table. */
export default function Segment({ name, color, has }) {
  const r = useLoad(() => get.seg(name, has), [name], K.seg(name))
  const d = r.data, rows = d?.cur?.segments || [], c = rows.slice(0, -1).find(x => x.segment === name)
  const periods = Array.isArray(d?.segs) ? d.segs.find(x => x.name === name)?.periods : null
  const l = c ? { ...erpLine(d.cur, d.past?.segments || [], c, rows.indexOf(c), periods, d.mon), color } : null
  const s = l?.series || [], p = l?.p
  const drows = d?.det?.level === 'country' ? d.det.rows || [] : [], nowKey = (d?.cur?.as_of || '').slice(0, 7)
  const byCountry = drows.length > 0
  const hcols = colsOf(byCountry ? [...(d.det.month_keys || []), nowKey] : s.map(x => x.k))
  const hrows = byCountry
    ? [...drows].sort((a, b) => (b.fy_net ?? b.month_net ?? 0) - (a.fy_net ?? a.month_net ?? 0)).map(x => ({ name: x.name, vals: { ...x.months, [nowKey]: x.month_net } }))
    : [{ name: l?.name || name, vals: Object.fromEntries(s.map(x => [x.k, x.v])) }]
  return <div className="bd">
    <Note s={r}>
      {l && (d.cur.fy_history_ready === false || d.past?.history_ready === false) && <div className="note warn">Last year’s figures are still being prepared, so last year and the monthly history may be empty for a little while.</div>}
      {!l ? <div className="note lock">{name} is not in your current data, or you have no access to it.</div> : <>
        <SalesHero x={l} name={l.name} color={color} />
        <PeriodCards x={l} />
        <TopMovers name={l.c?.segment || l.name} asOf={l.asOf} />
        <Targets x={l} />
        {allows(periods, 'MONTHS') && <Trend24 pts={s.map(x => ({ k: x.k, n: x.v, g: x.g, r: x.r, t: x.t, ap: x.ap, live: x.live }))} name={l.name} color={color} />}
        {allows(periods, 'MONTHS') && s.length < 20 && <small className="hint">Showing {s.length} months: the monthly history of this department has not been built for more months yet.</small>}
        {p && allows(periods, 'YEARS') && <div className="card"><h3>Year by year</h3><Bars color={color} items={[{ label: 'This year so far', v: l.fy }, { label: d.past.last_fy_label || 'Last year', v: p.last_fy }, { label: d.past.prev_fy_label || 'Year before', v: p.prev_fy }]} />
          {p.fy_growth_pct != null && <small className="hint">Last year against the one before: <span className={p.fy_growth_pct >= 0 ? 'pos' : 'neg'}>{p.fy_growth_pct >= 0 ? '▲' : '▼'} {Math.abs(p.fy_growth_pct)}%</span></small>}</div>}
        {allows(periods, 'MONTHS') && <div className="card"><h3>{byCountry ? 'Country by month heat map' : 'Month heat map'}</h3>
          <Heat cols={hcols} rows={hrows} />
          <small className="hint">{byCountry ? 'Countries ranked by this year. Invoice value, returns are not netted.' : 'This department has no country or party breakdown, so its months are shown in one row.'}</small></div>}
        {byCountry && <ShareChart title="Share of this year by country" data={drows.map(x => ({ name: x.name, value: x.fy_net ?? x.month_net ?? 0 }))} />}
        {byCountry && <Parties seg={name} rows={drows} total={d.det.total} asOf={d.det.as_of || l.asOf} />}
        <div className="card"><h3>In detail</h3><div className="facts">
          {p && <><Fact l={d.past.last_fy_label} v={fmt(p.last_fy)} sub="last financial year" /><Fact l={d.past.prev_fy_label} v={fmt(p.prev_fy)} sub="the year before" />
            <Fact l="Year on year" v={p.fy_growth_pct == null ? '–' : p.fy_growth_pct + '%'} sub="last year vs the one before" /><Fact l="Last 11 months" v={fmt(p.last_11_months_total)} /></>}
          {l.yt > 0 && <Fact l="Year target done" v={Math.round((l.fy || 0) / l.yt * 100) + '%'} sub={'of ' + fmt(l.yt)} />}
        </div></div>
      </>}
    </Note>
  </div>
}
