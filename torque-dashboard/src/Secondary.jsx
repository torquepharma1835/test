import { useState } from 'react'
import { fetchOnce } from './cache'
import { fmt, ml, useLoad, Note, Kpi, unitName } from './ui'

const LS = [['stockist', 'Stockist wise'], ['officer', 'SO wise'], ['zone', 'Zone wise'], ['depot', 'Depot wise'], ['month', 'Month wise']]
const LC = [['stockist', 'Stockist wise'], ['mr', 'SO / MR wise'], ['zone', 'Zone wise'], ['state', 'State wise'], ['depot', 'Depot wise'], ['am', 'AM wise'], ['rsm', 'RSM wise'], ['zm', 'ZM wise'], ['gm', 'GM wise'], ['hq', 'HQ wise'], ['brand', 'Brand wise'], ['product', 'Product wise'], ['therapy', 'Therapy wise'], ['month', 'Month wise'], ['day', 'Day wise'], ['bill', 'Bill wise']]
export const secondaryGroups = care => care ? LC : LS
export const secondaryPath = (slug, scope, endpoint, params = {}) => {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString()
  return `/secondary/${slug}/${scope}/${endpoint}${query ? '?' + query : ''}`
}
export const secondaryQuery = (view, selection, filters, page, pageSize, sort) => ({
  ...filters, group_by: view,
  ...(selection.range ? { month_from: selection.from, month_to: selection.to } : { month: selection.month }),
  page, page_size: pageSize, sort,
})
const number = n => n == null ? '--' : Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })
const money = n => n == null ? '--' : fmt(n)
const errorState = s => s.status === 404 ? { ...s, err: 'Not available.' } : s

export default function Secondary({ d }) {
  const [scope, setScope] = useState('current')
  const slug = d.code === 'LIFE_CARE' ? 'life-care' : 'life-science'
  const current = useLoad(() => fetchOnce(secondaryPath(slug, 'current', 'months')), [slug])
  const history = useLoad(() => fetchOnce(secondaryPath(slug, 'history', 'months')), [slug])
  const months = scope === 'current' ? current : history
  return <div className="secondary">
    <div className="vtabs"><div className="seg" role="tablist" aria-label="Secondary sales period">
      <button role="tab" aria-selected={scope === 'current'} className={scope === 'current' ? 'on' : ''} onClick={() => setScope('current')}>Running month</button>
      {!history.loading && history.status !== 403 && <button role="tab" aria-selected={scope === 'history'} className={scope === 'history' ? 'on' : ''} onClick={() => setScope('history')}>Old months</button>}
    </div></div>
    <Note s={months}>{months.data && <SecondaryReport key={slug + ':' + scope} slug={slug} scope={scope} months={months.data.months || []} care={d.code === 'LIFE_CARE'} />}</Note>
  </div>
}

export function secondaryDrill(view, row, care) {
  if (view === 'zone' && row.name) return { view: 'depot', filter: 'zone', value: row.name }
  if (view === 'state' && row.name) return { view: 'stockist', filter: 'state', value: row.state || row.name }
  if (view === 'depot' && (row.depot_code || row.name)) return { view: care ? 'mr' : 'officer', filter: 'depot', value: row.depot_code || row.name }
  const code = row.so_code || row.mr_code || row[view + '_code']
  if (['officer', 'mr', 'am', 'rsm', 'zm', 'gm'].includes(view) && code) return { view: 'stockist', filter: 'so', value: code }
  if (['brand', 'therapy', 'product'].includes(view) && (row.product_code || row.name)) return { view: 'stockist', filter: view, value: row.product_code || row.name }
  return null
}

export function SecondaryReport({ slug, scope, months, care }) {
  const [view, setView] = useState('stockist'), [filters, setFilters] = useState({}), [draft, setDraft] = useState({})
  const [selection, setSelection] = useState({ month: months[0] || '', from: months[months.length - 1] || '', to: months[0] || '', range: false })
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(50), [sort, setSort] = useState('secondary_sale')
  const [trail, setTrail] = useState([]), [detail, setDetail] = useState(null)
  const groups = secondaryGroups(care), invalidRange = selection.range && selection.from > selection.to
  const params = secondaryQuery(view, selection, filters, page, pageSize, sort)
  const path = secondaryPath(slug, scope, 'sales', params)
  const report = useLoad(() => months.length && !invalidRange ? fetchOnce(path) : Promise.resolve({ rows: [], count: 0, pages: 1 }), [path, months.join('|'), invalidRange])
  const rows = report.data?.rows || [], total = report.data?.total
  const change = fn => { fn(); setPage(1); setDetail(null) }
  const pick = row => {
    const drill = secondaryDrill(view, row, care)
    if (!drill) return
    setTrail(t => [...t, { view, filters, name: row.name || drill.value }])
    const next = { ...filters, [drill.filter]: drill.value }
    change(() => { setView(drill.view); setFilters(next); setDraft(next) })
  }
  const back = () => {
    const previous = trail[trail.length - 1]
    change(() => { setView(previous.view); setFilters(previous.filters); setDraft(previous.filters); setTrail(t => t.slice(0, -1)) })
  }
  const fields = [['zone', 'Zone'], ...(care ? [['state', 'State']] : []), ['depot', 'Depot code or name'], ['so', care ? 'SO / manager code' : 'SO code'], ['stockist', 'Stockist code'], ...(care ? [['brand', 'Brand'], ['product', 'Product code or name'], ['therapy', 'Therapy']] : []), ['q', 'Search']]
  const sorts = [['secondary_sale', 'Secondary sale'], ['name', 'Name'], ...(care ? [['gross', 'Gross'], ['returns', 'Returns'], ['bills', 'Bills'], ['quantity', 'Quantity']] : [['interact_primary', 'Interact primary'], ['short_primary', 'Short primary'], ['closing_stock', 'Closing stock']])]
  return <>
    {!months.length ? <div className="note">No {scope === 'history' ? 'old' : 'running'} months are available.</div> : <>
      <div className="card secondary-controls">
        <div className="secondary-options">
          <label>View<select value={view} onChange={e => change(() => { setView(e.target.value); setTrail([]) })}>{groups.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
          <label>Period<select value={selection.range ? 'range' : 'month'} onChange={e => change(() => setSelection(s => ({ ...s, range: e.target.value === 'range' })))}><option value="month">One month</option><option value="range">Month range</option></select></label>
          {!selection.range ? <label>Month<select value={selection.month} onChange={e => change(() => setSelection(s => ({ ...s, month: e.target.value })))}>{months.map((m, i) => <option key={m} value={m}>{ml(m)}{scope === 'current' && i === 0 ? ' · running' : ''}</option>)}</select></label> : ['from', 'to'].map(k => <label key={k}>{k === 'from' ? 'From month' : 'To month'}<select value={selection[k]} onChange={e => change(() => setSelection(s => ({ ...s, [k]: e.target.value })))}>{months.map(m => <option key={m} value={m}>{ml(m)}</option>)}</select></label>)}
          <label>Sort by<select value={sort} onChange={e => change(() => setSort(e.target.value))}>{sorts.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
        </div>
        <form onSubmit={e => { e.preventDefault(); change(() => { setFilters(Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()]))); setTrail([]) }) }}>
          <div className="secondary-filters">{fields.map(([k, label]) => <label key={k}>{label}<input value={draft[k] || ''} onChange={e => setDraft(s => ({ ...s, [k]: e.target.value }))} /></label>)}</div>
          <div className="vtabs"><button type="submit" className="act">Apply filters</button><button type="button" className="act" onClick={() => change(() => { setFilters({}); setDraft({}); setTrail([]) })}>Clear filters</button></div>
        </form>
        <small className="hint">Combine filters to see an SO’s parties, one depot’s SOs, or sales across zones and months. Amounts are in ₹ {unitName()}.</small>
      </div>
      {invalidRange ? <div className="note warn">From month must be before or equal to To month.</div> : <Note s={errorState(report)}>
        {trail.length > 0 && <div className="vtabs"><button className="act" onClick={back}>← Back</button><span>{trail.map(t => t.name).join(' / ')}</span></div>}
        {total && <div className="kpis"><Kpi c="g" label="Secondary sale" value={money(total.secondary_sale)} sub={report.data.month_from === report.data.month_to ? ml(report.data.month_from || selection.month) : `${ml(report.data.month_from || selection.from)} to ${ml(report.data.month_to || selection.to)}`} />
          <Kpi c="b" label="Stockists" value={number(total.stockists)} sub="Whole filtered set" />
          <Kpi c="y" label={care ? 'Returns' : 'Interact primary'} value={money(care ? total.returns : total.interact_primary)} sub={care ? 'Deducted in secondary sale' : 'Shown separately'} />
          <Kpi c="r" label={care ? 'Bills' : 'Closing stock'} value={care ? number(total.bills) : money(total.closing_stock)} sub="Whole filtered set" /></div>}
        <div className="card scroll"><h3>{groups.find(([k]) => k === view)?.[1]}</h3>
          <SecondaryTable rows={rows} total={total} care={care} view={view} onPick={pick} onDetail={row => setDetail(care ? { kind: 'stockist', code: row.stockist_code, name: row.name } : { kind: 'officer', code: row.so_code, name: row.name })} />
          {!rows.length && <div className="note">No sales match these filters.</div>}
          <div className="secondary-paging"><label>Rows per page<select value={pageSize} onChange={e => change(() => setPageSize(Number(e.target.value)))}>{[25, 50, 100, 250, 500].map(n => <option key={n} value={n}>{n}</option>)}</select></label><span>{number(report.data?.count || 0)} results · Page {report.data?.page || page} of {report.data?.pages || 1}</span><button className="act" disabled={page <= 1 || report.loading} onClick={() => { setPage(p => p - 1); setDetail(null) }}>Previous</button><button className="act" disabled={!rows.length || page >= (report.data?.pages || 1) || report.loading} onClick={() => { setPage(p => p + 1); setDetail(null) }}>Next</button></div>
        </div>
      </Note>}
      {detail && <SecondaryDetail slug={slug} scope={scope} detail={detail} selection={selection} care={care} onClose={() => setDetail(null)} />}
    </>}
  </>
}

export function SecondaryTable({ rows, total, care, view, onPick = () => {}, onDetail }) {
  const columns = care ? [['secondary_sale', 'Secondary sale', money], ['gross', 'Gross', money], ['returns', 'Returns', money], ['bills', 'Bills', number], ['stockists', 'Stockists', number], ['quantity', 'Quantity', number], ['free_qty', 'Free quantity', number], ['discount', 'Discount', money], ['avg_bill', 'Average bill', money], ['share_pct', 'Share %', number]] : [['secondary_sale', 'Secondary sale', money], ['interact_primary', 'Interact primary', money], ['short_primary', 'Short primary', money], ['closing_stock', 'Closing stock', money], ['stockists', 'Stockists', number], ['officers', 'SOs', number]]
  return <table><thead><tr><th>Name</th><th>Code</th><th>Depot</th><th>{care ? 'State' : 'Zone'}</th>{columns.map(([k, label]) => <th key={k}>{label}</th>)}{onDetail && <th>Details</th>}</tr></thead><tbody>
    {[...rows, ...(total ? [{ ...total, name: 'Total', total: true }] : [])].map((row, i) => {
      const drill = !row.total && secondaryDrill(view, row, care), code = row.so_code || row.mr_code || row.stockist_code || row.depot_code || row.product_code || row[view + '_code']
      const detail = !row.total && onDetail && (care ? view === 'stockist' && row.stockist_code : view === 'officer' && row.so_code)
      return <tr key={i} className={row.total ? 'tot' : undefined}><td>{drill ? <button className="link secondary-name" onClick={() => onPick(row)}>{row.name || code}</button> : row.name || row.month || code || '--'}{!row.total && (row.hq || row.designation || row.stockist_type || row.stockist) && <small className="hint">{[row.hq, row.designation, row.stockist_type, row.stockist].filter(Boolean).join(' · ')}</small>}</td><td>{code || '--'}</td><td>{row.depot || '--'}</td><td>{(care ? row.state : row.zone) || '--'}</td>{columns.map(([k, , format]) => <td key={k}>{format(row[k])}</td>)}{onDetail && <td>{detail && <button className="link" onClick={() => onDetail(row)}>View details</button>}</td>}</tr>
    })}
  </tbody></table>
}

function SecondaryDetail({ slug, scope, detail, selection, care, onClose }) {
  const params = selection.range ? { month_from: selection.from, month_to: selection.to } : care ? { month: selection.month } : { month_from: selection.month, month_to: selection.month }
  const path = secondaryPath(slug, scope, `${care ? 'stockists' : 'officers'}/${encodeURIComponent(detail.code)}`, params)
  const data = useLoad(() => fetchOnce(path), [path])
  const d = data.data, stats = ['working_days', 'actual_days', 'tc', 'pc', 'productivity_pct', 'attendance_pct', 'target', 'net_value', 'achieved_pct', 'new_outlets']
  return <div className="card scroll"><div className="th2"><h3>{detail.name || detail.code} · {care ? 'stockist' : 'SO'} details</h3><button className="act" onClick={onClose}>Close details</button></div><Note s={errorState(data)}>{d && <>
    <small className="hint">{[d.name, d.zone, d.depot, d.design_hq].filter(Boolean).join(' · ')}{!care && ` · Joined ${d.joining_date || '--'} · Left ${d.leaving_date || '--'}`}</small>
    <h3>{care ? 'Sold by' : 'Parties and amounts'}</h3><SecondaryTable rows={care ? d.sold_by || [] : d.stockists || []} care={care} view={care ? 'mr' : 'stockist'} />
    <h3>Month by month</h3><SecondaryTable rows={d.months || []} care={care} view="month" />
    {!care && <><h3>SO performance</h3><table><thead><tr><th>Month</th>{stats.map(k => <th key={k}>{k.replaceAll('_', ' ')}</th>)}</tr></thead><tbody>{(d.months || []).map(row => <tr key={row.month}><td>{ml(row.month)}</td>{stats.map(k => <td key={k}>{['target', 'net_value'].includes(k) ? money(row[k]) : number(row[k])}</td>)}</tr>)}</tbody></table></>}
    {care && <><h3>Depots</h3><SecondaryTable rows={d.depots || []} care view="depot" /><h3>Products</h3><SecondaryTable rows={d.products || []} care view="product" /><h3>Latest bills</h3><SecondaryTable rows={d.latest_bills || []} care view="bill" /></>}
  </>}</Note></div>
}
