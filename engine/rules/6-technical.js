// Prompt 6, the chart reader. Eight readings vote every Friday. Seven or more is a "strong buy".
// Each buy gets the stop and target the prompt asks for: sell after a fall of two average daily ranges or a rise of four.
import { eligible } from '../panel.js'
import { atr, ema, rsi, sma } from '../math.js'

export const variants = {
  main: { slots: 20, buy: 7, sell: 3, stop: 2, target: 4 },
  'Ten positions': { slots: 10, buy: 7, sell: 3, stop: 2, target: 4 },
  'Buy on six of eight': { slots: 20, buy: 6, sell: 3, stop: 2, target: 4 },
  'Wider stop and target': { slots: 20, buy: 7, sell: 3, stop: 4, target: 8 },
  'No target, let it run': { slots: 20, buy: 7, sell: 3, stop: 4, target: Infinity },
}

export function readings(s) {
  if (s.tech) return s.tech
  const x = s.adj,
    m50 = sma(x, 50),
    m100 = sma(x, 100),
    m200 = sma(x, 200),
    fast = ema(x, 12),
    slow = ema(x, 26)
  const macd = fast.map((v, i) => v - slow[i]),
    signal = ema(macd, 9),
    strength = rsi(x),
    range = atr(s.high, s.low, s.close)
  const obv = new Float64Array(x.length)
  for (let i = 1; i < x.length; i++)
    obv[i] = obv[i - 1] + (x[i] > x[i - 1] ? s.volume[i] : x[i] < x[i - 1] ? -s.volume[i] : 0)
  const votes = i => {
    let sq = 0
    const mid = sma20(x, i)
    for (let j = i - 19; j <= i; j++) sq += (x[j] - mid) ** 2
    const band = 2 * Math.sqrt(sq / 20)
    return (
      +(x[i] > m50[i]) + // daily trend
      +(x[i] > x[i - 65]) + // weekly trend: up over 13 weeks
      +(x[i] > x[i - 252]) + // monthly trend: up over 12 months
      +(m50[i] > m100[i] && m100[i] > m200[i]) + // averages in order, 50 over 100 over 200
      +(macd[i] > signal[i]) + // MACD
      +(strength[i] >= 50 && strength[i] <= 70) + // RSI: rising but not stretched
      +(x[i] > mid && x[i] < mid + band) + // inside the upper half of the Bollinger band
      +(obv[i] > obv[i - 50])
    ) // more volume on up days than on down days
  }
  return (s.tech = { votes, range })
}
const sma20 = (x, i) => {
  let t = 0
  for (let j = i - 19; j <= i; j++) t += x[j]
  return t / 20
}

export function make(panel, months, p, { from, to }) {
  const plan = [],
    open = new Map(),
    pools = new Map()
  let id = 0
  for (let i = from; i <= to; i++) {
    const seen = i - 1 // decide on yesterday's close, trade at today's
    for (const [s, o] of open) {
      if (o.i > seen) continue
      const now = s.adj[seen] / s.adj[o.i]
      const friday = lastOfWeek(panel, seen)
      if (
        now <= 1 - p.stop * o.range ||
        now >= 1 + p.target * o.range ||
        seen >= s.last ||
        (friday && readings(s).votes(seen) <= p.sell)
      ) {
        plan.push({ i, close: o.id })
        open.delete(s)
      }
    }
    if (!lastOfWeek(panel, seen) || i === to) continue
    const free = p.slots - open.size
    if (free <= 0) continue
    const pool = eligible(panel, seen)
    pools.set(i, pool)
    const found = pool
      .filter(s => !open.has(s) && s.last >= i)
      .map(s => ({ s, v: readings(s).votes(seen) }))
      .filter(x => x.v >= p.buy)
    found.sort(
      (a, b) =>
        b.v - a.v ||
        b.s.adj[seen] / b.s.adj[seen - 126] - a.s.adj[seen] / a.s.adj[seen - 126] ||
        (a.s.id < b.s.id ? -1 : 1),
    )
    for (const { s } of found.slice(0, free)) {
      plan.push({ i, open: id, stock: s, size: 1 / p.slots })
      open.set(s, { id: id++, i, range: readings(s).range[seen] })
    }
  }
  return { plan, sleeves: 1, idle: 'cash', poolAt: i => pools.get(i), facts: { trades: id } }
}

const weekday = d => new Date(d).getUTCDay()
export const lastOfWeek = (panel, i) =>
  i + 1 >= panel.dates.length || weekday(panel.dates[i + 1]) <= weekday(panel.dates[i])
