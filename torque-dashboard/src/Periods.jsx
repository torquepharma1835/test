import { fmt, allows, cap, unitName } from './ui'
import { Delta, clock, ch, Bars } from './Compare'
import { salesDates } from './salesDates'

/* Financial year labels, April to March: "FY 26-27", "FY 25-26", "FY 24-25" (the API's own labels win when it sends them) */
export function fyLabels(asOf, api) {
  const n = new Date(), t = /^\d{4}-\d\d/.test(asOf || '') ? asOf.slice(0, 7).split('-').map(Number) : [n.getFullYear(), n.getMonth() + 1]
  const y = t[1] >= 4 ? t[0] : t[0] - 1, f = s => 'FY ' + String(s).slice(-2) + '-' + String(s + 1).slice(-2)
  return { cur: api?.cur || f(y), last: api?.last || f(y - 1), prev: api?.prev || f(y - 2) }
}

/* The six periods the API gives, each with gross, returns and net:  net = gross − returns.
   g / r / n / i = the field names on the flat line (see rowOf in data.js). */
export const periodsOf = (fy, asOf) => {
  const dates = salesDates(asOf)
  return [
  { k: 'today', label: dates.today, sub: 'reporting date', g: 'tg', r: 'tr', n: 'today', i: 'ti', need: 'CURRENT' },
  { k: 'month', label: dates.month, sub: '1st to ' + dates.day, g: 'mg', r: 'mr', n: 'month', i: 'mi', need: 'CURRENT' },
  { k: 'last', label: dates.last, sub: 'full month', g: 'lg', r: 'lr', n: 'lastMonth', i: 'li', need: 'MONTHS' },
  { k: 'fy', label: 'This year', sub: fy.cur + ', 1 Apr to today', g: 'fg', r: 'fr', n: 'fy', need: 'CURRENT' },
  { k: 'ly', label: 'Last year', sub: fy.last + ', full year', g: 'lfg', r: 'lfr', n: 'last', need: 'YEARS' },
  { k: 'py', label: 'Year before last', sub: fy.prev + ', full year', g: 'pfg', r: 'pfr', n: 'pf', need: 'YEARS' },
  ]
}

/* undefined = the API does not send this figure (hide it). null = hidden by this person's access (show "–"). */
const known = (x, p) => !(x[p.g] === undefined && x[p.r] === undefined && x[p.n] === undefined)
export const retPct = (g, r) => g > 0 && r != null ? Math.round(r / g * 1000) / 10 : null
/* how far net is from gross minus returns, in rupees (null when something is missing) */
export const gap = (g, r, n) => g == null || r == null || n == null ? null : Math.round(g - r - n)

/* ---------- Today, this month, last month, this year, last year and the year before: Gross − Returns = Net ---------- */
export function PeriodTable({ x, title = 'Gross, returns and net' }) {
  const fy = fyLabels(x.asOf, x.fyl), rows = periodsOf(fy, x.asOf).filter(p => allows(x.periods, p.need) && known(x, p))
  const gr = rows.some(p => x[p.g] != null || x[p.r] != null)
  if (!rows.length) return null
  const bad = rows.filter(p => { const d = gap(x[p.g], x[p.r], x[p.n]); return d != null && Math.abs(d) > 1 })
  return <div className="card scroll ptab"><div className="th2"><h3>{title}</h3></div>
    <small className="hint">{gr ? 'Net sales = gross sales (invoices) minus returns (credit notes). Amounts are in ₹ ' + unitName() + ' (change it with the Lakh / Crore switch at the top).' : 'Net sales. Amounts are in ₹ ' + unitName() + ' (change it with the Lakh / Crore switch at the top).'}</small>
    <table><thead><tr><th>Period</th>{gr && <th>Gross sales</th>}{gr && <th>Returns</th>}<th>Net sales</th>{gr && <th className="hm">Returns %</th>}</tr></thead><tbody>
      {rows.map(p => { const g = x[p.g], r = x[p.r], n = x[p.n], rp = retPct(g, r), d = gap(g, r, n), inv = p.i ? x[p.i] : null
        return <tr key={p.k}><td><b>{p.label}</b><small>{p.sub}{inv != null ? ' · ' + Math.round(inv).toLocaleString('en-IN') + ' invoices' : ''}</small></td>
          {gr && <td>{fmt(g)}</td>}{gr && <td className="rt">{r == null ? '–' : <><i>−</i> {fmt(r)}</>}</td>}
          <td className="nt">{gr && <i>=</i>} <b>{fmt(n)}</b>{d != null && Math.abs(d) > 1 && <span className="warnx" title={'Net differs from gross minus returns by ' + fmt(Math.abs(d))}>⚠</span>}</td>
          {gr && <td className="hm">{rp == null ? '–' : rp + '%'}</td>}</tr> })}
    </tbody></table>
    {bad.length > 0 && <small className="hint">⚠ Net is not exactly gross minus returns for {bad.map(p => p.label.toLowerCase()).join(', ')}. The figures may still be updating.</small>}
  </div>
}

/* ====================== the colourful cards ====================== */
const COL = { today: '#F59E0B', month: '#10B981', last: '#06B6D4', fy: '#6366F1', ly: '#EC4899', py: '#64748B' }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dmy = a => /^\d{4}-\d\d-\d\d/.test(a || '') ? Number(a.slice(8, 10)) + ' ' + MON[Number(a.slice(5, 7)) - 1] + ' ' + a.slice(0, 4) : ''
const clamp = v => Math.max(0, Math.min(100, v))

/* Gross, returns and net in one picture: a bar that shows how much of the gross stayed as net and how much came back */
function Split({ g, r, n, big }) {
  if (g == null && r == null) return null
  const ok = g > 0 && r != null && n != null, rp = ok ? Math.round(r / g * 1000) / 10 : null
  return <div className={'sp' + (big ? ' big' : '')}>
    {ok && <div className="sp-bar" title={'Net ' + fmt(n) + ' of gross ' + fmt(g)}><i style={{ width: clamp(n / g * 100) + '%' }} /><b style={{ width: clamp(r / g * 100) + '%' }} /></div>}
    <div className="sp-eq"><span><small>Gross sales</small><b>{fmt(g)}</b></span><em>−</em><span className="rt"><small>Returns</small><b>{r == null ? '–' : fmt(r)}</b></span>{rp != null && <span className="sp-rp">{rp}% returned</span>}</div>
  </div>
}

/* ---------- the big banner at the top of full details: this year in one number ---------- */
export function SalesHero({ x, name, color = '#14B8A6' }) {
  const fy = fyLabels(x.asOf, x.fyl), A = p => allows(x.periods, p), base = A('YEARS') && x.lytd > 0 ? x.lytd : null
  const yd = base ? ch(x.fy, base) : x.growthNote === 'vs same period last year' ? x.growth : null, tgt = x.yt ?? x.at, done = x.ypct ?? (tgt > 0 && x.fy != null ? Math.round(x.fy / tgt * 100) : null)
  return <div className="gh" style={{ '--c': color }}>
    <i className="gh-o1" /><i className="gh-o2" />
    <div className="gh-l"><small>{name}{x.asOf ? ' · ' + dmy(x.asOf) : ''}</small>
      <b className="gh-n">{fmt(x.fy)}</b><span className="gh-t">Net sales this year · {fy.cur}</span>
      <div className="gh-chips">{yd != null && <span className={'gh-chip ' + (yd >= 0 ? 'up' : 'dn')}>{yd >= 0 ? '▲' : '▼'} {cap(Math.abs(yd))}% vs same months last year</span>}
        {done != null && tgt > 0 && <span className="gh-chip">{done}% of the {fmt(tgt)} year target</span>}</div></div>
    <div className="gh-r"><Split g={x.fg} r={x.fr} n={x.fy} big />
      {x.fg != null && x.fr != null && <div className="gh-net"><small>Net sales</small><b>= {fmt(x.fy)}</b></div>}</div>
  </div>
}

/* ---------- Today, this month, last month, this year, last year, year before last: six cards ---------- */
export function PeriodCards({ x }) {
  const dates = salesDates(x.asOf)
  const fy = fyLabels(x.asOf, x.fyl), A = p => allows(x.periods, p), { day, dim, pdim } = clock(x.asOf)
  const avg = x.month > 0 ? x.month / day : 0, lastAvg = x.lastMonth > 0 ? x.lastMonth / pdim : 0
  const pace = avg > 0 && lastAvg > 0 ? ch(avg, lastAvg) : null, proj = avg > 0 ? avg * dim : null
  const base = A('YEARS') && x.lytd > 0 ? x.lytd : null, yd = base ? ch(x.fy, base) : x.growthNote === 'vs same period last year' ? x.growth : null
  const extra = {
    today: { chip: day > 1 && avg > 0 && x.today != null ? <Delta v={ch(x.today, avg)} tail=" vs daily average" /> : null, note: avg > 0 ? <>Average day this month <b>{fmt(avg)}</b></> : null },
    month: { chip: pace != null ? <Delta v={pace} tail=" daily pace" /> : null, note: proj != null ? <>On pace for <b>{fmt(proj)}</b> in {dates.month}</> : null, bars: A('MONTHS') ? [{ label: dates.month, v: x.month }, { label: dates.last, v: x.lastMonth }] : null },
    last: {},
    fy: { chip: yd != null ? <Delta v={yd} tail=" vs same months last year" /> : null, bars: [{ label: 'This year so far', v: x.fy }, ...(base ? [{ label: 'Last yr, same months', v: base }] : [])] },
    ly: { chip: x.pf > 0 ? <Delta v={ch(x.last, x.pf)} tail=" vs year before" /> : null, bars: x.pf != null ? [{ label: 'Last year', v: x.last }, { label: 'Year before', v: x.pf }] : null },
    py: {},
  }
  const cards = periodsOf(fy, x.asOf).filter(p => A(p.need) && !(x[p.g] === undefined && x[p.r] === undefined && x[p.n] === undefined))
  if (!cards.length) return null
  return <div className="gcs">{cards.map(p => { const e = extra[p.k], inv = p.i ? x[p.i] : null
    return <div key={p.k} className={'gc ' + p.k} style={{ '--c': COL[p.k] }}>
      <div className="gc-h"><div><b>{p.label}</b><small>{p.sub}</small></div>{e.chip}</div>
      <div className="gc-n">{fmt(x[p.n])}</div><small className="gc-nl">Net sales{inv != null ? ' · ' + Math.round(inv).toLocaleString('en-IN') + ' invoices' : ''}</small>
      <Split g={x[p.g]} r={x[p.r]} n={x[p.n]} />
      {p.k === 'month' && x.packing !== undefined && <div className="pnote"><span>Packing Slip</span> <b>{x.packing == null ? '--' : fmt(x.packing)}</b><small className="hint">Orders under production · current month</small></div>}
      {e.bars && <Bars color={COL[p.k]} items={e.bars} />}
      {e.note && <div className="pnote">{e.note}</div>}
    </div> })}</div>
}

/* period buttons shared by the cards and the table */
export const PeriodChips = ({ list, pk, setPk }) => list.length < 2 ? null : <div className="seg pk" role="tablist" aria-label="Period">{list.map(p => <button key={p.k} className={p.k === pk ? 'on' : ''} onClick={() => setPk(p.k)} title={p.sub}>{p.label}</button>)}</div>

/* ---------- every zone / depot / state as a card, ranked by the chosen period's net sales: gross, returns and net on every card ---------- */
const RK = ['#14B8A6', '#6366F1', '#F59E0B', '#EC4899', '#06B6D4', '#10B981', '#F97316', '#8B5CF6']
export function RankCards({ lines, total, sel, canSel, pick, isZone, memberWord, pdef, asOf, periods, showPacking = false }) {
  const P = pdef || periodsOf(fyLabels(null))[3]
  const sum = lines.reduce((a, x) => a + (x[P.n] || 0), 0), all = total?.[P.n] > 0 ? total[P.n] : sum
  const order = [...lines].sort((a, b) => (b[P.n] ?? -Infinity) - (a[P.n] ?? -Infinity))
  return <div className="rks">{order.map((x, i) => { const n = x[P.n], share = all > 0 && n != null ? clamp(n / all * 100) : 0
    const chip = P.k === 'fy' && x.lytd > 0 ? <Delta v={ch(x.fy, x.lytd)} tail=" vs last yr" /> : P.k === 'ly' && x.pf > 0 ? <Delta v={ch(x.last, x.pf)} tail=" vs year before" /> : null
    const mp = x.mpct ?? (x.mt > 0 && x.month != null ? Math.round(x.month / x.mt * 100) : null)
    return <button key={x.key} type="button" disabled={!canSel} className={'rk' + (sel === x.key ? ' sel' : '') + (x.nosales ? ' dim' : '')} style={{ '--c': x.unassigned ? '#94A3B8' : RK[i % RK.length] }} onClick={() => pick(x)}>
      <span className="rk-no">{x.unassigned ? '–' : i + 1}</span>
      <b className="rk-name">{x.name}</b>
      <small className="rk-sub">{isZone ? (x.members?.length ?? 0) + ' ' + ((x.members?.length ?? 0) === 1 ? memberWord.slice(0, -1) : memberWord) : x.zone}{x.nosales && !x.unassigned ? ' · no sales yet' : ''}</small>
      <span className="rk-n">{fmt(n)}</span><small className="rk-nl">Net sales · {P.label.toLowerCase()}</small>
      <Split g={x[P.g]} r={x[P.r]} n={n} />
      <span className="rk-bar" title={Math.round(share) + '% of the total'}><i style={{ width: Math.max(share, n > 0 ? 2 : 0) + '%' }} /></span>
      <span className="rk-meta"><span>{Math.round(share * 10) / 10}% of total</span>{chip}</span>
      <span className="rk-row"><span><small>{salesDates(asOf).today}</small><b>{fmt(x.today)}</b></span><span><small>{salesDates(asOf).month}</small><b>{fmt(x.month)}</b></span><span><small>This year</small><b>{fmt(x.fy)}</b></span>{mp != null && <span className={mp >= 100 ? 'ok' : ''}><small>Month target</small><b>{mp}%</b></span>}</span>
      {showPacking && P.k === 'month' && allows(periods, 'CURRENT') && <span className="rk-meta"><span>Packing Slip · current month</span><b>{x.packing == null ? '--' : fmt(x.packing)}</b></span>}
    </button> })}</div>
}
