import { fetchOnce, getCached, putCached } from './cache'
import { viewsOf, secondaryDivisions } from './data'

/* The one place that knows how to fetch each screen's data. Screens and the background warm-up use the same functions and the same keys. */
export const K = { top: s => 'top:' + s, erpTop: 'erp:top', erpmon: 'erp:mon', divs: 'divs', segs: 'segs', cur: 'erp:cur', past: 'erp:past', ov: k => 'ov2:' + k, summary: k => 'summary:' + k, seg: n => 'seg:' + n, bd: (s, v) => 'bd2:' + s + ':' + v, sch: t => 'sch:' + t }

/* One division for the overview cards: /overview (all figures and targets) and /monthly (24 months), by zone.
   A person limited to a depot cannot group by zone, so then the depot level is tried. */
const retained = (result, saved) => result.status === 'fulfilled' ? result.value
  : [401, 403].includes(result.reason?.status) ? null : saved ?? null

async function divData(d, saved) {
  let denied = false
  for (const g of ['zone', 'depot']) {
    const results = await Promise.allSettled([fetchOnce(`/sales/${d.slug}/overview?group_by=${g}`), fetchOnce(`/sales/${d.slug}/monthly?group_by=${g}&months=24`)])
    const o = retained(results[0], (saved?.o?.group_by || 'zone') === g ? saved?.o : null)
    const m = retained(results[1], (saved?.m?.group_by || 'zone') === g ? saved?.m : null)
    if (o) return { d, o, m }
    denied = results[0].status === 'rejected' && results[0].reason?.status === 403
  }
  return { d, ...(denied ? { denied: true } : {}) }
}

/* A combined summary is published only after its complete refresh cycle finishes. */
async function summaryData(divisions) {
  const saved = getCached(K.summary(divisions.map(d => d.slug).join('|')))?.data
  const read = path => fetchOnce(path, 0, { retainOnError: false })
  const capture = promise => promise.then(value => ({ value }), error => ({ error }))
  const optional = (r, previous) => {
    if (!r.error) return r.value
    if (r.error.status === 403 || r.error.status === 404 && !previous) return null
    throw r.error
  }
  const division = async d => {
    for (const g of ['zone', 'depot']) {
      const [o, m] = await Promise.all([capture(read(`/sales/${d.slug}/overview?group_by=${g}`)), capture(read(`/sales/${d.slug}/monthly?group_by=${g}&months=24`))])
      if (o.error?.status === 403) continue
      if (o.error) throw o.error
      return { d, o: o.value, m: optional(m, saved?.dv?.find(r => r.d.slug === d.slug)?.m) }
    }
    return { d, denied: true }
  }
  const results = await Promise.allSettled([
    capture(read('/sales/erp/current-month')), capture(read('/sales/erp/till-last-month?months=24')),
    capture(read('/sales/erp/segments')), capture(read('/sales/erp/monthly?months=24')),
    Promise.all(divisions.map(division)),
  ])
  const failure = results.find(r => r.status === 'rejected')
  if (failure) throw failure.reason
  const [c, p, s, m, dv] = results.map(r => r.value)
  if (c.error && c.error.status !== 403) throw c.error
  const cur = c.error || s.error?.status === 403 ? null : c.value
  if (cur && s.error) throw s.error
  if (cur && p.error && p.error.status !== 403) throw p.error
  const packet = { cur, past: cur ? optional(p, saved?.past) : null, segs: cur ? s.value : [], mon: cur ? optional(m, saved?.mon) : null, dv }
  if (cur?.fy_history_ready === false || packet.past?.history_ready === false || dv.some(r => r.o?.history_ready === false)) {
    throw new Error('Sales history is still being prepared')
  }
  return packet
}

export const get = {
  summary: summaryData,
  secondaryAccess: divisions => Promise.all(secondaryDivisions(divisions).map(async d => {
    try { return { slug: d.slug, allowed: true, months: await fetchOnce(`/secondary/${d.code === 'LIFE_CARE' ? 'life-care' : 'life-science'}/current/months`) } }
    catch (e) { return { slug: d.slug, allowed: e.status !== 403, error: e.status === 403 ? null : e.message } }
  })),
  divs: () => fetchOnce('/sales/divisions'),
  segs: () => fetchOnce('/sales/erp/segments'),
  top: d => () => fetchOnce(`/sales/${d.slug}/top-products`),   // best and slowest products, worked out each night (whole-division access)
  erpTop: () => fetchOnce('/sales/erp/top-products'),            // ERP gainers and losers
  cur: () => fetchOnce('/sales/erp/current-month'),
  erpmon: async saved => retained((await Promise.allSettled([fetchOnce('/sales/erp/monthly?months=24')]))[0], getCached(K.erpmon)?.data ?? saved),
  past: () => fetchOnce('/sales/erp/till-last-month?months=24'),   // the API gives 11 closed months today; once it honours ?months the screens show all of them
  ovDiv: divisions => {
    const saved = getCached(K.ov(divisions.map(d => d.slug).join('|')))?.data || []
    return Promise.all(divisions.map(d => divData(d, saved.find(r => r.d?.slug === d.slug))))
  },
  sch: tab => () => fetchOnce(tab === 'all' ? '/schemes/all' : '/schemes/mine'),
  seg: async (name, has) => {
    const saved = getCached(K.seg(name))?.data
    const results = await Promise.allSettled([get.cur(), get.past(), get.segs(), get.erpmon(saved?.mon)])
    if (results[0].status === 'rejected') throw results[0].reason
    const fields = ['cur', 'past', 'segs', 'mon']
    const [cur, past, segs, mon] = results.map((r, i) => retained(r, saved?.[fields[i]]))
    const det = has ? retained((await Promise.allSettled([fetchOnce('/sales/erp/detail?segment=' + encodeURIComponent(name))]))[0], saved?.det) : null
    return { cur, past, det, segs, mon }
  },
  /* A division view. /structure and /overview are always fetched together, in one go, so a zone and its numbers never disagree.
     zone and depot: structure + overview + monthly of that grouping. Life Care state: overview?group_by=state + the monthly history by state (/states was removed in v54). */
  bd: (d, v) => async () => {
    const ask = e => fetchOnce(`/sales/${d.slug}/${e}`), none = Promise.resolve(null)
    const calls = v === 'state'
      ? { states: ask('overview?group_by=state'), mon: ask('monthly?group_by=state&months=24'), structure: none, ov: none }
      : { structure: ask('structure'), ov: ask(`overview?group_by=${v}`), mon: ask(`monthly?group_by=${v}&months=24`), states: none }
    const saved = getCached(K.bd(d.slug, v))?.data
    const keys = Object.keys(calls), all = await Promise.allSettled(Object.values(calls)), out = {}
    keys.forEach((k, i) => { out[k] = retained(all[i], saved?.[k]) })
    const main = v === 'state' ? 'states' : 'ov'
    if (!out[main]) { const mainResult = all[keys.indexOf(main)], bad = mainResult.status === 'rejected' ? mainResult : all.find(x => x.status === 'rejected'); throw bad ? bad.reason : new Error('No data') }   // propagate the main report's denial even if another endpoint also failed
    return out
  },
}

/* Warm every screen in the background (three calls at a time) so a click opens instantly. */
export async function prefetch(list, segList) {
  const jobs = [
    [K.cur, get.cur], [K.past, get.past], [K.erpmon, get.erpmon],
    ...(list.length ? [[K.ov(list.map(d => d.slug).join('|')), () => get.ovDiv(list)]] : []),
    ...segList.map(s => [K.seg(s.name), () => get.seg(s.name, s.has_detail)]),
    ...list.flatMap(d => viewsOf(d).map(v => [K.bd(d.slug, v), get.bd(d, v)])),
    [K.erpTop, get.erpTop],
    ...list.filter(d => d.code === 'LIFE_SCIENCE' || d.code === 'LIFE_CARE').map(d => [K.top(d.slug), get.top(d)]),
    [K.sch('mine'), get.sch('mine')],
  ]
  for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map(([k, f]) => f().then(d => putCached(k, d), () => { })))
}
