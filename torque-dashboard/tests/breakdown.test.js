import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('zone filters total only their rows, keep packing separate and retain unknown figures', async () => {
  const original = globalThis.window
  globalThis.window = { matchMedia: () => ({ matches: true }) }
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  try {
    const { rowOf, levelTotal, levelMonthPoints } = await server.ssrLoadModule('/src/data.js')
    const rows = [
      rowOf({ name: 'A', month_net: 1e6, fy_net: 4e6, packing: 2e6, month_target: 3e6, annual_target: 8e6, last_fy_same_period: 2e6 }),
      rowOf({ name: 'B', month_net: 2e6, fy_net: 5e6, packing: null, month_target: 4e6, annual_target: 9e6, last_fy_same_period: 3e6 }),
    ]
    const total = levelTotal(rows, null, '2026-12-02')
    assert.equal(total.month, 3e6)
    assert.equal(total.fy, 9e6)
    assert.equal(total.packing, 2e6)
    assert.equal(total.mt, 7e6)
    assert.equal(total.at, 17e6)
    assert.equal(total.lytd, 5e6)
    assert.equal(levelTotal([rows[1]], null).packing, null)
    assert.equal(levelTotal([{ ...rows[0], packing: 0 }], null).packing, 0)
    assert.equal(levelTotal([rows[0], { ...rows[1], fy: null }], null).fy, null)
    assert.equal(levelTotal([rows[0], { ...rows[1], packing: undefined }], null).packing, null)
    assert.equal(levelTotal(rows, ['YEARS']).packing, null)
    assert.equal(levelTotal(rows, ['YEARS']).month, undefined)
    assert.equal(levelTotal([], null), null)
    const months = [{ months: [{ month: '2026-12', net: 1e6, gross: 2e6, return: 1e6 }] }, { months: [{ month: '2026-12', net: 2e6, gross: 3e6, return: 1e6 }] }]
    const points = levelMonthPoints(months, ['2026-12'])
    assert.equal(points[0].n, 3e6)
    assert.equal(points[0].g - points[0].r, points[0].n)
    assert.equal(levelMonthPoints([months[0], null], ['2026-12']), null)
  } finally {
    await server.close()
    globalThis.window = original
  }
})

test('zone, state and depot cards remain selectable without monthly history and show blank packing', async () => {
  const original = globalThis.window
  globalThis.window = { matchMedia: () => ({ matches: true }) }
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  try {
    const { default: Breakdown } = await server.ssrLoadModule('/src/Breakdown.jsx')
    const { putCached } = await server.ssrLoadModule('/src/cache.js')
    const { K } = await server.ssrLoadModule('/src/loaders.js')
    const d = { slug: 'life-care', code: 'LIFE_CARE', name: 'Life Care' }
    const response = { as_of: '2026-12-02', rows: [{ name: 'South', month_net: 1e6, fy_net: 2e6 }], total: { month_net: 1e6, fy_net: 2e6 } }
    for (const view of ['zone', 'state', 'depot']) {
      putCached(K.bd(d.slug, view), { ov: response, states: response, mon: null, structure: null })
      const html = renderToStaticMarkup(React.createElement(Breakdown, { d, view, onGo: () => {} }))
      assert.ok(html.includes('class="rk"'), view)
      assert.equal(html.includes('disabled=""'), false, 'Missing history must not disable drill-down')
      assert.ok(html.includes('Packing Slip · current month'))
      assert.ok(html.includes('Packing Slip · current month</span><b>--</b>'))
      assert.equal(html.includes('id="focus"'), false, 'Breakdown tabs open with their own list, without the division summary')
      assert.equal(html.includes('class="gh"'), false)
      assert.equal(html.includes('class="gcs"'), false)
      assert.equal(html.includes('Whole division.'), false)
    }
  } finally {
    await server.close()
    globalThis.window = original
  }
})

test('each division overview keeps its own full summary and division name', async () => {
  const original = globalThis.window
  globalThis.window = { matchMedia: () => ({ matches: true }) }
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  try {
    const { default: Breakdown } = await server.ssrLoadModule('/src/Breakdown.jsx')
    const { putCached } = await server.ssrLoadModule('/src/cache.js')
    const { K } = await server.ssrLoadModule('/src/loaders.js')
    for (const d of [{ slug: 'life-care', code: 'LIFE_CARE', name: 'Life Care' }, { slug: 'life-science', code: 'LIFE_SCIENCE', name: 'Life Science' }]) {
      putCached(K.bd(d.slug, 'zone'), { ov: { as_of: '2026-12-02', rows: [], total: { month_net: 1e6, fy_net: 2e6, packing: 3e6 } }, mon: null, structure: null })
      const html = renderToStaticMarkup(React.createElement(Breakdown, { d, onGo: () => {} }))
      assert.ok(html.includes('<h2>' + d.name + '</h2>'))
      assert.ok(html.includes('class="gh"'))
      assert.ok(html.includes('class="gcs"'))
      assert.ok(html.includes('Packing Slip</span> <b>'))
      assert.equal(html.includes(', all depots'), false)
      assert.equal(html.includes(d.code === 'LIFE_CARE' ? 'Life Science' : 'Life Care'), false)
    }
  } finally {
    await server.close()
    globalThis.window = original
  }
})

test('Life Care and Life Science default to their current billing month and respect restricted periods', async () => {
  const original=globalThis.window
  globalThis.window={matchMedia:()=>({matches:true})}
  const server=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'})
  try {
    const {default:Breakdown}=await server.ssrLoadModule('/src/Breakdown.jsx')
    const {putCached}=await server.ssrLoadModule('/src/cache.js')
    const {K}=await server.ssrLoadModule('/src/loaders.js')
    const {viewsOf,divLine}=await server.ssrLoadModule('/src/data.js')
    const response={as_of:'2026-11-30',rows:[{name:'South',month_net:0,fy_net:9e6,last_month_net:2e6,last_fy_net:3e6,packing:1e6}],total:{month_net:0,fy_net:9e6,packing:1e6}}
    for (const d of [{slug:'life-care',code:'LIFE_CARE',name:'Life Care'},{slug:'life-science',code:'LIFE_SCIENCE',name:'Life Science'}]) {
      assert.equal(divLine({d,o:response},'#14B8A6','line').packing,1e6)
      for (const view of viewsOf(d)) {
        putCached(K.bd(d.slug,view),{ov:response,states:response,structure:null,mon:null})
        let html=renderToStaticMarkup(React.createElement(Breakdown,{d,view,onGo:()=>{}}))
        assert.match(html,/<button class="on"[^>]*>November 2026<\/button>/)
        assert.ok(html.includes('Net sales · november 2026'))
        assert.ok(html.includes('Packing Slip · current month'))
        const restricted={...response,allowed_periods:['MONTHS','YEARS']}
        putCached(K.bd(d.slug,view),{ov:restricted,states:restricted,structure:null,mon:null})
        html=renderToStaticMarkup(React.createElement(Breakdown,{d,view,onGo:()=>{}}))
        assert.match(html,/<button class="on"[^>]*>October 2026<\/button>/)
        assert.equal(html.includes('Packing Slip'),false)
      }
    }
    const other={slug:'other',code:'OTHER',name:'Other'}
    assert.equal(divLine({d:other,o:response},'#14B8A6','line').packing,undefined)
    putCached(K.bd(other.slug,'zone'),{ov:response,structure:null,mon:null})
    const html=renderToStaticMarkup(React.createElement(Breakdown,{d:other,onGo:()=>{}}))
    assert.equal(html.includes('Packing Slip'),false)
  } finally {await server.close();globalThis.window=original}
})
