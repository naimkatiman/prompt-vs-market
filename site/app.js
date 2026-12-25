import { START, flatScale, money, monthName, pct, station, tilt } from './shared.js'

const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)]
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const root = document.documentElement
const [r, { prompts }] = await Promise.all(['data/results.json', 'data/prompts.json'].map(u => fetch(u).then(x => x.json())))
const state = prompts.map(info => ({ info, s: station(info, r), at: 0, against: 'market', played: false }))
let hall3d = null

// ---- the race chart. It is also the slider: move along it and the scale tips to that month.
const NS = 'http://www.w3.org/2000/svg'
const svg = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text) e.textContent = text; return e }
for (const st of state) {
  const box = $(`[data-race="${st.info.id}"]`), n = st.s.mine.length
  st.at = n - 1
  const pic = svg('svg', { 'aria-hidden': 'true' }), slider = document.createElement('input')
  Object.assign(slider, { type: 'range', min: 0, max: n - 1, value: n - 1 })
  slider.setAttribute('aria-label', `Move through time for the ${st.info.short.toLowerCase()}`)
  box.append(pic, slider)
  const read = document.createElement('div')
  read.className = 'read'
  read.innerHTML = '<output></output><span class="m"></span><span class="o"></span>'
  box.after(read)
  Object.assign(st, { box, pic, slider, read })
  if (st.s.random) {
    const v = document.createElement('div')
    v.className = 'versus'; v.setAttribute('role', 'group'); v.setAttribute('aria-label', 'Weigh it against')
    for (const [k, label] of [['market', 'Against the S&P 500'], ['random', 'Against random picks']]) {
      const b = document.createElement('button')
      b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', k === 'market')
      b.onclick = () => { st.against = k; for (const x of v.children) x.setAttribute('aria-pressed', x === b); draw(st); show(st, st.at); $('.luck', st.box.closest('.card')).hidden = k !== 'random' }
      v.append(b)
    }
    read.after(v)
    const luck = $('.luck', box.closest('.card'))
    luck.hidden = true; v.after(luck)
  }
  slider.oninput = () => { st.sweep = 0; show(st, +slider.value) }
  // Plain mouse movement also scrubs, like any chart
  box.onpointermove = e => { if (e.pointerType === 'mouse' && e.buttons === 0) { st.sweep = 0; const q = box.getBoundingClientRect(); show(st, Math.max(0, Math.min(n - 1, Math.round(((e.clientX - q.left - st.L) / st.w) * (n - 1))))) } }
  box.onpointerleave = e => { if (e.pointerType === 'mouse') show(st, n - 1) }
}
const rival = st => (st.against === 'random' ? st.s.random : st.s.market)
const rivalName = st => (st.against === 'random' ? 'Random picks' : st.s.otherShort[0].toUpperCase() + st.s.otherShort.slice(1))

function draw(st) {
  const W = st.box.clientWidth, H = st.box.clientHeight, L = 44, R = 10, T = 12, B = 22
  const a = st.s.mine, b = rival(st), all = [...a, ...b, START], lo = Math.log(Math.min(...all) * 0.97), hi = Math.log(Math.max(...all) * 1.03)
  st.L = L; st.w = W - L - R
  const x = i => L + (i / (a.length - 1)) * (W - L - R), y = v => T + (1 - (Math.log(v) - lo) / (hi - lo)) * (H - T - B)
  st.x = x; st.y = y
  st.pic.replaceChildren()
  const ticks = st.s.worst ? [6000, 7000, 8000, 9000, 10000] : [5e3, 1e4, 2e4, 4e4, 8e4, 16e4, 32e4]
  for (const t of ticks) if (Math.log(t) >= lo && Math.log(t) <= hi) st.pic.append(svg('path', { d: `M${L} ${y(t)}H${W - R}`, class: 'grid' }), svg('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, `$${t / 1000}K`))
  const label = i => (st.s.worst && i === a.length - 1 ? 'Typical' : st.s.labels[i].slice(0, 4))
  st.pic.append(svg('text', { x: L, y: H - 4 }, label(0)), svg('text', { x: W - R, y: H - 4, 'text-anchor': 'end' }, label(a.length - 1)))
  const line = v => (st.s.worst ? v.slice(0, -1) : v).map((q, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(q).toFixed(1)}`).join('')
  st.pic.append(svg('path', { d: line(b), class: 'l other' }), svg('path', { d: line(a), class: 'l mine' }))
  st.now = svg('path', { class: 'now' }); st.dotB = svg('circle', { r: 5, class: 'other' }); st.dotA = svg('circle', { r: 5, class: 'mine' })
  st.pic.append(st.now, st.dotB, st.dotA)
}
function show(st, i) {
  st.at = i
  const a = st.s.mine[i], b = rival(st)[i], when = /^\d{4}-/.test(st.s.labels[i]) ? monthName(st.s.labels[i]) : st.s.labels[i]
  st.slider.value = i
  st.slider.setAttribute('aria-valuetext', `${when}: prompt ${money(a)}, ${rivalName(st)} ${money(b)}`)
  st.now.setAttribute('d', `M${st.x(i)} 8V${st.box.clientHeight - 20}`)
  st.dotA.setAttribute('cx', st.x(i)); st.dotA.setAttribute('cy', st.y(a)); st.dotB.setAttribute('cx', st.x(i)); st.dotB.setAttribute('cy', st.y(b))
  const [o, m, k] = st.read.children
  o.textContent = when; m.textContent = `Prompt ${money(a)}`; k.textContent = `${rivalName(st)} ${money(b)}`
  hall3d?.set(st.info.id - 1, Math.cbrt(a / START) ** 1.5 * 1.6, Math.cbrt(b / START) ** 1.5 * 1.6, tilt(a, b))
}
// On arrival the years play once, so you see the scale make up its mind
function sweep(st) {
  if (st.played) return
  st.played = true
  if (calm) return
  const n = st.s.mine.length, t0 = performance.now(), id = (st.sweep = t0 || 1)
  const tick = now => { if (st.sweep !== id) return; const t = Math.min(1, (now - t0) / 2600); show(st, Math.round(t * (n - 1))); if (t < 1) requestAnimationFrame(tick) }
  requestAnimationFrame(tick)
}
const drawAll = () => state.forEach(st => { draw(st); show(st, st.at) })
drawAll()
{ let w = innerWidth; addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; drawAll() } }) }

// ---- the cost dial changes every number in the table, with the same sum the tests use
for (const input of $$('.dial input')) input.onchange = () => {
  const cost = +input.value
  for (const { info } of state) {
    const s = station(info, r, cost), row = $(`[data-row="${info.id}"]`), a = s.mine.at(-1), b = s.market.at(-1)
    if (s.worst) continue
    $('[data-k=mine]', row).textContent = money(a); $('[data-k=market]', row).textContent = money(b)
    $('svg', row).outerHTML = flatScale(tilt(a, b))
  }
}

// ---- the live test: newest scores straight from the repository, or the copy that came with the page
async function liveScores() {
  const get = u => fetch(u, { cache: 'no-cache' }).then(x => (x.ok ? x.json() : null)).catch(() => null)
  const live = (await get('https://raw.githubusercontent.com/naimkatiman/prompt-vs-market/main/data/live.json')) ?? (await get('data/live.json'))
  const lock = live?.locks.at(-1), n = lock?.dates.length ?? 0
  if (n > 1) {
    const sign = x => (x >= 0 ? '+' : '') + pct(x)
    let right = 0, calls = 0
    for (const row of $$('[data-basket]')) {
      const b = lock.baskets[row.dataset.basket], m = lock.market[b.length - 1], a = b.at(-1) - m, claim = row.children[1].textContent
      $('[data-score]', row).textContent = `${sign(b.at(-1) - 1)}, S&P ${sign(m - 1)}`
      if (/beat|trail/.test(claim)) { calls++; if (a > 0 === /beat/.test(claim)) right++ }
    }
    $('#live').textContent = `After ${n - 1} trading ${n === 2 ? 'day' : 'days'}, ${right} of its ${calls} calls to beat or trail the market are on the right side.${n < 250 ? ' That is far too early to mean anything.' : ''}`
  } else if (n === 1) $('#live').textContent = `Bought at the close on ${lock.start}. The first score comes after the next trading day.`
}
if ($('#live')) liveScores()

// ---- 3D, only where it can run, and only after the words are on screen
const wants = !new URLSearchParams(location.search).has('flat') && (() => { try { const c = document.createElement('canvas'); return !!c.getContext('webgl2') } catch { return false } })()
if (!wants) { root.classList.add('no3d'); drawAll() }
else {
  try {
    await document.fonts.load('700 40px Bodoni')
    const { hall } = await import('./scene.js')
    const canvas = $('#hall')
    let ready = false
    hall3d = hall(canvas, { calm, full: new URLSearchParams(location.search).has('full'), onSide: () => { if (ready && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(9) } })
    state.forEach(st => show(st, st.at))
    root.classList.add('is3d')
    drawAll()
    follow(canvas)
    ready = true
    canvas.addEventListener('webglcontextlost', () => { root.classList.replace('is3d', 'no3d'); hall3d = null; drawAll() })
  } catch (e) { console.warn('3D is off:', e.message); hall3d = null; root.classList.remove('is3d'); root.classList.add('no3d'); drawAll() }
}
globalThis.__hall = hall3d

function follow(canvas) {
  const stops = $$('[data-stop]')
  let marks = [], ticking = false
  const narrow = matchMedia('(max-width: 760px), (max-width: 1100px) and (max-aspect-ratio: 1/1)'), phone = () => narrow.matches
  // Each stop has a stretch of the page where the camera stands still, from y0 to y1. Between stretches it walks.
  const measure = () => {
    const band = canvas.clientHeight
    marks = stops.map(el => {
      const q = el.getBoundingClientRect(), top = q.top + scrollY, k = +el.dataset.stop
      const [y0, y1] = phone() ? [top - band - 40, top + q.height - innerHeight * 0.8] : [top + q.height / 2 - innerHeight * 0.72, top + q.height / 2 - innerHeight * 0.28]
      return { k, y0, y1: Math.max(y0, y1), side: el.matches('.right') ? -1 : el.matches('.left, .centre') ? 1 : k === 0 ? 1.15 : 0, sheet: el.matches('.sheet') }
    })
    marks[0].y0 = 0; marks[0].y1 = phone() ? 40 : innerHeight * 0.08
  }
  const place = () => {
    ticking = false
    if (!hall3d) return
    const y = scrollY
    let i = marks.findIndex(m => m.y1 >= y)
    if (i < 0) i = marks.length - 1
    const b = marks[i], a = marks[Math.max(0, i - 1)], t = y >= b.y0 || a === b ? 1 : Math.max(0, (y - a.y1) / (b.y0 - a.y1))
    const at = a.k + (b.k - a.k) * t, side = a.side + (b.side - a.side) * t
    hall3d.go(at)
    hall3d.shift(phone() ? 0 : side * 0.2, 0)
    root.classList.toggle('insheet', b.sheet && t > 0.6 || (a.sheet && t < 0.4))
    const near = Math.round(at)
    if (near >= 1 && near <= 9 && Math.abs(at - near) < 0.15) sweep(state[near - 1])
  }
  const ask = () => { if (!ticking) { ticking = true; requestAnimationFrame(place) } }
  addEventListener('scroll', ask, { passive: true })
  const size = () => { hall3d.resize(); measure(); ask() }
  addEventListener('resize', () => { if (hall3d) size() })
  new ResizeObserver(() => { measure(); ask() }).observe(document.body)
  size()

  // Drag turns the scale, a tap on a pan pushes it, a moving mouse shifts your eyes a little
  let down = null, turn = 0
  const field = $('main')
  addEventListener('pointerdown', e => { if (e.target === canvas) down = { x: e.clientX, y: e.clientY, turn, moved: false } })
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' && !down) hall3d.lean((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1)
    if (!down) return
    const dx = e.clientX - down.x
    if (Math.abs(dx) > 5) down.moved = true
    if (down.moved) { turn = Math.max(-0.7, Math.min(0.7, down.turn - dx * 0.005)); hall3d.orbit(turn) }
  })
  const up = e => { if (down && !down.moved && e.type === 'pointerup' && hall3d.push(e.clientX, e.clientY) >= 0) navigator.vibrate?.(12); if (down?.moved) { turn = 0; hall3d.orbit(0) } down = null }
  addEventListener('pointerup', up); addEventListener('pointercancel', up)
}
