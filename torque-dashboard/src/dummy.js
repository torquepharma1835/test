import { ml, mshort, monthKey } from './ui'

/* Sample data until the real APIs exist: month targets, schemes and the sales team.
   Replace these with API calls later; the screens only use the shapes returned here. */
const hash = s => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7)
const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647

export const point = (k, v, live) => ({ k, m: mshort(k), full: ml(k) + (live ? ' (so far)' : ''), v, live: !!live })

/* sample monthly target: near the line's own monthly average, a little above or below each month */
export function withTargets(name, pts) {
  const closed = pts.filter(p => !p.live), src = closed.length ? closed : pts
  const base = src.reduce((s, p) => s + p.v, 0) / Math.max(src.length, 1)
  return pts.map(p => ({ ...p, t: Math.round(base * (1.03 + 0.12 * Math.abs(Math.sin(hash(name) + Number(p.k.slice(5)) * 1.7)))) }))
}
/* 11 closed months from the history API + the live month = 12 points, each with a sample target */
export function series(name, months, live, curKey) {
  const a = Object.entries(months || {}).map(([k, v]) => point(k, v))
  if (live != null) a.push(point(curKey, live, true))
  return a.slice(-24)
}
export const fyKey = k => { const [y, m] = k.split('-').map(Number); return (m >= 4 ? y : y - 1) + '-04' }
export const sumKeys = (s, f, from) => s.filter(p => p.k >= from).reduce((a, p) => a + (p[f] || 0), 0)

const PEOPLE = [['Amit Sharma', 'North'], ['Neha Verma', 'North'], ['Gurpreet Singh', 'Punjab'], ['Pooja Mehta', 'West'], ['Rohit Kapoor', 'Delhi NCR'], ['Simran Kaur', 'Punjab'], ['Vikram Rao', 'South'], ['Anjali Gupta', 'East']]
export function makeReps() {
  const now = new Date(), curKey = monthKey(now), frac = now.getDate() / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const keys = Array.from({ length: 12 }, (_, i) => monthKey(new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)))
  return PEOPLE.map(([name, zone], id) => {
    const r = rnd(97 + id * 41), size = 12e5 + r() * 38e5
    const pts = keys.map((k, j) => { const live = k === curKey; return point(k, Math.round(size * (0.7 + r() * 0.6) * (1 + j * 0.012) * (live ? frac : 1)), live) })
    return { id, name, zone, series: withTargets(name, pts), today: Math.round(size * 0.035 * (0.4 + r() * 1.2)), last: Math.round(size * 12 * (0.82 + r() * 0.2)), lastNote: 'full year (sample)' }
  })
}
