// Daily prices from Yahoo Finance's public chart address. Raw prices stay in .cache and are never published.
import { gunzipSync, gzipSync } from 'node:zlib'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

export const sleep = ms => new Promise(r => setTimeout(r, ms))
const AGENT = 'Mozilla/5.0 (compatible; research-script/1.0)'

export async function getJson(url, { tries = 5, headers = {}, okMissing = false } = {}) {
  let last
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': AGENT, accept: 'application/json', ...headers },
        signal: AbortSignal.timeout(60_000),
      })
      if (res.ok) return await res.json()
      if (res.status === 404 && okMissing) return null
      last = new Error(`${res.status} from ${new URL(url).host}`)
      if (res.status < 500 && res.status !== 429 && res.status !== 403) throw Object.assign(last, { final: true })
    } catch (e) {
      if (e.final) throw e
      last = e
    }
    await sleep(1500 * 2 ** i + Math.random() * 500)
  }
  throw last
}

const day = (seconds, offset) => new Date((seconds + offset) * 1000).toISOString().slice(0, 10)

// Turns Yahoo's answer into plain columns. Returns null when there is nothing usable.
export function readChart(json) {
  const r = json?.chart?.result?.[0]
  if (!r?.timestamp?.length) return null
  const q = r.indicators.quote[0]
  const adj = r.indicators.adjclose?.[0]?.adjclose ?? q.close
  const offset = r.meta.gmtoffset ?? -18000
  const out = {
    symbol: r.meta.symbol,
    name: r.meta.longName ?? r.meta.shortName ?? '',
    type: r.meta.instrumentType,
    date: [],
    high: [],
    low: [],
    close: [],
    adj: [],
    volume: [],
    dividends: [],
    splits: [],
  }
  for (let i = 0; i < r.timestamp.length; i++) {
    if (!(q.close[i] > 0) || !(adj[i] > 0)) continue
    const d = day(r.timestamp[i], offset)
    if (out.date.at(-1) === d) {
      // today's live quote can repeat the last day
      for (const k of ['date', 'high', 'low', 'close', 'adj', 'volume']) out[k].pop()
    }
    out.date.push(d)
    out.close.push(q.close[i])
    out.adj.push(adj[i])
    out.high.push(Math.max(q.high[i] ?? q.close[i], q.close[i]))
    out.low.push(Math.min(q.low[i] || q.close[i], q.close[i]))
    out.volume.push(q.volume[i] ?? 0)
  }
  for (const e of Object.values(r.events?.dividends ?? {})) out.dividends.push([day(e.date, offset), e.amount])
  for (const e of Object.values(r.events?.splits ?? {}))
    if (e.numerator > 0 && e.denominator > 0) out.splits.push([day(e.date, offset), e.numerator / e.denominator])
  out.dividends.sort()
  out.splits.sort()
  return out
}

export async function fetchChart(symbol, from = '2000-01-01') {
  const p1 = Math.floor(Date.parse(from) / 1000),
    p2 = Math.floor(Date.now() / 1000)
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${p1}&period2=${p2}&interval=1d&events=div%2Csplits`
  return readChart(await getJson(url, { okMissing: true }))
}

export const save = (path, value) => {
  mkdirSync(path.slice(0, path.lastIndexOf('/')), { recursive: true })
  writeFileSync(path, gzipSync(JSON.stringify(value)))
}
export const load = path => (existsSync(path) ? JSON.parse(gunzipSync(readFileSync(path))) : undefined)

// Runs jobs a few at a time, starting no more than `perSecond` each second.
export async function pool(items, perSecond, workers, job) {
  let next = 0,
    slot = Date.now()
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (next < items.length) {
        const item = items[next++]
        slot = Math.max(Date.now(), slot + 1000 / perSecond)
        await sleep(slot - Date.now())
        await job(item)
      }
    }),
  )
}
