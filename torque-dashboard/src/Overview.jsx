import { useEffect } from 'react'
import { DIV_COLORS, useLoad, allows } from './ui'
import { LineTrend } from './Sections'
import { Mini } from './Compare'
import { KINDS, erpLine, divLine } from './data'
import { get, K } from './loaders'
import Schemes from './Schemes'
import { Highlights, Rail } from './Rail'
import { removeCached } from './cache'

/* Overview order: Life Science, then Life Care, then the ERP departments with Exports and Institutional first */
const DIV_ORDER = { LIFE_SCIENCE: 0, LIFE_CARE: 1 }, ERP_FIRST = ['Exports', 'Institutional']
const erpRank = n => { const i = ERP_FIRST.indexOf(n); return i < 0 ? 99 : i }

/* a compact summary card; the button opens the full page of that line */
const LineCard = ({ l, onGo }) => <section id={'line-' + l.id} className="lcard" style={{ '--c': l.color }}>
  <div className="lh"><i /><h3>{l.name}</h3></div>
  {l.err ? <div className="note lock">{l.err}</div> : <><Mini x={l} />{allows(l.periods, 'MONTHS') && <LineTrend l={l} bare />}
    {l.go && <div className="acts"><button className="act on" onClick={() => onGo(l.go)}>Full details</button></div>}</>}
</section>

const Skeleton = () => <div className="lgrid" aria-busy="true" aria-label="Loading">{[0, 1, 2, 3].map(i => <div key={i} className="skel" />)}</div>

export function overviewLines({ cur, past, segs, mon, dv }) {
  const per = Object.fromEntries((Array.isArray(segs) ? segs : []).map(s => [s.name, s.periods]))
  const pr = past?.segments || [], segments = cur?.segments || []
  const erpL = segments.slice(0, -1).map((c, i) => erpLine(cur, pr, c, i, per[c.segment], mon)).sort((a, b) => erpRank(a.name) - erpRank(b.name))
  const totRow = segments.length && /total/i.test(segments[segments.length - 1].segment) ? segments[segments.length - 1] : null
  const erpAll = totRow ? erpLine(cur, pr, totRow, 0, per[totRow.segment], mon) : null
  const divL = (dv || []).map((r, i) => ({ r, i })).sort((a, b) => (DIV_ORDER[a.r.d.code] ?? 9) - (DIV_ORDER[b.r.d.code] ?? 9))
    .map(({ r, i }) => divLine(r, DIV_COLORS[i % DIV_COLORS.length], KINDS[i % 3]))
  return { erpL, erpAll, divL }
}

function OverviewSummary({ divisions, current, onGo }) {
  const key = K.summary(divisions.map(d => d.slug).join('|'))
  const result = useLoad(() => get.summary(divisions), [key], key), packet = result.data
  const blocked = !!packet && (
    current.cur.status === 403 && !!packet.cur || current.past.status === 403 && !!packet.past ||
    current.segs.status === 403 && packet.segs?.length > 0 || current.mon.status === 403 && !!packet.mon ||
    current.dv.data?.some(r => r.denied && packet.dv?.some(old => old.d.slug === r.d.slug && old.o)) ||
    current.dv.data?.some(r => r.o && packet.dv?.some(old => old.d.slug === r.d.slug && old.o &&
      (JSON.stringify(r.o.allowed_periods) !== JSON.stringify(old.o.allowed_periods) ||
        old.o.rows?.some(row => !(r.o.rows || []).some(next => (next.depot_code ?? next.code ?? next.name) === (row.depot_code ?? row.code ?? row.name)))))) ||
    Array.isArray(current.segs.data) && packet.segs?.some(old => {
      const next = current.segs.data.find(r => r.name === old.name)
      return !next || Array.isArray(next.periods) && (old.periods || ['CURRENT', 'MONTHS', 'YEARS']).some(p => !next.periods.includes(p))
    }) ||
    current.cur.data?.segments && packet.cur?.segments?.some(old => !current.cur.data.segments.some(r => r.segment === old.segment))
  )
  useEffect(() => { if (blocked) removeCached(key) }, [blocked, key, packet])
  if (!packet || blocked) return null
  const { erpL, erpAll, divL } = overviewLines(packet)
  return erpL.length || divL.some(l => !l.err) ? <Rail erp={erpL} erpAll={erpAll} divs={divL} onGo={onGo} /> : null
}

export default function Overview({ divisions, ready, onGo, canAll }) {
  const key = divisions.map(d => d.slug).join('|'), hasDiv = ready && divisions.length > 0
  /* the third argument is the saved-copy key: the screen shows the saved copy at once and refreshes it in the background every minute */
  const cur = useLoad(get.cur, [], K.cur), past = useLoad(get.past, [], K.past), segs = useLoad(get.segs, [], K.segs), emon = useLoad(get.erpmon, [], K.erpmon)
  const dv = useLoad(() => ready ? get.ovDiv(divisions) : Promise.resolve([]), [ready, key], ready ? K.ov(key) : undefined)
  const loading = cur.loading || past.loading || dv.loading || !ready
  const { erpL, divL } = overviewLines({ cur: loading || cur.err ? null : cur.data, past: past.data, segs: segs.data, mon: emon.data, dv: loading ? [] : dv.data })
  const notReady = !loading && (cur.data?.fy_history_ready === false || past.data?.history_ready === false || divL.some(l => l.hist))
  const hl = [...divL, ...erpL].filter(l => !l.err).slice(0, 4)
  return <div className="ovgrid">
    <div className="ovmain">
      <Schemes canAll={canAll} />
      {loading ? <Skeleton /> : <>
        {notReady && <div className="note warn">Last year’s figures are still being prepared, so last year, growth and the monthly history may be empty for a little while.</div>}
        {hl.length > 0 && <Highlights lines={hl} onGo={onGo} />}
        {cur.err && cur.status !== 403 && <div className="note lock">{cur.err}</div>}
        {divL.length > 0 && <><div className="sec"><h2>Divisions</h2><p>Press Full details for the 24-month trend, every comparison and the zone, depot or state split.</p></div><div className="lgrid">{divL.map(l => <LineCard key={l.id} l={l} onGo={onGo} />)}</div></>}
        {erpL.length > 0 && <><div className="sec"><h2>ERP</h2><p>Each department on its own. Press Full details for its heat map and every figure.</p></div><div className="lgrid">{erpL.map(l => <LineCard key={l.id} l={l} onGo={onGo} />)}</div></>}
        {!erpL.length && !divL.length && (!cur.err || cur.status === 403) && <div className="note lock">No sales data is available for your access.</div>}</>}
    </div>
    {ready && <OverviewSummary key={key} divisions={divisions} current={{ cur, past, segs, mon: emon, dv }} onGo={onGo} />}
  </div>
}
