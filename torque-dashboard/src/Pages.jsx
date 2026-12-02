import { useState } from 'react'
import { BarChart, Bar, Cell, XAxis, YAxis, ResponsiveContainer, PieChart, Pie, AreaChart, Area, CartesianGrid, Legend } from 'recharts'
import { api } from './api'
import { C, PAL, anim, fmt, pct, ml, tip, axis, grid, Grad, useLoad, Note, Kpi } from './ui'

export function Erp() {
  const cur = useLoad(() => api('/sales/erp/current-month'), []), past = useLoad(() => api('/sales/erp/till-last-month'), []), segs = useLoad(() => api('/sales/erp/segments'), [])
  const rows = cur.data?.segments || [], tot = rows[rows.length - 1], depts = rows.slice(0, -1)
  const pr = past.data?.segments || [], pt = pr[pr.length - 1]
  const bars = [...Object.entries(pt?.cur_fy_months || {}).map(([k, v]) => ({ m: ml(k), v })), ...(tot ? [{ m: 'Now', v: tot.month_net, live: true }] : [])]
  const share = depts.map(d => ({ name: d.segment.replace(' Sales', ''), value: Math.max(d.fy_net ?? d.month_net, 0) })).filter(d => d.value > 0)
  const area = [...Object.entries(pt?.months || {}).map(([k, v]) => ({ m: ml(k), v })), ...(tot ? [{ m: 'Now', v: tot.month_net }] : [])]
  const detail = (Array.isArray(segs.data) ? segs.data : segs.data?.segments || []).filter(s => s.has_detail)
  return <>
    <Note s={cur}>{tot && <div className="kpis">
      <Kpi c="y" label={(cur.data?.fy_label || 'This year') + ' so far'} value={fmt(tot.fy_net)} sub="April to today, all departments" />
      <Kpi c="g" label="This month" value={fmt(tot.month_net)} sub={tot.month_invoices + ' invoices'} />
      <Kpi c="r" label="Today" value={fmt(tot.today_net)} sub={tot.today_invoices + ' invoices'} />
      <Kpi c="b" label={past.data?.last_fy_label || 'Last year'} value={fmt(pt?.last_fy)} sub={pt ? 'full year, growth ' + (pt.fy_growth_pct ?? '–') + '%' : 'no history access'} />
    </div>}</Note>
    <Note s={past}><div className="grid">
      <div className="card"><h3>{past.data?.cur_fy_label} month by month</h3><div className="chart"><ResponsiveContainer><BarChart data={bars}><defs><Grad id="eb1" from={C.yel} to="#FF8A1F" o1={1} o2={.9} /><Grad id="eb2" from={C.grn} to="#0FA968" o1={1} o2={.9} /></defs><CartesianGrid stroke={grid} vertical={false} /><XAxis dataKey="m" {...axis} /><YAxis tickFormatter={fmt} {...axis} width={64} />{tip}
        <Bar dataKey="v" name="Sales" radius={[8, 8, 0, 0]} isAnimationActive={anim}>{bars.map((b, i) => <Cell key={i} fill={b.live ? 'url(#eb2)' : 'url(#eb1)'} />)}</Bar></BarChart></ResponsiveContainer></div></div>
      <div className="card"><h3>Department share, year so far</h3><div className="chart"><ResponsiveContainer><PieChart><Pie data={share} dataKey="value" innerRadius="55%" outerRadius="88%" paddingAngle={3} stroke="none" isAnimationActive={anim}>{share.map((_, i) => <Cell key={i} fill={PAL[i % PAL.length]} />)}</Pie>{tip}<Legend iconType="circle" /></PieChart></ResponsiveContainer></div></div>
    </div>
      <div className="card"><h3>Last 12 months, all departments</h3><div className="chart"><ResponsiveContainer><AreaChart data={area}><defs><Grad id="ea" from={C.grn} o1={.85} o2={0} /></defs><CartesianGrid stroke={grid} vertical={false} /><XAxis dataKey="m" {...axis} /><YAxis tickFormatter={fmt} {...axis} width={64} />{tip}<Area type="monotone" dataKey="v" name="Sales" stroke={C.grn} strokeWidth={3.5} fill="url(#ea)" isAnimationActive={anim} /></AreaChart></ResponsiveContainer></div></div>
    </Note>
    {tot && <div className="card scroll"><h3>Departments</h3><table><thead><tr><th>Department</th><th>Today</th><th>This month</th><th>Year so far</th><th>Last year</th><th>Growth</th></tr></thead><tbody>
      {rows.map((r, i) => { const p = pr.find(x => x.segment === r.segment); return <tr key={r.segment} className={i === rows.length - 1 ? 'tot' : ''}><td>{r.segment}</td><td>{fmt(r.today_net)}</td><td>{fmt(r.month_net)}</td><td>{fmt(r.fy_net)}</td><td>{fmt(p?.last_fy)}</td><td>{pct(p?.fy_growth_pct)}</td></tr> })}
    </tbody></table></div>}
    {detail.map(s => <Drill key={s.name} seg={s.name} />)}
  </>
}

function Drill({ seg }) {
  const [country, setCountry] = useState(null)
  const d = useLoad(() => api('/sales/erp/detail?segment=' + encodeURIComponent(seg) + (country ? '&country=' + encodeURIComponent(country) : '')), [seg, country])
  const v = r => r.fy_net ?? r.month_net
  const rows = [...(d.data?.rows || [])].sort((a, b) => v(b) - v(a)), top = rows.slice(0, 10).map(r => ({ n: r.name.slice(0, 22), v: v(r) }))
  return <div className="card"><h3>{seg}: {country ? <>{country} by party <button className="link" onClick={() => setCountry(null)}>back to countries</button></> : 'by country (click a row for its parties)'}</h3>
    <Note s={d}><div className="grid"><div className="chart"><ResponsiveContainer><BarChart data={top} layout="vertical"><XAxis type="number" tickFormatter={fmt} {...axis} /><YAxis type="category" dataKey="n" width={110} {...axis} />{tip}<Bar dataKey="v" name="Year so far" radius={[0, 8, 8, 0]} isAnimationActive={anim}>{top.map((_, i) => <Cell key={i} fill={PAL[i % PAL.length]} />)}</Bar></BarChart></ResponsiveContainer></div>
      <div className="scroll"><table><thead><tr><th>{country ? 'Party' : 'Country'}</th><th>This month</th><th>Year so far</th></tr></thead><tbody>
        {rows.map(r => <tr key={r.name} className={d.data?.level === 'country' ? 'click' : ''} onClick={() => d.data?.level === 'country' && setCountry(r.name)}><td>{r.name}</td><td>{fmt(r.month_net)}</td><td>{fmt(r.fy_net)}</td></tr>)}
        {d.data?.total && <tr className="tot"><td>Total</td><td>{fmt(d.data.total.month_net)}</td><td>{fmt(d.data.total.fy_net)}</td></tr>}
      </tbody></table></div></div></Note></div>
}

export function Division({ d }) {
  const [g, setG] = useState('zone')
  const cur = useLoad(() => api(`/sales/${d.slug}/current-month?group_by=${g}`), [d.slug, g]), past = useLoad(() => api(`/sales/${d.slug}/till-last-month?group_by=${g}`), [d.slug, g])
  const cr = cur.data?.rows || [], pr = past.data?.rows || []
  const data = pr.map(p => ({ name: p.name, ytd: p.ytd_till_last_month, month: cr.find(c => c.name === p.name)?.month_net || 0, target: p.ytd_achievement_pct, growth: p.growth_pct }))
  const ct = cur.data?.total, pt = past.data?.total
  return <>
    <div className="toolbar"><label>Group by <select value={g} onChange={e => setG(e.target.value)} aria-label="Group by">{['zone', 'depot'].map(x => <option key={x}>{x}</option>)}</select></label></div>
    <Note s={cur}><Note s={past}><div className="kpis">
      <Kpi c="g" label="This month" value={fmt(ct?.month_net)} sub={ct?.month_target ? 'target ' + fmt(ct.month_target) : ''} />
      <Kpi c="y" label="Year so far" value={fmt((pt?.ytd_till_last_month || 0) + (ct?.month_net || 0))} sub="till last month + this month" />
      <Kpi c="r" label="Target achieved" value={pt?.ytd_achievement_pct == null ? '–' : pt.ytd_achievement_pct + '%'} sub="till last month" />
      <Kpi c="b" label="Growth vs last year" value={pt?.growth_pct == null ? '–' : pt.growth_pct + '%'} sub="same months" />
    </div>
      <div className="card"><h3>By {g}: till last month plus this month</h3><div className="chart"><ResponsiveContainer><BarChart data={data}><defs><Grad id="dv1" from={C.sky} to="#1D4ED8" o1={1} o2={.95} /><Grad id="dv2" from={C.yel} to="#FF8A1F" o1={1} o2={.95} /></defs><CartesianGrid stroke={grid} vertical={false} /><XAxis dataKey="name" {...axis} /><YAxis tickFormatter={fmt} {...axis} width={64} />{tip}<Legend iconType="circle" />
        <Bar dataKey="ytd" name="Till last month" stackId="a" fill="url(#dv1)" isAnimationActive={anim} /><Bar dataKey="month" name="This month" stackId="a" fill="url(#dv2)" radius={[8, 8, 0, 0]} isAnimationActive={anim} /></BarChart></ResponsiveContainer></div></div>
      <div className="card scroll"><table><thead><tr><th>{g}</th><th>Till last month</th><th>This month</th><th>Target</th><th>Growth</th></tr></thead><tbody>
        {data.map(r => <tr key={r.name}><td>{r.name}</td><td>{fmt(r.ytd)}</td><td>{fmt(r.month)}</td><td>{r.target == null ? '–' : r.target + '%'}</td><td>{pct(r.growth)}</td></tr>)}</tbody></table></div>
    </Note></Note></>
}

export function Access({ me }) {
  return <><div className="card"><h3>{me.full_name || me.username}, role {me.role?.name || '–'}{me.is_super_admin ? ' (super admin)' : ''}</h3>
    <p>Permissions</p><div className="chips">{me.permissions.map(p => <span key={p}>{p}</span>)}</div></div>
    <div className="card"><h3>Data you can see</h3>{me.data_scopes == null ? <p>All sales data.</p> : me.data_scopes.length === 0 ? <p>No data rules yet.</p> :
      <div className="chips">{me.data_scopes.map((s, i) => <span key={i}>{[s.source, s.segment, s.zone, s.depot_code].filter(Boolean).join(' / ')}</span>)}</div>}</div></>
}
