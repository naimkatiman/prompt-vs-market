// Prompt 8, the competitor comparison. In every sector, scores the seven biggest companies and buys the single best one.
import { marketCap } from '../panel.js'
import { ranks } from '../math.js'
import { top, withBooks, yearlyInQuarters } from './common.js'

export const variants = {
  main: { rivals: 7, take: 1 },
  'Best two per sector': { rivals: 7, take: 2 },
  'Five rivals': { rivals: 5, take: 1 },
  'Fifteen rivals': { rivals: 15, take: 1 },
  'Ignore research spending': { rivals: 7, take: 1, skipResearch: true },
}

export function make(panel, months, p) {
  return yearlyInQuarters(panel, months, i => {
    const d = panel.dates[i],
      picks = [],
      pool = []
    const rows = withBooks(panel, i)
      .filter(s => s.sector !== 'Unknown')
      .map(s => ({ s, cap: marketCap(panel, s, i) }))
      .filter(x => x.cap > 0)
    for (const [, list] of [...Map.groupBy(rows, x => x.s.sector)].sort()) {
      const rivals = list.sort((a, b) => b.cap - a.cap).slice(0, p.rivals)
      if (rivals.length < 3) continue
      pool.push(...rivals.map(x => x.s))
      const num = rivals.map(({ s }) => {
        const b = s.books,
          sales = b.latest('revenue', d)
        return [
          b.latest('operating', d) / sales, // profit margin
          b.growth('revenue', d, 3, 2), // growing faster than rivals means winning market share
          b.latest('net', d) / (b.latest('equity', d) + (b.debt(d) || 0)), // profit on the money put in: how well managers use it
          (b.latest('rnd', d) || 0) / sales, // research spending
        ]
      })
      const cols = [0, 1, 2, 3].slice(0, p.skipResearch ? 3 : 4).map(c => ranks(num.map(r => r[c])))
      const score = new Map(rivals.map((x, k) => [x.s, cols.reduce((a, c) => a + c[k], 0)]))
      picks.push(
        ...top(
          rivals.map(x => x.s),
          score,
          p.take,
        ),
      )
    }
    return { picks, pool }
  })
}
