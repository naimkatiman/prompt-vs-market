// Prints what a person would check by eye: company names that don't match, share counts that don't add up, and the picks.
import { FUNDS } from './funds.js'
import { isMember, loadUniverse } from './universe.js'
import { load } from './yahoo.js'
import { buildPanel, cleanSpikes, marketCap, monthEnds } from './panel.js'
import { appraise } from './rules/2-dcf.js'
import { START } from './run.js'

const universe = loadUniverse(), charts = {}, accounts = {}, names = {}
for (const s of [...FUNDS, ...universe.map(m => m.yahoo)]) {
  charts[s] = load(`.cache/prices/${s}.json.gz`)?.chart ?? null
  names[s] = charts[s]?.name
  const a = load(`.cache/accounts/${s}.json.gz`)
  if (a) accounts[s] = a
}
const panel = buildPanel({ universe, charts, accounts })
panel.stocks.forEach(cleanSpikes)
const plain = s => new Set(String(s).toLowerCase().replace(/&amp;/g, '&').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !['inc', 'corp', 'the', 'company', 'group', 'holdings', 'plc', 'ltd', 'international', 'corporation', 'incorporated', 'and', 'technologies', 'financial', 'energy', 'global', 'industries', 'class'].includes(w)))
console.log('NAMES THAT SHARE NO WORD (member list | price source | accounts)')
for (const s of panel.stocks) {
  const a = plain(s.name), b = plain(names[s.yahoo]), c = plain(accounts[s.yahoo]?.name)
  if (![...a].some(w => b.has(w)) || (c.size && ![...a].some(w => c.has(w)))) console.log(`${s.id} | ${s.name} | ${names[s.yahoo]} | ${accounts[s.yahoo]?.name} | ${s.spells.map(x => x.join('..')).join(' ')} | first ${panel.dates[s.first]} last ${panel.dates[s.last]}`)
}
console.log('SHARES THAT DO NOT MATCH PROFIT / PROFIT PER SHARE')
for (const m of monthEnds(panel, START, '2026-11-01').filter((_, k) => k % 12 === 0)) {
  const d = panel.dates[m]
  for (const s of panel.stocks) {
    if (!s.books || !isMember(s, d)) continue
    const n = s.books.latest('shares', d), x = s.books.latest('net', d) / s.books.latest('eps', d)
    if (n > 0 && x > 0 && (n / x > 1.6 || n / x < 0.62)) console.log(`${d} ${s.id} shares ${(n / 1e6).toFixed(1)}M, implied ${(x / 1e6).toFixed(1)}M`)
  }
}
console.log('MOST UNDERVALUED')
for (const m of monthEnds(panel, START, '2026-11-01').filter((_, k) => k % 12 === 0)) {
  const rows = appraise(panel, m).sort((a, b) => b.gap - a.gap).slice(0, 20)
  console.log(panel.dates[m], rows.map(x => `${x.s.id} ${x.gap.toFixed(1)}x $${(x.cap / 1e9).toFixed(0)}B`).join(', '))
}
