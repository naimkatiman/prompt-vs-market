// Lines every stock up on the same trading days and answers "what was known on this day?"
import { SECTORS, isMember } from './universe.js'
import { sector } from './sec.js'

// Tickers that now belong to another company while the old one was still a member in our years
const REUSED = new Set(['EP', 'CPWR'])
// Two share classes of one company. The second is left out whenever the first can be bought.
const TWINS = { GOOG: 'GOOGL', FOX: 'FOXA', NWS: 'NWSA', UA: 'UAA', DISCK: 'DISCA' }

const nan = n => new Float64Array(n).fill(NaN)

// The source's dividend-adjusted price is wrong on a few days, mostly around spin-offs. Price change plus the dividend paid
// that day must give nearly the same return. Where it's off by more than 5%, the plain sum wins and earlier days are rescaled.
export function repairAdjusted(c) {
  const paid = new Map(),
    fixed = []
  for (const [d, v] of c.dividends ?? []) paid.set(d, (paid.get(d) ?? 0) + v)
  const split = new Set((c.splits ?? []).map(([d]) => d))
  let scale = 1
  const adj = c.adj.slice()
  for (let i = c.adj.length - 1; i > 0; i--) {
    adj[i] = c.adj[i] * scale
    const said = c.adj[i] / c.adj[i - 1],
      cash = paid.get(c.date[i]) ?? 0
    let sum = (c.close[i] + cash) / c.close[i - 1]
    // A spin-off can be booked as a split, a dividend, or by mistake as both. The calmest of the three readings is taken.
    if (split.has(c.date[i]) && cash > 0.05 * c.close[i])
      sum = [said, sum, c.close[i] / c.close[i - 1]].sort((a, b) => Math.abs(Math.log(a)) - Math.abs(Math.log(b)))[0]
    if (Math.abs(said / sum - 1) > 0.05) {
      fixed.push([c.date[i], said, sum])
      scale *= said / sum
    }
  }
  if (adj.length) adj[0] = c.adj[0] * scale
  return { adj, fixed }
}

export function buildPanel({ universe, charts, accounts = {}, calendar = 'SPY' }) {
  const cal = charts[calendar]
  const dates = cal.date
  const at = new Map(dates.map((d, i) => [d, i]))
  const line = c => {
    const s = {
      adj: nan(dates.length),
      close: nan(dates.length),
      high: nan(dates.length),
      low: nan(dates.length),
      volume: nan(dates.length),
      first: -1,
      last: -1,
      gaps: 0,
    }
    c.date.forEach((d, j) => {
      const i = at.get(d)
      if (i === undefined) return
      for (const k of ['adj', 'close', 'high', 'low', 'volume']) s[k][i] = c[k][j]
      if (s.first < 0) s.first = i
      s.last = i
    })
    for (let i = s.first + 1; i < s.last; i++) {
      // a missing day keeps the price of the day before
      if (s.adj[i] > 0) continue
      for (const k of ['adj', 'close', 'high', 'low']) s[k][i] = s[k][i - 1]
      s.volume[i] = 0
      s.gaps++
    }
    return s
  }
  const funds = {}
  const stocks = []
  for (const [k, c] of Object.entries(charts)) if (c && !universe.some(m => m.yahoo === k)) funds[k] = line(c)
  for (const m of universe) {
    const c = charts[m.yahoo]
    if (!c || REUSED.has(m.id)) continue
    const whole = repairAdjusted(c),
      s = line(whole.fixed.length ? { ...c, adj: whole.adj } : c)
    s.repaired = whole.fixed
    if (s.first < 0) continue
    const a = accounts[m.yahoo]
    stocks.push({
      ...m,
      ...s,
      k: stocks.length,
      dividends: c.dividends,
      splits: c.splits,
      books: a ? new Books(a, c.splits) : null,
      sector: SECTORS[m.id] ?? sector(a?.sic),
    })
  }
  return { dates, at, stocks, funds }
}

// Members on day i with a price that day and at least a year of prices before it.
export function eligible(panel, i, back = 252) {
  const d = panel.dates[i]
  const list = panel.stocks.filter(s => s.first >= 0 && s.first <= i - back && s.last >= i && isMember(s, d))
  const here = new Set(list.map(s => s.id))
  return list.filter(s => !here.has(TWINS[s.id]))
}

// Bad prices show up as a jump that is undone the next day. Those days are flattened and counted.
export function cleanSpikes(s) {
  let fixed = 0
  for (let i = s.first + 1; i < s.last; i++) {
    const a = s.adj[i - 1],
      b = s.adj[i],
      c = s.adj[i + 1]
    if (
      (b / a > 1.8 && c / b < 0.6 && Math.abs(c / a - 1) < 0.2) ||
      (b / a < 0.55 && c / b > 1.6 && Math.abs(c / a - 1) < 0.2)
    ) {
      for (const k of ['adj', 'close', 'high', 'low']) s[k][i] = s[k][i - 1]
      fixed++
    }
  }
  return fixed
}

// A company's accounts as they stood on a past day.
export class Books {
  constructor({ facts, reports }, splits = []) {
    this.facts = facts
    this.reports = reports ?? []
    this.splits = splits
    this.memo = new Map()
  }
  // Shares and profit per share are restated for every split that came after the filing, to match today's price scale.
  splitAfter(date) {
    let f = 1
    for (const [d, r] of this.splits) if (d > date) f *= r
    return f
  }

  // The last n yearly values known before `date`, oldest first: [{ end, value, filed }]
  years(name, date, n = 1) {
    const key = name + date
    let all = this.memo.get(key)
    if (!all) {
      const best = new Map()
      for (const [end, val, filed, order] of this.facts[name] ?? []) {
        if (filed >= date) break // sorted by filing day
        const v = name === 'shares' ? val * this.splitAfter(filed) : name === 'eps' ? val / this.splitAfter(filed) : val
        const old = best.get(end)
        const better =
          !old ||
          (name === 'revenue' || name === 'capex'
            ? filed > old.filed
              ? true
              : v > old.value
            : order < old.order || (order === old.order && filed >= old.filed))
        if (better)
          best.set(
            end,
            (name === 'revenue' || name === 'capex') && old && filed === old.filed
              ? { end, value: Math.max(v, old.value), filed, order }
              : { end, value: v, filed, order },
          )
      }
      all = [...best.values()].sort((a, b) => (a.end < b.end ? -1 : 1))
      // Two year-ends a few days apart are the same year told twice. Keep the later filing.
      all = all.filter((x, i) => !all[i + 1] || Date.parse(all[i + 1].end) - Date.parse(x.end) > 200 * 864e5)
      if (this.memo.size > 400) this.memo.clear()
      this.memo.set(key, all)
    }
    return all.slice(-n)
  }
  // The newest yearly value, if its year ended within the last 18 months.
  latest(name, date) {
    const x = this.years(name, date, 1)[0]
    return x && Date.parse(date) - Date.parse(x.end) < 550 * 864e5 ? x.value : NaN
  }
  // Shares, on today's split scale. Some filings give them in thousands or millions, or too large by as much. Profit divided by
  // profit per share shows the right size, so a count that is off by a thousand or a million is put right, and a hopeless one is dropped.
  shareCount(date) {
    const n = this.latest('shares', date),
      implied = this.latest('net', date) / this.latest('eps', date)
    if (!(n > 0)) return implied > 0 ? implied : NaN
    if (implied > 0 && Number.isFinite(implied)) {
      for (const f of [1, 1e3, 1e6, 1e-3, 1e-6]) if ((n * f) / implied > 1 / 4 && (n * f) / implied < 4) return n * f
      return NaN
    }
    return n / this.splitAfter(date) < 2e6 ? NaN : n
  }
  // Average yearly growth over up to `span` years (at least `min`).
  growth(name, date, span = 5, min = 3) {
    const y = this.years(name, date, span + 1)
    if (y.length < min + 1 || !(y.at(-1).value > 0) || !(y[0].value > 0)) return NaN
    if (Date.parse(date) - Date.parse(y.at(-1).end) > 550 * 864e5) return NaN
    const t = (Date.parse(y.at(-1).end) - Date.parse(y[0].end)) / (365.25 * 864e5)
    return t < min - 0.2 ? NaN : (y.at(-1).value / y[0].value) ** (1 / t) - 1
  }
  debt(date) {
    const a = this.latest('debtLong', date),
      b = this.latest('debtShort', date)
    return Number.isNaN(a) && Number.isNaN(b) ? NaN : (a || 0) + (b || 0)
  }
  // Quarterly profit per share known before `date`, oldest first. The fourth quarter is the year minus nine months.
  quarters(date, n = 8) {
    const pick = list => {
      const best = new Map()
      for (const [end, val, filed, order] of list ?? []) {
        if (filed >= date) break
        const v = val / this.splitAfter(filed),
          old = best.get(end)
        if (!old || order <= old.order) best.set(end, { value: v, order, filed })
      }
      return best
    }
    const q = pick(this.facts.epsQ),
      nine = pick(this.facts.eps9),
      year = pick(this.facts.eps)
    for (const [end, y] of year) {
      if (q.has(end)) continue
      for (const [e9, v9] of nine) {
        const gap = (Date.parse(end) - Date.parse(e9)) / 864e5
        if (gap > 80 && gap < 100) q.set(end, { value: y.value - v9.value })
      }
    }
    return [...q]
      .map(([end, v]) => ({ end, value: v.value }))
      .sort((a, b) => (a.end < b.end ? -1 : 1))
      .slice(-n)
  }
}

export const marketCap = (panel, s, i) => (s.books ? s.books.shareCount(panel.dates[i]) * s.close[i] : NaN)

// The last trading day of each month between two dates, as positions in panel.dates.
export function monthEnds(panel, from, to) {
  const out = []
  for (let i = 0; i < panel.dates.length - 1; i++) {
    const d = panel.dates[i]
    if (d >= from && d <= to && d.slice(0, 7) !== panel.dates[i + 1].slice(0, 7)) out.push(i)
  }
  return out
}
