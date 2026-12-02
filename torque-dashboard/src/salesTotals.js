const FIELDS = {
  CURRENT: ['today', 'month', 'fy', 'tg', 'tr', 'mg', 'mr', 'fg', 'fr', 'ti', 'mi', 'mt', 'yt'],
  MONTHS: ['lastMonth', 'lg', 'lr', 'li'],
  YEARS: ['last', 'lfg', 'lfr', 'pf', 'pfg', 'pfr'],
}
const allowed = (x, p) => !Array.isArray(x.periods) || x.periods.includes(p)

/* A missing or restricted value cannot be presented as a complete total. */
export function salesTotal(lines, { currentMonths = false } = {}) {
  const valid = lines.filter(l => !l.err)
  if (!valid.length) return null
  const dates = valid.flatMap(l => l.dates || (l.asOf ? [l.asOf] : [])).sort()
  const dayFields = ['today', 'tg', 'tr', 'ti'], currentMonthFields = ['month', 'mg', 'mr', 'mi', 'mt'], monthFields = [...currentMonthFields, ...FIELDS.MONTHS]
  const samePeriod = k => new Set(dates.map(d => {
    if (dayFields.includes(k)) return d.slice(0, 10)
    if (monthFields.includes(k)) return d.slice(0, 7)
    return +d.slice(0, 4) - (+d.slice(5, 7) < 4 ? 1 : 0)
  })).size <= 1
  const result = { periods: Object.keys(FIELDS).filter(p => valid.some(l => allowed(l, p))) }
  for (const [period, fields] of Object.entries(FIELDS)) {
    const sources = valid.filter(l => allowed(l, period))
    for (const k of fields) {
      result[k] = !sources.length || sources.every(l => l[k] === undefined) ? undefined
        : (samePeriod(k) || currentMonths && currentMonthFields.includes(k)) && sources.length === valid.length && sources.every(l => typeof l[k] === 'number') ? sources.reduce((s, l) => s + l[k], 0) : null
    }
  }
  result.asOf = dates[0]
  result.dates = [...new Set(dates)]
  return result
}

/* Combined month rows use one actual month, not each source's current/last month. */
export function salesMonthTotal(lines, month, { currentMonth = false } = {}) {
  const valid = lines.filter(l => !l.err)
  const fields = currentMonth ? { month: 'lastMonth', mg: 'lg', mr: 'lr', mi: 'li', mt: 'mt' }
    : { lastMonth: 'lastMonth', lg: 'lg', lr: 'lr', li: 'li' }
  if (!valid.length || valid.some(l => {
    const key = (l.asOf || '').slice(0, 7), [y, m] = key.split('-').map(Number)
    const fy = `${y - (m < 4 ? 1 : 0)}-04`
    return !allowed(l, key === month ? 'CURRENT' : key && month < fy ? 'YEARS' : 'MONTHS')
  })) {
    return Object.fromEntries(Object.keys(fields).map(k => [k, null]))
  }
  const cells = valid.map(l => {
    const [y, m] = (l.asOf || '').slice(0, 7).split('-').map(Number)
    const previous = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
    const current = (l.asOf || '').slice(0, 7) === month
    const point = l.series?.find(p => p.k === month)
    const net = (current ? l.month : previous === month ? l.lastMonth : undefined) ?? point?.v ?? l.p?.months?.[month] ?? 0
    return {
      lastMonth: net,
      lg: (current ? l.mg : previous === month ? l.lg : undefined) ?? point?.g,
      lr: (current ? l.mr : previous === month ? l.lr : undefined) ?? point?.r,
      li: current ? l.mi : previous === month ? l.li : undefined,
      mt: current ? l.mt : point?.t,
    }
  })
  const sum = k => cells.reduce((n, c) => n + (typeof c[k] === 'number' ? c[k] : 0), 0)
  // Do not show incomplete gross/return/bill/target figures beside a known net total.
  return Object.fromEntries(Object.entries(fields).map(([out, key]) => [out,
    key === 'lastMonth' || cells.every(c => typeof c[key] === 'number' || c.lastMonth === 0) ? sum(key) : null,
  ]))
}
