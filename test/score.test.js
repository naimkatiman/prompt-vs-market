import test from 'node:test'
import assert from 'node:assert/strict'
import { firstDay, scoreLock } from '../engine/score.js'

const dates = ['2026-12-24', '2026-12-28', '2026-12-29', '2026-12-30']
const c = (adj, d = dates) => ({ date: d, adj, close: adj })
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} is not ${b}`)
const lock = (stocks, more) => ({ file: 'x', locked: '2026-12-26T10:00:00Z', baskets: [{ id: 'a', stocks, ...more }] })

test('a lock counts from the next close it could not have known', () => {
  assert.equal(firstDay(dates, '2026-12-26T10:00:00Z'), 1, 'made on a Saturday')
  assert.equal(firstDay(dates, '2026-12-28T14:00:00Z'), 1, 'made before the close')
  assert.equal(firstDay(dates, '2026-12-28T21:30:00Z'), 2, 'made after the close')
  assert.equal(firstDay(dates, '2027-01-05T00:00:00Z'), -1)
  assert.equal(
    firstDay(['2026-07-01', '2026-07-02'], '2026-07-01T20:30:00Z'),
    1,
    'summer: 16:30 in New York is after the close',
  )
  assert.equal(firstDay(['2026-11-27', '2026-11-30'], '2026-11-27T19:00:00Z'), 1, 'a half day closes at 13:00')
})
test('picks are bought once at the first close, with the trading cost, and money left over waits', () => {
  const s = scoreLock(
    lock([
      ['A', 0.5],
      ['B', 0.5],
    ]),
    { SPY: c([1, 1, 1, 1]), A: c([1, 2, 4, 4]), B: c([1, 1, 1, 2]) },
  )
  near(s.baskets.a[0], 0.999)
  near(s.baskets.a[1], 0.999 * 1.5)
  near(s.baskets.a[2], 0.999 * 2)
  near(scoreLock(lock([['A', 0.5]]), { SPY: c([1, 1, 1, 1]), A: c([1, 1, 2, 2]) }).baskets.a[1], 0.5 + 0.999)
})
test('saved days never change, even when the source revises old prices', () => {
  const l = lock([['A', 1]], { until: '2026-12-29' }),
    first = scoreLock(l, { SPY: c([1, 1, 1, 1]), A: c([1, 1, 2, 3]) })
  assert.equal(first.baskets.a.length, 2, 'stops at its end date')
  assert.deepEqual(scoreLock(l, { SPY: c([1, 1, 5, 1]), A: c([1, 1, 9, 3]) }, first).baskets.a, first.baskets.a)
  const open = lock([['A', 1]]),
    two = scoreLock(open, { SPY: c([1, 1, 1], dates.slice(0, 3)), A: c([1, 1, 2], dates.slice(0, 3)) })
  const three = scoreLock(open, { SPY: c([2, 2, 2, 2]), A: c([0.5, 0.5, 1, 1.5]) }, two)
  assert.deepEqual(three.baskets.a.slice(0, 2), two.baskets.a)
  near(three.baskets.a[2], 0.999 * 3)
})
test('a late price is waited for, so its move is never lost', () => {
  const l = lock([['A', 1]]),
    late = scoreLock(l, { SPY: c([1, 1, 1], dates.slice(0, 3)), A: c([1, 1], dates.slice(0, 2)) })
  assert.equal(late.dates.length, 1, 'the day is not saved yet')
  near(scoreLock(l, { SPY: c([1, 1, 1, 1]), A: c([1, 1, 1.2, 1.2]) }, late).baskets.a.at(-1), 0.999 * 1.2)
})
test('a stock that disappears keeps its last worth and stops nobody else', () => {
  const d = Array.from({ length: 12 }, (_, i) => `2027-01-${String(i + 4).padStart(2, '0')}`),
    up = d.map((_, i) => 1 + i / 10)
  const l = {
    ...lock([
      ['A', 0.5],
      ['B', 0.5],
    ]),
    locked: '2027-01-03T10:00:00Z',
  }
  const s = scoreLock(l, { SPY: c(up, d), A: c(up, d), B: c([1, 1, 2], d.slice(0, 3)) })
  assert.equal(s.gone.B, d[2])
  assert.equal(s.dates.length, 12)
  near(s.baskets.a.at(-1), 0.999 * (0.5 * up[11] + 1))
  const without = scoreLock(l, { SPY: c(up, d), A: c(up, d), B: null }, s)
  assert.deepEqual(without.baskets.a, s.baskets.a)
})
test('holes in the S&P 500 stop the run instead of shifting days', () => {
  const l = lock([
      ['A', 1],
      ['B', 1],
    ]),
    all = { A: c([1, 1, 1, 1]), B: c([1, 1, 1, 1]) }
  assert.throws(
    () => scoreLock(l, { ...all, SPY: c([1, 1, 1], ['2026-12-24', '2026-12-28', '2026-12-30']) }),
    /no price on 2026-12-29/,
  )
  const saved = scoreLock(l, { ...all, SPY: c([1, 1, 1, 1]) })
  assert.throws(
    () => scoreLock(l, { ...all, SPY: c([1, 1, 1], ['2026-12-24', '2026-12-28', '2026-12-30']) }, saved),
    /missing/,
  )
})
