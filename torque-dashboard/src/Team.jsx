import { useState, useMemo } from 'react'
import { PAL, fmt, monthKey } from './ui'
import { Tiles, LineTrend } from './Sections'
import { makeReps, fyKey, sumKeys } from './dummy'

const initials = n => n.split(' ').map(w => w[0]).join('').slice(0, 2)

/* Sales by person. All numbers here are sample data until a sales-by-user API exists. */
export default function Team() {
  const [sel, setSel] = useState(0)
  const { rows, avg } = useMemo(() => {
    const from = fyKey(monthKey())
    const rows = makeReps().map(r => { const l = r.series[r.series.length - 1]; return { ...r, lastMonth: r.series[r.series.length - 2]?.v, month: l.v, mt: l.t, fy: sumKeys(r.series, 'v', from), yt: sumKeys(r.series, 't', from) } }).sort((a, b) => b.fy - a.fy)
    return { rows, avg: rows.reduce((s, r) => s + r.fy, 0) / rows.length }
  }, [])
  const r = rows.find(x => x.id === sel) || rows[0], pos = rows.indexOf(r), color = PAL[pos % PAL.length]
  const best = r.series.reduce((a, x) => x.v > a.v ? x : a, r.series[0]), per = r.series.reduce((s, x) => s + x.v, 0) / r.series.length
  const vs = avg ? Math.round((r.fy - avg) / avg * 100) : 0
  return <div className="team">
    <div className="card"><h3>Leaderboard<span className="chip">Sample data</span></h3>
      <ul className="reps">{rows.map((x, i) => { const a = x.yt ? Math.round(x.fy / x.yt * 100) : 0
        return <li key={x.id}><button className={'rep' + (x.id === r.id ? ' on' : '')} style={{ '--c': PAL[i % PAL.length] }} onClick={() => setSel(x.id)}>
          <span className="rk">{i + 1}</span><span className="rav">{initials(x.name)}</span><span className="rn"><b>{x.name}</b><small>{x.zone}</small></span><span className="rv">{fmt(x.fy)}<small>{a}% of target</small></span><i className="rb" style={{ '--w': Math.min(a, 120) / 1.2 + '%' }} /></button></li> })}</ul></div>
    <div className="tdetail">
      <div className="card rhead" style={{ '--c': color }}><span className="rav big">{initials(r.name)}</span>
        <div><h2>{r.name}</h2><small>{r.zone} · rank {pos + 1} of {rows.length}</small></div>
        <div className="stats"><span>Today <b>{fmt(r.today)}</b></span><span>Best month <b>{best.full.replace(' (so far)', '')}</b></span><span>Average a month <b>{fmt(per)}</b></span><span>Against team average <b className={vs >= 0 ? 'pos' : 'neg'}>{vs > 0 ? '+' : ''}{vs}%</b></span></div></div>
      <Tiles x={r} />
      <LineTrend l={{ name: r.name, color, kind: 'area', series: r.series }} />
    </div>
  </div>
}
