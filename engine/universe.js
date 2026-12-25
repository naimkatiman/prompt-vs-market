// Who was in the S&P 500 on each day, from data/members.csv (fja05680/sp500, MIT).
import { readFileSync } from 'node:fs'

const root = new URL('../data/', import.meta.url)

export function parseCsv(text) {
  const rows = []
  let row = [],
    cell = '',
    quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(cell)
      cell = ''
    } else if (c === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else if (c !== '\r') cell += c
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  const head = rows.shift()
  return rows.filter(r => r.length === head.length).map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])))
}

// Yahoo files a company's whole history under its ticker of today, so follow the renames forward.
export function finalTicker(ticker, date, renames) {
  let now = ticker,
    at = date
  for (let hop = 0; hop < 12; hop++) {
    const next = renames.find(r => r.from === now && r.date >= at)
    if (!next) return now
    now = next.to
    at = next.date
  }
  return now
}

export function loadUniverse({ from = '2011-12-01', intervals, renames } = {}) {
  intervals ??= parseCsv(readFileSync(new URL('members.csv', root), 'utf8'))
  renames ??= JSON.parse(readFileSync(new URL('renames.json', root), 'utf8'))
  const members = new Map()
  for (const r of intervals) {
    if (r.end_date && r.end_date <= from) continue
    const id = finalTicker(r.ticker, r.end_date || '9999', renames)
    if (!members.has(id)) members.set(id, { id, yahoo: id.replace('.', '-'), name: r.company, spells: [] })
    const m = members.get(id)
    m.spells.push([r.start_date, r.end_date || '9999-12-31'])
    if (!r.end_date) m.name = r.company
  }
  return [...members.values()].sort((a, b) => (a.id < b.id ? -1 : 1))
}

// The usual sector of today's members (data/sectors.csv). Earlier members fall back on the regulator's industry code.
export const SECTORS = Object.fromEntries(
  parseCsv(readFileSync(new URL('sectors.csv', root), 'utf8')).map(r => [r.ticker, r.sector]),
)

export const isMember = (m, date) => m.spells.some(([a, b]) => a <= date && date < b)
