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
// How many payments a year is usual for this company, from its last three years
export const rhythm = (s, d) =>
  Math.max(1, Math.round(s.dividends.filter(([x]) => x > shift(d, -1095) && x <= d).length / 3))

// Did each of the last n years pay more than the year before? A year is four payments for a company that pays each quarter.
// Counting payments instead of days matters: a payday that moves by a week would otherwise look like a raise or a cut.
export function raised(s, d, years) {
  const list = s.dividends.filter(([x]) => x <= d),
    n = rhythm(s, d)
  if (list.length < n * (years + 1) || list.at(-1)[0] < shift(d, -365)) return false
  const year = y => list.slice(list.length - n * (y + 1), list.length - n * y).reduce((a, [, v]) => a + v, 0)
  for (let y = 0; y < years; y++) if (year(y) < year(y + 1) * 1.001) return false
  return true
}

export function make(panel, months, p) {
  return yearlyInQuarters(panel, months, i => {
    const d = panel.dates[i]
    const payers = withBooks(panel, i).filter(s => paid(s, shift(d, -365), d) > 0)
    const rows = payers
      .map(s => ({
        s,
        yield: paid(s, shift(d, -365), d) / s.close[i],
        payout: paid(s, shift(d, -365), d) / s.books.latest('eps', d),
      }))
      .filter(x => x.payout > 0 && x.payout <= p.payout && raised(x.s, d, p.years))
    return {
      picks: top(
        rows.map(x => x.s),
        new Map(rows.map(x => [x.s, x.yield])),
        p.n,
        p,
      ),
      pool: payers,
    }
  })
}

// Paid at least 10% less in the next year's payments than in the last year's?
export function cut(s, d) {
  const n = rhythm(s, d),
    sum = l => l.reduce((a, [, v]) => a + v, 0)
  const last = sum(s.dividends.filter(([x]) => x <= d).slice(-n)),
    next = sum(s.dividends.filter(([x]) => x > d && x <= shift(d, 385)).slice(0, n))
  return next < 0.9 * last
}

// Did the income hold? Share of picks that cut in the year after they were picked, against all dividend payers.
export function cuts(panel, plan, poolAt, to) {
  const share = (list, i) => {
    const d = panel.dates[i - 1],
      next = shift(d, 385)
    const rows = list.filter(s => panel.dates[s.last] >= next && paid(s, shift(d, -365), d) > 0)
    return [rows.filter(s => cut(s, d)).length, rows.length]
  }
  const t = { picks: [0, 0], all: [0, 0] }
  for (const p of plan) {
    if (!p.target || shift(panel.dates[p.i], 386) > panel.dates[to]) continue
    if (p.sleeve !== 0 && p.i === plan[0].i) continue
    for (const [k, list] of [
      ['picks', p.target.map(([s]) => s)],
      ['all', poolAt(p.i)],
    ]) {
      const [a, b] = share(list, p.i)
      t[k][0] += a
      t[k][1] += b
    }
  }
  return { picks: t.picks[0] / t.picks[1], all: t.all[0] / t.all[1], checked: t.picks[1] }
}
