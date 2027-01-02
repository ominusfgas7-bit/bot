// held and dropped items as real 3D models. Flat items are pushed out to 1 pixel thick like Java does,
// blocks are cubes, the shield and chest are built from their entity skins
const models3d = {}
function putTile (img) {
  const n = nextTile++, x = (n % 32) * 16, y = (n >> 5) * 16
  ac.clearRect(x, y, 16, 16); ac.drawImage(img, 0, 0, img.width, img.width, x, y, 16, 16); atlasDirty = true
  return [x, y]
}
// a model is a list of faces: 4 corners in a -0.5..0.5 box, atlas region, colour
function extrude (img) {
  const [x, y] = putTile(img), px = ac.getImageData(x * 2, y * 2, 32, 32).data, out = []
  const solid = (i, j) => i >= 0 && j >= 0 && i < 16 && j < 16 && px[(j * 64 + i * 2) * 4 + 3] > 100
  const d = 1 / 32, W = [1, 1, 1]
  out.push([[[-0.5, -0.5, d], [0.5, -0.5, d], [0.5, 0.5, d], [-0.5, 0.5, d]], [x, y, x + 16, y + 16], W])
  out.push([[[-0.5, -0.5, -d], [0.5, -0.5, -d], [0.5, 0.5, -d], [-0.5, 0.5, -d]], [x, y, x + 16, y + 16], W.map(v => v * 0.8)])
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
    if (!solid(i, j)) continue
    const l = i / 16 - 0.5, r = l + 1 / 16, t = 0.5 - j / 16, b = t - 1 / 16, uv = [x + i + 0.4, y + j + 0.4, x + i + 0.6, y + j + 0.6]
    const side = (a, c, light) => out.push([[[a[0], a[1], -d], [c[0], c[1], -d], [c[0], c[1], d], [a[0], a[1], d]], uv, W.map(v => v * light)])
    if (!solid(i - 1, j)) side([l, b], [l, t], 0.6)
    if (!solid(i + 1, j)) side([r, b], [r, t], 0.6)
    if (!solid(i, j - 1)) side([l, t], [r, t], 0.9)
    if (!solid(i, j + 1)) side([l, b], [r, b], 0.5)
  }
  return { kind: 'flat', faces: out }
}
function cubeModel (tex, colours, h = 1) {
  const faces = []
  for (const [face, , light, corners] of FACES) {
    const [u, v] = tex[face] || tex.side, side = face !== 'top' && face !== 'bottom'
    faces.push([corners.map(k => [k[0] - 0.5, k[1] * h - 0.5, k[2] - 0.5]), [u, v + (side ? 16 - 16 * h : 0), u + 16, v + 16], (colours[face] || colours.side).map(c => c * light)])
  }
  return { kind: 'block', faces }
}
// the shield: a plank with a handle, straight from its skin (atlas region 384,448)
function shieldModel () {
  const uv = (u, v, w, h, d) => {
    const r = (x, y, rw, rh) => [384 + x, 448 + y, 384 + x + rw, 448 + y + rh]
    return { top: r(u + d, v, w, d), bottom: r(u + d + w, v, w, d), west: r(u, v + d, d, h), south: r(u + d, v + d, w, h), east: r(u + d + w, v + d, d, h), north: r(u + d * 2 + w, v + d, w, h) }
  }
  const faces = []
  // sizes are the game's own, in pixels; y and z are flipped like the game flips entity models
  for (const [from, to, map] of [[[-6, -11, -2], [6, 11, -1], uv(0, 0, 12, 22, 1)], [[-1, -3, -1], [1, 3, 5], uv(26, 0, 2, 6, 6)]]) {
    for (const [face, , light, corners] of FACES) {
      faces.push([corners.map(k => [(k[0] ? to[0] : from[0]) / 16, (k[1] ? -from[1] : -to[1]) / 16, (k[2] ? -from[2] : -to[2]) / 16].map(v => v - 0.5)), map[face], [light, light, light]])
    }
  }
  return { kind: 'shield', faces }
}
async function makeModel (name) {
  if (name === 'shield') {
    const img = await load('entity/shield_base_nopattern')
    if (!img) return null
    ac.drawImage(img, 0, 0, 64, 64, 384, 448, 64, 64); atlasDirty = true
    return shieldModel()
  }
  if (/chest$/.test(name)) {
    const f = await chestFaces(name)
    if (f) { const [top, front, side] = f.map(putTile); return cubeModel({ top, bottom: top, side, south: front }, { side: [1, 1, 1] }, 0.875) }
  }
  const alias = { compass: 'compass_16', recovery_compass: 'recovery_compass_16', clock: 'clock_00', crossbow: 'crossbow_standby' }[name]
  const item = await load('items/' + (alias || name))
  if (item) return extrude(item)
  const t = (models[name] || models[name + '_inventory'] || models[name + '_bottom'] || {}).textures || {}
  const path = (...keys) => clean(keys.map(k => t[k]).find(Boolean) || Object.values(t)[0]) || 'blocks/' + name
  if (!t.cross && !/torch|rail|ladder|lever|_pane|iron_bars|chain/.test(name)) {
    const imgs = await Promise.all([load(path('top', 'up', 'end', 'all')), load(path('front', 'north', 'side', 'all', 'end')), load(path('side', 'east', 'all', 'end'))])
    if (imgs.every(Boolean)) {
      const [top, front, side] = imgs.map(putTile)
      return cubeModel({ top, bottom: top, side, south: front }, { top: tint(name, 'top'), side: tint(name, 'side') }, /_slab$|trapdoor|carpet|pressure_plate/.test(name) ? 0.5 : 1)
    }
  }
  const flat = await load(clean(t.cross || Object.values(t)[0]) || 'blocks/' + name) || await load('blocks/' + name)
  return flat && extrude(flat)
}
function model3d (name) {
  if (name in models3d) return models3d[name]
  if (!Object.keys(models).length) return null
  models3d[name] = null
  makeModel(name).then(m => { models3d[name] = m })
  return null
}
// put a model into a mesh, moving every corner with `move`
function emit (out, m, move) { for (const [corners, uv, col] of m.faces) quad(out, corners.map(move), ...uv, col) }

// ---------- first person: camera space, x right, y up, z towards you
const rad = a => a * Math.PI / 180
const turnX = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]
const turnY = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)]
const turnZ = ([x, y, z], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z]
const shift = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z]
// the same numbers as the game's model files: rotation, translation (pixels), scale. The left hand (-1) is mirrored
const POSE = {
  flat: { 1: [[0, -90, 25], [1.13, 3.2, 1.13], 0.68], '-1': [[0, -90, 25], [-1.13, 3.2, 1.13], 0.68] },
  block: { 1: [[0, 45, 0], [0, 0, 0], 0.4], '-1': [[0, 135, 0], [0, 0, 0], 0.4] },
  shield: { 1: [[0, 180, 5], [-10, 2, -10], 1.25], '-1': [[0, -180, -5], [-10, 0, -10], 1.25] }
}
// the right arm's place in the skin, which sits in the atlas at 448,448
const ARM = (() => { const r = (x, y, w, h) => [488 + x, 464 + y, 488 + x + w, 464 + y + h]; return { top: r(4, 0, 4, 4), bottom: r(8, 0, 4, 4), east: r(0, 4, 4, 12), north: r(4, 4, 4, 12), west: r(8, 4, 4, 12), south: r(12, 4, 4, 12) } })()
const handMesh = { buf: gl.createBuffer(), n: 0 }
let shown = '', raisedAt = 0
function buildHand () {
  const out = [], now = performance.now()
  const s = Math.min(1, (now - swingAt) / 300), swinging = s < 1 ? s : 0, root = Math.sqrt(swinging)
  const held = state.hotbar[state.slot]
  if ((held?.name || '') !== shown) { shown = held?.name || ''; raisedAt = now }
  const equip = 1 - Math.min(1, (now - raisedAt) / 220) // the new item comes up from below
  // on a tall phone the hands move inwards, get smaller and sit higher, clear of the hotbar
  const wide = Math.min(1, innerWidth / innerHeight / 1.6), narrow = Math.max(0.35, wide)
  const small = Math.max(0.55, wide), lift = (1 - wide) * 0.2
  const sway = [Math.sin(bob) * 0.025 * bobAmount, -Math.abs(Math.cos(bob)) * 0.03 * bobAmount]
  const place = (side, kind, lower, hit) => p => {
    const [rot, move, size] = POSE[kind][side]
    p = p.map(v => v * size * small)
    p = turnX(turnY(turnZ(p, rad(rot[2])), rad(rot[1])), rad(rot[0]))
    p = shift(p, move[0] / 16 * small, move[1] / 16 * small, move[2] / 16 * small)
    if (hit) { // the swing, as in the game
      p = turnY(p, rad(-45)); p = turnX(p, rad(-80 * Math.sin(root * Math.PI))); p = turnZ(p, rad(-20 * Math.sin(root * Math.PI))); p = turnY(p, rad(45 - 20 * Math.sin(hit * hit * Math.PI)))
      p = shift(p, -0.4 * Math.sin(root * Math.PI), 0.2 * Math.sin(root * Math.PI * 2), -0.2 * Math.sin(hit * Math.PI))
    }
    return shift(p, side * 0.5 * narrow + sway[0], -0.48 + lift - lower * 0.6 + sway[1], -0.72)
  }
  if (held) {
    const m = model3d(held.name)
    if (m) emit(out, m, place(1, m.kind, equip, swinging))
  } else if (skinReady) { // bare arm
    const arm = ARM
    for (const [face, , light, corners] of FACES) {
      const pts = corners.map(k => {
        let p = [(k[0] - 0.5) * 0.25, (0.5 - k[1]) * 0.75, (k[2] - 0.5) * 0.25].map(v => v * small)
        p = turnZ(turnX(p, rad(-68 - 40 * Math.sin(root * Math.PI))), rad(22))
        return shift(p, 0.57 * narrow + sway[0] - 0.3 * Math.sin(root * Math.PI), -0.5 + lift - equip * 0.6 + sway[1], -0.95)
      })
      quad(out, pts, ...arm[face], [light, light, light])
    }
  }
  if (state.offhand) {
    const m = model3d(state.offhand.name)
    if (m) emit(out, m, place(-1, m.kind, 0, 0))
  }
  upload(handMesh, out)
}
// drawn over the world, so it never pokes into walls
function drawHand () {
  buildHand()
  gl.clear(gl.DEPTH_BUFFER_BIT)
  gl.uniform3f(uEye, 0, 0, 0); gl.uniform2f(uRot, 0, 0); gl.uniform1f(uAlpha, 1)
  draw(handMesh)
}
