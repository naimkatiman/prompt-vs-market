// Prompt 1, the stock screener. Ten stocks, held for its own 12-month horizon.
import { marketCap } from '../panel.js'
import { ranks, median, std } from '../math.js'
import { top, withBooks, yearlyInQuarters } from './common.js'

export const variants = {
  main: { n: 10 },
  'Twenty stocks': { n: 20 },
  'Five stocks': { n: 5 },
  'At most two per sector': { n: 10, perSector: 2 },
  'Sell after a 15% fall': { n: 10, stop: 0.15 },
}

export function make(panel, months, p) {
  const choose = i => {
    const d = panel.dates[i]
    const pool = withBooks(panel, i)
    const row = pool.map(s => {
      const b = s.books,
        cap = marketCap(panel, s, i),
        net = b.latest('net', d),
        equity = b.latest('equity', d)
      const paid = s.dividends.filter(([x]) => x <= d && x > shift(d, -365)).reduce((a, [, v]) => a + v, 0)
      const eps = b.latest('eps', d),
        payout = paid > 0 ? paid / eps : 0
      const margins = b
        .years('revenue', d, 3)
        .map(r => {
          const o = b.years('operating', d, 4).find(x => x.end === r.end)
          return o ? o.value / r.value : NaN
        })
        .filter(Number.isFinite)
      const r = []
      for (let j = i - 251; j <= i; j++) r.push(Math.log(s.adj[j] / s.adj[j - 1]))
      // A company that reports no debt has none
      return {
        s,
        yieldE: net / cap,
        growth: b.growth('revenue', d),
        debt: s.sector === 'Financials' ? NaN : (b.debt(d) || 0) / equity,
        equity,
        payout: paid === 0 ? 0.5 : payout > 0 && payout <= 0.75 ? 1 : 0,
        moat: margins.length >= 2 ? median(margins) : NaN,
        risk: std(r),
      }
    })
    const good = row.filter(x => x.yieldE > 0 && x.equity > 0 && Number.isFinite(x.growth) && Number.isFinite(x.moat))
    // Profit for the price is compared inside each sector, as the prompt asks. Below-average prices only.
    const bySector = Map.groupBy(good, x => x.s.sector)
    const cheap = good.filter(x => x.yieldE >= median(bySector.get(x.s.sector).map(y => y.yieldE)))
    const cols = [
      cheap.map(x => x.yieldE),
      cheap.map(x => x.growth),
      cheap.map(x => -x.debt),
      cheap.map(x => x.payout),
      cheap.map(x => x.moat),
      cheap.map(x => -x.risk),
    ].map(ranks)
    // Savers' deposits aren't in a bank's reported debt, so banks and insurers get the middle mark for debt
    cheap.forEach((x, k) => {
      if (Number.isNaN(x.debt)) cols[2][k] = 0.5
    })
    const score = new Map(cheap.map((x, k) => [x.s, cols.reduce((a, c) => a + c[k], 0) / cols.length]))
    return {
      picks: top(
        cheap.map(x => x.s),
        score,
        p.n,
        p,
      ),
      pool: good.map(x => x.s),
    }
  }
  const out = yearlyInQuarters(panel, months, choose)
  return p.stop ? withStops(panel, out, p.stop) : out
}

// Adds a sale the day after a pick closes more than `stop` below its purchase price. The money waits in the sleeve.
function withStops(panel, made, stop) {
  const plan = []
  const bySleeve = Map.groupBy(made.plan, x => x.sleeve)
  for (const [sleeve, steps] of bySleeve)
    steps.forEach((x, k) => {
      plan.push(x)
      const end = steps[k + 1]?.i ?? panel.dates.length - 1
      let left = x.target
      const falls = left
        .map(([s]) => {
          for (let j = x.i + 1; j < end - 1; j++) if (s.adj[j] < s.adj[x.i] * (1 - stop)) return [s, j + 1]
          return null
        })
        .filter(Boolean)
        .sort((a, b) => a[1] - b[1])
      for (const [s, j] of falls) plan.push({ i: j, sleeve, drop: s })
    })
  return { ...made, plan: plan.sort((a, b) => a.i - b.i) }
}

export const shift = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)
