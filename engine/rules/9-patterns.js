// Prompt 9, the pattern finder. Each month, holds the 20 stocks that did best in that same calendar month before.
import { eligible } from '../panel.js'
import { mean } from '../math.js'
import { top } from './common.js'

export const variants = {
  main: { n: 20, years: 10 },
  'Five years of history': { n: 20, years: 5 },
  'Fifteen years of history': { n: 20, years: 15 },
  'Ten stocks': { n: 10, years: 10 },
  'Fifty stocks': { n: 50, years: 10 },
}

const ends = new WeakMap()
function allMonthEnds(panel) {
  if (!ends.has(panel)) {
    const m = new Map()
    panel.dates.forEach((d, i) => m.set(d.slice(0, 7), i))
    ends.set(panel, m)
  }
  return ends.get(panel)
}
const before = (ym, n) => {
  const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5)) - 1 - n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}

// A stock's return in one past calendar month, compared with the average stock that month (so a good year for everyone doesn't count)
export function monthReturn(panel, s, ym) {
  const m = allMonthEnds(panel),
    a = m.get(before(ym, 1)),
    b = m.get(ym)
  return a === undefined || b === undefined || s.first > a || s.last < b ? NaN : s.adj[b] / s.adj[a] - 1
}

export function make(panel, months, p) {
  const plan = [],
    pools = new Map(),
    average = new Map()
  const typical = ym => {
    if (!average.has(ym))
      average.set(ym, mean(panel.stocks.map(s => monthReturn(panel, s, ym)).filter(Number.isFinite)))
    return average.get(ym)
  }
  for (const i of months) {
    const next = before(panel.dates[i].slice(0, 7), -1)
    const rows = eligible(panel, i)
      .map(s => {
        const r = []
        for (let y = 1; y <= p.years; y++) {
          const x = monthReturn(panel, s, before(next, 12 * y))
          if (Number.isFinite(x)) r.push(x - typical(before(next, 12 * y)))
        }
        return { s, n: r.length, v: r.length ? mean(r) : NaN }
      })
      .filter(x => x.n >= p.years * 0.8)
    pools.set(
      i + 1,
      rows.map(x => x.s),
    )
    const picks = top(
      rows.map(x => x.s),
      new Map(rows.map(x => [x.s, x.v])),
      p.n,
    )
    plan.push({ i: i + 1, sleeve: 0, target: picks.map(s => [s, 1 / picks.length]) })
  }
  return { plan, sleeves: 1, poolAt: i => pools.get(i) }
}

// Do patterns repeat? For each stock, is its best weekday (and best month) in the first half also its best in the second half?
export function repeats(panel, from, split, to) {
  // The average stock's move each day, so that a month that was good for everyone can be taken out
  const all = panel.dates.map((_, i) => {
    let t = 0,
      n = 0
    for (const s of panel.stocks)
      if (i > s.first && i <= s.last) {
        t += Math.log(s.adj[i] / s.adj[i - 1])
        n++
      }
    return n ? t / n : 0
  })
  const best = (s, a, b, bin, bins, against) => {
    const sum = new Array(bins).fill(0),
      n = new Array(bins).fill(0)
    for (let i = Math.max(a, s.first + 1); i <= Math.min(b, s.last); i++) {
      const k = bin(panel.dates[i])
      sum[k] += Math.log(s.adj[i] / s.adj[i - 1]) - (against ? all[i] : 0)
      n[k]++
    }
    if (n.some(x => x < 60)) return -1
    let w = 0
    for (let k = 1; k < bins; k++) if (sum[k] / n[k] > sum[w] / n[w]) w = k
    return w
  }
  const out = {}
  for (const [name, bin, bins, against] of [
    ['weekday', d => new Date(d).getUTCDay() - 1, 5],
    ['month', d => Number(d.slice(5, 7)) - 1, 12],
    ['monthAgainst', d => Number(d.slice(5, 7)) - 1, 12, true],
  ]) {
    let same = 0,
      count = 0
    for (const s of panel.stocks) {
      const x = best(s, from, split - 1, bin, bins, against),
        y = best(s, split, to, bin, bins, against)
      if (x < 0 || y < 0) continue
      count++
      if (x === y) same++
    }
    out[name] = { same, all: count, share: same / count, chance: 1 / bins }
  }
  return out
}
