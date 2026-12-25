// One simulator for every rule and for every random copy of it.
//
// A plan is a list of steps in time order:
//   { i, sleeve, target: [[stock, weight], ...] }   on day i, make this sleeve hold exactly this
//   { i, sleeve, drop: stock }                     on day i, sell this one name out of the sleeve
//   { i, open: id, stock, size }                    on day i, put `size` of the account into a stock
//   { i, close: id }                                on day i, sell it
// Decisions use prices up to day i - 1. Trades happen at day i's closing price.
// Money that isn't in stocks earns `idle` (Treasury bills, or the S&P 500 for the earnings rule).

export function simulate(panel, plan, { from, to, idle, sleeves = 1, cost = 0.001, idleTrades = false }) {
  const n = to - from + 1
  const nav = new Float64Array(n) // after costs
  const gross = new Float64Array(n) // before costs
  const turn = new Float64Array(n) // money traded that day, as a share of the account
  const books = Array.from({ length: sleeves }, () => new Map()) // stock -> value
  const cash = new Array(sleeves).fill(1 / sleeves)
  const lots = new Map()
  let step = 0,
    total = 1,
    kept = 1
  const grow = (s, i) => {
    if (i > s.last || i <= s.first) return 1 // delisted: the money waits at the last price
    const r = s.adj[i] / s.adj[i - 1]
    return Number.isFinite(r) ? r : 1
  }
  while (step < plan.length && plan[step].i < from) step++
  for (let i = from; i <= to; i++) {
    let traded = 0
    if (i > from) {
      const idleGrow = idle[i] ?? 1
      total = 0
      for (let k = 0; k < sleeves; k++) {
        cash[k] *= idleGrow
        total += cash[k]
        for (const [s, v] of books[k]) {
          const w = v * grow(s, i)
          books[k].set(s, w)
          total += w
        }
      }
      for (const lot of lots.values()) {
        lot.value *= grow(lot.stock, i)
        total += lot.value
      }
    }
    while (step < plan.length && plan[step].i === i) {
      const p = plan[step++]
      if (p.target) {
        const k = p.sleeve ?? 0,
          old = books[k]
        let worth = cash[k]
        for (const v of old.values()) worth += v
        const next = new Map()
        let used = 0
        for (const [s, w] of p.target) {
          next.set(s, (next.get(s) ?? 0) + w * worth)
          used += w
        }
        for (const [s, v] of next) traded += Math.abs(v - (old.get(s) ?? 0))
        for (const [s, v] of old) if (!next.has(s)) traded += v
        books[k] = next
        cash[k] = worth * (1 - used)
      } else if (p.drop) {
        // sell one name out of a sleeve and leave the money waiting
        const k = p.sleeve ?? 0,
          v = books[k].get(p.drop)
        if (v) {
          books[k].delete(p.drop)
          cash[k] += v
          traded += v
        }
      } else if (p.open !== undefined) {
        const v = Math.min(p.size * total, cash[0])
        if (v > 0) {
          lots.set(p.open, { stock: p.stock, value: v })
          cash[0] -= v
          traded += v * (idleTrades ? 2 : 1)
        }
      } else {
        const lot = lots.get(p.close)
        if (lot) {
          cash[0] += lot.value
          traded += lot.value * (idleTrades ? 2 : 1)
          lots.delete(p.close)
        }
      }
    }
    const j = i - from
    turn[j] = traded / total
    gross[j] = total
    kept *= (j ? gross[j] / gross[j - 1] : 1) * (1 - cost * turn[j])
    nav[j] = kept
  }
  return { nav, gross, turn }
}

// Joins daily results into months: growth before costs and the share of the account traded.
export function byMonth(panel, from, { gross, turn }) {
  const out = []
  let start = gross[0],
    t = turn[0]
  for (let j = 1; j < gross.length; j++) {
    t += turn[j]
    const last = j === gross.length - 1 || panel.dates[from + j].slice(0, 7) !== panel.dates[from + j + 1].slice(0, 7)
    if (last) {
      out.push({ month: panel.dates[from + j].slice(0, 7), growth: gross[j] / start, turn: t })
      start = gross[j]
      t = 0
    }
  }
  return out
}

// The same plan with other stocks: same days, same sizes, same number of trades, but names drawn at random.
// A stock the rule keeps from one step to the next stays the same random stock, so trading costs match too.
export function randomPlan(plan, poolAt, rng) {
  const maps = new Map(),
    held = new Map()
  const draw = (pool, taken) => {
    for (let t = 0; t < 400; t++) {
      const s = pool[Math.floor(rng() * pool.length)]
      if (!taken.has(s)) return s
    }
    return pool[Math.floor(rng() * pool.length)]
  }
  return plan.map(p => {
    if (p.target) {
      const pool = poolAt(p.i),
        inPool = new Set(pool),
        old = maps.get(p.sleeve ?? 0) ?? new Map(),
        now = new Map(),
        taken = new Set()
      for (const [s] of p.target) {
        const r = old.get(s)
        if (r && inPool.has(r)) {
          now.set(s, r)
          taken.add(r)
        }
      }
      for (const [s] of p.target)
        if (!now.has(s)) {
          const r = draw(pool, taken)
          now.set(s, r)
          taken.add(r)
        }
      maps.set(p.sleeve ?? 0, now)
      return { ...p, target: p.target.map(([s, w]) => [now.get(s), w]) }
    }
    if (p.drop) return { ...p, drop: maps.get(p.sleeve ?? 0)?.get(p.drop) }
    if (p.open !== undefined) {
      const r = draw(poolAt(p.i), new Set(held.values()))
      held.set(p.open, r)
      return { ...p, stock: r }
    }
    held.delete(p.close)
    return p
  })
}
