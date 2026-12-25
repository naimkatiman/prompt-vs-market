import { eligible } from '../panel.js'

// For picks meant to be held about a year: a quarter of the money is picked again each quarter, so the result
// doesn't hang on one lucky date. `choose(i)` picks from prices and filings up to day i. The trade is a day later.
export function yearlyInQuarters(panel, months, choose, { sleeves = 4 } = {}) {
  const plan = [],
    pools = new Map()
  months.forEach((i, m) => {
    if (m % (12 / sleeves) !== 0 && m !== 0) return
    const turnOf = (m / (12 / sleeves)) % sleeves
    const { picks, pool } = choose(i)
    pools.set(i + 1, pool)
    const target = picks.map(s => [s, 1 / picks.length])
    if (m === 0) for (let k = 0; k < sleeves; k++) plan.push({ i: i + 1, sleeve: k, target })
    else plan.push({ i: i + 1, sleeve: turnOf, target })
  })
  return { plan, sleeves, poolAt: i => pools.get(i) }
}

export function top(list, score, n, { perSector = Infinity } = {}) {
  const used = {}
  const out = []
  for (const s of [...list].sort((a, b) => score.get(b) - score.get(a) || (a.id < b.id ? -1 : 1))) {
    if ((used[s.sector] ?? 0) >= perSector) continue
    used[s.sector] = (used[s.sector] ?? 0) + 1
    out.push(s)
    if (out.length === n) break
  }
  return out
}

export const withBooks = (panel, i) => eligible(panel, i).filter(s => s.books && s.id !== 'BRK.B')
