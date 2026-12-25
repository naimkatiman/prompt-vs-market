// Downloads prices and company accounts into .cache. About 1,500 requests, so it takes several minutes the first time.
import { loadUniverse } from './universe.js'
import { fetchChart, load, pool, save } from './yahoo.js'
import { BEFORE, VERSION, fetchCompany, fetchTickers } from './sec.js'

import { FUNDS } from './funds.js'
const today = new Date().toISOString().slice(0, 10)
const force = process.argv.includes('--force')
const universe = loadUniverse()
const symbols = [...FUNDS, ...universe.map(m => m.yahoo)]

let done = 0,
  missing = []
console.log(`Prices for ${symbols.length} names`)
await pool(symbols, 6, 6, async s => {
  const path = `.cache/prices/${s}.json.gz`
  const old = load(path)
  if (old !== undefined && !force && old?.on === today) {
    done++
    return
  }
  try {
    const chart = await fetchChart(s)
    if (!chart) missing.push(s)
    save(path, { on: today, chart })
  } catch (e) {
    missing.push(s)
    console.log(`  ${s}: ${e.message}`)
  }
  if (++done % 100 === 0) console.log(`  ${done} of ${symbols.length}`)
})
console.log(`No prices for ${missing.length}: ${missing.join(' ')}`)
if (missing.some(s => FUNDS.includes(s))) throw new Error('A fund or rate is missing, so nothing can be compared.')

console.log('Company accounts')
const ciks = await fetchTickers()
let accounts = 0
const none = []
await pool(
  universe.filter(m => load(`.cache/prices/${m.yahoo}.json.gz`)?.chart),
  4,
  4,
  async m => {
    const path = `.cache/accounts/${m.yahoo}.json.gz`
    const old = load(path)
    if (old?.version === VERSION && !force && Date.now() - Date.parse(old.on) < 6 * 864e5) {
      accounts++
      return
    }
    const cik = ciks[m.yahoo]
    if (!cik) {
      none.push(m.id)
      return
    }
    try {
      save(path, { on: today, ...(await fetchCompany(cik, BEFORE[m.id])) })
      if (++accounts % 100 === 0) console.log(`  ${accounts}`)
    } catch (e) {
      none.push(m.id)
      console.log(`  ${m.id}: ${e.message}`)
    }
  },
)
console.log(`Accounts for ${accounts}. None for ${none.length}: ${none.join(' ')}`)
