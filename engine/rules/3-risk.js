// Prompt 3, the risk report. It doesn't pick stocks: it is handed a portfolio and says how to reweight it.
// So it is tested on 1,000 random ten-stock portfolios a year: did its version fall less over the next 12 months?
// All money stays in the same ten stocks, because moving to cash would shrink any fall and prove nothing.
import { eligible } from '../panel.js'
import { mean, median, random, std } from '../math.js'

export const variants = {
  main: { cap: 0.15, sectorCap: 0.3 },
  'Looser limits': { cap: 0.2, sectorCap: 0.4 },
  'Limits only, no volatility sizing': { cap: 0.15, sectorCap: 0.3, flat: true },
  'Equal parts, no analysis at all': { equal: true },
}

// Smaller weights for jumpier stocks and for stocks that move with the rest, then a cap per stock and per sector.
export function advise(weights, risk, together, sectors, p) {
  if (p.equal) return weights.map(() => 1 / weights.length)
  let w = weights.map((x, k) => (p.flat ? x : 1 / (risk[k] * (1 + Math.max(0, together[k])))))
  for (let round = 0; round < 60; round++) {
    const sum = w.reduce((a, b) => a + b, 0)
    w = w.map(x => x / sum)
    const bySector = {}
    w.forEach((x, k) => {
      bySector[sectors[k]] = (bySector[sectors[k]] ?? 0) + x
    })
    const next = w.map((x, k) => Math.min(x * Math.min(1, p.sectorCap / bySector[sectors[k]]), p.cap))
    if (next.every((x, k) => Math.abs(x - w[k]) < 1e-6)) break
    w = next
  }
  const sum = w.reduce((a, b) => a + b, 0)
  return w.map(x => x / sum)
}

function hold(stocks, w, a, b) {
  const v = w.slice(),
    nav = [1]
  for (let i = a + 1; i <= b; i++) {
    let t = 0
    for (let k = 0; k < v.length; k++) {
      const s = stocks[k]
      if (i <= s.last) v[k] *= s.adj[i] / s.adj[i - 1]
      t += v[k]
    }
    nav.push(t)
  }
  let top = 0,
    drop = 0
  const r = []
  nav.forEach((x, k) => {
    top = Math.max(top, x)
    drop = Math.min(drop, x / top - 1)
    if (k) r.push(x / nav[k - 1] - 1)
  })
  return { drop, end: nav.at(-1), risk: std(r) * Math.sqrt(252) }
}

export function test(panel, months, p, { count = 1000, seed = 3 } = {}) {
  const years = []
  for (const m of months.filter((_, k) => k % 12 === 0)) {
    const start = m + 1,
      end = start + 252
    if (end >= panel.dates.length) break
    const rng = random(seed + Number(panel.dates[m].slice(0, 4)))
    const pool = eligible(panel, m).filter(s => s.last >= start),
      rows = []
    if (pool.length < 10) throw new Error(`Only ${pool.length} stocks on ${panel.dates[m]}`)
    for (let c = 0; c < count; c++) {
      const own = new Set()
      while (own.size < 10) own.add(pool[Math.floor(rng() * pool.length)])
      const stocks = [...own],
        raw = stocks.map(() => -Math.log(1 - rng())),
        sum = raw.reduce((a, b) => a + b, 0),
        before = raw.map(x => x / sum)
      const r = stocks.map(s => {
        const x = []
        for (let i = m - 251; i <= m; i++) x.push(s.adj[i] / s.adj[i - 1] - 1)
        return x
      })
      const sd = r.map(std),
        mu = r.map(mean),
        z = r.map((x, k) => x.map(v => (v - mu[k]) / sd[k]))
      const together = z.map((x, k) =>
        mean(z.map((y, j) => (j === k ? NaN : mean(x.map((v, t) => v * y[t])))).filter(Number.isFinite)),
      )
      const after = advise(
        before,
        sd,
        together,
        stocks.map(s => s.sector),
        p,
      )
      const x = hold(stocks, before, start, end),
        y = hold(stocks, after, start, end)
      // Its stress test: the yearly fall it would call a one-in-20 case, from the past year's swings.
      // For a random walk with no drift, the worst yearly fall passes 2.24 times the yearly swing 5% of the time.
      const past = []
      for (let t = 0; t < 252; t++) past.push(after.reduce((a, w, k) => a + w * r[k][t], 0))
      const warned = 1 - Math.exp(-2.2414 * std(past) * Math.sqrt(252))
      const cost = before.reduce((a, w, k) => a + Math.abs(w - after[k]), 0)
      rows.push({ x, y, warned, cost })
    }
    years.push({
      from: panel.dates[start],
      to: panel.dates[end],
      smaller: mean(rows.map(q => +(q.y.drop > q.x.drop))),
      before: median(rows.map(q => q.x.drop)),
      after: median(rows.map(q => q.y.drop)),
      riskBefore: median(rows.map(q => q.x.risk)),
      riskAfter: median(rows.map(q => q.y.risk)),
      endBefore: mean(rows.map(q => q.x.end)) - 1,
      endAfter: mean(rows.map(q => q.y.end * (1 - q.cost * 0.001))) - 1,
      broke: mean(rows.map(q => +(-q.y.drop > q.warned))),
      warned: -median(rows.map(q => q.warned)),
    })
  }
  return years
}
