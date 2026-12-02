import { C, monthKey, allows } from './ui'
import { series, point } from './dummy'
import { salesTotal } from './salesTotals'

export const settle = p => p.then(v => v, () => null)
export const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export const ERP_COLORS = [C.yel, C.grn, C.red, C.sky, C.vio, C.pnk, '#FF8A1F'], KINDS = ['area', 'bar', 'line']

/* the views of a division: Life Science = zone -> depot, Life Care = zone + state + depot.
   Zones are the same master list for both and are placed in the admin panel only. */
export const VIEW = { zone: 'Zone wise', depot: 'Depot wise', state: 'State wise' }
export const viewsOf = d => d.code === 'LIFE_CARE' ? ['zone', 'state', 'depot'] : ['zone', 'depot']
export const UNASSIGNED = 'Unassigned'
export const secondaryDivisions = divisions => ['LIFE_SCIENCE', 'LIFE_CARE'].map(code => divisions.find(d => d.code === code) || ({ code, slug: code.toLowerCase().replace('_', '-'), name: code === 'LIFE_CARE' ? 'Life Care' : 'Life Science' }))

/* one /overview or /states row as the flat line the screens use. null stays null (shown as "–"); only a missing row becomes zeros. */
export const rowOf = r => r && ({ name: r.name, zone: r.zone ?? null, code: r.depot_code ?? r.code ?? null,
  packing: r.packing ?? null, depots: Array.isArray(r.depots) ? r.depots.map(rowOf) : undefined,
  today: r.today_net, month: r.month_net, lastMonth: r.last_month_net, fy: r.fy_net, last: r.last_fy_net ?? r.last_fy_full ?? null, lytd: r.last_fy_same_period ?? null,
  mg: r.month_gross, mr: r.month_return, tg: r.today_gross, tr: r.today_return, lg: r.last_month_gross, lr: r.last_month_return,
  fg: r.fy_gross, fr: r.fy_return, lfg: r.last_fy_gross, lfr: r.last_fy_return, growth: r.growth_pct ?? null, growthNote: 'vs same period last year',
  ti: r.today_invoices, mi: r.month_invoices, li: r.last_month_invoices, pfg: r.prev_fy_gross, pfr: r.prev_fy_return, pf: r.prev_fy_net,
  mt: r.month_target || 0, at: r.annual_target || 0, mpct: r.month_achievement_pct ?? null, ypct: r.fy_achievement_pct ?? null })
const ZERO = { today: 0, month: 0, packing: null, lastMonth: 0, fy: 0, last: 0, lytd: 0, mg: 0, mr: 0, tg: 0, tr: 0, lg: 0, lr: 0, fg: 0, fr: 0, lfg: 0, lfr: 0, pfg: 0, pfr: 0, pf: 0, growth: null, mt: 0, at: 0, mpct: null, ypct: null }

/* Zone table = every zone from /structure (even with no sales: zeros) + the Unassigned line + the overview total.
   Zones are matched by the name in the same response, never stored. A sales row the structure does not know is kept, so the rows still add up to the total. */
export function zoneTable(structure, overview) {
  const sales = new Map((overview?.rows || []).map(r => [r.name, r])), used = new Set()
  const take = (name, extra) => { const r = sales.get(name); if (r) used.add(name); return { ...(r ? rowOf(r) : ZERO), name, nosales: !r, ...extra } }
  const rows = (structure?.zones || []).map(z => take(z.name, { key: 'z' + z.id, id: z.id, members: z.children || [] }))
  const extra = (overview?.rows || []).filter(r => r.name !== UNASSIGNED && !used.has(r.name)).map(r => ({ ...rowOf(r), key: 'n:' + r.name, members: [] }))
  const un = structure?.unassigned || [], hasUn = sales.has(UNASSIGNED) || un.length > 0
  const unassigned = hasUn ? take(UNASSIGNED, { key: 'unassigned', unassigned: true, members: un }) : null
  return { rows: [...rows, ...extra], unassigned, total: overview?.total ? rowOf(overview.total) : null }
}

/* Depot table = every depot of every zone (joined by depot_code, never by name), the unplaced depots, and any depot with sales the structure missed */
export function depotTable(structure, overview) {
  const sales = new Map((overview?.rows || []).map(r => [r.depot_code, r])), used = new Set()
  const one = (d, zone) => { const r = sales.get(d.depot_code); if (r) used.add(d.depot_code)
    return { ...(r ? rowOf(r) : ZERO), key: 'd:' + (d.depot_code || d.id), name: r?.name || d.name, code: d.depot_code, zone, nosales: !r } }
  const placed = (structure?.zones || []).flatMap(z => (z.children || []).map(d => one(d, z.name)))
  const loose = (structure?.unassigned || []).map(d => one(d, UNASSIGNED))
  const extra = (overview?.rows || []).filter(r => !used.has(r.depot_code)).map(r => ({ ...rowOf(r), key: 'd:' + (r.depot_code || r.name), zone: r.zone || UNASSIGNED }))
  return { rows: [...placed, ...loose, ...extra], total: overview?.total ? rowOf(overview.total) : null }
}

/* Life Care states: /states already carries the zone (null = not placed) */
export function stateTable(states) {
  return { rows: (states?.rows || []).map(r => ({ ...rowOf(r), key: 's:' + (r.code ?? r.name), zone: r.zone || UNASSIGNED })), total: states?.total ? rowOf(states.total) : null }
}

/* A zone filter totals only its visible rows. Packing is separate; null means no slip,
   while a missing field prevents presenting a partial packing total as complete. */
export function levelTotal(rows, periods, asOf) {
  const total = salesTotal(rows.map(x => ({ ...x, periods, asOf, yt: x.at })))
  if (!total) return null
  const packing = rows.map(x => x.packing)
  return { ...total, name: 'Total', at: total.yt,
    lytd: rows.every(x => typeof x.lytd === 'number') ? rows.reduce((s, x) => s + x.lytd, 0) : null,
    packing: allows(periods, 'CURRENT') && packing.every(x => x !== undefined) && packing.some(x => typeof x === 'number') ? packing.reduce((s, x) => s + (x ?? 0), 0) : null }
}

/* zone rows + Unassigned should add up to the total; says how far apart they are (null when a figure is hidden by access rules and nothing can be checked) */
export function zoneGap(t) {
  if (!t.total || t.total.fy == null) return null
  const all = [...t.rows, ...(t.unassigned ? [t.unassigned] : [])]
  if (all.some(r => r.fy == null)) return null
  const gap = Math.round(t.total.fy - all.reduce((a, r) => a + r.fy, 0))
  return Math.abs(gap) > 1 ? gap : null
}

/* /sales/.../monthly gives { months: [{ month: '2026-10', net, invoices }] }, the last one is the running month */
/* a month list as points with net, gross and returns for the 24-month trend (the last month is the running one) */
export const cellPts = row => (row?.months || []).map((c, i, a) => ({ k: c.month, n: c.net, g: c.gross, r: c.return, t: c.target, ap: c.achievement_pct, live: i === a.length - 1 }))
export function levelMonthPoints(rows, months) {
  if (!rows.length || rows.some(x => !x?.months?.length)) return null
  return cellPts({ months: months.map(month => {
    const cells = rows.map(x => x.months.find(c => c.month === month))
    const sum = k => cells.every(x => typeof x?.[k] === 'number') ? cells.reduce((s, x) => s + x[k], 0) : null
    return { month, net: sum('net'), gross: sum('gross'), return: sum('return'), target: sum('target') }
  }) })
}
export const monthlyPoints = row => (row?.months || []).map((x, i, a) => ({ ...point(x.month, x.net, i === a.length - 1), g: x.gross, r: x.return, t: x.target, ap: x.achievement_pct }))

/* Interact sends the financial year as Apr..Mar by month name: turn them into YYYY-MM and drop months that have not closed yet (fallback when /monthly is not available) */
export function divMonths(p) {
  const t = p?.total
  if (!t?.months || !p.financial_year_start) return {}
  const [y, m] = p.financial_year_start.split('-').map(Number), through = (p.through_month_end || '').slice(0, 7), o = {}
  Object.values(t.months).forEach((v, i) => { const k = monthKey(new Date(y, m - 1 + i, 1)); if (k <= through) o[k] = v })
  return o
}

/* one ERP department: today, this month, last month, this year, last year, targets and its monthly series (as many months as the API sends). c = its current-month row, i = its position (colour). */
/* The ERP monthly history: /sales/erp/monthly?months=24 when the backend has it ({ rows: [{ segment | name, months: [{ month, net, gross, return }] }] }).
   Without it the department only has the 11 closed months of till-last-month. */
const norm = n => String(n || '').toLowerCase().replace(/\s+sales$/, '').trim()
export const erpMonthRow = (mon, c) => (mon?.rows || mon?.segments || []).find(r => [r.segment, r.name].some(n => n && norm(n) === norm(c.segment))) || null

export function erpLine(cur, pr, c, i, periods, mon) {
  const key = cur.as_of.slice(0, 7), [y, m] = key.split('-').map(Number), prev = monthKey(new Date(y, m - 2, 1))
  const p = pr.find(x => x.segment === c.segment), name = c.segment.replace(/ Sales$/, '')
  return { id: 'erp-' + slug(name), go: 'seg:' + slug(name), name, segment: c.segment, color: ERP_COLORS[i % ERP_COLORS.length], kind: KINDS[i % 3],
    today: c.today_net, month: c.month_net, lastMonth: p?.months?.[prev] ?? null, fy: c.fy_net, last: p?.last_fy ?? null, lastNote: 'full year',
    mg: c.month_gross, mr: c.month_return ?? c.month_returns, tg: c.today_gross, tr: c.today_return ?? c.today_returns,
    fg: c.fy_gross, fr: c.fy_return ?? c.fy_returns, lg: c.last_month_gross ?? p?.last_month_gross, lr: c.last_month_return ?? c.last_month_returns ?? p?.last_month_return,
    lfg: c.last_fy_gross ?? p?.last_fy_gross, lfr: c.last_fy_return ?? c.last_fy_returns ?? p?.last_fy_return, pfg: c.prev_fy_gross ?? p?.prev_fy_gross, pfr: c.prev_fy_return ?? c.prev_fy_returns ?? p?.prev_fy_return,
    ti: c.today_invoices, mi: c.month_invoices, li: c.last_month_invoices, pf: p?.prev_fy, lytd: p?.last_fy_same_months ?? null, asOf: cur.as_of, growth: p?.fy_growth_pct ?? null, growthNote: 'last FY vs the year before',
    mt: c.month_target || 0, yt: c.fy_target || 0, series: erpMonthRow(mon, c)?.months?.length > 11 ? monthlyPoints(erpMonthRow(mon, c)) : series(name, p?.months, c.month_net, key), c, p, periods: periods ?? null }
}

/* one division as a card: every figure and both targets come from /overview, the 24 months from /{division}/monthly */
export function divLine({ d, o, m }, color, kind) {
  const t = o?.total, id = 'div-' + d.slug
  if (!t) return { id, name: d.name, color, err: 'No data for your access' }
  const x = rowOf(t), key = (o.as_of || '').slice(0, 7) || monthKey()
  return { ...x, packing: d.code === 'LIFE_CARE' || d.code === 'LIFE_SCIENCE' ? x.packing : undefined, id, go: 'div:' + d.slug, name: d.name, color, kind, d, lastNote: 'full year', asOf: o.as_of,
    series: m?.total?.months?.length ? monthlyPoints(m.total) : series(d.name, {}, x.month, key),
    periods: o.allowed_periods ?? null, hist: o.history_ready === false, fyl: { cur: o.this_fy_label, last: o.last_fy_label, prev: o.prev_fy_label } }
}
