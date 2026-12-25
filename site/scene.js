// The weighing hall. Nine balances stand in two rows. Each tips by exactly what the numbers on the page say.
import * as T from './three.js'

const STEP = 5.2, SIDE = 2.15
const stationAt = k => ({ x: k % 2 ? SIDE : -SIDE, z: -k * STEP })
const lerp = (a, b, t) => a + (b - a) * t
const smooth = t => t * t * (3 - 2 * t)

export function hall(canvas, { calm = false, full = false, onSide } = {}) {
  const small = Math.min(innerWidth, innerHeight) < 600
  const gl = new T.WebGLRenderer({ canvas, antialias: !small || devicePixelRatio < 2, powerPreference: 'high-performance' })
  gl.toneMapping = T.ACESFilmicToneMapping
  gl.toneMappingExposure = 1.12
  let dpr = Math.min(devicePixelRatio, small ? 1.6 : 2)
  const scene = new T.Scene(), NIGHT = new T.Color('#0d1520')
  scene.background = NIGHT
  scene.fog = new T.Fog(NIGHT, 7, 34)
  scene.environment = lightBox(gl)
  scene.environmentIntensity = 0.75
  const camera = new T.PerspectiveCamera(38, 1, 0.1, 80)

  const brass = new T.MeshStandardMaterial({ color: '#d59a3a', metalness: 1, roughness: 0.27 })
  const steel = new T.MeshStandardMaterial({ color: '#8fb0dc', metalness: 1, roughness: 0.32 })
  const iron = new T.MeshStandardMaterial({ color: '#27313f', metalness: 0.75, roughness: 0.42 })
  const stone = new T.MeshStandardMaterial({ color: '#2a3646', metalness: 0, roughness: 0.92, envMapIntensity: 0.55 })

  const real = new T.Group(), mirror = new T.Group()
  mirror.scale.y = -1
  scene.add(real, mirror)
  const both = make => { real.add(make()); mirror.add(make()) }

  // ---- shapes, each made once
  const lathe = (pts, n = 48) => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n)
  const foot = lathe([[0, 0], [0.62, 0], [0.62, 0.05], [0.58, 0.08], [0.5, 0.09], [0.5, 0.14], [0.46, 0.17], [0.22, 0.2], [0.13, 0.25], [0.075, 0.36], [0.06, 0.5]])
  const post = lathe([[0.06, 0.5], [0.085, 0.53], [0.085, 0.56], [0.055, 0.6], [0.047, 1.5], [0.06, 1.92], [0.088, 1.95], [0.088, 1.99], [0.05, 2.03], [0.035, 2.16], [0.06, 2.2], [0.045, 2.27], [0.012, 2.32], [0, 2.4]], 32)
  const beam = (() => {
    const s = new T.Shape()
    s.moveTo(-1.02, -0.012); s.quadraticCurveTo(-0.5, 0.02, -0.1, 0.085); s.quadraticCurveTo(0, 0.12, 0.1, 0.085); s.quadraticCurveTo(0.5, 0.02, 1.02, -0.012)
    s.lineTo(1.02, -0.042); s.quadraticCurveTo(0.5, -0.05, 0.1, -0.075); s.quadraticCurveTo(0, -0.1, -0.1, -0.075); s.quadraticCurveTo(-0.5, -0.05, -1.02, -0.042); s.closePath()
    const g = new T.ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 14 })
    g.translate(0, 0, -0.0225)
    return g
  })()
  const needle = new T.CylinderGeometry(0.004, 0.014, 0.62, 8).translate(0, -0.34, 0.055)
  const hub = new T.CylinderGeometry(0.06, 0.06, 0.13, 24).rotateX(Math.PI / 2)
  const HANG = 0.86, PAN = 0.4
  const cord = join([0, 1, 2].map(k => {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 6, x = Math.cos(a) * PAN * 0.93, z = Math.sin(a) * PAN * 0.93, len = Math.hypot(HANG, PAN * 0.93)
    const g = new T.CylinderGeometry(0.0065, 0.0065, len, 5)
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(-x, HANG, -z).normalize())
    return g.applyQuaternion(q).translate(x / 2, -HANG / 2, z / 2)
  }).concat(new T.TorusGeometry(0.035, 0.008, 6, 16).translate(0, 0.0, 0)))
  const pan = lathe([[0, -HANG - 0.075], [0.2, -HANG - 0.07], [0.34, -HANG - 0.035], [PAN, -HANG + 0.005], [PAN + 0.012, -HANG + 0.016], [PAN - 0.012, -HANG + 0.014], [0.33, -HANG - 0.02], [0.2, -HANG - 0.05], [0, -HANG - 0.055]])
  const load = lathe([[0, 0], [0.235, 0], [0.25, 0.015], [0.25, 0.3], [0.235, 0.32], [0.09, 0.335], [0.05, 0.36], [0.05, 0.4], [0.095, 0.43], [0.105, 0.47], [0.085, 0.51], [0, 0.525]], 40)
  const FLOOR_OF_PAN = -HANG - 0.052

  // ---- nine scales, and a tenth at the end that is still level
  const scales = []
  for (let k = 0; k < 10; k++) {
    const last = k === 9, s = { k, angle: 0, speed: 0, target: 0, mine: 1, other: 1, swing: 0, swingSpeed: 0, parts: [] }
    const at = last ? { x: 0, z: -9 * STEP - 1.2 } : stationAt(k)
    s.x = at.x; s.z = at.z
    s.turn = last ? 0 : at.x < 0 ? 0.42 : -0.42
    for (const home of [real, mirror]) {
      const g = new T.Group()
      g.position.set(at.x, 0, at.z); g.rotation.y = s.turn
      if (last) g.scale.setScalar(1.25)
      g.add(new T.Mesh(foot, iron), new T.Mesh(post, brass))
      const arm = new T.Group()
      arm.position.set(0, 1.97, 0.1)
      arm.add(new T.Mesh(beam, brass), new T.Mesh(needle, steel), new T.Mesh(hub, brass))
      g.add(arm)
      const hang = [-1, 1].map(side => {
        const p = new T.Group(), w = new T.Mesh(load, side < 0 ? brass : steel)
        w.position.y = FLOOR_OF_PAN
        w.visible = !last
        p.add(new T.Mesh(cord, side < 0 ? brass : steel), new T.Mesh(pan, side < 0 ? brass : steel), w)
        g.add(p)
        return { p, w, side }
      })
      if (!last && home === real) g.add(plate(k + 1))
      home.add(g)
      s.parts.push({ g, arm, hang })
    }
    scales.push(s)
  }

  // ---- the hall itself
  const ribs = 12, archR = 4.3, wall = 2.7
  const pillar = join([lathe([[0.42, 0], [0.42, 0.25], [0.34, 0.3], [0.27, 0.36], [0.25, wall - 0.3], [0.33, wall - 0.22], [0.38, wall]], 20)])
  const arch = new T.TorusGeometry(archR, 0.2, 8, 40, Math.PI)
  for (const home of [real, mirror]) {
    const p = new T.InstancedMesh(pillar, stone, ribs * 2), a = new T.InstancedMesh(arch, stone, ribs), m = new T.Matrix4()
    for (let k = 0; k < ribs; k++) {
      const z = 2.6 - k * STEP
      p.setMatrixAt(k * 2, m.makeTranslation(-archR, 0, z)); p.setMatrixAt(k * 2 + 1, m.makeTranslation(archR, 0, z))
      a.setMatrixAt(k, m.makeTranslation(0, wall, z))
    }
    p.frustumCulled = a.frustumCulled = false
    home.add(p, a)
  }
  // Light at the far end: a round window, so there is always somewhere to walk to
  both(() => { const m = new T.Mesh(new T.CircleGeometry(2.1, 48), new T.MeshBasicMaterial({ color: '#c9dcf2', fog: false })); m.position.set(0, 3.6, -9 * STEP - 7); return m })
  both(() => { const m = new T.Mesh(new T.PlaneGeometry(22, 22), new T.MeshBasicMaterial({ map: blob('#7fa6d6', 0.55), transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })); m.position.set(0, 3.6, -9 * STEP - 6.8); return m })

  // The floor is a dark sheet over the mirrored hall. That is the whole reflection: no second camera, no big texture.
  const floor = new T.Mesh(new T.PlaneGeometry(40, 90), new T.MeshBasicMaterial({ color: '#0f1824', transparent: true, opacity: 0.74 }))
  floor.rotation.x = -Math.PI / 2; floor.position.z = -26; floor.renderOrder = 1
  scene.add(floor)
  const pool = blob('#f3c57a', 0.55), shade = blob('#000000', 0.85)
  const pools = scales.map(s => {
    const lay = (map, size, order, add) => { const m = new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : 1 })); m.rotation.x = -Math.PI / 2; m.position.set(s.x, 0.004 * order, s.z); m.renderOrder = 1 + order; scene.add(m); return m }
    const light = lay(pool, 4.6, 1, true)
    lay(shade, 1.9, 2)
    return light
  })
  scene.add(new T.HemisphereLight('#a9c4e8', '#1b2430', 0.75))
  const lamp = new T.SpotLight('#ffd596', 90, 11, 0.5, 0.75, 1.7)
  scene.add(lamp, lamp.target)
  const moon = new T.DirectionalLight('#9dbff0', 0.8)
  moon.position.set(-3, 5, 4)
  scene.add(moon)

  // ---- where the camera stands
  const views = [{ p: [0.35, 2.35, 7.6], t: [0.1, 1.35, -6] }]
  for (let k = 0; k < 9; k++) { const s = scales[k], side = s.x < 0 ? 1 : -1, d = 4.55; views.push({ p: [s.x + side * d * Math.sin(0.42) , 1.8, s.z + d * Math.cos(0.42)], t: [s.x, 1.17, s.z], s: k }) }
  views.push({ p: [0, 1.75, 1.2], t: [0, 1.2, -9], wide: true })
  const wideStart = { p: [-0.75, 2.0, -0.1], t: [0.35, 1.2, -9] }, narrowStart = views[0]
  views.push({ p: [0, 1.95, scales[9].z + 6], t: [0, 1.62, scales[9].z], s: 9 })
  let place = 0, shown = 0, orbit = 0, orbitWant = 0, lean = [0, 0], leanWant = [0, 0], shift = [0, 0], shiftWant = [0, 0], W = 1, H = 1
  const pos = new T.Vector3(), look = new T.Vector3(), tmp = new T.Vector3()
  function stand(at) {
    const a = Math.max(0, Math.min(views.length - 1, Math.floor(at))), b = Math.min(views.length - 1, a + 1), t = smooth(at - a)
    const back = v => (v.s === undefined ? 1 : Math.max(1, 1.02 / Math.max(0.6, W / H)))
    const mix = (k, i) => lerp(views[a][k][i], views[b][k][i], t)
    pos.set(mix('p', 0), mix('p', 1), mix('p', 2)); look.set(mix('t', 0), mix('t', 1), mix('t', 2))
    const far = lerp(back(views[a]), back(views[b]), t)
    tmp.copy(pos).sub(look).multiplyScalar(far)
    const turn = orbit + lean[0] * 0.07, c = Math.cos(turn), n = Math.sin(turn)
    pos.set(look.x + tmp.x * c + tmp.z * n, Math.max(0.35, look.y + tmp.y + lean[1] * 0.16), look.z - tmp.x * n + tmp.z * c)
    camera.position.copy(pos)
    camera.lookAt(look)
    camera.setViewOffset(W, H, -shift[0] * W, -shift[1] * H, W, H)
    const near = Math.max(0, Math.min(8, Math.round(at) - 1)), s = scales[at > 10.4 ? 9 : near]
    lamp.position.lerp(tmp.set(s.x * 0.55, 5, s.z + 1.7), calm ? 1 : 0.12)
    lamp.target.position.lerp(tmp.set(s.x, 1.1, s.z), calm ? 1 : 0.12)
  }

  function resize() {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight
    gl.setPixelRatio(dpr)
    gl.setSize(W, H, false)
    camera.aspect = W / H
    views[0] = W / H > 1.15 && H > 500 ? wideStart : narrowStart
    camera.fov = 38
    camera.updateProjectionMatrix()
    wake()
  }

  // ---- movement: springs, so a scale has weight and settles
  let last = 0, running = false, dead = false, slow = 0, seen = 0
  function wake() { if (!running && !dead) { running = true; last = 0; requestAnimationFrame(frame) } }
  function frame(now) {
    if (dead) return
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60
    if (last) judge(now - last)
    last = now
    let busy = false
    const ease = 1 - Math.exp(-dt * 7)
    const near = (a, b) => { if (Math.abs(a - b) > 1e-3) busy = true; return calm ? b : a + (b - a) * ease }
    shown = near(shown, place); orbit = near(orbit, orbitWant)
    lean = lean.map((v, i) => near(v, leanWant[i])); shift = shift.map((v, i) => near(v, shiftWant[i]))
    for (const s of scales) {
      if (calm) { s.angle = s.target; s.speed = 0; s.swing = 0 } else {
        for (let n = 0; n < 2; n++) { const h = dt / 2; s.speed += ((s.target - s.angle) * 26 - s.speed * 4.2) * h; s.angle += s.speed * h; s.swingSpeed += (-s.swing * 30 - s.swingSpeed * 2.4 + s.speed * 1.1) * h; s.swing += s.swingSpeed * h }
        if (Math.abs(s.speed) > 5e-4 || Math.abs(s.target - s.angle) > 5e-4 || Math.abs(s.swing) > 1e-3) busy = true
      }
      const a = s.angle // positive: the prompt's side is heavier and goes down
      for (const { arm, hang } of s.parts) {
        arm.rotation.z = a
        for (const { p, w, side } of hang) {
          p.position.set(side * 1.0 * Math.cos(a), 1.945 + side * 1.0 * Math.sin(a), 0.1)
          p.rotation.z = s.swing * 0.55
          const size = Math.cbrt(side < 0 ? s.mine : s.other)
          w.scale.setScalar(size)
        }
      }
    }
    stand(shown)
    for (const s of scales) if (s.parts[1]) s.parts[1].g.visible = Math.abs(s.z - camera.position.z) < 13 // far reflections are lost in the dark anyway
    gl.render(scene, camera)
    seen++
    if (busy) requestAnimationFrame(frame)
    else running = false
  }
  // Slow phones get fewer pixels first, then no reflection. The scales stay.
  function judge(ms) {
    if (full) return
    slow = ms > 26 ? slow + 1 : Math.max(0, slow - 0.5)
    if (slow > 24) {
      slow = 0
      if (dpr > 1) { dpr = Math.max(1, dpr * 0.75); gl.setPixelRatio(dpr); gl.setSize(W, H, false) }
      else if (mirror.visible) { mirror.visible = false; floor.material.opacity = 1 }
    }
  }

  const ray = new T.Raycaster()
  return {
    resize, wake,
    get frames() { return seen },
    get info() { return { calls: gl.info.render.calls, triangles: gl.info.render.triangles, dpr, mirror: mirror.visible } },
    go(at) { place = at; wake() },
    // Money on both sides, relative to the $10,000 each started with, and the tilt in degrees
    set(k, mine, other, degrees) {
      const s = scales[k], next = (degrees * Math.PI) / 180
      if (Math.sign(next) !== Math.sign(s.target) && Math.abs(next) > 1e-4) onSide?.(k, next > 0)
      s.mine = 0.42 * mine; s.other = 0.42 * other; s.target = next
      wake()
    },
    // A finger on a pan pushes it down. It always comes back: only the numbers decide.
    push(x, y) {
      ray.setFromCamera(new T.Vector2((x / W) * 2 - 1, 1 - (y / H) * 2), camera)
      const hit = ray.intersectObjects(scales.map(s => s.parts[0].g), true)[0]
      if (!hit) return -1
      const s = scales.find(q => { let o = hit.object; while (o) { if (o === q.parts[0].g) return true; o = o.parent } return false })
      const local = s.parts[0].g.worldToLocal(hit.point.clone())
      s.speed += local.x < 0 ? 1.5 : -1.5
      wake()
      return s.k
    },
    orbit(x) { orbitWant = Math.max(-0.7, Math.min(0.7, x)); wake() },
    lean(x, y) { if (!calm) { leanWant = [x, y]; wake() } },
    shift(x, y) { shiftWant = [x, y]; wake() },
    stop() { dead = true; gl.dispose() },
  }
}

// A small studio of soft boxes: this is what the metal reflects
function lightBox(gl) {
  const s = new T.Scene(), box = (c, power, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(power), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m) }
  s.background = new T.Color('#0b1119')
  box('#ffdca6', 9, 3, 1.2, 1.5, 5, 3); box('#cfe2ff', 5, 1, 6, -6, 1, 1); box('#ffe9c9', 5, 0.7, 5, 6, 1.5, 2); box('#9cc0f0', 3, 5, 2, 0, 2, -7); box('#ffe3b8', 1.5, 7, 2.2, 0.5, 1.5, 7); box('#26364a', 2, 12, 12, 0, -5, 0)
  const p = new T.PMREMGenerator(gl), t = p.fromScene(s, 0.035).texture
  p.dispose()
  return t
}
function blob(colour, strength) {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64), k = new T.Color(colour), rgb = `${Math.round(k.clone().convertLinearToSRGB().r * 255)},${Math.round(k.clone().convertLinearToSRGB().g * 255)},${Math.round(k.clone().convertLinearToSRGB().b * 255)}`
  for (let i = 0; i <= 8; i++) { const t = i / 8; r.addColorStop(t, `rgba(${rgb},${strength * (1 - smooth(t)) ** 1.4})`) }
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  const x = new T.CanvasTexture(c); x.colorSpace = T.SRGBColorSpace
  return x
}
// The number on each foot
function plate(n) {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')
  g.fillStyle = '#d9a44a'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill()
  g.fillStyle = '#17202c'; g.font = '700 84px Bodoni, serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(n, 64, 92)
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace
  const m = new T.Mesh(new T.CircleGeometry(0.115, 32), new T.MeshBasicMaterial({ map: t }))
  m.position.set(0, 0.33, 0.27); m.rotation.x = -0.75
  return m
}
function join(list) {
  const flat = list.map(g => (g.index ? g.toNonIndexed() : g)), out = new T.BufferGeometry()
  for (const [k, n] of [['position', 3], ['normal', 3]]) {
    const total = flat.reduce((a, g) => a + g.attributes[k].array.length, 0), arr = new Float32Array(total)
    let o = 0
    for (const g of flat) { arr.set(g.attributes[k].array, o); o += g.attributes[k].array.length }
    out.setAttribute(k, new T.BufferAttribute(arr, n))
  }
  return out
}
