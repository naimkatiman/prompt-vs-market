import test from 'node:test'
import assert from 'node:assert/strict'
import { finalTicker, isMember, loadUniverse, parseCsv } from '../engine/universe.js'
import { readChart } from '../engine/yahoo.js'
import { readFacts, readReports, sector } from '../engine/sec.js'
import { Books, buildPanel, cleanSpikes, repairAdjusted } from '../engine/panel.js'
import { randomPlan, simulate, byMonth } from '../engine/simulate.js'
import { atr, ranks, random, rsi, sma, worstDrop } from '../engine/math.js'
import { luck, net, yearly } from '../engine/stats.js'
import { valueGap } from '../engine/rules/2-dcf.js'
import { advise } from '../engine/rules/3-risk.js'
import { raised } from '../engine/rules/7-dividend.js'
import { fakeMarket } from '../engine/fake.js'
import * as rules from '../engine/run.js'
import { check, fresh, guard } from '../engine/run.js'

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`)

test('csv with commas inside quotes', () => {
  assert.deepEqual(parseCsv('a,b\n"x, y",2\n'), [{ a: 'x, y', b: '2' }])
})
test('tickers follow their renames, and only later ones', () => {
  const r = [
    { date: '2013-01-01', from: 'A', to: 'B' },
    { date: '2020-01-01', from: 'B', to: 'C' },
    { date: '2009-01-01', from: 'C', to: 'Z' },
  ]
  assert.equal(finalTicker('A', '2013-01-01', r), 'C')
  assert.equal(finalTicker('B', '9999', r), 'B')
})
test('the member list holds about 500 names on any day', () => {
  const u = loadUniverse()
  for (const d of ['2012-01-03', '2018-06-01', '2026-12-21']) {
    const n = u.filter(m => isMember(m, d)).length
    assert.ok(n > 490 && n < 510, `${d}: ${n}`)
  }
})
test('Yahoo answers: gaps dropped, days in exchange time, splits and dividends kept', () => {
  const t = Date.parse('2024-06-03T13:30:00Z') / 1000
  const c = readChart({
    chart: {
      result: [
        {
          meta: { symbol: 'X', gmtoffset: -14400 },
          timestamp: [t, t + 86400, t + 2 * 86400],
          events: {
            splits: { 1: { date: t, numerator: 10, denominator: 1 } },
            dividends: { 1: { date: t, amount: 0.5 } },
          },
          indicators: {
            quote: [{ close: [10, null, 12], high: [11, null, 12], low: [9, null, 11], volume: [5, null, 6] }],
            adjclose: [{ adjclose: [9, null, 12] }],
          },
        },
      ],
    },
  })
  assert.deepEqual(c.date, ['2024-06-03', '2024-06-05'])
  assert.deepEqual(c.splits, [['2024-06-03', 10]])
  assert.deepEqual(c.dividends, [['2024-06-03', 0.5]])
  assert.equal(readChart({ chart: { result: null } }), null)
})
const fact = (start, end, val, filed, form = '10-K') => ({ start, end, val, filed, form })
test('accounts: yearly and quarterly figures are told apart', () => {
  const f = readFacts({
    facts: {
      'us-gaap': {
        EarningsPerShareDiluted: {
          units: {
            'USD/shares': [
              fact('2020-01-01', '2020-12-31', 4, '2021-02-01'),
              fact('2020-01-01', '2020-03-31', 1, '2020-05-01', '10-Q'),
              fact('2020-01-01', '2020-09-30', 2.5, '2020-11-01', '10-Q'),
            ],
          },
        },
      },
    },
  })
  assert.equal(f.eps.length, 1)
  assert.equal(f.epsQ.length, 1)
  assert.equal(f.eps9.length, 1)
})
test('accounts show only what was filed before the day, and the newest version by then', () => {
  const b = new Books({
    facts: {
      net: [
        ['2019-12-31', 10, '2020-02-10', 0],
        ['2020-12-31', 12, '2021-02-10', 0],
        ['2019-12-31', 9, '2021-02-10', 0],
      ],
    },
  })
  assert.equal(b.latest('net', '2020-02-10'), NaN)
  assert.equal(b.latest('net', '2020-02-11'), 10)
  assert.deepEqual(
    b.years('net', '2021-06-01', 2).map(x => x.value),
    [9, 12],
  )
  assert.equal(b.latest('net', '2023-06-01'), NaN, 'old accounts are not used')
})
test('a split after the filing restates shares and profit per share', () => {
  const b = new Books(
    { facts: { shares: [['2019-12-31', 100, '2020-02-10', 0]], eps: [['2019-12-31', 8, '2020-02-10', 0]] } },
    [
      ['2020-08-31', 4],
      ['2015-01-01', 7],
    ],
  )
  assert.equal(b.latest('shares', '2020-03-01'), 400)
  assert.equal(b.latest('eps', '2020-03-01'), 2)
})
test('the fourth quarter is the year minus nine months', () => {
  const b = new Books({
    facts: {
      eps: [['2020-12-31', 4, '2021-02-01', 0]],
      eps9: [['2020-09-30', 2.5, '2020-11-01', 0]],
      epsQ: [['2020-09-30', 1, '2020-11-01', 0]],
    },
  })
  assert.deepEqual(
    b.quarters('2021-03-01').map(x => x.value),
    [1, 1.5],
  )
  assert.equal(b.quarters('2021-01-15').length, 1)
})
test('only 8-K filings with results count as reports', () => {
  assert.deepEqual(
    readReports({
      form: ['8-K', '8-K', '10-Q'],
      items: ['2.02,9.01', '5.02', ''],
      filingDate: ['2024-01-25', '2024-02-01', '2024-02-02'],
      acceptanceDateTime: ['a', 'b', 'c'],
    }),
    [['2024-01-25', 'a']],
  )
})
test('sectors', () => {
  assert.equal(sector(6021), 'Financials')
  assert.equal(sector(7372), 'Technology')
  assert.equal(sector(2834), 'Health')
  assert.equal(sector(6798), 'Real estate')
  assert.equal(sector(0), 'Unknown')
})
test('indicators', () => {
  near(sma([1, 2, 3, 4], 2)[3], 3.5)
  assert.ok(rsi(Array.from({ length: 30 }, (_, i) => i + 1))[29] === 100)
  near(atr([11, 11, 11], [9, 9, 9], [10, 10, 10], 2)[2], 0.2)
  near(worstDrop([1, 2, 1, 3]), -0.5)
  assert.deepEqual(ranks([3, 1, NaN, 2]), [1, 0, 0, 0.5])
})

// Two stocks: A doubles on day 2, B halves on day 3
const line = (adj, last = adj.length - 1) => ({ id: String(adj), adj, close: adj, first: 0, last })
const tiny = { dates: ['2020-01-01', '2020-01-02', '2020-01-03', '2020-02-03'] }
const A = line([1, 1, 2, 2]),
  B = line([4, 4, 4, 2])
const flat = [1, 1, 1, 1]
test('simulator: growth, switching and costs by hand', () => {
  const plan = [
    {
      i: 0,
      sleeve: 0,
      target: [
        [A, 0.5],
        [B, 0.5],
      ],
    },
    { i: 2, sleeve: 0, target: [[B, 1]] },
  ]
  const r = simulate(tiny, plan, { from: 0, to: 3, idle: flat, cost: 0.01 })
  near(r.gross[2], 1.5)
  near(r.gross[3], 0.75)
  near(r.turn[0], 1)
  near(r.turn[2], (1 + 1) / 1.5) // sells 1.0 of A, buys 1.0 of B
  near(r.nav[3], 0.99 * 1.5 * (1 - 0.01 * (2 / 1.5)) * 0.5)
})
test('simulator: a decision can never use the price it trades at', () => {
  // Bought at the close of day 2, after A doubled: no gain
  near(simulate(tiny, [{ i: 2, sleeve: 0, target: [[A, 1]] }], { from: 0, to: 3, idle: flat, cost: 0 }).gross[3], 1)
})
test('simulator: a delisted stock turns into waiting money', () => {
  const gone = line([1, 3, NaN, NaN], 1)
  near(simulate(tiny, [{ i: 0, sleeve: 0, target: [[gone, 1]] }], { from: 0, to: 3, idle: flat, cost: 0 }).gross[3], 3)
})
test('simulator: single plays borrow from and return to the waiting money', () => {
  const r = simulate(
    tiny,
    [
      { i: 1, open: 0, stock: A, size: 0.5 },
      { i: 2, close: 0 },
    ],
    { from: 0, to: 3, idle: flat, cost: 0 },
  )
  near(r.gross[3], 1.5)
  near(r.turn[1], 0.5)
  near(r.turn[2], 1 / 1.5)
})
test('simulator: a stop leaves the rest alone', () => {
  const r = simulate(
    tiny,
    [
      {
        i: 0,
        sleeve: 0,
        target: [
          [A, 0.5],
          [B, 0.5],
        ],
      },
      { i: 2, sleeve: 0, drop: B },
    ],
    { from: 0, to: 3, idle: flat, cost: 0 },
  )
  near(r.gross[3], 1.5)
})
test('monthly sums give the same result as daily ones', () => {
  const f = fakeMarket({ stocks: 6, seed: 2, from: '2020-01-01', to: '2021-12-31' }),
    p = buildPanel(f),
    rng = random(1),
    plan = []
  for (let i = 5; i < 450; i += 40)
    plan.push({ i, sleeve: 0, target: p.stocks.filter(() => rng() < 0.6).map((s, _, l) => [s, 1 / l.length]) })
  const run = simulate(p, plan, { from: 5, to: 500, idle: p.dates.map(() => 1.0001), cost: 0.001 }),
    m = byMonth(p, 5, run)
  near(
    m.reduce((a, x) => a * x.growth, 1),
    run.gross.at(-1) / run.gross[0],
    1e-9,
  )
  near(
    net(m, 0.001).reduce((a, b) => a * b, 1),
    run.nav.at(-1),
    2e-4,
  ) // costs taken monthly instead of daily
})
test('random copies keep days, sizes and names that carry over', () => {
  const pool = Array.from({ length: 30 }, (_, k) => ({ k }))
  const plan = [
    {
      i: 1,
      sleeve: 0,
      target: [
        [pool[0], 0.5],
        [pool[1], 0.5],
      ],
    },
    {
      i: 2,
      sleeve: 0,
      target: [
        [pool[1], 0.5],
        [pool[2], 0.5],
      ],
    },
  ]
  const c = randomPlan(plan, () => pool, random(5))
  assert.equal(c[0].target[1][0], c[1].target[0][0])
  assert.notEqual(c[1].target[0][0], c[1].target[1][0])
  assert.deepEqual(
    c.map(x => x.i),
    [1, 2],
  )
})
test('bad price spikes are undone, real moves stay', () => {
  const s = { ...line([10, 10, 30, 10, 10, 20, 21]), high: [], low: [] }
  s.adj = [...s.adj]
  s.close = s.adj
  assert.equal(cleanSpikes(s), 1)
  assert.equal(s.adj[2], 10)
  assert.equal(s.adj[5], 20)
})
test('cash flow value by hand', () => {
  // No growth, no debt, 10% return, 2.5% forever fades in; check against a separate sum
  const x = { revenue: 100, growth: 0.025, margin: 0.1, beta: 1, cap: 100, debt: 0, cash: 0, rate: 0.05, multiple: 10 }
  let v = 0,
    f = 10
  for (let y = 1; y <= 5; y++) {
    f *= 1.025
    v += f / 1.1 ** y
  }
  v += ((f * 1.025) / 0.075 + f * 10) / 2 / 1.1 ** 5
  near(valueGap(x), v / 100, 1e-9)
})
test('risk advice adds up and respects both caps', () => {
  const w = advise(
    [0.5, 0.2, 0.1, 0.05, 0.05, 0.02, 0.02, 0.02, 0.02, 0.02],
    [1, 2, 1, 3, 1, 2, 1, 1, 2, 1],
    new Array(10).fill(0.3),
    ['a', 'a', 'a', 'a', 'b', 'c', 'd', 'e', 'f', 'g'],
    { cap: 0.15, sectorCap: 0.3 },
  )
  near(
    w.reduce((a, b) => a + b),
    1,
    1e-6,
  )
  assert.ok(Math.max(...w) <= 0.151, String(w))
  assert.ok(w[0] + w[1] + w[2] + w[3] <= 0.301)
})
test('dividend raises', () => {
  const q = (y, v) => ['02-10', '05-10', '08-10', '11-10'].map(m => [`${y}-${m}`, v])
  const up = { dividends: [...q(2018, 1), ...q(2019, 1.1), ...q(2020, 1.2)] },
    cut = { dividends: [...q(2018, 1), ...q(2019, 1.1), ...q(2020, 0.8)] }
  assert.equal(raised(up, '2020-12-31', 2), true)
  assert.equal(raised(cut, '2020-12-31', 2), false)
  assert.equal(raised(up, '2020-12-31', 5), false)
})
test('luck: noise is luck, and a big steady lead is not', () => {
  const rng = random(9),
    noise = () => Array.from({ length: 180 }, () => 0.03 * (rng() + rng() + rng() - 1.5))
  const l = luck([...Array.from({ length: 20 }, noise), noise().map(x => x + 0.03)], { draws: 2000 })
  assert.ok(l.at(-1).amongAll < 0.01)
  assert.ok(l.slice(0, 20).every(x => x.amongAll > 0.02))
  near(yearly([1.01, 1.01]), 1.01 ** 12 - 1)
})
test('no rule looks ahead: changing the future changes no past trade', { timeout: 120_000 }, () => {
  const f = fakeMarket({ stocks: 60, seed: 3 }),
    g = structuredClone(f),
    cut = '2020-06-30',
    rng = random(77)
  for (const c of Object.values(g.charts))
    c.date.forEach((d, i) => {
      if (d > cut) {
        const k = 0.5 + rng()
        for (const x of ['adj', 'close', 'high', 'low']) c[x][i] *= k
        c.volume[i] *= k
      }
    })
  for (const a of Object.values(g.accounts))
    for (const l of Object.values(a.facts)) for (const x of l) if (x[2] > cut) x[1] *= 0.5 + rng()
  const [p, q] = [f, g].map(m => buildPanel(m)),
    at = p.dates.findIndex(d => d > cut)
  const months = p.dates
    .map((d, i) => i)
    .filter(i => i > 3000 && p.dates[i + 1] && p.dates[i].slice(0, 7) !== p.dates[i + 1].slice(0, 7))
  const early = m =>
    m.plan
      .filter(x => x.i <= at)
      .map(x => [x.i, x.sleeve, x.close, x.drop?.id, x.stock?.id, x.target?.map(([s]) => s.id)])
  for (const [id, r] of Object.entries(rules.PICKERS))
    for (const [name, v] of Object.entries(r.variants)) {
      const [a, b] = [p, q].map(x => early(r.make(x, months, v, { from: months[0] + 1, to: p.dates.length - 1 })))
      assert.ok(a.length > 10, `${id} ${name} made only ${a.length} trades`)
      assert.deepEqual(a, b, `prompt ${id}, ${name}`)
    }
})
test('share counts filed in thousands or millions are put right, and hopeless ones dropped', () => {
  const b = shares =>
    new Books({
      facts: {
        shares: [['2019-12-31', shares, '2020-02-10', 0]],
        net: [['2019-12-31', 950e6, '2020-02-10', 0]],
        eps: [['2019-12-31', 5, '2020-02-10', 0]],
      },
    }).shareCount('2020-06-01')
  assert.equal(b(190e6), 190e6)
  assert.equal(b(190e3), 190e6)
  assert.equal(b(190), 190e6)
  assert.equal(b(190e9), 190e6)
  assert.ok(Number.isNaN(b(0.0001)))
})
test('a wrong dividend adjustment is replaced by price plus dividend', () => {
  const c = {
    date: ['a', 'b', 'c', 'd'],
    close: [10, 10, 10.4, 10.4],
    adj: [5, 5, 10.4, 10.4],
    dividends: [['b', 0.1]],
  }
  const r = repairAdjusted(c)
  assert.equal(r.fixed.length, 1)
  near(r.adj[2] / r.adj[1], 1.04)
  near(r.adj[1] / r.adj[0], 1)
  near(r.adj[3], 10.4)
  const spin = repairAdjusted({
    date: ['a', 'b'],
    close: [10, 10.4],
    adj: [6, 10.4],
    dividends: [['b', 4]],
    splits: [['b', 1.3]],
  })
  near(spin.adj[1] / spin.adj[0], 1.04)
  const special = repairAdjusted({
    date: ['a', 'b'],
    close: [10, 7],
    adj: [8.4, 7],
    dividends: [['b', 1.4]],
    splits: [['b', 0.5]],
  })
  assert.equal(special.fixed.length, 0)
})

test('nothing is saved when prices stopped, data went missing or a verdict changed by itself', () => {
  const dates = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'],
    spells = [['1996-01-02', '9999-12-31']]
  const panel = (late, end = 3) => ({
    dates,
    funds: { SPY: { last: end } },
    stocks: Array.from({ length: 10 }, (_, k) => ({ id: `S${k}`, spells, last: k < late ? 1 : 3 })),
  })
  assert.deepEqual(fresh(panel(3), '2026-12-26'), [])
  assert.match(fresh(panel(4), '2026-12-26').join(), /4 members have no recent price/)
  assert.match(fresh(panel(0, 1), '2026-12-26').join(), /SPY stops/)
  assert.match(fresh(panel(0), '2027-01-20').join(), /Prices stop/)
  const r = (verdict, priced = 495) => ({
    from: 'a',
    months: [1, 2],
    covered: [{ year: '2026', members: 500, priced, booked: 480 }],
    market: { yearly: 0.14, g: [1.01] },
    prompts: { 1: { verdict, g: [1.01], facts: { fewest: 10 } } },
  })
  assert.deepEqual(guard(r('behind'), r('behind')), [])
  assert.match(guard(r('beat'), r('behind')).join(), /went from behind to beat/)
  assert.match(guard(r('behind', 480), r('behind')).join(), /480 priced/)
})
test('a win and a loss both have to be more than luck', () => {
  const p = (yearly, x) => ({
      versus: 0.01,
      ...x,
      variants: [{ yearly, after: 0.2, luck: { amongAll: 0.01, trailing: 0.01 } }],
    }),
    spy = { yearly: 0.1, after: 0.1 }
  assert.equal(check(p(0.2), spy).verdict, 'beat')
  assert.equal(check(p(0.05), spy).verdict, 'lost')
  assert.equal(check(p(0.2, { versus: 0.2 }), spy).verdict, 'unproven')
  assert.equal(check(p(0.103, { versus: 0.2 }), spy).verdict, 'level')
  const q = p(0.05)
  q.variants[0].luck.trailing = 0.3
  assert.equal(check(q, spy).verdict, 'behind')
})
