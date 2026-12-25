// Prompt 4, the earnings preview: "buy before, sell before, or wait". Buys five trading days before a report when
// the last year of reports was good, and sells the day after. Money not in a play sits in the S&P 500.
import { isMember } from '../universe.js'
import { eligible } from '../panel.js'

export const variants = {
  main: { before: 5, need: 3 },
  'Buy the day before': { before: 1, need: 3 },
  'Buy ten days before': { before: 10, need: 3 },
  'Four good reports out of four': { before: 5, need: 4 },
  'Wait, then buy after a good report': { before: -2, need: 3, hold: 20 },
}

// Reports at least 45 days apart, as positions on the calendar. Filings on a day without trading move to the next one.
export function reportDays(panel, s) {
  const out = []
  for (const [d] of s.books?.reports ?? []) {
    let i = panel.at.get(d)
    if (i === undefined) i = panel.dates.findIndex(x => x > d)
    if (i > 0 && (!out.length || i - out.at(-1) > 31)) out.push(i)
  }
  return out
}

export const reaction = (s, spy, r) => s.adj[r + 1] / s.adj[r - 1] / (spy.adj[r + 1] / spy.adj[r - 1]) - 1

export function make(panel, months, p, { from, to }) {
  const spy = panel.funds.SPY,
    slots = 20
  const chances = []
  for (const s of panel.stocks) {
    if (!s.books || s.id === 'BRK.B') continue
    const days = reportDays(panel, s)
    days.forEach((r, k) => {
      const enter = r - p.before,
        leave = p.hold ? enter + p.hold : r + 1
      if (k < 4 || enter < from || leave > to || s.first > enter - 252 || s.last < enter) return
      const known = enter - 1,
        d = panel.dates[known]
      if (!isMember(s, d)) return
      // The four reports before this one (for "wait", the newest is this one, already out)
      const past = days.slice(p.before < 0 ? k - 3 : k - 4, p.before < 0 ? k + 1 : k).map(x => reaction(s, spy, x))
      const liked = past.filter(x => x > 0).length
      if (p.before < 0 && !(past.at(-1) > 0)) return
      const q = s.books.quarters(panel.dates[Math.min(known + 1, r)], 8)
      const year = 330 * 864e5
      let up = 0
      for (const x of q.slice(-4)) {
        const before = q.find(y => {
          const g = Date.parse(x.end) - Date.parse(y.end)
          return g > year && g < 400 * 864e5
        })
        if (before && x.value > before.value) up++
      }
      if (liked >= p.need && up >= p.need) chances.push({ s, enter, leave, strength: past.reduce((a, b) => a + b, 0) })
    })
  }
  chances.sort((a, b) => a.enter - b.enter || b.strength - a.strength || (a.s.id < b.s.id ? -1 : 1))
  const plan = [],
    open = []
  let id = 0,
    skipped = 0
  for (const c of chances) {
    for (let j = open.length - 1; j >= 0; j--) if (open[j].leave <= c.enter) open.splice(j, 1)
    if (open.length >= slots) {
      skipped++
      continue
    }
    open.push(c)
    plan.push({ i: c.enter, open: id, stock: c.s, size: 1 / slots }, { i: c.leave, close: id++ })
  }
  plan.sort((a, b) => a.i - b.i || (a.close !== undefined ? 0 : 1) - (b.close !== undefined ? 0 : 1))
  const memo = new Map()
  const poolAt = i => {
    if (!memo.has(i)) memo.set(i, eligible(panel, i - 1))
    return memo.get(i)
  }
  return { plan, sleeves: 1, idle: 'market', poolAt, facts: { trades: id, skipped } }
}
