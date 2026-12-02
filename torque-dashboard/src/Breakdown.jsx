import { useState } from 'react'
import { get, K } from './loaders'
import { fmt, useLoad, Note, ml, allows } from './ui'
import { ShareChart } from './Charts'
import { Targets } from './Sections'
import { Trend24 } from './Compare'
import { TopProducts } from './Products'
import { PeriodCards, SalesHero, RankCards, PeriodChips, periodsOf, fyLabels, retPct } from './Periods'
import Heat from './Heat'
import { cellPts, levelMonthPoints, VIEW, viewsOf, zoneTable, depotTable, stateTable, zoneGap, rowOf, levelTotal, UNASSIGNED } from './data'
import { salesDates } from './salesDates'

/* achievement in percent. null (never 0) when the figure is hidden from this person or there is no target */
const pc = (v, t) => v == null || !(t > 0) ? null : Math.round(v / t * 100)
const Pct = ({ v, t, p }) => { const x = p ?? pc(v, t); return x == null ? '–' : <span className={x >= 100 ? 'pos' : 'neg'}>{Math.round(x)}%</span> }
const byFy = (a, b) => (b.fy ?? -Infinity) - (a.fy ?? -Infinity)
const NOUN = { zone: 'zone', depot: 'depot', state: 'state' }
const nameOf = x => x.name ?? x.zone ?? x.depot_code ?? ''

/* every row as Gross − Returns = Net for the period chosen above (today ... year before last) */
const GT = ({ rows, total, label, pdef, showPacking }) => {
  if (!pdef) return null
  const all = [...rows, ...(total ? [{ ...total, name: 'Total', key: 'total', tot: true }] : [])], gr = rows.some(x => x[pdef.g] != null || x[pdef.r] != null)
  return <><small className="hint">{pdef.label}: {pdef.sub}.{gr ? ' Net sales = gross sales minus returns.' : ''}</small>
    <table><thead><tr><th>{label}</th>{gr && <th>Gross sales</th>}{gr && <th>Returns</th>}<th>Net sales</th>{gr && <th className="hm">Returns %</th>}{showPacking && pdef.k === 'month' && <th>Packing Slip</th>}</tr></thead><tbody>
      {all.map(x => <tr key={x.key || x.name} className={(x.tot ? 'tot ' : '') + (x.nosales ? 'dim' : '')}><td>{x.name}</td>{gr && <td>{fmt(x[pdef.g])}</td>}{gr && <td className="rt">{x[pdef.r] == null ? '–' : '− ' + fmt(x[pdef.r])}</td>}<td><b>{fmt(x[pdef.n])}</b></td>{gr && <td className="hm">{retPct(x[pdef.g], x[pdef.r]) == null ? '–' : retPct(x[pdef.g], x[pdef.r]) + '%'}</td>}{showPacking && pdef.k === 'month' && <td>{x.packing == null ? '--' : fmt(x.packing)}</td>}</tr>)}</tbody></table></>
}

/* A division. No view = its overview: today / month / year with net, gross and returns, targets, the 24-month trend and a heat map.
   With a view = that split (backend v52): Zone wise (every zone, even empty, plus Unassigned), Depot wise (Life Science) or State wise (Life Care), each with its zone. */
export default function Breakdown({ d, color, view, onGo }) {
  const primary = d.code === 'LIFE_CARE' || d.code === 'LIFE_SCIENCE'
  const [gm, setGm] = useState(false), [sel, setSel] = useState(null), [zf, setZf] = useState(''), [lay, setLay] = useState('cards'), [pk, setPk] = useState(primary ? 'month' : 'fy')
  const home = !view, v = view || viewsOf(d)[0], isZone = v === 'zone', isState = v === 'state', label = NOUN[v][0].toUpperCase() + NOUN[v].slice(1)
  const memberWord = d.code === 'LIFE_CARE' ? 'states' : 'depots'
  const r = useLoad(get.bd(d, v), [d.slug, v], K.bd(d.slug, v))

  const D = r.data, src = D && (isState ? D.states : D.ov)
  const t = D ? (isZone ? zoneTable(D.structure, D.ov) : isState ? stateTable(D.states) : depotTable(D.structure, D.ov)) : { rows: [], total: null }
  const rows = [...t.rows].sort(byFy), un = t.unassigned || null, total = t.total
  const asOf = src?.as_of || D?.ov?.as_of || '', per = src?.allowed_periods ?? D?.ov?.allowed_periods ?? null   // blocks this person may use (null = all)
  const ovT = D?.ov?.total ? rowOf(D.ov.total) : null
  /* the whole division: the state view's own total, with any gap (like gross and returns) filled from the zone overview */
  const whole = total && (isState && ovT ? { ...Object.fromEntries(Object.entries(ovT).filter(([k]) => k !== 'name')), ...Object.fromEntries(Object.entries(total).filter(([, x]) => x != null)), mt: total.mt || ovT.mt, at: total.at || ovT.at } : total)
  const fyl = { cur: src?.this_fy_label, last: src?.last_fy_label, prev: src?.prev_fy_label }

  /* filter by zone (depot and state views) */
  const zones = [...new Set(rows.map(x => x.zone).filter(z => z && z !== UNASSIGNED))].sort(), hasLoose = rows.some(x => x.zone === UNASSIGNED)
  const shown = !isZone && zf ? rows.filter(x => x.zone === zf) : rows
  const lines = [...shown, ...(un ? [un] : [])]
  const scoped = !isZone && zf ? levelTotal(lines, per, asOf) : whole
  const tx = scoped && { ...scoped, packing: primary ? scoped.packing ?? null : undefined, periods: per, yt: scoped.at, lastNote: 'full year', asOf, fyl }
  const dates = salesDates(asOf)
  const plist = periodsOf(fyLabels(asOf, fyl), asOf).filter(p => allows(per, p.need) && lines.some(x => !(x[p.g] === undefined && x[p.n] === undefined))), pdef = plist.find(p => p.k === pk) || plist.find(p => p.k === 'fy') || plist[0]

  const mrows = D?.mon?.rows || [], mrowOf = x => mrows.find(y => (x.code && (y.depot_code === x.code || y.code === x.code || nameOf(y) === x.code)) || nameOf(y) === x.name)
  const canSel = !home && lines.length > 0, vk = d.slug + ':' + v
  const selRow = canSel && sel?.k === vk ? lines.find(x => x.key === sel.key) : null
  const selDepot = isState && selRow && sel.depot ? selRow.depots?.find(x => (x.code || x.name) === sel.depot) : null
  const selected = selDepot || selRow
  const focus = selected ? { ...selected, packing: primary ? selected.packing ?? null : undefined, periods: per, asOf, yt: selected.at, lastNote: 'full year', fyl } : tx
  const fpts = selDepot ? null : selRow ? cellPts(mrowOf(selRow)) : zf ? levelMonthPoints(lines.map(mrowOf), D?.mon?.months || []) : D?.mon?.total?.months?.length ? cellPts(D.mon.total) : null
  const fname = selDepot ? selRow.name + ' · ' + selDepot.name : selRow ? selRow.name : home ? d.name : zf ? d.name + ' · ' + zf + ', all ' + NOUN[v] + 's' : d.name + ', all ' + NOUN[v] + 's'
  const pick = x => { if (!canSel) return; setSel({ k: vk, key: x.key }); requestAnimationFrame(() => document.getElementById('focus')?.scrollIntoView({ behavior: 'smooth', block: 'start' })) }

  const hrows = [...mrows].sort((a, b) => (b.total_net || 0) - (a.total_net || 0)).map(x => ({ name: nameOf(x), vals: Object.fromEntries((x.months || []).map(c => [c.month, c.net])) }))
  const hcols = (D?.mon?.months || []).map(k => ({ k, label: ml(k), full: ml(k) }))
  const notReady = [D?.ov, D?.states].some(x => x?.history_ready === false)
  const gap = isZone && D ? zoneGap(t) : null
  const heat = hrows.length > 0 && hcols.length > 0 && allows(per, 'MONTHS') && <div className="card"><h3>{label} by month heat map</h3><Heat cols={hcols} rows={hrows} /><small className="hint">Ranked by 24-month sales, all 24 months. Net sales. Scroll sideways for the older months.</small></div>
  const members = selRow?.members || []
  const panel = focus && (home || selected || zf) && <>
    <div className="sec" id="focus"><h2>{fname}</h2><p>{selected ? 'Showing this ' + (selDepot ? 'depot' : NOUN[v]) + ' only.' : home ? 'Today, this month and this year, each compared with the one before.' : zf ? 'Showing ' + zf + ' only. Press a row below to see one ' + NOUN[v] + '.' : 'Whole division. Press a row below to see one ' + NOUN[v] + '.'}{selDepot && <button className="link" onClick={() => setSel({ k: vk, key: selRow.key })}>Show state</button>}{selRow && <button className="link" onClick={() => setSel(null)}>Show all</button>}</p></div>
    {isZone && selRow && <div className="card"><h3>{memberWord[0].toUpperCase() + memberWord.slice(1) + (selRow.unassigned ? ' under Unassigned' : ' in this zone')}</h3>
      {members.length ? <div className="chips">{members.map(m => <span key={m.id}>{m.name}</span>)}</div> : <small className="hint">Nothing is placed here yet.</small>}</div>}
    <SalesHero x={focus} name={fname} color={color} />
    <PeriodCards x={focus} />
    {primary && isState && selRow?.depots?.length > 0 && allows(per, 'CURRENT') && <div className="card scroll"><h3>Current month · depots in {selRow.name}</h3><table><thead><tr><th>Depot</th><th>Net sales</th><th>Packing Slip</th></tr></thead><tbody>{selRow.depots.map(x => <tr key={x.code || x.name} className={'click' + (selDepot === x ? ' sel' : '')} tabIndex={0} onClick={() => { setSel({ k: vk, key: selRow.key, depot: x.code || x.name }); document.getElementById('focus')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.click() }}><td>{x.name}</td><td>{fmt(x.month)}</td><td>{x.packing == null ? '--' : fmt(x.packing)}</td></tr>)}</tbody></table><small className="hint">Press a depot to see its own sales and Packing Slip.</small></div>}
    <Targets x={focus} />
    {home && (d.code === 'LIFE_SCIENCE' || d.code === 'LIFE_CARE') && <TopProducts d={d} asOf={asOf} />}
    {fpts && allows(per, 'MONTHS') && <Trend24 pts={fpts} name={fname} color={color} />}
  </>

  const cells = (x, tot) => <>
    <td className="hm">{fmt(x.today)}</td><td>{fmt(x.month)}</td>{primary && allows(per, 'CURRENT') && <td>{x.packing == null ? '--' : fmt(x.packing)}</td>}<td className="hm">{fmt(x.lastMonth)}</td><td>{fmt(x.fy)}</td><td>{fmt(x.last)}</td>
    <td className="hm">{x.mt > 0 ? fmt(x.mt) : '–'}</td><td><Pct v={x.month} t={x.mt} p={x.mpct} /></td><td className="hm">{x.at > 0 ? fmt(x.at) : '–'}</td><td><Pct v={x.fy} t={x.at} p={x.ypct} /></td></>
  const first = x => <td>{x.name}{x.nosales && !x.unassigned && <small className="hint">No sales yet</small>}</td>
  const second = x => isZone ? <td className="hm">{x.members?.length ?? 0}</td> : <td>{x.zone === UNASSIGNED ? <span className="muted">Unassigned</span> : x.zone}</td>

  return <div className="bd">
    {home
      ? <div className="vtabs"><span className="muted">Open:</span>{viewsOf(d).map(x => <button key={x} className="act" onClick={() => onGo('v:' + d.slug + ':' + x)}>{VIEW[x]}</button>)}</div>
      : <div className="vtabs"><button className="act" onClick={() => onGo('div:' + d.slug)}>← {d.name} overview</button></div>}
    <Note s={r}>
      {notReady && <div className="note warn">Last year’s figures are still being prepared, so last year, growth and the monthly history may be empty for a little while.</div>}
      {gap != null && <div className="note warn">The zone lines are {fmt(Math.abs(gap))} {gap > 0 ? 'below' : 'above'} the total. Some figures may be hidden by your access, or the numbers are still updating.</div>}
      {panel}
      {!home && <div className={'card' + (lay === 'table' ? ' scroll' : '')}><div className="th2"><h3>{VIEW[v]}</h3>
        {!isZone && (zones.length > 0 || hasLoose) && <select value={zf} onChange={e => { setZf(e.target.value); setSel(null) }} aria-label="Show one zone"><option value="">All zones</option>{zones.map(z => <option key={z} value={z}>{z}</option>)}{hasLoose && <option value={UNASSIGNED}>Unassigned</option>}</select>}
        <div className="seg"><button className={lay === 'cards' ? 'on' : ''} onClick={() => setLay('cards')}>Cards</button><button className={lay === 'table' ? 'on' : ''} onClick={() => setLay('table')}>Table</button></div>
        {lay === 'table' && rows.some(x => x.mg != null) && <div className="seg"><button className={gm ? '' : 'on'} onClick={() => setGm(false)}>Targets</button><button className={gm ? 'on' : ''} onClick={() => setGm(true)}>Gross − Returns = Net</button></div>}</div>
        {lines.length === 0 ? <div className="note">No {NOUN[v]}s to show{zf ? ' in this zone' : ''}.</div>
          : lay === 'cards' ? <><PeriodChips list={plist} pk={pdef?.k} setPk={setPk} /><RankCards lines={lines} total={scoped} sel={selRow?.key} canSel={canSel} pick={pick} isZone={isZone} memberWord={memberWord} pdef={pdef} asOf={asOf} periods={per} showPacking={primary} /></>
          : gm ? <><PeriodChips list={plist} pk={pdef?.k} setPk={setPk} /><GT rows={lines} total={scoped} label={label} pdef={pdef} showPacking={primary} /></>
            : <table><thead><tr><th>{label}</th><th className={isZone ? 'hm' : undefined}>{isZone ? memberWord[0].toUpperCase() + memberWord.slice(1) : 'Zone'}</th><th className="hm">{dates.today}</th><th>{dates.month}</th>{primary && allows(per, 'CURRENT') && <th>Packing Slip · current month</th>}<th className="hm">{dates.last}</th><th>This year</th><th>Last year</th><th className="hm">Month target</th><th>Month %</th><th className="hm">Annual target</th><th>Year %</th></tr></thead><tbody>
              {lines.map(x => <tr key={x.key} className={[canSel && 'click', selRow?.key === x.key && 'sel', x.nosales && 'dim'].filter(Boolean).join(' ')} tabIndex={canSel ? 0 : undefined} onClick={() => pick(x)} onKeyDown={e => e.key === 'Enter' && pick(x)}>{first(x)}{second(x)}{cells(x)}</tr>)}
              {scoped && <tr className="tot"><td>Total</td><td className={isZone ? 'hm' : undefined} />{cells(scoped, true)}</tr>}
            </tbody></table>}
        {canSel && <small className="hint">Press a {lay === 'cards' ? 'card' : 'row'} to see its own totals and comparisons, with monthly history when available.</small>}</div>}
      {heat}
      {!home && lines.filter(x => x.fy > 0).length > 1 && <ShareChart title={'Share of this year by ' + NOUN[v]} data={lines.map(x => ({ name: x.name, value: x.fy || 0 }))} />}
    </Note>
  </div>
}
