import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer, transformWithEsbuild } from 'vite'
import { readFile } from 'node:fs/promises'

test('product rankings show last month and renamed panels, and hide periods outside access', async () => {
  const original = globalThis.window
  globalThis.window = { matchMedia: () => ({ matches: true }) }
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  try {
    const { TopProducts, TopMovers } = await server.ssrLoadModule('/src/Products.jsx')
    const { putCached } = await server.ssrLoadModule('/src/cache.js')
    const { K } = await server.ssrLoadModule('/src/loaders.js')
    const d = { slug: 'life-care', code: 'LIFE_CARE' }
    const p = { product_code: 'P1', product_name: 'Product A', rank: 1, month_qty: 8, last_month_qty: 12, this_year_qty: 80, last_year_qty: 90 }
    const periods = Object.fromEntries(['MONTH', 'LAST_MONTH', 'THIS_YEAR', 'LAST_YEAR'].map(k => [k, { good: [p], bad: [] }]))
    putCached(K.top(d.slug), { as_of: '2026-11-30', computed_on: '2026-12-02', periods })
    let html = renderToStaticMarkup(React.createElement(TopProducts, { d }))
    assert.ok(html.includes('November 2026'))
    assert.ok(html.includes('October 2026'))
    assert.ok(html.includes('Top Performers'))
    assert.ok(html.includes('Underperformers'))
    assert.ok(html.includes('Performance comparison'))
    assert.ok(html.includes('October 2026 · full month'))
    assert.ok(html.includes('November 2026 · so far'))
    putCached(K.top(d.slug), { as_of: '2026-12-02', periods: { MONTH: null, LAST_MONTH: { good: [{ ...p, month_qty: null, this_year_qty: null, last_year_qty: null }], bad: [] }, THIS_YEAR: null, LAST_YEAR: null } })
    html = renderToStaticMarkup(React.createElement(TopProducts, { d }))
    assert.ok(html.includes('November 2026'))
    assert.equal(html.includes('Performance comparison'), false)
    assert.equal(html.includes('>This year</button>'), false)
    const mover = { item_code: 'P1', product: 'Product A', rank: 1, previous: 100, current: 120, change: 20, change_pct: 20 }
    putCached(K.erpTop, { segments: [{ segment: 'Exports Sales', periods: { MONTH: null, LAST_MONTH: { label: 'Last full month against preceding full month', gainers: [mover], losers: [] }, YEAR: null } }] })
    html = renderToStaticMarkup(React.createElement(TopMovers, { name: 'Exports', asOf: '2026-01-02' }))
    assert.ok(html.includes('December 2025'))
    assert.ok(html.includes('November 2025 · full month'))
    assert.ok(html.includes('Top Performers'))
    assert.ok(html.includes('Performance comparison'))
  } finally {
    await server.close()
    globalThis.window = original
  }
})

test('all sources keep four permitted tabs, including missing legacy periods', async () => {
  const original=globalThis.window
  globalThis.window={matchMedia:()=>({matches:true})}
  const server=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'})
  try {
    const { rankingPeriods, TopProducts, TopMovers }=await server.ssrLoadModule('/src/Products.jsx')
    const { putCached }=await server.ssrLoadModule('/src/cache.js')
    const { K }=await server.ssrLoadModule('/src/loaders.js')
    for (const erp of [false,true]) {
      const legacy={MONTH:{},[erp?'YEAR':'THIS_YEAR']:{}}
      assert.deepEqual(rankingPeriods(legacy,'2026-11-30',erp).map(p=>p[1]),['November 2026','October 2026','This year','Last year'])
      assert.equal(rankingPeriods({...legacy,LAST_MONTH:null},'2026-11-30',erp).some(p=>p[0]==='LAST_MONTH'),false)
    }
    const mover={item_code:'P1',product:'Product A',rank:1,previous:100,current:150,change:50,change_pct:50}
    putCached(K.erpTop,{as_of:'2026-11-30',recalculated:true,segments:[{segment:'Exports Sales',periods:{MONTH:{gainers:[mover],losers:[]},LAST_MONTH:{gainers:[],losers:[]},YEAR:{gainers:[],losers:[]},LAST_YEAR:{gainers:[mover],losers:[]}}}]})
    let html=renderToStaticMarkup(React.createElement(TopMovers,{name:'Exports'}))
    assert.ok(html.includes('October 2026'))
    assert.ok(html.includes('>Last year</button>'))
    assert.ok(html.includes('Recalculated from ERP invoice data'))
    for (const slug of ['life-care','life-science']) {
      putCached(K.top(slug),{as_of:'2026-11-30',periods:{MONTH:undefined,THIS_YEAR:{good:[],bad:[]},LAST_YEAR:{good:[],bad:[]}}})
      html=renderToStaticMarkup(React.createElement(TopProducts,{d:{slug}}))
      assert.ok(html.includes('October 2026'))
      assert.ok(html.includes('Rankings for this period have not been prepared yet'))
      assert.equal(html.includes('This period is not part of your access'),false)
    }
  } finally {await server.close();globalThis.window=original}
})

const pipeline = await readFile(new URL('../../admin-panel/src/pages/Pipelines.jsx', import.meta.url), 'utf8')
const closeSource = pipeline.slice(pipeline.indexOf('const doClose = async'), pipeline.indexOf('const doBackfill = async'))
function closeAction(approve, month = '2026-11', replaceClosed = false) {
  const calls = [], asks = []
  const status = { data: { current_months: { '2026-11': 123, '2026-12': 456 } } }
  const fn = new Function('month', 'closable', 'confirm', 'status', 'num', 'monthLabel', 'run', 'post', 'replaceClosed', 'setResult', 'after', 'inter', 'billingMonth', closeSource + '\nreturn doClose')
  const close = fn(month, ['2026-11'], async opts => { asks.push(opts); return approve }, status, String, String,
    async fn => ({ ok: true, data: await fn() }), async (...args) => { calls.push(args); return { rows_moved: 123 } }, replaceClosed, () => {}, () => {}, { reload: () => {} }, '2026-12')
  return { close, calls, asks }
}

test('month movement requires confirmation and cancellation sends no request', async () => {
  const x = closeAction(false)
  await x.close()
  assert.equal(x.calls.length, 0)
  assert.equal(x.asks.length, 1)
  assert.ok(x.asks[0].message.includes('123 rows'))
  assert.ok(x.asks[0].message.includes('2026-12 stays current'))
})

test('confirmed month movement uses existing endpoint and states replacement explicitly', async () => {
  const x = closeAction(true, '2026-11', true)
  await x.close()
  assert.deepEqual(x.calls, [['/admin/interact/data/close-month', null, { month: '2026-11', replace: true }]])
  assert.ok(x.asks[0].message.includes('Existing history for this month will be replaced'))
  assert.equal(x.asks[0].danger, true)
})

test('running billing month is not offered for movement and admin JSX compiles', async () => {
  const x = closeAction(true, '2026-12')
  await x.close()
  assert.equal(x.calls.length, 0)
  assert.equal(x.asks.length, 0)
  const result = await transformWithEsbuild(pipeline, 'Pipelines.jsx', { loader: 'jsx' })
  assert.ok(result.code.includes('Move to history'))
})

test('SO-only users discover secondary access even with an empty primary division list', async () => {
  const originals = { window: globalThis.window, fetch: globalThis.fetch }
  globalThis.window = { matchMedia: () => ({ matches: true }) }
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  try {
    const { get } = await server.ssrLoadModule('/src/loaders.js')
    const requested = []
    globalThis.fetch = async url => {
      requested.push(url)
      return url.includes('/life-science/') ? new Response(JSON.stringify({ months: ['2026-12'] }), { status: 200 }) : new Response(JSON.stringify({ detail: 'No access' }), { status: 403 })
    }
    const result = await get.secondaryAccess([])
    assert.equal(result.find(x => x.slug === 'life-science').allowed, true)
    assert.equal(result.find(x => x.slug === 'life-care').allowed, false)
    assert.equal(requested.length, 2)
  } finally {
    await server.close()
    Object.assign(globalThis, originals)
  }
})
