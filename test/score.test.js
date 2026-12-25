import test from 'node:test'
import assert from 'node:assert/strict'
import { extend, firstDay, follow, scoreLock } from '../engine/score.js'

const dates = ['2026-12-24', '2026-12-28', '2026-12-29', '2026-12-30']
const c = adj => ({ date: dates, adj, close: adj })
test('a lock on a Saturday starts at Monday\'s close, and one made after a close waits a day', () => {
  assert.equal(firstDay(dates, '2026-12-26T10:00:00Z'), 1)
  assert.equal(firstDay(dates, '2026-12-28T21:30:00Z'), 2)
  assert.equal(firstDay(dates, '2027-01-05T00:00:00Z'), -1)
})
test('picks are bought once at the first close, with the trading cost', () => {
  const w = follow([['A', 0.5], ['B', 0.5]], { A: c([1, 2, 4, 4]), B: c([1, 1, 1, 2]) }, dates, 1)
  assert.ok(Math.abs(w[0] - 0.999) < 1e-9); assert.ok(Math.abs(w[2] - 0.999 * 2) < 1e-9)
})
test('money left out of stocks stays as it is', () => {
  assert.equal(follow([], {}, dates, 1).join(), '1,1,1')
})
test('saved days never change', () => {
  assert.deepEqual(extend([1, 1.1], [1, 1.2, 1.32]).map(x => +x.toFixed(6)), [1, 1.1, 1.21])
  const lock = { file: 'x', locked: '2026-12-26T10:00:00Z', baskets: [{ id: 'a', stocks: [['A', 1]], until: '2026-12-29' }] }
  const first = scoreLock(lock, { SPY: c([1, 1, 1, 1]), A: c([1, 1, 2, 3]) })
  assert.equal(first.baskets.a.length, 2, 'stops at its end date')
  const later = scoreLock(lock, { SPY: c([1, 1, 5, 1]), A: c([1, 1, 9, 3]) }, first)
  assert.deepEqual(later.baskets.a, first.baskets.a)
})
