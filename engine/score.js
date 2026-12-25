// Follows locked picks from the first close after the lock. A day that is saved is never changed.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { fetchChart } from './yahoo.js'

export const COST = 0.001

// The first trading day whose close (16:00 New York, here 21:00 UTC to be safe in winter) comes after the lock
export const firstDay = (dates, locked) => dates.findIndex(d => Date.parse(`${d}T21:00:00Z`) > Date.parse(locked))

// What one dollar in a basket is worth at each close from the first day on. Bought once, never touched.
export function follow(stocks, charts, dates, start) {
  const out = []
  const base = stocks.map(([t]) => priceAt(charts[t], dates[start]))
  if (base.some(x => !(x > 0))) return null
  const held = stocks.reduce((a, [, w]) => a + w, 0)
  for (let i = start; i < dates.length; i++) out.push(1 - held + (1 - COST) * stocks.reduce((a, [t, w], k) => a + (w * priceAt(charts[t], dates[i])) / base[k], 0))
  return out
}
function priceAt(c, d) { // a missing day uses the last price before it
  let lo = 0, hi = (c?.date.length ?? 0) - 1, at = -1
  while (lo <= hi) { const m = (lo + hi) >> 1; if (c.date[m] <= d) { at = m; lo = m + 1 } else hi = m - 1 }
  return at < 0 ? NaN : c.adj[at]
}

// Adds new days to what was saved. Old days stay as they were, even if the source revises a price later.
export function extend(old, fresh) {
  if (!old?.length) return fresh
  const n = old.length, k = old[n - 1] / fresh[n - 1]
  return [...old, ...fresh.slice(n).map(x => x * k)]
}

export function scoreLock(lock, charts, old) {
  const dates = charts.SPY.date, start = firstDay(dates, lock.locked)
  if (start < 0) return { file: lock.file, locked: lock.locked, start: null, dates: [], market: [], baskets: {} }
  const days = dates.slice(start), r = x => Number(x.toFixed(5))
  const same = old?.start === days[0]
  const add = (was, now) => now && extend(same ? was : null, now).map(r)
  const baskets = {}
  for (const b of lock.baskets) {
    let worth = follow(b.stocks, charts, dates, start)
    if (!worth) throw new Error(`No price for ${b.id} on ${days[0]}`)
    if (b.until) worth = worth.slice(0, days.filter(d => d <= b.until).length)
    baskets[b.id] = add(old?.baskets?.[b.id], worth)
  }
  return { file: lock.file, locked: lock.locked, start: days[0], dates: days, market: add(old?.market, follow([['SPY', 1]], charts, dates, start)), baskets }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = readdirSync('picks').filter(f => /^\d{4}-\d\d-\d\d.*\.json$/.test(f)).sort()
  const locks = files.map(f => ({ file: f, ...JSON.parse(readFileSync(`picks/${f}`, 'utf8')) }))
  const old = existsSync('data/live.json') ? JSON.parse(readFileSync('data/live.json', 'utf8')) : { locks: [] }
  const names = [...new Set(['SPY', ...locks.flatMap(l => l.baskets.flatMap(b => b.stocks.map(([t]) => t)))])]
  const from = new Date(Date.parse(locks[0].locked) - 20 * 864e5).toISOString().slice(0, 10), charts = {}
  for (const t of names) { charts[t] = await fetchChart(t.replace('.', '-'), from); if (!charts[t]) throw new Error(`No prices for ${t}`) }
  // Today only counts once the market has closed
  const now = new Date(), done = now.getUTCHours() >= 22 ? now.toISOString().slice(0, 10) : new Date(now - 864e5).toISOString().slice(0, 10)
  for (const c of Object.values(charts)) { let n = c.date.length; while (n && c.date[n - 1] > done) n--; for (const k of ['date', 'adj', 'close']) c[k].length = n }
  const out = locks.map(l => scoreLock(l, charts, old.locks.find(o => o.file === l.file)))
  const text = JSON.stringify({ locks: out })
  if (JSON.stringify({ locks: old.locks }) === text) console.log('No new trading day.')
  else { writeFileSync('data/live.json', text); for (const l of out) console.log(l.file, l.start ?? 'not started', l.dates.length, 'days') }
}
