// Writes the result table into the README, so it can't disagree with the data
import { readFileSync, writeFileSync } from 'node:fs'
import { money, station, verdict } from '../site/shared.js'
const r = JSON.parse(readFileSync('data/results.json', 'utf8')),
  { prompts } = JSON.parse(readFileSync('data/prompts.json', 'utf8'))
const cap = s => s[0].toUpperCase() + s.slice(1)
const rows = prompts.map(p => {
  const s = station(p, r)
  return `| ${p.id}. ${p.short} | ${money(s.mine.at(-1))} | ${money(s.market.at(-1))} (${s.otherShort}) | ${verdict(p, r).word} |`
})
const text = `## The results\n\nWhat $10,000 became from ${r.from} to ${r.to}, after trading costs:\n\n| Prompt | It made | Its opponent made | Verdict |\n|---|---:|---:|---|\n${rows.join('\n')}\n\nPrompt 3 shows $10,000 at the worst moment of a typical year, so a smaller fall is better.`
const old = readFileSync('README.md', 'utf8')
writeFileSync(
  'README.md',
  old.replace(/<!-- results -->[\s\S]*<!-- \/results -->/, `<!-- results -->\n${text}\n<!-- /results -->`),
)
