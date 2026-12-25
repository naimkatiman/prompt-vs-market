import { mean, random, std } from './math.js'

// Net growth per month at a trading cost: the same sum the website does when you move its cost dial.
export const net = (months, cost) => months.map(m => m.growth * (1 - cost * m.turn))
export const yearly = growth => growth.reduce((a, b) => a * b, 1) ** (12 / growth.length) - 1

// How often would luck alone do this well, when this many rules were tried?
// Lead over the opponent each month, in logs. Twelve-month blocks of history are redrawn with every rule's true lead set to zero,
// and the best score of all rules is noted each time (White's reality check, with each lead measured against its own noise).
export function luck(leads, { draws = 10_000, block = 12, seed = 11 } = {}) {
  const n = leads[0].length,
    rng = random(seed)
  const mu = leads.map(mean),
    centred = leads.map((l, k) => Float64Array.from(l, x => x - mu[k]))
  // Noise of a mean when neighbouring months move together
  const noise = centred.map(l => {
    let v = 0
    for (let i = 0; i < n; i++) v += l[i] ** 2
    for (let g = 1; g < block; g++) {
      let c = 0
      for (let i = g; i < n; i++) c += l[i] * l[i - g]
      v += 2 * (1 - g / block) * c
    }
    return Math.sqrt(Math.max(v / n, std(l) ** 2 / 4) / n)
  })
  const score = mu.map((m, k) => m / noise[k])
  const best = new Float64Array(draws),
    alone = leads.map(() => 0),
    idx = new Int32Array(n)
  for (let d = 0; d < draws; d++) {
    for (let i = 0; i < n;) {
      const s = Math.floor(rng() * n)
      for (let j = 0; j < block && i < n; j++) idx[i++] = (s + j) % n
    }
    let top = -Infinity
    for (let k = 0; k < leads.length; k++) {
      let t = 0
      const l = centred[k]
      for (let i = 0; i < n; i++) t += l[idx[i]]
      t = t / n / noise[k]
      if (t >= score[k]) alone[k]++
      if (t > top) top = t
    }
    best[d] = top
  }
  best.sort()
  const bar = best[Math.ceil(draws * 0.95) - 1] // what the best of these worthless rules reaches once in 20 times
  return leads.map((_, k) => {
    let lo = 0,
      hi = draws
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (best[m] < score[k]) lo = m + 1
      else hi = m
    }
    return {
      lead: Math.exp(mu[k] * 12) - 1,
      score: score[k],
      alone: (alone[k] + 1) / (draws + 1),
      amongAll: (draws - lo + 1) / (draws + 1),
      needed: Math.exp(bar * noise[k] * 12) - 1,
    }
  })
}
