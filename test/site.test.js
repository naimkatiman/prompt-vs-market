import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { flatScale, money, path, pct, points, station, tilt, verdict } from '../site/shared.js'

const { prompts } = JSON.parse(readFileSync('data/prompts.json', 'utf8'))
test('a scale tips to the side with more money, by the same amount both ways, and never past its stop', () => {
  assert.ok(tilt(2, 1) > 0)
  assert.equal(tilt(1, 1), 0)
  assert.ok(Math.abs(tilt(2, 1) + tilt(1, 2)) < 1e-9)
  assert.ok(tilt(1000, 1) <= 15)
})
test('words for numbers', () => {
  assert.equal(money(1234.6), '$1,235')
  assert.equal(pct(-0.051), '-5.1%')
  assert.equal(points(0.01, 0), '1 percentage point')
  assert.deepEqual(path([1.1, 1], [1, 0], 0.01).map(Math.round), [10890, 10890])
})
test('every prompt says what it covers, and each note is a sentence', () => {
  assert.equal(prompts.length, 9)
  for (const p of prompts) {
    assert.ok(p.covers.length >= 6)
    for (const [, how, note] of p.covers) {
      assert.ok(['yes', 'part', 'no'].includes(how))
      if (note) assert.match(note, /\.$/)
      if (how === 'part') assert.ok(note)
    }
  }
})
test(
  'the saved results tell one story: verdicts follow from the numbers',
  { skip: !existsSync('data/results.json') },
  () => {
    const r = JSON.parse(readFileSync('data/results.json', 'utf8'))
    for (const info of prompts) {
      const s = station(info, r),
        v = verdict(info, r)
      assert.ok(s.mine.every(x => x > 0) && s.market.every(x => x > 0) && s.mine.length === s.labels.length)
      if (info.kind !== 'picks') continue
      const p = r.prompts[info.id]
      assert.equal(p.ahead, s.mine.at(-1) > s.market.at(-1), `prompt ${info.id}`)
      if (['lost', 'behind'].includes(v.key)) assert.ok(!p.ahead)
      if (v.key === 'even') assert.ok(p.ahead)
      assert.equal(v.key === 'beat', p.ahead && p.beatsRandom && p.held && p.beyondLuck)
      assert.equal(p.copies.length, r.randoms)
      assert.ok(Math.abs((s.mine.at(-1) / 10000) ** (12 / r.months.length) - 1 - p.yearly) < 5e-4)
    }
    assert.match(flatScale(3), /^<svg/)
  },
)
test('locked picks add up, and every answer is there', { skip: !existsSync('picks/index.json') }, () => {
  const { latest } = JSON.parse(readFileSync('picks/index.json', 'utf8')),
    lock = JSON.parse(readFileSync(`picks/${latest}.json`, 'utf8'))
  for (const b of lock.baskets) {
    assert.ok(Math.abs(b.stocks.reduce((a, [, w]) => a + w, 0) - 1) < 1e-3, b.id)
    assert.ok(existsSync(`picks/${latest}-answers/${b.answer}.md`))
  }
})
