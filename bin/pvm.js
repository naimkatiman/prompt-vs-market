#!/usr/bin/env node
// npx github:naimkatiman/prompt-vs-market             the nine results
// npx github:naimkatiman/prompt-vs-market lock NVDA MSFT KO   lock your own picks today
// npx github:naimkatiman/prompt-vs-market score       how they did against the S&P 500
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fetchChart } from '../engine/yahoo.js'
import { getCharts, scoreLock } from '../engine/score.js'
import { money, pct, station, verdict } from '../site/shared.js'

const [cmd = 'results', ...rest] = process.argv.slice(2),
  MINE = 'my-picks.json'
const here = p => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'))
const say = console.log
const stamp = l =>
  createHash('sha256')
    .update(JSON.stringify([l.locked, l.baskets]))
    .digest('hex')
    .slice(0, 16)

if (cmd === 'results') {
  if (!existsSync(new URL('../data/results.json', import.meta.url))) {
    say('No results yet. Run: npm run download && npm run backtest')
    process.exit(0)
  }
  const r = here('data/results.json'),
    { prompts } = here('data/prompts.json')
  say(`\nPrompt vs Market   $10,000 from ${r.from} to ${r.to}, after trading costs\n`)
  for (const p of prompts) {
    const s = station(p, r)
    say(
      `  ${p.id}  ${p.short.padEnd(24)}${money(s.mine.at(-1)).padStart(9)}  against ${money(s.market.at(-1)).padStart(9)}  ${verdict(p, r).word}`,
    )
  }
  say(
    '\n  Prompt 3 shows $10,000 at the worst moment of a typical year. Prompt 5 is weighed against a 60/40 mix.\n  Fixed rules on past prices, not advice. Lock your own picks:  npx github:naimkatiman/prompt-vs-market lock NVDA KO\n',
  )
} else if (cmd === 'lock') {
  const tickers = [
    ...new Set(rest.flatMap(x => x.toUpperCase().split(/[\s,]+/)).filter(x => /^[A-Z][A-Z.-]{0,6}$/.test(x))),
  ]
  if (!tickers.length) {
    say('Name the stocks, like:  lock NVDA MSFT KO')
    process.exit(1)
  }
  const book = existsSync(MINE) ? JSON.parse(readFileSync(MINE, 'utf8')) : { locks: [] }
  for (const t of tickers)
    if (!(await fetchChart(t.replace('.', '-'), new Date(Date.now() - 15 * 864e5).toISOString().slice(0, 10)))) {
      say(`No prices for ${t}. Nothing was locked.`)
      process.exit(1)
    }
  const lock = {
    file: `lock-${book.locks.length + 1}`,
    locked: new Date().toISOString(),
    baskets: [{ id: 'mine', stocks: tickers.map(t => [t, 1 / tickers.length]) }],
  }
  lock.seal = stamp(lock)
  book.locks.push(lock)
  writeFileSync(MINE, JSON.stringify(book, null, 1))
  say(
    `Locked ${tickers.join(', ')} in equal parts, bought at the next close (a lock after 1 PM New York time waits a day).\nSeal ${lock.seal}. Post it somewhere public today and nobody can say you changed your picks.\nSaved in ${MINE}. Run "score" in this folder from tomorrow on.`,
  )
} else if (cmd === 'score') {
  if (!existsSync(MINE)) {
    say(`There is no ${MINE} here. Lock some picks first.`)
    process.exit(1)
  }
  const { locks } = JSON.parse(readFileSync(MINE, 'utf8'))
  for (const l of locks) {
    const from = new Date(Date.parse(l.locked) - 15 * 864e5).toISOString().slice(0, 10)
    const charts = await getCharts(['SPY', ...l.baskets[0].stocks.map(([x]) => x)], from)
    const s = scoreLock(l, charts),
      n = s.dates.length,
      names = l.baskets[0].stocks.map(([t]) => t).join(', ')
    if (stamp(l) !== l.seal) say(`\n${names}: THE SEAL IS BROKEN. This lock was changed after it was made.`)
    else if (n < 2)
      say(`\n${names}: locked ${l.locked.slice(0, 10)}. The first score comes a trading day after the first close.`)
    else {
      const a = s.baskets.mine.at(-1) - 1,
        b = s.market.at(-1) - 1
      say(
        `\n${names}, since ${s.start}: ${pct(a)}. S&P 500: ${pct(b)}. ${a > b ? 'Ahead' : 'Behind'} by ${pct(Math.abs(a - b))} after ${n - 1} trading days.${n < 250 ? ' Far too early to mean anything.' : ''}${Object.keys(s.gone).length ? ` No more prices for ${Object.keys(s.gone).join(', ')}, so that money waits as cash.` : ''}`,
      )
    }
  }
} else say('Commands: results, lock, score')
