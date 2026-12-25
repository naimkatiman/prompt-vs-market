// Made-up results so the page can be built and looked at before the first real run. Clearly marked as made up.
import { mkdirSync, writeFileSync } from 'node:fs'
import { fakeMarket } from '../engine/fake.js'
import { buildPanel } from '../engine/panel.js'
import { research, shrink } from '../engine/run.js'

const f = fakeMarket({ seed: 11, stocks: 140, edge: 0.05 }),
  panel = buildPanel(f)
panel.members = f.universe
mkdirSync('.cache', { recursive: true })
writeFileSync(
  '.cache/sample.json',
  JSON.stringify({
    sample: true,
    made: new Date().toISOString(),
    rules: '2026-12-25',
    spikes: 0,
    ...shrink(research(panel, { randoms: 200, portfolios: 100 })),
  }),
)
