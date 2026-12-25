export const mean = a => {
  let s = 0
  for (const x of a) s += x
  return s / a.length
}
export const std = a => {
  const m = mean(a)
  let s = 0
  for (const x of a) s += (x - m) ** 2
  return Math.sqrt(s / Math.max(1, a.length - 1))
}
export const median = a => {
  const b = a.filter(Number.isFinite).sort((x, y) => x - y)
  return b.length ? (b[(b.length - 1) >> 1] + b[b.length >> 1]) / 2 : NaN
}
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

// mulberry32: small, fast and repeatable
export function random(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Where each value stands among the others, 0 to 1. Missing values get 0 (a rule can't reward what it can't see).
export function ranks(values) {
  const order = values
    .map((v, i) => [v, i])
    .filter(([v]) => Number.isFinite(v))
    .sort((a, b) => a[0] - b[0])
  const out = new Array(values.length).fill(0)
  for (let i = 0; i < order.length;) {
    let j = i
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++
    const r = order.length === 1 ? 0.5 : (i + j) / 2 / (order.length - 1)
    for (let k = i; k <= j; k++) out[order[k][1]] = r
    i = j + 1
  }
  return out
}

export function sma(x, n) {
  const out = new Float64Array(x.length).fill(NaN)
  let s = 0,
    c = 0
  for (let i = 0; i < x.length; i++) {
    if (!(x[i] > 0)) {
      s = 0
      c = 0
      continue
    }
    s += x[i]
    c++
    if (c > n) {
      s -= x[i - n]
      c = n
    }
    if (c === n) out[i] = s / n
  }
  return out
}
export function ema(x, n) {
  const out = new Float64Array(x.length).fill(NaN),
    k = 2 / (n + 1)
  let e = NaN
  for (let i = 0; i < x.length; i++) {
    if (!Number.isFinite(x[i])) continue
    e = Number.isNaN(e) ? x[i] : e + k * (x[i] - e)
    out[i] = e
  }
  return out
}
// Wilder's 14-day relative strength
export function rsi(x, n = 14) {
  const out = new Float64Array(x.length).fill(NaN)
  let up = 0,
    dn = 0,
    c = 0
  for (let i = 1; i < x.length; i++) {
    if (!(x[i - 1] > 0) || !(x[i] > 0)) {
      up = dn = c = 0
      continue
    }
    const d = x[i] - x[i - 1],
      u = Math.max(d, 0),
      v = Math.max(-d, 0)
    c++
    if (c <= n) {
      up += u / n
      dn += v / n
    } else {
      up = (up * (n - 1) + u) / n
      dn = (dn * (n - 1) + v) / n
    }
    if (c >= n) out[i] = up + dn === 0 ? 50 : (100 * up) / (up + dn)
  }
  return out
}
// Average daily range as a share of price
export function atr(high, low, close, n = 14) {
  const out = new Float64Array(close.length).fill(NaN)
  let a = NaN,
    c = 0
  for (let i = 1; i < close.length; i++) {
    if (!(close[i - 1] > 0) || !(close[i] > 0)) {
      a = NaN
      c = 0
      continue
    }
    const t =
      Math.max(high[i] - low[i], Math.abs(high[i] - close[i - 1]), Math.abs(low[i] - close[i - 1])) / close[i - 1]
    c++
    a = Number.isNaN(a) ? t : c <= n ? a + (t - a) / c : (a * (n - 1) + t) / n
    if (c >= n) out[i] = a
  }
  return out
}
export function worstDrop(nav) {
  let top = -Infinity,
    w = 0
  for (const x of nav) {
    if (x > top) top = x
    w = Math.min(w, x / top - 1)
  }
  return w
}
