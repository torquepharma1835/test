import { Fragment, useState } from 'react'
import { fmt, short } from './ui'

/* cyan (low) -> amber -> magenta (high) */
const STOPS = [[34, 211, 238], [251, 191, 36], [236, 72, 153]]
const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t))
const heat = t => t < .5 ? mix(STOPS[0], STOPS[1], t * 2) : mix(STOPS[1], STOPS[2], (t - .5) * 2)
const sh = v => !(v > 0) ? '–' : short(v)

/* rows: pass every row, best first. Only the top `limit` show until Show all is pressed; Reset goes back.
   cols: [{ k, label, full }], rows: [{ name, vals: { [k]: number } }]. One colour scale for the whole map, so the biggest cell is red. */
export default function Heat({ cols, rows: all, limit = 15 }) {
  const [full, setFull] = useState(false)
  const more = all.length > limit, rows = more && !full ? all.slice(0, limit) : all
  const max = Math.max(1, ...rows.flatMap(r => cols.map(c => r.vals[c.k] || 0)))
  return <div className="heat">
    {more && <div className="hbar"><small>{full ? `Showing all ${all.length}` : `Showing top ${limit} of ${all.length}`}</small>
      <span><button className={'link' + (full ? ' on' : '')} disabled={full} onClick={() => setFull(true)}>Show all</button>
        <button className="link" disabled={!full} onClick={() => setFull(false)}>Reset</button></span></div>}
    <div className="hgrid" style={{ gridTemplateColumns: `minmax(96px,150px) repeat(${cols.length},minmax(${cols.length > 14 ? 58 : 46}px,1fr))` }} role="table">
      <div className="hh" />{cols.map(c => <div key={c.k} className="hh" title={c.full}>{c.label}</div>)}
      {rows.map(r => <Fragment key={r.name}><div className="hn" title={r.name}>{r.name}</div>
        {cols.map(c => { const v = r.vals[c.k] || 0, t = v > 0 ? Math.min(v / max, 1) : 0, [R, G, B] = heat(t)
          return <div key={c.k} className={v > 0 ? '' : 'h0'} title={r.name + ' · ' + c.full + ': ' + fmt(v)} style={v > 0 ? { background: `rgb(${R},${G},${B})`, color: t > .2 && t < .8 ? '#2A1A00' : '#fff' } : undefined}>{sh(v)}</div> })}</Fragment>)}
    </div>
    <div className="hleg"><span>Low</span><i /><span>High</span></div>
  </div>
}
