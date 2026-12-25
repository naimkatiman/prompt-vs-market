// Prompt 7, the dividend portfolio. Twenty stocks that raised their dividend every year for five years and can afford it.
import { top, withBooks, yearlyInQuarters } from './common.js'
import { shift } from './1-screener.js'

export const variants = {
  main: { n: 20, years: 5, payout: 0.75, perSector: 4 },
  'Fifteen stocks': { n: 15, years: 5, payout: 0.75, perSector: 4 },
  'Ten years of raises': { n: 20, years: 10, payout: 0.75, perSector: 4 },
  'Payout under 50%': { n: 20, years: 5, payout: 0.5, perSector: 4 },
  'No sector limit': { n: 20, years: 5, payout: 0.75 },
}

export const paid = (s, from, to) => s.dividends.reduce((a, [d, v]) => a + (d > from && d <= to ? v : 0), 0)

// Dividends in each of the last n+1 twelve-month spans, newest first. A tiny tolerance absorbs rounding.
export function raised(s, d, years) {
  let newer = paid(s, shift(d, -365), d)
  if (!(newer > 0)) return false
  for (let y = 1; y <= years; y++) {
    const older = paid(s, shift(d, -365 * (y + 1)), shift(d, -365 * y))
    if (!(older > 0) || newer < older * 1.001) return false
    newer = older
  }
  return true
}

export function make(panel, months, p) {
  return yearlyInQuarters(panel, months, i => {
    const d = panel.dates[i]
    const payers = withBooks(panel, i).filter(s => paid(s, shift(d, -365), d) > 0)
    const rows = payers.map(s => ({ s, yield: paid(s, shift(d, -365), d) / s.close[i], payout: paid(s, shift(d, -365), d) / s.books.latest('eps', d) }))
      .filter(x => x.payout > 0 && x.payout <= p.payout && raised(x.s, d, p.years))
    return { picks: top(rows.map(x => x.s), new Map(rows.map(x => [x.s, x.yield])), p.n, p), pool: payers }
  })
}

// Did the income hold? Share of picks that paid less in the year after they were picked, against all dividend payers.
export function cuts(panel, plan, poolAt, to) {
  const share = (list, i) => {
    const d = panel.dates[i - 1], next = shift(d, 365)
    const rows = list.filter(s => panel.dates[s.last] >= next && paid(s, shift(d, -365), d) > 0)
    return [rows.filter(s => paid(s, d, next) < 0.9 * paid(s, shift(d, -365), d)).length, rows.length]
  }
  const t = { picks: [0, 0], all: [0, 0] }
  for (const p of plan) {
    if (!p.target || shift(panel.dates[p.i], 366) > panel.dates[to]) continue
    if (p.sleeve !== 0 && p.i === plan[0].i) continue
    for (const [k, list] of [['picks', p.target.map(([s]) => s)], ['all', poolAt(p.i)]]) { const [a, b] = share(list, p.i); t[k][0] += a; t[k][1] += b }
  }
  return { picks: t.picks[0] / t.picks[1], all: t.all[0] / t.all[1], checked: t.picks[1] }
}
