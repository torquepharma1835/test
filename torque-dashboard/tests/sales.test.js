import test from 'node:test'
import assert from 'node:assert/strict'
import { salesDates } from '../src/salesDates.js'
import { salesTotal, salesMonthTotal } from '../src/salesTotals.js'

test('labels use the report date, including January and leap day', () => {
  assert.deepEqual(salesDates('2026-12-01'), { today: 'Today · 1 Dec 2026', day: '1 Dec 2026', month: 'December 2026', last: 'November 2026' })
  assert.equal(salesDates('2026-01-31T23:00:00Z').last, 'December 2025')
  assert.equal(salesDates('2024-02-29').today, 'Today · 29 Feb 2024')
})

test('combined sales include divisions and the ERP grand total once', () => {
  const total = salesTotal([
    { name: 'Life Care', fy: 100, month: 10, fg: 120, fr: 20, yt: 200, asOf: '2026-12-01' },
    { name: 'Life Science', fy: 200, month: 20, fg: 230, fr: 30, yt: 300, asOf: '2026-12-01' },
    { name: 'ERP', fy: 400, month: 40, fg: 450, fr: 50, yt: 500, asOf: '2026-12-01' },
  ])
  assert.equal(total.fy, 700)
  assert.equal(total.month, 70)
  assert.equal(total.fg - total.fr, total.fy)
  assert.equal(total.yt, 1000)
})

test('unknown and restricted sales do not become zero or a partial total', () => {
  assert.equal(salesTotal([{ fy: 20 }, { fy: null }]).fy, null)
  assert.equal(salesTotal([{ fy: 20 }, {}]).fy, null)
  assert.equal(salesTotal([{ fy: 0 }, { fy: 0 }]).fy, 0)
  assert.equal(salesTotal([{ fy: 20 }, { fy: 10, periods: ['YEARS'] }]).fy, null)
  assert.equal(salesTotal([{ fy: 20 }, { err: 'No access' }]).fy, 20)
  assert.equal(salesTotal([{ err: 'No access' }]), null)
  assert.equal(salesTotal([{ fy: 20 }, { fy: 10 }]).mg, undefined)
})

test('different reporting dates are retained for the summary note', () => {
  const total = salesTotal([{ fy: 10, month: 5, today: 2, asOf: '2026-12-01' }, { fy: 20, month: 6, today: 3, asOf: '2026-11-30' }])
  assert.equal(total.asOf, '2026-11-30')
  assert.deepEqual(total.dates, ['2026-11-30', '2026-12-01'])
  assert.equal(total.fy, 30)
  assert.equal(total.month, null)
  assert.equal(total.today, null)
  assert.equal(salesTotal([{ fy: 10, asOf: '2026-04-01' }, { fy: 20, asOf: '2026-03-31' }]).fy, null)
})

test('combined running-month totals include different billing months while preserving access and historical dates', () => {
  const lines = [
    { month: 10, mg: 12, mr: 2, mi: 1, mt: 20, fy: 100, today: 1, lastMonth: 9, asOf: '2026-11-30' },
    { month: 20, mg: 23, mr: 3, mi: 2, mt: 30, fy: 200, today: 2, lastMonth: 19, asOf: '2026-11-30' },
    { month: 40, mg: 45, mr: 5, mi: 4, mt: 50, fy: 400, today: 4, lastMonth: 39, asOf: '2026-12-02' },
  ]
  const total = salesTotal(lines, { currentMonths: true })
  assert.equal(total.month, 70)
  assert.equal(total.mg - total.mr, total.month)
  assert.equal(total.mi, 7)
  assert.equal(total.mt, 100)
  assert.equal(total.fy, 700)
  assert.equal(total.today, null)
  assert.equal(total.lastMonth, null)
  assert.equal(salesTotal(lines).month, null, 'Other totals retain their existing period checks')
  for (const missing of [null, undefined]) {
    assert.equal(salesTotal([lines[0], { ...lines[2], month: missing }], { currentMonths: true }).month, null)
  }
  assert.equal(salesTotal([lines[0], { ...lines[2], periods: ['YEARS'] }], { currentMonths: true }).month, null)
  assert.equal(salesTotal(lines.map(l => ({ ...l, month: 0 })), { currentMonths: true }).month, 0)
})

test('combined full month selects October for every source and treats absent amounts as zero', () => {
  const lines = [
    { asOf: '2026-11-30', lastMonth: 10, lg: 12, lr: 2 },
    { asOf: '2026-11-30', lastMonth: 20, lg: 23, lr: 3 },
    { asOf: '2026-12-02', lastMonth: 999, p: { months: { '2026-10': 40 } } },
  ]
  assert.equal(salesMonthTotal(lines, '2026-10').lastMonth, 70, 'ERP November must not enter October')
  assert.equal(salesMonthTotal(lines, '2026-10').lg, null, 'Unknown gross is not a complete gross total')
  assert.equal(salesMonthTotal([...lines, { lastMonth: null }], '2026-10').lastMonth, 70)
  assert.equal(salesMonthTotal([{ asOf: '2026-11-30', lastMonth: null }, {}], '2026-10').lastMonth, 0)
  assert.equal(salesMonthTotal([{ asOf: '2026-11-30', lastMonth: 0 }], '2026-10').lastMonth, 0)
  assert.equal(salesMonthTotal([{ series: [{ k: '2026-10', v: 90, g: 100, r: 10 }] }], '2026-10').lastMonth, 90)
  assert.equal(salesMonthTotal([{ asOf: '2027-01-02', lastMonth: 5 }], '2026-12').lastMonth, 5)
  assert.equal(salesMonthTotal([...lines, { periods: ['CURRENT'] }], '2026-10').lastMonth, null)
})

test('combined current month aligns ERP with division month and preserves source-period permissions', () => {
  const lines = [
    { asOf: '2026-11-30', month: 10, mg: 12, mr: 2, mi: 1, mt: 20, fy: 100, periods: ['CURRENT'] },
    { asOf: '2026-11-30', month: 20, mg: 23, mr: 3, mi: 2, mt: 30, fy: 200, periods: ['CURRENT'] },
    { asOf: '2026-12-02', month: 999, lastMonth: 40, lg: 45, lr: 5, li: 4, fy: 400,
      series: [{ k: '2026-11', v: 40, t: 50 }], periods: ['CURRENT', 'MONTHS'] },
  ]
  const total = salesMonthTotal(lines, '2026-11', { currentMonth: true })
  assert.equal(total.month, 70)
  assert.equal(total.mg - total.mr, total.month)
  assert.equal(total.mi, 7)
  assert.equal(total.mt, 100)
  assert.equal(salesTotal(lines).fy, 700, 'Annual totals still use each source’s latest figures')
  assert.equal(salesMonthTotal([...lines.slice(0, 2), { ...lines[2], periods: ['CURRENT'] }], '2026-11', { currentMonth: true }).month, null)
  assert.equal(salesMonthTotal(lines.map(l => ({ ...l, asOf: '2026-12-02' })), '2026-12', { currentMonth: true }).month, 1029)
  assert.equal(salesMonthTotal([{ asOf: '2027-04-02', periods: ['MONTHS'], p: { months: { '2027-03': 10 } } }], '2027-03', { currentMonth: true }).month, null)
})
