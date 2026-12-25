// Refreshes the member list and the renames from fja05680/sp500 (MIT). Keeps the saved copy if anything looks wrong.
import { writeFileSync } from 'node:fs'
import { isMember, loadUniverse, parseCsv } from './universe.js'
const raw = 'https://raw.githubusercontent.com/fja05680/sp500/master/'
const get = async f => {
  const r = await fetch(raw + encodeURIComponent(f).replace(/%2F/g, '/'))
  if (!r.ok) throw new Error(`${r.status} for ${f}`)
  return r.text()
}
const [members, changes] = await Promise.all([get('S&P 500 Ticker Intervals.csv'), get('inputs/sp500_changes.csv')])
const renames = parseCsv(changes)
  .filter(r => r.reason === 'rename' && r.action === 'remove')
  .map(r => ({ date: r.date, from: r.ticker, to: r.related }))
  .sort((a, b) => (a.date < b.date ? -1 : 1))
const u = loadUniverse({ intervals: parseCsv(members), renames })
for (const d of ['2012-01-03', '2020-01-02', new Date().toISOString().slice(0, 10)]) {
  const n = u.filter(m => isMember(m, d)).length
  if (n < 490 || n > 512) throw new Error(`${n} members on ${d}`)
}
writeFileSync('data/members.csv', members)
writeFileSync('data/renames.json', JSON.stringify(renames, null, 0))
console.log(`${u.length} members since 2011`)
