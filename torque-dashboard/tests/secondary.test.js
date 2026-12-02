import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { salesTotal } from '../src/salesTotals.js'

test('secondary reports follow the API groups, month selection, combined filters and access responses', async () => {
  const original = { window: globalThis.window, localStorage: globalThis.localStorage, fetch: globalThis.fetch }
  globalThis.window = { matchMedia: () => ({ matches: true }) }
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  try {
    const { secondaryGroups, secondaryPath, secondaryQuery, secondaryDrill, SecondaryTable, SecondaryReport } = await server.ssrLoadModule('/src/Secondary.jsx')
    const { get } = await server.ssrLoadModule('/src/loaders.js')
    assert.deepEqual(secondaryGroups(false).map(([k]) => k), ['stockist', 'officer', 'zone', 'depot', 'month'])
    assert.deepEqual(secondaryGroups(true).map(([k]) => k), ['stockist', 'mr', 'zone', 'state', 'depot', 'am', 'rsm', 'zm', 'gm', 'hq', 'brand', 'product', 'therapy', 'month', 'day', 'bill'])
    const filters = { zone: 'East & North', depot: 'BHUBANESWAR', so: '101', stockist: 'C00585', q: 'A & B' }
    const query = secondaryQuery('stockist', { month: '2026-12', range: false }, filters, 2, 50, 'name')
    const path = secondaryPath('life-science', 'current', 'sales', query)
    const params = new URLSearchParams(path.split('?')[1])
    assert.equal(path.split('?')[0], '/secondary/life-science/current/sales')
    for (const [k, v] of Object.entries({ ...filters, month: '2026-12', page: '2', page_size: '50', sort: 'name', group_by: 'stockist' })) assert.equal(params.get(k), v)
    assert.equal(params.has('month_from'), false)
    const range = secondaryQuery('month', { range: true, from: '2026-01', to: '2026-10', month: '2026-12' }, { state: 'Kerala', brand: 'Brand A', therapy: 'T1' }, 1, 500, 'secondary_sale')
    assert.equal(range.month, undefined)
    assert.equal(range.month_from, '2026-01')
    assert.equal(range.month_to, '2026-10')
    assert.ok(secondaryPath('life-care', 'history', 'sales', range).startsWith('/secondary/life-care/history/sales?'))
    assert.deepEqual(secondaryDrill('officer', { name: 'SO A', so_code: '101' }, false), { view: 'stockist', filter: 'so', value: '101' })
    assert.deepEqual(secondaryDrill('am', { name: 'AM A', am_code: 'AM0125' }, true), { view: 'stockist', filter: 'so', value: 'AM0125' })
    assert.deepEqual(secondaryDrill('depot', { name: 'Depot A', depot_code: 'D1' }, true), { view: 'mr', filter: 'depot', value: 'D1' })
    assert.equal(secondaryDrill('officer', { name: 'No code' }, false), null)
    const controls = renderToStaticMarkup(React.createElement(SecondaryReport, { slug: 'life-science', scope: 'current', months: ['2026-12', '2026-11'], care: false }))
    assert.ok(controls.includes('<option value="2026-12" selected="">'))
    assert.ok(controls.includes('2026-11'))
    assert.ok(controls.includes('Stockist code'))
    assert.ok(controls.includes('SO code'))
    const table = renderToStaticMarkup(React.createElement(SecondaryTable, { care: false, view: 'officer', rows: [{ name: 'SO A', so_code: '101', secondary_sale: 100, closing_stock: null }], total: { secondary_sale: 12345678, stockists: 55 }, onDetail: () => {} }))
    assert.ok(table.includes('SO A'))
    assert.ok(table.includes('View details'))
    assert.ok(table.includes('Total'))
    assert.ok(table.includes('<td>55</td>'))
    assert.ok(table.includes('<td>--</td>'))
    const requested = []
    globalThis.fetch = async url => {
      requested.push(url)
      return url.includes('/life-science/') ? new Response(JSON.stringify({ detail: 'No access' }), { status: 403 }) : new Response(JSON.stringify({ division: 'LIFE_CARE', months: [] }), { status: 200 })
    }
    const access = await get.secondaryAccess([{ slug: 'LIFE_SCIENCE', code: 'LIFE_SCIENCE' }, { slug: 'LIFE_CARE', code: 'LIFE_CARE' }, { slug: 'OTHER', code: 'OTHER' }])
    assert.equal(access[0].allowed, false)
    assert.equal(access[1].allowed, true, 'An accessible division with no loaded months keeps its tab')
    assert.equal(requested.length, 2)
    assert.ok(requested.every(url => url.endsWith('/current/months')))
  } finally {
    await server.close()
    Object.assign(globalThis, original)
  }
})

test('packing survives primary row mapping, appears only beside current month and never increases sales totals', async () => {
  const original = globalThis.window
  globalThis.window = { matchMedia: () => ({ matches: true }) }
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  try {
    const { rowOf, stateTable } = await server.ssrLoadModule('/src/data.js')
    const { PeriodCards, RankCards, periodsOf, fyLabels } = await server.ssrLoadModule('/src/Periods.jsx')
    const { fmt } = await server.ssrLoadModule('/src/ui.jsx')
    const raw = { name: 'Kerala', month_net: 1e6, fy_net: 2e6, packing: 8e6, last_month_net: 5e5, last_fy_net: 1e6, depots: [{ name: 'Depot A', depot_code: 'D1', packing: null }] }
    const row = { ...rowOf(raw), key: 's1', asOf: '2026-12-01' }
    assert.equal(stateTable({ rows: [raw] }).rows[0].packing, 8e6)
    assert.equal(row.depots[0].packing, null)
    const cards = renderToStaticMarkup(React.createElement(PeriodCards, { x: row }))
    const packingCard = cards.split('Packing Slip')[0].split('class="gc ').at(-1)
    assert.ok(packingCard.startsWith('month'))
    assert.ok(cards.includes(fmt(8e6)))
    const restricted = renderToStaticMarkup(React.createElement(PeriodCards, { x: { ...row, periods: ['MONTHS', 'YEARS'] } }))
    assert.equal(restricted.includes('Packing Slip'), false)
    const nullPacking = renderToStaticMarkup(React.createElement(PeriodCards, { x: { ...row, packing: null } }))
    assert.ok(nullPacking.includes('Packing Slip</span> <b>--</b>'))
    const periods = periodsOf(fyLabels(row.asOf), row.asOf)
    for (const pdef of periods) {
      const html = renderToStaticMarkup(React.createElement(RankCards, { lines: [row], total: row, pdef, showPacking: true, isZone: false, canSel: false, pick: () => {}, asOf: row.asOf }))
      assert.equal(html.includes('Packing Slip · current month'), pdef.k === 'month', 'Packing appears only when the current-month ranking is selected')
      const restrictedRank = renderToStaticMarkup(React.createElement(RankCards, { lines: [row], total: row, pdef, showPacking: true, periods: ['MONTHS', 'YEARS'], canSel: false }))
      assert.equal(restrictedRank.includes('Packing Slip'), false)
      const otherDivision = renderToStaticMarkup(React.createElement(RankCards, { lines: [row], total: row, pdef, showPacking: false, canSel: false }))
      assert.equal(otherDivision.includes('Packing Slip'), false)
    }
    const combined = salesTotal([row, { ...row, name: 'Life Science', packing: 9e6 }])
    assert.equal(combined.month, 2e6)
    assert.equal(combined.fy, 4e6)
    assert.equal(combined.packing, undefined)
  } finally {
    await server.close()
    globalThis.window = original
  }
})
