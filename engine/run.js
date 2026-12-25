// Runs all nine rules on real prices and writes data/results.json. Only results are saved, never prices.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { FUNDS } from './funds.js'
import { loadUniverse, isMember } from './universe.js'
import { load } from './yahoo.js'
import { buildPanel, cleanSpikes, eligible, monthEnds } from './panel.js'
import { byMonth, randomPlan, simulate } from './simulate.js'
import { luck, net, yearly } from './stats.js'
import { mean, median, random, worstDrop } from './math.js'
import * as r1 from './rules/1-screener.js'
import * as r2 from './rules/2-dcf.js'
import * as r3 from './rules/3-risk.js'
import * as r4 from './rules/4-earnings.js'
import * as r5 from './rules/5-portfolio.js'
import * as r6 from './rules/6-technical.js'
import * as r7 from './rules/7-dividend.js'
import * as r8 from './rules/8-moat.js'
import * as r9 from './rules/9-patterns.js'

export const PICKERS = { 1: r1, 2: r2, 4: r4, 6: r6, 7: r7, 8: r8, 9: r9 }
export const START = '2011-12-01',
  SPLIT = '2019-01',
  COST = 0.001
const round = (x, d = 5) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null)

export function research(
  panel,
  { randoms = 1000, start = START, split = SPLIT, cost = COST, portfolios = 1000, log = console.log } = {},
) {
  const lastDone = monthEnds(panel, start, '9999').at(-1) // the last month that is complete
  const months = monthEnds(panel, start, panel.dates[lastDone - 1])
  const from = months[0] + 1,
    to = lastDone
  const spy = panel.funds.SPY,
    bill = panel.funds['^IRX']
  const cash = panel.dates.map((_, i) => 1 + Math.max(0, bill.close[Math.max(0, i - 1)] || 0) / 100 / 252)
  const market = panel.dates.map((_, i) => (i ? spy.adj[i] / spy.adj[i - 1] : 1))
  const range = { from, to, cost }

  const single = fund => simulate(panel, [{ i: from, sleeve: 0, target: [[fund, 1]] }], { ...range, idle: cash })
  const spyRun = single(spy),
    rspRun = single(panel.funds.RSP)
  const spyMonths = byMonth(panel, from, spyRun)
  const names = spyMonths.map(m => m.month),
    cut = names.findIndex(m => m >= split)
  const spyNet = net(spyMonths, cost)
  const summary = run => {
    const m = byMonth(panel, from, run),
      g = net(m, cost)
    return {
      months: m,
      g,
      yearly: yearly(g),
      before: yearly(g.slice(0, cut)),
      after: yearly(g.slice(cut)),
      drop: worstDrop(run.nav),
      traded: mean(m.map(x => x.turn)) * 12,
    }
  }
  const spySum = summary(spyRun)

  const tries = [],
    prompts = {}
  for (const [id, rule] of Object.entries(PICKERS)) {
    prompts[id] = { variants: [] }
    for (const [name, params] of Object.entries(rule.variants)) {
      const made = rule.make(panel, months, params, { from, to })
      const sim = {
        ...range,
        idle: made.idle === 'market' ? market : cash,
        sleeves: made.sleeves,
        idleTrades: made.idle === 'market',
      }
      const run = simulate(panel, made.plan, sim),
        sum = summary(run)
      const lead = sum.g.map((x, i) => Math.log(x / spyNet[i]))
      tries.push({ id, name, lead })
      prompts[id].variants.push({ name, params, ...sum })
      if (name === 'main') {
        prompts[id].history = made.plan
          .filter(p => p.target)
          .map(p => [panel.dates[p.i], p.sleeve, p.target.map(([s]) => s.id).join(' ')])
        const paths = []
        for (let c = 0; c < randoms; c++)
          paths.push(
            net(
              byMonth(panel, from, simulate(panel, randomPlan(made.plan, made.poolAt, random(1000 * id + c)), sim)),
              cost,
            ),
          )
        const copies = paths.map(yearly).sort((a, b) => a - b)
        const worth = paths.map(g => {
          let v = 1
          return g.map(x => (v *= x))
        })
        // Is it ahead of the usual random copy by more than its own ups and downs explain? A plain rank isn't enough: a rule that
        // leans one way all the time, say towards calm stocks, lands far from the average copy by luck about one time in four.
        const usual = names.map((_, m) => mean(paths.map(g => Math.log(g[m]))))
        const versus = luck([sum.g.map((x, m) => Math.log(x) - usual[m])])[0]
        const typical = names.map((_, m) => median(worth.map(w => w[m]))) // the middle copy's worth, month by month
        const targets = made.plan.filter(p => p.target)
        Object.assign(prompts[id], {
          copies,
          typical,
          beats: copies.filter(x => x < sum.yearly).length / copies.length,
          versus: versus.alone,
          facts: {
            ...made.facts,
            picks: targets.length ? median(targets.map(p => p.target.length)) : null,
            fewest: targets.length ? Math.min(...targets.map(p => p.target.length)) : null,
            pool: median(made.plan.filter(p => !p.drop && p.close === undefined).map(p => made.poolAt(p.i).length)),
          },
        })
        if (id === '7') prompts[id].facts.cuts = r7.cuts(panel, made.plan, made.poolAt, to)
        if (id === '2') prompts[id].facts.verdicts = verdicts(panel, months, to)
      }
    }
    log(
      `prompt ${id}: ${(prompts[id].variants[0].yearly * 100).toFixed(1)}% a year against ${(spySum.yearly * 100).toFixed(1)}%, ahead of ${(prompts[id].beats * 100).toFixed(0)}% of random copies`,
    )
  }
  // How often would luck alone lead by this much, or trail by this much, when this many rules were tried?
  const odds = luck(tries.map(t => t.lead)),
    under = luck(tries.map(t => t.lead.map(x => -x)))
  tries.forEach((t, k) => {
    prompts[t.id].variants.find(v => v.name === t.name).luck = { ...odds[k], trailing: under[k].amongAll }
  })
  for (const p of Object.values(prompts)) p.checks = check(p, spySum)
  const splitDay = panel.dates.findIndex(d => d >= split)
  prompts[9].facts.repeats = r9.repeats(panel, from, splitDay, to)

  // Prompt 5 has its own opponent, and a longer test because its funds go back further
  const mixes = {}
  const long = monthEnds(panel, '2004-12-01', panel.dates[lastDone - 1])
  for (const [label, m] of [
    ['short', months],
    ['long', long],
  ]) {
    const f = m[0] + 1,
      opts = { from: f, to, idle: cash, cost }
    const go = p => {
      const run = simulate(panel, r5.make(panel, m, p).plan, opts),
        mm = byMonth(panel, f, run),
        g = net(mm, cost)
      return { months: mm, g, yearly: yearly(g), drop: worstDrop(run.nav), sharpe: sharpe(g, panel, f, cash) }
    }
    const plain = go(r5.plain),
      all = Object.entries(r5.variants).map(([name, p]) => ({ name, params: p, ...go(p) }))
    mixes[label] = { from: panel.dates[f], plain, all, spy: summaryLong(panel, spy, opts, cash) }
  }
  const risk = Object.entries(r3.variants).map(([name, p]) => ({
    name,
    params: p,
    years: r3.test(panel, months, p, { count: name === 'main' ? portfolios : Math.min(portfolios, 300) }),
  }))

  // How kind is our stock list? Hold every member we have prices for, equally, against the fund that holds the real list equally.
  const everyone = simulate(
    panel,
    months
      .filter((_, k) => k % 3 === 0)
      .map(i => {
        const l = eligible(panel, i, 1)
        return { i: i + 1, sleeve: 0, target: l.map(s => [s, 1 / l.length]) }
      }),
    { ...range, idle: cash, cost: 0 },
  )
  // How many of the real members we can see each year, on 1 July or on the last tested day if that is earlier
  const covered = yearsOf(names).map(y => {
    const d = `${y}-07-01` < panel.dates[to] ? `${y}-07-01` : panel.dates[to]
    const priced = panel.stocks.filter(s => isMember(s, d) && panel.dates[s.first] <= d && panel.dates[s.last] >= d)
    return {
      year: y,
      on: d,
      members: panel.members?.filter(m => isMember(m, d)).length ?? 0,
      priced: priced.length,
      booked: priced.filter(s => s.books?.latest('net', d) > -Infinity).length,
    }
  })
  return {
    from: panel.dates[from],
    to: panel.dates[to],
    split,
    cost,
    tries: tries.length,
    randoms,
    monthNames: names,
    market: spySum,
    equal: {
      list: yearly(byMonth(panel, from, everyone).map(m => m.growth)),
      fund: yearly(byMonth(panel, from, rspRun).map(m => m.growth)),
    },
    covered,
    prompts,
    mixes,
    risk,
  }
}

function summaryLong(panel, fund, opts, cash) {
  const run = simulate(panel, [{ i: opts.from, sleeve: 0, target: [[fund, 1]] }], opts),
    m = byMonth(panel, opts.from, run),
    g = net(m, opts.cost)
  return { months: m, yearly: yearly(g), drop: worstDrop(run.nav), sharpe: sharpe(g, panel, opts.from, cash) }
}
function sharpe(g, panel, from, cash) {
  const free = []
  let acc = 1
  for (let i = from + 1; i < panel.dates.length && free.length < g.length; i++) {
    acc *= cash[i]
    if (panel.dates[i].slice(0, 7) !== panel.dates[i + 1]?.slice(0, 7)) {
      free.push(acc)
      acc = 1
    }
  }
  const x = g.map((v, i) => v - free[i]),
    m = mean(x)
  return (m / Math.sqrt(mean(x.map(v => (v - m) ** 2)))) * Math.sqrt(12)
}
const yearsOf = names => [...new Set(names.map(m => m.slice(0, 4)))]

// Do stocks the valuation calls cheap go on to beat the ones it calls dear? Average lead over the next year, by fifth.
function verdicts(panel, months, to) {
  const fifths = [[], [], [], [], []]
  for (const i of months.filter((_, k) => k % 12 === 0)) {
    if (i + 253 > to) break
    const rows = r2.appraise(panel, i).sort((a, b) => a.gap - b.gap)
    rows.forEach((x, k) => {
      const j = Math.min(x.s.last, i + 253)
      fifths[Math.min(4, Math.floor((k * 5) / rows.length))].push(
        x.s.adj[j] / x.s.adj[i + 1] - panel.funds.SPY.adj[i + 253] / panel.funds.SPY.adj[i + 1],
      )
    })
  }
  return fifths.map(mean)
}

// The four questions every stock-picking prompt has to answer. Losing is held to the same standard as winning:
// "lost" also has to be more than luck. A gap under half a point a year is called level.
export const LEVEL = 0.005
export function check(p, spy) {
  const v = p.variants[0],
    gap = v.yearly - spy.yearly
  const c = {
    ahead: gap > 0,
    beatsRandom: p.versus <= 0.05,
    beyondLuck: v.luck.amongAll <= 0.05,
    held: v.after > spy.after,
  }
  const verdict = Object.values(c).every(Boolean)
    ? 'beat'
    : Math.abs(gap) < LEVEL
      ? 'level'
      : c.ahead
        ? 'unproven'
        : v.luck.trailing <= 0.05
          ? 'lost'
          : 'behind'
  return { ...c, verdict }
}

// Small enough for the website: five decimals, and one line per month
export function shrink(r) {
  const months = m => ({ g: m.map(x => round(x.growth)), t: m.map(x => round(x.turn, 4)) })
  const v = x => ({
    name: x.name,
    yearly: round(x.yearly),
    before: round(x.before),
    after: round(x.after),
    drop: round(x.drop, 4),
    traded: round(x.traded, 2),
    luck: x.luck && {
      alone: round(x.luck.alone, 4),
      amongAll: round(x.luck.amongAll, 4),
      trailing: round(x.luck.trailing, 4),
      needed: round(x.luck.needed, 4),
    },
  })
  const deep = x => JSON.parse(JSON.stringify(x, (_, y) => (typeof y === 'number' ? round(y) : y)))
  return {
    from: r.from,
    to: r.to,
    split: r.split,
    cost: r.cost,
    tries: r.tries,
    randoms: r.randoms,
    months: r.monthNames,
    market: { ...v({ ...r.market, name: 'S&P 500 fund (SPY)' }), ...months(r.market.months) },
    equal: deep(r.equal),
    covered: r.covered,
    prompts: Object.fromEntries(
      Object.entries(r.prompts).map(([id, p]) => [
        id,
        {
          ...p.checks,
          ...v(p.variants[0]),
          ...months(p.variants[0].months),
          beats: round(p.beats, 4),
          versus: round(p.versus, 4),
          copies: p.copies.map(x => round(x, 4)),
          typical: p.typical.map(x => round(x, 4)),
          facts: deep(p.facts),
          variants: p.variants.slice(1).map(v),
        },
      ]),
    ),
    portfolio: Object.fromEntries(
      Object.entries(r.mixes).map(([k, m]) => {
        const w = x => ({ name: x.name, yearly: round(x.yearly), drop: round(x.drop, 4), sharpe: round(x.sharpe, 3) })
        return [
          k,
          {
            from: m.from,
            plain: { ...w({ ...m.plain, name: '60% US stocks, 40% US bonds' }), ...months(m.plain.months) },
            main: { ...w(m.all[0]), ...months(m.all[0].months) },
            variants: m.all.slice(1).map(w),
            spy: w({ ...m.spy, name: 'S&P 500 fund (SPY)' }),
          },
        ]
      }),
    ),
    risk: r.risk.map(x => ({ name: x.name, years: deep(x.years) })),
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const universe = loadUniverse(),
    charts = {},
    accounts = {}
  for (const s of [...FUNDS, ...universe.map(m => m.yahoo)]) {
    charts[s] = load(`.cache/prices/${s}.json.gz`)?.chart ?? null
    const a = load(`.cache/accounts/${s}.json.gz`)
    if (a) accounts[s] = a
  }
  const panel = buildPanel({ universe, charts, accounts })
  panel.members = universe
  const spikes = panel.stocks.map(s => [s.id, cleanSpikes(s)]).filter(x => x[1])
  const jumps = panel.stocks.flatMap(s => {
    const o = []
    for (let i = Math.max(s.first + 1, panel.at.get('2012-01-03')); i <= s.last; i++) {
      const r = s.adj[i] / s.adj[i - 1]
      if (r > 1.6 || r < 0.5)
        o.push(
          `${s.id} ${panel.dates[i]} x${r.toFixed(2)} (price x${(s.close[i] / s.close[i - 1]).toFixed(2)}, ${s.close[i - 1].toFixed(1)} to ${s.close[i].toFixed(1)})`,
        )
    }
    return o
  })
  console.log(
    `${panel.stocks.length} stocks with prices, ${panel.stocks.filter(s => s.books).length} with accounts, to ${panel.dates.at(-1)}`,
  )
  console.log(
    `Dividend adjustments put right: ${panel.stocks.flatMap(s => s.repaired.filter(x => x[0] > '2011-01-01').map(([d, a, b]) => `${s.id} ${d} x${a.toFixed(2)}->x${b.toFixed(2)}`)).join(', ') || 'none'}`,
  )
  console.log(`Undone price spikes flattened: ${spikes.map(x => x.join(':')).join(' ') || 'none'}`)
  console.log(`Big one-day moves kept: ${jumps.join(', ') || 'none'}`)
  const saved = existsSync('data/results.json') ? JSON.parse(readFileSync('data/results.json', 'utf8')) : null
  const full = research(panel),
    result = shrink(full)
  const problems = [...fresh(panel), ...guard(result, process.env.GITHUB_EVENT_NAME === 'schedule' ? saved : null)]
  if (problems.length) {
    console.error(problems.join('\n'))
    process.exit(1)
  }
  const info = JSON.parse(readFileSync('data/prompts.json', 'utf8'))
  writeFileSync(
    'data/results.json',
    JSON.stringify({ made: new Date().toISOString(), rules: info.rulesFixed, spikes: spikes.length, ...result }),
  )
  // What each yearly or monthly rule held, so anyone can check a pick by hand
  writeFileSync(
    'data/picks-history.json',
    '{\n' +
      Object.entries(full.prompts)
        .filter(([, p]) => p.history.length)
        .map(([id, p]) => `"${id}": [\n${p.history.map(x => JSON.stringify(x)).join(',\n')}\n]`)
        .join(',\n') +
      '\n}\n',
  )
  // Every saved run is noted, so a rule changed after its first result can't hide
  const runs = existsSync('data/runs.json') ? JSON.parse(readFileSync('data/runs.json', 'utf8')) : []
  runs.push({
    made: new Date().toISOString(),
    code: process.env.GITHUB_SHA?.slice(0, 10) ?? 'local',
    to: result.to,
    market: round(result.market.yearly, 4),
    prompts: Object.fromEntries(Object.entries(result.prompts).map(([id, p]) => [id, [p.verdict, round(p.yearly, 4)]])),
  })
  writeFileSync('data/runs.json', '[\n' + runs.map(x => JSON.stringify(x)).join(',\n') + '\n]\n')
  console.log('Saved data/results.json')
}

// A price list that stopped is worse than one that is missing: the rule would hold a stock that never moves.
export function fresh(panel, today = new Date().toISOString().slice(0, 10)) {
  const bad = [],
    n = panel.dates.length - 1,
    end = panel.dates[n]
  if (Date.parse(today) - Date.parse(end) > 6 * 864e5) bad.push(`Prices stop at ${end}.`)
  for (const [k, f] of Object.entries(panel.funds))
    if (f.last < n - 1) bad.push(`${k} stops at ${panel.dates[f.last]}.`)
  const late = panel.stocks.filter(s => isMember(s, end) && s.last < n - 1).map(s => s.id)
  if (late.length > 3) bad.push(`${late.length} members have no recent price: ${late.join(' ')}`)
  return bad
}

// Nothing is saved when the numbers can't be right. The monthly run also compares itself with the last saved result:
// if a verdict changes or data went missing, it stops and a person has to look before anything is published.
export function guard(r, old) {
  const bad = []
  if (old) {
    if (r.from !== old.from) bad.push(`The test now starts on ${r.from}, not ${old.from}.`)
    if (r.months.length < old.months.length) bad.push('There are fewer months than last time.')
    r.covered.forEach((c, k) => {
      const o = old.covered[k]
      if (o && (c.priced < o.priced - 3 || c.booked < o.booked - 5))
        bad.push(`${c.year}: ${c.priced} priced and ${c.booked} with accounts, last time ${o.priced} and ${o.booked}.`)
    })
    for (const [id, p] of Object.entries(r.prompts))
      if (p.verdict !== old.prompts[id].verdict)
        bad.push(
          `Prompt ${id} went from ${old.prompts[id].verdict} to ${p.verdict}. Check it, then start the job by hand to accept it.`,
        )
  }
  const recent = r.covered.at(-1)
  if (recent.priced < 0.93 * recent.members)
    bad.push(`Prices for only ${recent.priced} of ${recent.members} members this year.`)
  if (recent.booked < 0.85 * recent.members)
    bad.push(`Accounts for only ${recent.booked} of ${recent.members} members this year.`)
  if (r.market.yearly < 0.05 || r.market.yearly > 0.25)
    bad.push(`The S&P 500 shows ${r.market.yearly} a year, which can't be right.`)
  if (r.market.g.some(g => g < 0.8 || g > 1.2)) bad.push('The S&P 500 has an impossible month.')
  for (const [id, p] of Object.entries(r.prompts)) {
    if (p.g.some(g => !(g > 0.4 && g < 1.8))) bad.push(`Prompt ${id} has an impossible month.`)
    if (p.facts.fewest !== null && p.facts.fewest < 3)
      bad.push(`Prompt ${id} found only ${p.facts.fewest} stocks on some date.`)
  }
  return bad
}
