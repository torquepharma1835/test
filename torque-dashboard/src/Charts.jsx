import { useState } from 'react'
import { RadialBarChart, RadialBar, PolarAngleAxis, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, PieChart, Pie, Cell, Treemap } from 'recharts'
import { PAL, anim, fmt, tip, axis } from './ui'

/* ---------- Progress rings: concentric rings, one percentage each (the ring stops at 100, the real number is written beside it) ---------- */
export const ringItems = x => [
  x.mt > 0 ? { label: 'Month target', pct: (x.month || 0) / x.mt * 100, color: '#34D399' } : x.lastMonth > 0 ? { label: 'Month vs last month', pct: (x.month || 0) / x.lastMonth * 100, color: '#34D399' } : null,
  x.yt > 0 ? { label: 'Year target', pct: (x.fy || 0) / x.yt * 100, color: '#FBBF24' } : x.last > 0 ? { label: 'Year vs last year', pct: (x.fy || 0) / x.last * 100, color: '#FBBF24' } : null,
  x.mg > 0 ? { label: 'Net kept after returns', pct: (x.month || 0) / x.mg * 100, color: '#38BDF8' } : null,
].filter(Boolean)

export function Rings({ items }) {
  if (!items.length) return <div className="note">No target or comparison figures yet.</div>
  const data = items.map(i => ({ v: Math.max(0, Math.min(i.pct, 100)), fill: i.color, name: i.label }))
  return <div className="ringbox"><div className="chart rc"><ResponsiveContainer><RadialBarChart data={data} innerRadius="30%" outerRadius="100%" startAngle={90} endAngle={-270} barSize={14}>
    <PolarAngleAxis type="number" domain={[0, 100]} tick={false} /><RadialBar dataKey="v" background cornerRadius={9} isAnimationActive={anim} /></RadialBarChart></ResponsiveContainer></div>
    <ul className="rleg">{items.map(i => <li key={i.label} style={{ '--c': i.color }}><i />{i.label}<b>{Math.round(i.pct)}%</b></li>)}</ul></div>
}

/* ---------- Kept vs returned: every period as one full bar, split into net and returns ---------- */
export function GNBars({ rows }) {
  const data = rows.filter(x => x.g > 0).map(x => ({ label: x.label, n: Math.max(x.n || 0, 0), r: Math.max(x.r || 0, 0) }))
  if (!data.length) return <div className="note">No gross figures for this view.</div>
  return <><div className="chart" style={{ height: data.length * 36 + 24 }}><ResponsiveContainer><BarChart data={data} layout="vertical" stackOffset="expand" margin={{ left: 0, right: 6, top: 0, bottom: 0 }}>
    <XAxis type="number" hide /><YAxis type="category" dataKey="label" width={80} {...axis} fontSize={11} />{tip}
    <Bar dataKey="n" name="Net kept" stackId="a" fill="#34D399" radius={[8, 0, 0, 8]} isAnimationActive={anim} /><Bar dataKey="r" name="Returns" stackId="a" fill="#FB5C7C" radius={[0, 8, 8, 0]} isAnimationActive={anim} /></BarChart></ResponsiveContainer></div>
    <div className="lg2"><span><i style={{ background: '#34D399' }} />Net kept</span><span><i style={{ background: '#FB5C7C' }} />Returns</span></div></>
}

/* ---------- Share of a total in four shapes: hollow ring, half ring, rose (petal radius = size) and blocks ---------- */
const MODES = [['ring', 'Ring'], ['half', 'Half'], ['rose', 'Rose'], ['tree', 'Blocks']]
const prep = data => { const s = data.filter(d => d.value > 0).sort((a, b) => b.value - a.value), rest = s.slice(10).reduce((a, d) => a + d.value, 0); return rest > 0 ? [...s.slice(0, 10), { name: 'Others', value: rest }] : s.slice(0, 10) }

function Rose({ data }) {
  const n = data.length, max = Math.max(...data.map(d => d.value), 1), R = 92, step = 2 * Math.PI / n
  return <svg viewBox="-100 -100 200 200" className="rose" role="img" aria-label="Rose chart">{data.map((d, i) => {
    const r = 16 + (R - 16) * Math.sqrt(d.value / max), a0 = i * step - Math.PI / 2, a1 = a0 + step - 0.05, p = a => [Math.cos(a) * r, Math.sin(a) * r], [x0, y0] = p(a0), [x1, y1] = p(a1)
    return <path key={d.name} d={n === 1 ? `M0 -${r} A${r} ${r} 0 1 1 -0.01 -${r}Z` : `M0 0 L${x0} ${y0} A${r} ${r} 0 ${step > Math.PI ? 1 : 0} 1 ${x1} ${y1} Z`} fill={PAL[i % PAL.length]} stroke="rgba(10,10,35,.45)" strokeWidth="1.5"><title>{d.name + ': ' + fmt(d.value)}</title></path>
  })}</svg>
}
const Block = ({ x, y, width, height, index, name, value, depth }) => depth < 1 || width < 6 || height < 6 ? null : <g>
  <rect x={x} y={y} width={width} height={height} rx={10} fill={PAL[(index ?? 0) % PAL.length]} stroke="rgba(10,10,35,.6)" strokeWidth={3} />
  {width > 60 && height > 34 && <text x={x + 9} y={y + 21} className="tmt">{name}</text>}{width > 60 && height > 52 && <text x={x + 9} y={y + 38} className="tms">{fmt(value)}</text>}</g>

export function ShareChart({ data, title }) {
  const [mode, setMode] = useState('ring'), items = prep(data), total = items.reduce((s, d) => s + d.value, 0)
  if (!items.length) return null
  const half = mode === 'half'
  const pie = <PieChart><Pie data={items} dataKey="value" nameKey="name" cx="50%" cy={half ? '84%' : '50%'} startAngle={half ? 180 : 90} endAngle={half ? 0 : -270} innerRadius={half ? '64%' : '56%'} outerRadius={half ? '118%' : '90%'} paddingAngle={3} cornerRadius={7} stroke="none" isAnimationActive={anim}>
    {items.map((_, i) => <Cell key={i} fill={PAL[i % PAL.length]} />)}</Pie>{tip}</PieChart>
  return <div className="card"><div className="th2"><h3>{title}</h3><div className="seg">{MODES.map(([k, l]) => <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}</div></div>
    <div className="sharebody"><div className="chart sc" style={half ? { height: 190 } : undefined}>
      {mode === 'rose' ? <Rose data={items} />
        : mode === 'tree' ? <ResponsiveContainer><Treemap data={items.map(d => ({ name: d.name, size: d.value }))} dataKey="size" content={<Block />} isAnimationActive={false} /></ResponsiveContainer>
          : <ResponsiveContainer>{pie}</ResponsiveContainer>}
      {(mode === 'ring' || half) && <div className={'cc' + (half ? ' half' : '')}><small>Total</small><b>{fmt(total)}</b></div>}</div>
      <ul className="leg2">{items.map((d, i) => <li key={d.name} style={{ '--c': PAL[i % PAL.length] }}><i /><span>{d.name}</span><b>{Math.round(d.value / total * 100)}%</b></li>)}</ul></div></div>
}
