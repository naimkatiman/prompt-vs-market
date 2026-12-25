// Prompt 5, the portfolio builder: stocks, bonds and alternatives in fixed shares, with a yearly rebalance and a drift trigger.
// Its opponent is the plainest mix there is: 60% US stocks, 40% US bonds.
export const variants = {
  main: { mix: { SPY: 0.45, EFA: 0.15, AGG: 0.3, GLD: 0.05, VNQ: 0.05 }, drift: 0.05 },
  'Braver mix (80% stocks)': { mix: { SPY: 0.6, EFA: 0.2, AGG: 0.1, GLD: 0.05, VNQ: 0.05 }, drift: 0.05 },
  'Calmer mix (40% stocks)': { mix: { SPY: 0.3, EFA: 0.1, AGG: 0.5, GLD: 0.05, VNQ: 0.05 }, drift: 0.05 },
  'Rebalance once a year only': { mix: { SPY: 0.45, EFA: 0.15, AGG: 0.3, GLD: 0.05, VNQ: 0.05 }, drift: Infinity },
}
export const plain = { mix: { SPY: 0.6, AGG: 0.4 }, drift: Infinity }

export function make(panel, months, p) {
  const f = panel.funds,
    plan = [],
    names = Object.entries(p.mix)
  let last = -1
  months.forEach((i, m) => {
    let due = m === 0 || panel.dates[i].slice(5, 7) === '12'
    if (!due) {
      const now = names.map(([k, w]) => (w * f[k].adj[i]) / f[k].adj[last]),
        sum = now.reduce((a, b) => a + b, 0)
      due = now.some((v, k) => Math.abs(v / sum - names[k][1]) > p.drift)
    }
    if (due) {
      plan.push({ i: i + 1, sleeve: 0, target: names.map(([k, w]) => [f[k], w]) })
      last = i + 1
    }
  })
  return { plan, sleeves: 1, poolAt: () => [] }
}
