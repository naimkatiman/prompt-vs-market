// Prompt 2, the cash flow valuation. Values every company the same way and holds the 20 that look most undervalued.
import { marketCap } from '../panel.js'
import { clamp, mean, median } from '../math.js'
import { top, withBooks, yearlyInQuarters } from './common.js'

export const variants = {
  main: { n: 20 },
  'Ten stocks': { n: 10 },
  'Forty stocks': { n: 40 },
  'Slower growth forever (2%)': { n: 20, forever: 0.02 },
  'Higher required return (6% premium)': { n: 20, premium: 0.06 },
}

// Fair value of the whole business divided by what the market pays for it.
export function valueGap(
  { revenue, growth, margin, beta, cap, debt, cash, rate, multiple },
  { forever = 0.025, premium = 0.05 } = {},
) {
  const costEquity = rate + clamp(beta, 0.5, 2) * premium
  const costDebt = (rate + 0.015) * (1 - 0.21)
  const wacc = Math.max((cap * costEquity + debt * costDebt) / (cap + debt), forever + 0.02)
  let sales = revenue,
    worth = 0,
    flow = 0
  const g0 = clamp(growth, -0.02, 0.15)
  for (let y = 1; y <= 5; y++) {
    sales *= 1 + g0 + ((forever - g0) * (y - 1)) / 5 // growth fades towards the long-run rate
    flow = sales * margin
    worth += flow / (1 + wacc) ** y
  }
  const byGrowth = (flow * (1 + forever)) / (wacc - forever)
  const byMultiple = flow * multiple
  worth += (byGrowth + byMultiple) / 2 / (1 + wacc) ** 5
  return (worth + cash - debt) / cap
}

export function beta(s, spy, i, n = 504) {
  const a = [],
    b = []
  for (let j = Math.max(s.first + 1, i - n + 1); j <= i; j++) {
    a.push(s.adj[j] / s.adj[j - 1] - 1)
    b.push(spy.adj[j] / spy.adj[j - 1] - 1)
  }
  const ma = mean(a),
    mb = mean(b)
  let c = 0,
    v = 0
  for (let k = 0; k < a.length; k++) {
    c += (a[k] - ma) * (b[k] - mb)
    v += (b[k] - mb) ** 2
  }
  return c / v
}

export function appraise(panel, i, p = {}) {
  const d = panel.dates[i],
    rate = panel.funds['^TNX'].close[i] / 100
  const rows = withBooks(panel, i)
    .filter(s => s.sector !== 'Financials' && s.sector !== 'Real estate' && s.sector !== 'Unknown')
    .map(s => {
      const b = s.books
      const margins = b
        .years('revenue', d, 3)
        .map(r => {
          const o = b.years('cfo', d, 5).find(x => x.end === r.end),
            c = b.years('capex', d, 5).find(x => x.end === r.end)
          // Power and oil companies report building costs under many names. Far less than their plants wear out means we missed some.
          const w = b.years('wear', d, 5).find(x => x.end === r.end)
          if (c && w && (s.sector === 'Utilities' || s.sector === 'Energy') && Math.abs(c.value) < 0.5 * w.value)
            return NaN
          return o && c ? (o.value - Math.abs(c.value)) / r.value : NaN
        })
        .filter(Number.isFinite)
      return {
        s,
        revenue: b.latest('revenue', d),
        growth: b.growth('revenue', d),
        margin: margins.length >= 2 ? mean(margins) : NaN,
        cap: marketCap(panel, s, i),
        debt: b.debt(d) || 0,
        cash: b.latest('cash', d) || 0,
        rate,
      }
    })
    .filter(x => x.margin > 0 && x.cap > 0 && Number.isFinite(x.growth) && x.revenue > 0)
  const multiple = Math.min(20, median(rows.map(x => (x.cap + x.debt - x.cash) / (x.revenue * x.margin))))
  for (const x of rows) {
    x.beta = beta(x.s, panel.funds.SPY, i)
    x.gap = valueGap({ ...x, multiple }, p)
  }
  return rows.filter(x => Number.isFinite(x.gap))
}

export function make(panel, months, p) {
  return yearlyInQuarters(panel, months, i => {
    const rows = appraise(panel, i, p)
    return {
      picks: top(
        rows.map(x => x.s),
        new Map(rows.map(x => [x.s, x.gap])),
        p.n,
      ),
      pool: rows.map(x => x.s),
    }
  })
}
