// A made-up market for tests: random prices, made-up accounts, and an optional planted edge the rules should find.
import { random } from './math.js'

const normal = rng => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng())

export function fakeMarket({ stocks = 150, from = '2000-01-03', to = '2026-12-24', seed = 1, edge = 0 } = {}) {
  const rng = random(seed),
    dates = []
  for (let t = Date.parse(from); t <= Date.parse(to); t += 864e5) {
    const w = new Date(t).getUTCDay()
    if (w && w < 6) dates.push(new Date(t).toISOString().slice(0, 10))
  }
  const n = dates.length,
    sics = [2911, 4911, 6021, 2834, 7372, 4813, 2821, 2080, 5311, 3531]
  const factor = Array.from({ length: n }, () => 0.00035 + 0.01 * normal(rng))
  const chart = (symbol, moves, vol = 0.008) => {
    const c = { symbol, date: dates, high: [], low: [], close: [], adj: [], volume: [], dividends: [], splits: [] }
    let p = 50
    for (let i = 0; i < n; i++) {
      p *= Math.exp(moves(i))
      c.close.push(p)
      c.adj.push(p)
      c.high.push(p * (1 + vol * rng()))
      c.low.push(p * (1 - vol * rng()))
      c.volume.push(1e6 * (0.5 + rng()))
    }
    return c
  }
  const charts = {},
    accounts = {},
    universe = []
  charts.SPY = chart('SPY', i => factor[i])
  charts.RSP = chart('RSP', i => factor[i] + 0.001 * normal(rng))
  for (const [f, m, v] of [
    ['EFA', 0.0002, 0.011],
    ['AGG', 0.0001, 0.003],
    ['GLD', 0.0002, 0.01],
    ['VNQ', 0.0003, 0.013],
  ])
    charts[f] = chart(f, () => m + v * normal(rng))
  for (const [f, v] of [
    ['^IRX', 2],
    ['^TNX', 3.5],
  ])
    charts[f] = {
      symbol: f,
      date: dates,
      high: dates.map(() => v),
      low: dates.map(() => v),
      close: dates.map(() => v),
      adj: dates.map(() => v),
      volume: dates.map(() => 0),
      dividends: [],
      splits: [],
    }
  for (let k = 0; k < stocks; k++) {
    const id = `S${String(k).padStart(3, '0')}`,
      b = 0.6 + 0.8 * rng(),
      good = rng(),
      growth = -0.02 + 0.14 * rng(),
      shares = 1e9,
      margin = 0.05 + 0.25 * rng()
    // Fair price would follow profits. A planted edge lifts companies whose accounts look good.
    charts[id] = chart(
      id,
      i => 0.00012 + b * (factor[i] - 0.00035) + (edge * (good - 0.5)) / 252 + 0.015 * normal(rng) + 0.00012,
    )
    const facts = Object.fromEntries(
        [
          'revenue',
          'operating',
          'net',
          'cfo',
          'capex',
          'rnd',
          'shares',
          'equity',
          'debtLong',
          'cash',
          'eps',
          'epsQ',
          'eps9',
        ].map(x => [x, []]),
      ),
      reports = []
    let sales = 2e10 * (0.5 + good)
    for (let y = 2006; y < 2026; y++) {
      sales *= 1 + growth + 0.05 * normal(rng)
      const end = `${y}-12-31`,
        filed = `${y + 1}-02-15`,
        net = sales * margin * (0.5 + good)
      const put = (c, v) => facts[c].push([end, v, filed, 0])
      put('revenue', sales)
      put('operating', net * 1.4)
      put('net', net)
      put('cfo', net * 1.3)
      put('capex', net * 0.3)
      put('rnd', sales * 0.05 * rng())
      put('shares', shares)
      put('equity', sales * 0.5)
      put('debtLong', sales * 0.3 * rng())
      put('cash', sales * 0.1)
      put('eps', net / shares)
      ;[
        ['03-31', '04-25'],
        ['06-30', '07-25'],
        ['09-30', '10-25'],
      ].forEach(([e, f]) => {
        facts.epsQ.push([`${y}-${e}`, (net / shares / 4) * (1 + 0.1 * normal(rng)), `${y}-${f}`, 0])
        reports.push([`${y}-${f}`, ''])
      })
      facts.eps9.push([`${y}-09-30`, (net / shares) * 0.75, `${y}-10-25`, 0])
      reports.push([`${y + 1}-01-28`, ''])
    }
    for (const c of Object.values(facts)) c.sort((a, z) => (a[2] < z[2] ? -1 : 1))
    if (rng() < 0.6) {
      let d = 0.2 + 0.3 * rng()
      const up = rng() < 0.7 ? 1.06 : 0.99
      for (let y = 2000; y <= 2026; y++) {
        d *= up
        for (const m of ['03-10', '06-10', '09-10', '12-10']) charts[id].dividends.push([`${y}-${m}`, d / 4])
      }
    }
    accounts[id] = { sic: sics[k % sics.length], facts, reports: reports.sort() }
    universe.push({ id, yahoo: id, name: `Made-up company ${k}`, spells: [['1996-01-02', '9999-12-31']] })
  }
  return { universe, charts, accounts }
}
