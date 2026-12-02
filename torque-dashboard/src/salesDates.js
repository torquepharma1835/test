/* Use the report date rather than the browser clock for saved sales figures. */
export function salesDates(asOf) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(asOf || '')
  const now = new Date(), date = match ? new Date(+match[1], +match[2] - 1, +match[3]) : now
  const month = d => d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  const day = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  return { today: 'Today · ' + day, day, month: month(date), last: month(new Date(date.getFullYear(), date.getMonth() - 1, 1)) }
}
