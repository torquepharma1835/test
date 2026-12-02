import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFile } from 'node:fs/promises'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const source = await readFile(new URL('../src/ui.jsx', import.meta.url), 'utf8')
const hook = source.slice(source.indexOf('const REFRESH_MS'), source.indexOf('export const Note')).replace('export function', 'function')
const flush = () => new Promise(resolve => setImmediate(resolve))
const cr = 1e7
const divisions = [
  { code: 'LIFE_SCIENCE', slug: 'life-science', name: 'Life Science' },
  { code: 'LIFE_CARE', slug: 'life-care', name: 'Life Care' },
]
const overview = (fy, month) => ({ group_by: 'zone', as_of: '2026-11-30', history_ready: true, total: { fy_net: fy * cr, month_net: month * cr }, rows: [] })
const packet = {
  cur: { as_of: '2026-12-02', fy_history_ready: true, segments: [{ segment: 'Exports Sales', fy_net: 40 * cr, month_net: 999 * cr }, { segment: 'PAN INDIA TOTAL', fy_net: 40 * cr, month_net: 999 * cr }] },
  past: { history_ready: true, segments: [{ segment: 'Exports Sales', months: { '2026-11': 5 * cr } }, { segment: 'PAN INDIA TOTAL', months: { '2026-11': 5 * cr } }] },
  segs: [], mon: null,
  dv: [{ d: divisions[0], o: overview(189.51, 42.68), m: null }, { d: divisions[1], o: overview(10, 2.47), m: null }],
}

test('combined summary keeps the completed snapshot through slow responses and outages, then updates together', async () => {
  const original = { window: globalThis.window, localStorage: globalThis.localStorage, handler: globalThis.__summaryApi }
  const values = new Map()
  globalThis.window = { matchMedia: () => ({ matches: true }) }
  globalThis.localStorage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) }
  const id = '\0summary-api'
  const server = await createServer({ plugins: [{ name: 'summary-api', enforce: 'pre',
    resolveId(s, importer) { if (s === './api' && importer?.endsWith('/src/cache.js')) return id },
    load(s) { if (s === id) return 'export const api = path => globalThis.__summaryApi(path);' },
  }], server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  let cleanup
  try {
    const cache = await server.ssrLoadModule('/src/cache.js')
    const { get, K } = await server.ssrLoadModule('/src/loaders.js')
    const key = K.summary(divisions.map(d => d.slug).join('|'))
    cache.setScope(29); cache.putCached(key, packet)
    let release, mode = 'slow'
    globalThis.__summaryApi = async path => {
      if (path.includes('life-science/overview')) {
        if (mode === 'slow') return new Promise(resolve => { release = resolve })
        if (mode === 'outage') throw { status: 503 }
        if (mode === 'denied') throw { status: 403 }
        if (mode === 'unprepared') return { ...overview(0, 0), history_ready: false }
        return overview(190.51, 43.68)
      }
      if (path.includes('/overview')) return packet.dv[1].o
      if (path.includes('/monthly')) throw { status: 404 }
      if (path.includes('/current-month')) return packet.cur
      if (path.includes('/till-last-month')) return packet.past
      if (path.includes('/segments')) return []
      throw new Error(path)
    }
    let state, tick
    const context = { fn: () => get.summary(divisions), key,
      useState: init => { state = init(); return [state, v => { state = typeof v === 'function' ? v(state) : v }] },
      useEffect: effect => { cleanup = effect() }, getCached: cache.getCached, putCached: cache.putCached,
      removeCached: cache.removeCached, onRefresh: () => () => {}, setInterval: cb => { tick = cb; return 1 }, clearInterval: () => {},
      document: { visibilityState: 'visible', addEventListener: () => {}, removeEventListener: () => {} }, Date, JSON,
    }
    vm.runInNewContext(hook + '\nuseLoad(fn, [], key)', context)
    await flush()
    assert.equal(state.data.dv[0].o.total.fy_net, 189.51 * cr, 'Slow source must not publish intermediate inputs')
    assert.equal(cache.getCached(key).data.dv[0].o.total.month_net, 42.68 * cr)
    release(overview(190.51, 43.68))
    await flush(); await flush()
    assert.equal(state.data.dv[0].o.total.fy_net, 190.51 * cr)
    assert.equal(state.data.dv[0].o.total.month_net, 43.68 * cr)
    assert.equal(cache.getCached(key).data.dv[0].o.total.month_net, 43.68 * cr)
    mode = 'outage'
    const ordinary = cache.fetchOnce('/sales/life-science/overview?group_by=zone', 0)
    tick(); await flush(); await flush()
    assert.equal((await ordinary).total.fy_net, 190.51 * cr, 'Individual reports retain endpoint fallback')
    assert.equal(state.data.dv[0].o.total.fy_net, 190.51 * cr, 'Failed coordinated refresh retains the whole previous snapshot')
    mode = 'unprepared'; tick(); await flush(); await flush()
    assert.equal(state.data.dv[0].o.total.fy_net, 190.51 * cr, 'Explicitly unprepared history must not replace a complete snapshot')
    mode = 'denied'; tick(); await flush(); await flush()
    assert.equal(state.data.dv[0].o, undefined, 'A successful reduced-access cycle excludes denied division data')
  } finally {
    cleanup?.(); await server.close()
    globalThis.window = original.window; globalThis.localStorage = original.localStorage; globalThis.__summaryApi = original.handler
  }
})

test('Overview ring renders one summary snapshot even when individual report inputs are older', async () => {
  const original = { window: globalThis.window, results: globalThis.__summaryResults }
  globalThis.window = { matchMedia: () => ({ matches: true }) }
  const id = '\0summary-ui'
  const server = await createServer({ plugins: [{ name: 'summary-ui', enforce: 'pre',
    resolveId(s, importer) { if (s === './ui' && importer?.endsWith('/src/Overview.jsx')) return id },
    load(s) { if (s === id) return `export {DIV_COLORS,allows} from '/src/ui.jsx'; export const useLoad=(fn,deps,key)=>globalThis.__summaryResults[key]||{data:null};` },
  }], server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  try {
    const { default: Overview } = await server.ssrLoadModule('/src/Overview.jsx')
    const { fmt } = await server.ssrLoadModule('/src/ui.jsx')
    globalThis.__summaryResults = {
      'erp:cur': { data: packet.cur }, 'erp:past': { data: packet.past }, 'segs': { data: packet.segs },
      'ov2:life-science|life-care': { data: [{ ...packet.dv[0], o: overview(146.83, 0) }, packet.dv[1]] },
      'summary:life-science|life-care': { data: packet },
    }
    const html = renderToStaticMarkup(React.createElement(Overview, { divisions, ready: true, onGo: () => {}, canAll: false }))
    const summary = html.split('<h3>All segments total</h3>')[1]
    assert.ok(summary.includes(fmt(239.51 * cr)))
    assert.ok(summary.includes(fmt(50.15 * cr)))
    assert.equal(summary.includes(fmt(196.83 * cr)), false)
    globalThis.__summaryResults['erp:cur'] = { status: 403, err: 'No access' }
    const denied = renderToStaticMarkup(React.createElement(Overview, { divisions, ready: true, onGo: () => {}, canAll: false }))
    assert.equal(denied.includes('All segments total'), false, 'A stale summary containing denied ERP must be hidden immediately')
    globalThis.__summaryResults['erp:cur'] = { data: packet.cur }
    globalThis.__summaryResults['ov2:life-science|life-care'] = { data: packet.dv.map(r => ({ ...r, o: { ...r.o, allowed_periods: ['CURRENT'] } })) }
    const limited = renderToStaticMarkup(React.createElement(Overview, { divisions, ready: true, onGo: () => {}, canAll: false }))
    assert.equal(limited.includes('All segments total'), false, 'Narrowed division periods invalidate the old summary')
    globalThis.__summaryResults['ov2:life-science|life-care'] = { data: packet.dv }
    globalThis.__summaryResults['summary:life-science|life-care'] = { data: { ...packet, segs: [{ name: 'Exports Sales', periods: ['CURRENT', 'MONTHS', 'YEARS'] }] } }
    globalThis.__summaryResults['segs'] = { data: [{ name: 'Exports Sales', periods: ['CURRENT'] }] }
    const limitedErp = renderToStaticMarkup(React.createElement(Overview, { divisions, ready: true, onGo: () => {}, canAll: false }))
    assert.equal(limitedErp.includes('All segments total'), false, 'Narrowed ERP periods invalidate the old summary')
  } finally { await server.close(); globalThis.window = original.window; globalThis.__summaryResults = original.results }
})
