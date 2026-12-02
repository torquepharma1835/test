import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('rendered summary combines divisions with ERP and shows dated periods', async () => {
  const original = globalThis.window
  globalThis.window = { matchMedia: () => ({ matches: true }) }
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  try {
    const { Rail } = await server.ssrLoadModule('/src/Rail.jsx')
    const { PeriodCards } = await server.ssrLoadModule('/src/Periods.jsx')
    const { Mini } = await server.ssrLoadModule('/src/Compare.jsx')
    const { fmt } = await server.ssrLoadModule('/src/ui.jsx')
    const line = (name, fy, month) => ({ id: name, name, color: '#14B8A6', fy, month, today: 100, lastMonth: 200, asOf: '2026-12-01' })
    const divs = [line('Life Care', 1e7, 1e6), line('Life Science', 2e7, 2e6)]
    const erp = [line('Exports', 1e7, 1e6), line('Institutional', 2e7, 2e6)]
    const erpAll = line('PAN INDIA TOTAL', 4e7, 4e6)
    const html = renderToStaticMarkup(React.createElement(Rail, { divs, erp, erpAll, onGo: () => {} }))
    const totalCard = html.split('<h3>Divisions</h3>')[0]
    assert.ok(totalCard.includes('All segments total'))
    assert.ok(totalCard.includes(fmt(7e7)))
    assert.ok(totalCard.includes(fmt(7e6)))
    assert.equal(totalCard.includes('Today ·'), false, 'Combined total omits Today while individual reports retain it')
    assert.ok(html.includes('25% of ERP'))
    for (const Component of [PeriodCards, Mini]) {
      const periods = renderToStaticMarkup(React.createElement(Component, { x: divs[0] }))
      assert.ok(periods.includes('Today · 1 Dec 2026'))
      assert.ok(periods.includes('December 2026'))
      assert.ok(periods.includes('November 2026'))
    }
    const fallback = renderToStaticMarkup(React.createElement(Rail, { divs, erp, onGo: () => {} }))
    assert.ok(fallback.split('<h3>Divisions</h3>')[0].includes(fmt(6e7)))
    const onlyDivisions = renderToStaticMarkup(React.createElement(Rail, { divs, erp: [], onGo: () => {} }))
    assert.ok(onlyDivisions.includes(fmt(3e7)))
    const novemberDivs = divs.map(l => ({ ...l, asOf: '2026-11-30', d: { code: l.name === 'Life Care' ? 'LIFE_CARE' : 'LIFE_SCIENCE' } }))
    const alignedErp = { ...erpAll, month: 99e6, lastMonth: 4e6 }
    const mixed = renderToStaticMarkup(React.createElement(Rail, { divs: novemberDivs, erp, erpAll: alignedErp, onGo: () => {} })).split('<h3>Divisions</h3>')[0]
    assert.ok(mixed.includes(fmt(7e6)), 'November divisions plus November ERP, counted once')
    assert.equal(mixed.includes(fmt(102e6)), false, 'December ERP must not enter the November combined total')
    assert.ok(mixed.includes('<small>Current month</small>'))
    assert.ok(mixed.includes('November 2026'))
    assert.equal(mixed.includes('Reporting dates differ'), false)
    assert.equal(mixed.includes('Current-month total uses'), false)
    assert.equal(mixed.includes('Life Care + Life Science + ERP'), false)
    const ringCentre = mixed.split('class="rdc"')[1].split('</div>')[0]
    assert.ok(ringCentre.includes('Current year'))
    assert.ok(ringCentre.includes(fmt(7e7)))
    assert.equal(ringCentre.includes('Current month'), false, 'Monthly total stays outside the ring centre')
    assert.ok(mixed.indexOf('class="rdc"') < mixed.indexOf('<small>Current month</small>'))
    const erpOnly = renderToStaticMarkup(React.createElement(Rail, { divs: [], erp, erpAll, onGo: () => {} }))
    assert.ok(erpOnly.includes('<small>Current month</small>'))
    assert.ok(erpOnly.includes('December 2026'))
    const octoberErp = { ...erpAll, lastMonth: 999e6, p: { months: { '2026-10': 4e6 } } }
    const octoberDivs = novemberDivs.map((l, i) => ({ ...l, lastMonth: i === 0 ? 1e6 : null }))
    const october = renderToStaticMarkup(React.createElement(Rail, { divs: octoberDivs, erp, erpAll: octoberErp, onGo: () => {} }))
    const octoberRow = october.split('<b>October 2026</b>')[1].split('</li>')[0]
    assert.ok(octoberRow.includes('full month'))
    assert.ok(octoberRow.includes(fmt(5e6)), 'October totals include ERP October and zero for missing division sales')
    assert.equal(octoberRow.includes(fmt(999e6)), false)
    const fallbackOctober = renderToStaticMarkup(React.createElement(Rail, { divs: octoberDivs, erp: erp.map((l, i) => ({ ...l, p: { months: { '2026-10': i === 0 ? 4e6 : null } } })), onGo: () => {} }))
    assert.ok(fallbackOctober.split('<b>October 2026</b>')[1].split('</li>')[0].includes(fmt(5e6)), 'ERP fallback adds department October values once')
  } finally {
    await server.close()
    globalThis.window = original
  }
})
