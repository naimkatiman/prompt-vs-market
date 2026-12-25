// Tests the tester. In a made-up market where no rule has an edge, "beat the market" must almost never come out.
// With a planted edge, rules that read company accounts should do better than chance.
// node engine/selftest.js [seeds] [edge] [first seed] [save]
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fakeMarket } from './fake.js'
import { buildPanel } from './panel.js'
import { research } from './run.js'

const [seeds = 6, edge = 0, first = 1] = process.argv.slice(2, 5).map(Number)
const out = { seeds, edge, tests: 0, beatsRandom: 0, luckRuledOut: 0, verdicts: {}, leads: {} }
for (let seed = first; seed < first + seeds; seed++) {
  const f = fakeMarket({ seed, edge, stocks: 100 }),
    panel = buildPanel(f)
  panel.members = f.universe
  const r = research(panel, { randoms: 60, portfolios: 20, log: () => {} })
  for (const [id, p] of Object.entries(r.prompts)) {
    out.tests++
    out.beatsRandom += +p.checks.beatsRandom
    out.luckRuledOut += +p.checks.beyondLuck
    out.verdicts[p.checks.verdict] = (out.verdicts[p.checks.verdict] ?? 0) + 1
    ;(out.leads[id] ??= []).push(Number(((p.variants[0].yearly - r.market.yearly) * 100).toFixed(1)))
  }
}
console.log(JSON.stringify(out))
if (process.argv.includes('save')) {
  const all = existsSync('data/selftest.json') ? JSON.parse(readFileSync('data/selftest.json', 'utf8')) : []
  writeFileSync(
    'data/selftest.json',
    '[\n' + [...all.filter(x => x.edge !== edge), out].map(x => JSON.stringify(x)).join(',\n') + '\n]\n',
  )
}
// The check that runs with every change: false winners must stay rare
if (
  !edge &&
  ((out.verdicts.beat ?? 0) > Math.max(1, out.tests * 0.03) || out.beatsRandom > Math.max(3, out.tests * 0.15))
) {
  console.error('The tester finds winners where there are none.')
  process.exit(1)
}
