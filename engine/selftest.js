// Tests the tester. In a made-up market where no rule has an edge, a rule should pass about as rarely as the test promises,
// and its rank among random copies should be spread evenly. With a planted edge, the rules that read accounts should find it.
// node engine/selftest.js [seeds] [edge]
import { fakeMarket } from './fake.js'
import { buildPanel } from './panel.js'
import { research } from './run.js'

const [seeds = 6, edge = 0, first = 1] = process.argv.slice(2).map(Number)
const out = { ranks: {}, passed: 0, verdicts: {}, tests: 0 }
for (let seed = first; seed < first + seeds; seed++) {
  const f = fakeMarket({ seed, edge, stocks: 100 }), panel = buildPanel(f)
  panel.members = f.universe
  const r = research(panel, { randoms: 60, portfolios: 20, log: () => {} })
  for (const [id, p] of Object.entries(r.prompts)) {
    ;(out.ranks[id] ??= []).push(Math.round(p.beats * 100))
    out.tests++
    out.verdicts[p.checks.verdict] = (out.verdicts[p.checks.verdict] ?? 0) + 1
    if (p.variants.some(v => v.luck.amongAll <= 0.05)) out.passed++
  }
}
console.log(JSON.stringify({ seeds, edge, ...out }))
