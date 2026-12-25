// Company accounts from the US regulator's public files (SEC EDGAR), each number with the day it was filed,
// so a rule on any past day only sees what had been published by then.
import { getJson } from './yahoo.js'

const headers = { 'user-agent': 'research-script/1.0' }

export const CONCEPTS = {
  revenue: [
    'RevenueFromContractWithCustomerExcludingAssessedTax',
    'Revenues',
    'SalesRevenueNet',
    'RevenueFromContractWithCustomerIncludingAssessedTax',
    'SalesRevenueGoodsNet',
    'SalesRevenueServicesNet',
    'RevenuesNetOfInterestExpense',
  ],
  operating: [
    'OperatingIncomeLoss',
    'IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest',
    'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments',
  ],
  net: ['NetIncomeLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic', 'ProfitLoss'],
  cfo: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
  capex: [
    'PaymentsToAcquirePropertyPlantAndEquipment',
    'PaymentsToAcquireProductiveAssets',
    'PaymentsToAcquireOtherPropertyPlantAndEquipment',
    'PaymentsForCapitalImprovements',
    'PaymentsForConstructionInProcess',
    'PaymentsToExploreAndDevelopOilAndGasProperties',
    'PaymentsToAcquireOilAndGasPropertyAndEquipment',
    'PaymentsToAcquireOilAndGasProperty',
    'PaymentsToAcquireOtherProductiveAssets',
    'PaymentsToAcquireEquipmentOnLease',
  ],
  wear: [
    'DepreciationDepletionAndAmortization',
    'DepreciationAmortizationAndAccretionNet',
    'DepreciationAndAmortization',
    'Depreciation',
  ],
  rnd: ['ResearchAndDevelopmentExpense', 'ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost'],
  shares: ['WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfSharesOutstandingBasic'],
  equity: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  debtLong: ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations', 'LongTermDebt'],
  debtShort: [
    'LongTermDebtCurrent',
    'DebtCurrent',
    'LongTermDebtAndCapitalLeaseObligationsCurrent',
    'ShortTermBorrowings',
  ],
  cash: [
    'CashAndCashEquivalentsAtCarryingValue',
    'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents',
    'Cash',
  ],
  eps: ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted', 'EarningsPerShareBasic'],
}
const BALANCE = new Set(['equity', 'debtLong', 'debtShort', 'cash'])
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5

// Keeps only what the rules use: [period end, value, day filed]. Yearly for all, quarterly too for profit per share.
export function readFacts(json) {
  const gaap = json?.facts?.['us-gaap'] ?? {}
  const out = {}
  for (const [name, tags] of Object.entries(CONCEPTS)) {
    const year = [],
      quarter = [],
      nine = []
    tags.forEach((tag, order) => {
      for (const list of Object.values(gaap[tag]?.units ?? {}))
        for (const f of list) {
          if (!f.filed || !Number.isFinite(f.val)) continue
          if (BALANCE.has(name)) {
            if (/^10-K/.test(f.form)) year.push([f.end, f.val, f.filed, order])
            continue
          }
          if (!f.start) continue
          const n = days(f.start, f.end)
          if (n >= 349 && n <= 380 && /^10-K/.test(f.form)) year.push([f.end, f.val, f.filed, order])
          else if (name === 'eps' && n >= 80 && n <= 100) quarter.push([f.end, f.val, f.filed, order])
          else if (name === 'eps' && n >= 260 && n <= 285) nine.push([f.end, f.val, f.filed, order])
        }
    })
    if (year.length) out[name] = dedupe(year)
    if (quarter.length) out.epsQ = dedupe(quarter)
    if (nine.length) out.eps9 = dedupe(nine)
  }
  return out
}

function dedupe(list) {
  const seen = new Map()
  for (const f of list) {
    const key = f[0] + f[2] + f[3]
    seen.set(key, f)
  }
  return [...seen.values()].sort((a, b) => (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : a[0] < b[0] ? -1 : 1))
}

// The days a company published quarterly results: 8-K filings that carry item 2.02.
export function readReports(block) {
  const out = []
  for (let i = 0; i < (block?.form?.length ?? 0); i++) {
    if (block.form[i] === '8-K' && /\b2\.02\b/.test(block.items[i] ?? ''))
      out.push([block.filingDate[i], block.acceptanceDateTime[i] ?? ''])
  }
  return out
}

export async function fetchTickers() {
  const json = await getJson('https://www.sec.gov/files/company_tickers.json', { headers })
  return Object.fromEntries(Object.values(json).map(r => [r.ticker, r.cik_str]))
}

// Companies that got a new file number when they reorganised. Their older accounts sit under the old one.
export const BEFORE = {
  XOM: [34088],
  GOOGL: [1288776],
  GOOG: [1288776],
  DIS: [1001039],
  AVGO: [1649338, 1441634],
  CI: [701221],
  BLK: [1364742],
  APA: [6769],
  MDT: [64670],
  ETN: [31277],
  AON: [315293],
}
export const VERSION = 2 // raise it when readFacts keeps more, so saved files are fetched again

export async function fetchCompany(cik, older = []) {
  const now = await fetchOne(cik)
  for (const c of older) {
    const past = await fetchOne(c)
    now.older = [...(now.older ?? []), past.name]
    for (const [k, list] of Object.entries(past.facts))
      now.facts[k] = [...list, ...(now.facts[k] ?? [])].sort((a, b) =>
        a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : a[0] < b[0] ? -1 : 1,
      )
    now.reports = [...past.reports, ...now.reports].sort()
  }
  return { version: VERSION, ...now }
}
async function fetchOne(cik) {
  const id = String(cik).padStart(10, '0')
  const [facts, subs] = await Promise.all([
    getJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${id}.json`, { headers, okMissing: true }),
    getJson(`https://data.sec.gov/submissions/CIK${id}.json`, { headers, okMissing: true }),
  ])
  const reports = readReports(subs?.filings?.recent)
  for (const f of subs?.filings?.files ?? []) {
    if (f.filingTo < '2010-06-01') continue
    reports.push(
      ...readReports(await getJson(`https://data.sec.gov/submissions/${f.name}`, { headers, okMissing: true })),
    )
  }
  return { cik, sic: Number(subs?.sic) || 0, name: subs?.name ?? '', facts: readFacts(facts), reports: reports.sort() }
}

// Eleven broad groups from the regulator's industry codes. Close to the usual sectors, but not the official ones.
export function sector(sic) {
  const s = Number(sic) || 0
  if (!s) return 'Unknown'
  if (s === 7389) return 'Unknown' // "business services, other" holds card networks, shops and taxis alike
  const is = (...r) => r.some(([a, b]) => s >= a && s <= (b ?? a))
  if (is([1200, 1399], [2900, 2999], [4600, 4619], [5171, 5172], [6792])) return 'Energy'
  if (is([4900, 4999])) return 'Utilities'
  if (is([6500, 6599], [6798])) return 'Real estate'
  if (is([6000, 6499], [6700, 6799], [7320, 7323])) return 'Financials'
  if (is([2830, 2836], [3840, 3851], [5047], [5122], [5912], [6324], [8000, 8099], [8731, 8734], [3826]))
    return 'Health'
  if (is([3570, 3579], [3660, 3679], [3825, 3829], [7370, 7379], [3600, 3629], [3559], [5045], [5065]))
    return 'Technology'
  if (is([2710, 2799], [4800, 4899], [7310, 7319], [7800, 7999])) return 'Media and telecom'
  if (is([1000, 1099], [1400, 1499], [2600, 2699], [2800, 2829], [2850, 2899], [3200, 3399], [2400, 2499]))
    return 'Materials'
  if (is([2000, 2199], [2840, 2844], [5140, 5149], [5400, 5499], [5180, 5182], [5331])) return 'Staples'
  if (
    is(
      [2300, 2399],
      [2500, 2599],
      [3000, 3199],
      [3630, 3659],
      [3710, 3716],
      [3940, 3949],
      [5000, 5999],
      [7000, 7099],
      [7200, 7299],
      [7500, 7599],
      [1520, 1531],
      [3900, 3999],
      [2200, 2299],
      [8200, 8299],
      [4700, 4700],
    )
  )
    return 'Consumer'
  return 'Industrials'
}
