// Follows locked picks from the first close after the lock. A day that is saved is never changed.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { fetchChart } from './yahoo.js'

export const COST = 0.001
const PATIENCE = 5 // trading days to wait for a late price before the stock counts as gone
const EMPTY = { date: [], adj: [], close: [] }

// The first trading day whose close may count for this lock. It is that same day only when the lock was made before 1 PM in
// New York, the earliest the market ever closes. Later locks wait for the next close, so nobody can lock after the news.
export function firstDay(dates, locked) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/New_York',
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
    })
      .formatToParts(new Date(locked))
      .map(x => [x.type, x.value]),
  )
  const day = `${p.year}-${p.month}-${p.day}`,
    early = Number(p.hour) < 13
  return dates.findIndex(d => (early ? d >= day : d > day))
}

// Where a price for day d sits in a chart: that day's own, or the last one before it
function at(c, d) {
  let lo = 0,
    hi = c.date.length - 1,
    k = -1
  while (lo <= hi) {
    const m = (lo + hi) >> 1
    if (c.date[m] <= d) {
      k = m
      lo = m + 1
    } else hi = m - 1
  }
  return k
}
const has = (c, d) => c.date[at(c, d)] === d

// Adds every finished day to what was saved before. Each basket is a set of holdings that grow by each day's own move, so a
// price that is revised later, or a stock that disappears, can't change a day that was already saved.
export function scoreLock(lock, charts, old) {
  const chart = t => charts[t] ?? EMPTY,
    SPY = chart('SPY'),
    calendar = SPY.date
  const names = [...new Set(lock.baskets.flatMap(b => b.stocks.map(([t]) => t)))]
  const none = {
    file: lock.file,
    locked: lock.locked,
    start: null,
    dates: [],
    market: [],
    baskets: {},
    held: {},
    gone: {},
  }
  const out = old?.start ? structuredClone(old) : none
  for (const d of out.dates) if (!has(SPY, d)) throw new Error(`The saved day ${d} is missing from the S&P 500 prices`)
  const from = out.start ? calendar.indexOf(out.dates.at(-1)) + 1 : firstDay(calendar, lock.locked)
  if (from < 0) return out
  // A day most stocks traded on but the fund didn't is a hole in the fund's prices, not a holiday
  const seen = new Map()
  for (const t of names)
    for (const d of chart(t).date) if (d > (calendar[from - 1] ?? '')) seen.set(d, (seen.get(d) ?? 0) + 1)
  for (const [d, n] of seen)
    if (n > names.length / 2 && !calendar.includes(d) && d < calendar.at(-1))
      throw new Error(`The S&P 500 has no price on ${d}`)

  // No price for the newest five trading days means the stock is gone, not late
  const stopped = t => calendar.length - 1 - at(SPY, chart(t).date.at(-1) ?? '') >= PATIENCE
  for (let i = from; i < calendar.length; i++) {
    const d = calendar[i],
      first = i === from && !out.start,
      late = names.filter(t => !has(chart(t), d))
    if (calendar.length - 1 - i < PATIENCE && late.some(t => !stopped(t))) break // wait for them
    for (const t of late) out.gone[t] ??= chart(t).date[at(chart(t), d)] ?? 'never'
    const grow = t => {
      const c = chart(t),
        now = at(c, d),
        before = at(c, calendar[i - 1])
      return now < 0 || before < 0 ? 1 : c.adj[now] / c.adj[before]
    }
    const buy = stocks => {
      const h = { cash: 1 - stocks.reduce((a, [, w]) => a + w, 0) }
      for (const [t, w] of stocks) h[t] = (h[t] ?? 0) + w * (late.includes(t) ? 1 : 1 - COST)
      return h
    }
    const worth = h =>
      Number(
        Object.values(h)
          .reduce((a, b) => a + b, 0)
          .toFixed(5),
      )
    const day = (h, stocks) => {
      if (first) return buy(stocks)
      for (const t in h) if (t !== 'cash') h[t] = Number((h[t] * grow(t)).toFixed(8))
      return h
    }
    out.held['S&P 500'] = day(out.held['S&P 500'], [['SPY', 1]])
    out.market.push(worth(out.held['S&P 500']))
    for (const b of lock.baskets) {
      if (b.until && d > b.until) continue
      out.held[b.id] = day(out.held[b.id], b.stocks)
      ;(out.baskets[b.id] ??= []).push(worth(out.held[b.id]))
    }
    out.start ??= d
    out.dates.push(d)
  }
  return out
}

// Today only counts once the market has closed and the prices have settled
const finished = now => (now.getUTCHours() >= 22 ? now : new Date(now - 864e5)).toISOString().slice(0, 10)
export async function getCharts(names, from, now = new Date()) {
  const charts = {},
    last = finished(now)
  for (const t of names) {
    const c = (await fetchChart(t.replace('.', '-'), from)) ?? { ...EMPTY }
    const n = at(c, last) + 1
    charts[t] = { date: c.date.slice(0, n), adj: c.adj.slice(0, n), close: c.close.slice(0, n) }
  }
  if (!charts.SPY?.date.length) throw new Error('No prices for the S&P 500')
  return charts
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = readdirSync('picks')
    .filter(f => /^\d{4}-\d\d-\d\d.*\.json$/.test(f))
    .sort()
  const locks = files.map(f => ({ file: f, ...JSON.parse(readFileSync(`picks/${f}`, 'utf8')) }))
  const old = existsSync('data/live.json') ? JSON.parse(readFileSync('data/live.json', 'utf8')) : { locks: [] }
  const names = [...new Set(['SPY', ...locks.flatMap(l => l.baskets.flatMap(b => b.stocks.map(([t]) => t)))])]
  const charts = await getCharts(names, new Date(Date.parse(locks[0].locked) - 20 * 864e5).toISOString().slice(0, 10))
  const out = locks.map(l =>
      scoreLock(
        l,
        charts,
        old.locks.find(o => o.file === l.file),
      ),
    ),
    text = JSON.stringify({ locks: out })
  const newest = charts.SPY.date.at(-1)
  for (const l of out) {
    console.log(
      l.file,
      l.start ? `from ${l.start}, ${l.dates.length} days saved` : 'not started',
      Object.keys(l.gone).length ? `gone: ${JSON.stringify(l.gone)}` : '',
    )
    if (l.start && l.dates.at(-1) < newest)
      console.log(`  still waiting for prices of ${newest}: ${names.filter(t => !has(charts[t], newest)).join(' ')}`)
  }
  if (JSON.stringify({ locks: old.locks }) === text) console.log('No new trading day.')
  else writeFileSync('data/live.json', text)
}
