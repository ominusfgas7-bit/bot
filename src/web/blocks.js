// Real 1.21.11 block shapes: blockstate -> model -> elements -> rectangles, the way Java builds them.
// Uses tile(), clean(), RAW, world and build() from the page.
'use strict'
// the models themselves are the page's `models`
let blockStates = null
fetch(RAW + 'blocks_states.json').then(r => r.json()).then(s => { blockStates = s; if (world) build() }).catch(() => {})
const baked = new Map()
const bare = s => s.replace('minecraft:', '')

// a model with everything it inherits from its parents
function flatModel (name) {
  let textures = {}, elements = null, ao = true
  for (let m = models[bare(name)] || models[bare(name).replace(/^block\//, '')], n = 0; m && n < 12; n++) {
    textures = { ...m.textures, ...textures }
    elements = elements || m.elements
    if (m.ambientocclusion === false) ao = false
    m = m.parent && (models[bare(m.parent)] || models[bare(m.parent).replace(/^block\//, '')])
  }
  return { textures, elements: elements || [], ao }
}
const texName = (textures, ref) => {
  for (let n = 0; ref && n < 8; n++) {
    if (typeof ref === 'object') ref = ref.sprite
    if (!ref || ref[0] !== '#') break
    ref = textures[ref.slice(1)]
  }
  return ref && ref[0] !== '#' ? clean(ref) : null
}

// which models a block state shows
function parts (name, props) {
  const state = blockStates[name]
  if (!state) return []
  const is = (key, want) => String(want).split('|').includes(String(props[key]))
  const first = a => Array.isArray(a) ? a[0] : a
  if (state.variants) {
    const hit = Object.entries(state.variants).find(([key]) => !key || key.split(',').every(p => { const [k, v] = p.split('='); return is(k, v) }))
    return hit ? [first(hit[1])] : []
  }
  const holds = w => !w || (w.OR ? w.OR.some(holds) : w.AND ? w.AND.every(holds) : Object.entries(w).every(([k, v]) => is(k, v)))
  return state.multipart.filter(p => holds(p.when)).map(p => first(p.apply))
}

const DIRS = { down: [0, -1, 0], up: [0, 1, 0], north: [0, 0, -1], south: [0, 0, 1], west: [-1, 0, 0], east: [1, 0, 0] }
// corners of each face as seen from outside: top-left, bottom-left, bottom-right, top-right (1 = the high side)
const CORNERS = {
  down: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]],
  up: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]],
  north: [[1, 1, 0], [1, 0, 0], [0, 0, 0], [0, 1, 0]],
  south: [[0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1]],
  west: [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]],
  east: [[1, 1, 1], [1, 0, 1], [1, 0, 0], [1, 1, 0]]
}
// the part of the texture a face shows when the model does not say
const autoUv = (face, f, t) => ({
  down: [f[0], 16 - t[2], t[0], 16 - f[2]], up: [f[0], f[2], t[0], t[2]],
  north: [16 - t[0], 16 - t[1], 16 - f[0], 16 - f[1]], south: [f[0], 16 - t[1], t[0], 16 - f[1]],
  west: [f[2], 16 - t[1], t[2], 16 - f[1]], east: [16 - t[2], 16 - t[1], 16 - f[2], 16 - f[1]]
})[face]
const AXIS = { x: 0, y: 1, z: 2 }
function spin (p, origin, axis, angle) { // turn around one axis, anticlockwise seen from its positive end
  const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), i = (axis + 1) % 3, j = (axis + 2) % 3
  const q = p.map((v, k) => v - origin[k]), u = q[i], v = q[j]
  q[i] = u * c - v * s; q[j] = u * s + v * c
  return q.map((w, k) => w + origin[k])
}
const MID = [8, 8, 8]
const variantTurn = (p, v) => { // blockstate rotation: x first, then y, both clockwise
  if (v.x) p = spin(p, MID, 0, -v.x)
  if (v.y) p = spin(p, MID, 1, -v.y)
  return p
}
const dirOf = v => Object.keys(DIRS).find(k => DIRS[k].every((d, i) => Math.round(v[i]) === d))

// chests have no block model in Java: they are drawn from their own 64x64 picture, kept at full detail
const CHESTS = { chest: 'normal', trapped_chest: 'trapped', ender_chest: 'ender' }
const chestTiles = {}
function chestTile (kind) { // two tiles wide and high, in the row just above the player skin
  if (kind in chestTiles) return chestTiles[kind]
  const x = 416 - 32 * Object.keys(chestTiles).length, y = 416
  image('entity/chest/' + kind, i => { ac.clearRect(x, y, 32, 32); ac.drawImage(i, 0, 0, i.width, i.height, x, y, 32, 32); atlasDirty = true })
  return (chestTiles[kind] = (y / 16) * 32 + x / 16)
}
function chest (kind, facing) {
  const tile = chestTile(kind), turn = { south: 0, west: 90, north: 180, east: 270 }[facing] || 0, quads = []
  // each box: corners, size in pixels and where its unfolded picture starts
  const box = (from, to, u, v) => {
    const [w, h, d] = to.map((t, i) => t - from[i])
    const rects = { // the picture is stored upside down: every side is read turned half way round
      up: [u + d, v, u + d + w, v + d], down: [u + d + w, v, u + d + 2 * w, v + d],
      west: [u, v + d, u + d, v + d + h], north: [u + d, v + d, u + d + w, v + d + h],
      east: [u + d + w, v + d, u + 2 * d + w, v + d + h], south: [u + 2 * d + w, v + d, u + 2 * d + 2 * w, v + d + h]
    }
    for (const [face, [u0, v0, u1, v1]] of Object.entries(rects)) {
      const pts = CORNERS[face].map(c => variantTurn(c.map((hi, i) => hi ? to[i] : from[i]), { y: turn }).map(v => v / 16))
      const out = dirOf(variantTurn(DIRS[face].map(d => 8 + d * 8), { y: turn }).map(v => (v - 8) / 8))
      const uv = [[u1, v1], [u1, v0], [u0, v0], [u0, v1]].map(([a, b]) => [a / 2, b / 2])
      quads.push({ pts, uv, tile, face: out, shade: out === 'up' ? 1 : out === 'down' ? 0.5 : out === 'north' || out === 'south' ? 0.8 : 0.65 })
    }
  }
  box([1, 0, 1], [15, 10, 15], 0, 19); box([1, 9, 1], [15, 14, 15], 0, 0); box([7, 7, 15], [9, 11, 16], 0, 0)
  return { quads, cube: false, smooth: false }
}

// everything needed to draw one block state; null when the models cannot draw it (signs, beds)
function bake (name, props) {
  if (!blockStates || !Object.keys(models).length) return null
  const key = name + JSON.stringify(props)
  if (baked.has(key)) return baked.get(key)
  if (CHESTS[name]) { const c = chest(CHESTS[name], props.facing); baked.set(key, c); return c }
  const quads = []
  let cube = false, smooth = true
  for (const variant of parts(name, props)) {
    const model = flatModel(variant.model)
    smooth = smooth && model.ao
    for (const el of model.elements) {
      if (el.from.every(v => v === 0) && el.to.every(v => v === 16) && !el.rotation && Object.keys(el.faces).length === 6) cube = true
      for (const [face, f] of Object.entries(el.faces)) {
        const path = texName(model.textures, f.texture)
        if (!path) continue
        let pts = CORNERS[face].map(c => c.map((hi, i) => hi ? el.to[i] : el.from[i]))
        const r = el.rotation
        if (r && r.angle) {
          const axis = AXIS[r.axis]
          pts = pts.map(p => {
            if (r.rescale) { const k = 1 / Math.cos(r.angle * Math.PI / 180); p = p.map((v, i) => i === axis ? v : r.origin[i] + (v - r.origin[i]) * k) }
            return spin(p, r.origin, axis, r.angle)
          })
        }
        pts = pts.map(p => variantTurn(p, variant))
        const [u0, v0, u1, v1] = f.uv || autoUv(face, el.from, el.to)
        let uv = [[u0, v0], [u0, v1], [u1, v1], [u1, v0]]
        const turns = ((f.rotation || 0) / 90) % 4
        uv = uv.map((_, i) => uv[(i + turns) % 4])
        const out = dirOf(variantTurn(DIRS[face].map(d => 8 + d * 8), variant).map(v => (v - 8) / 8))
        // uvlock: the texture stays put in the world while the shape turns
        if (variant.uvlock && out) {
          uv = pts.map(([x, y, z]) => ({ down: [x, 16 - z], up: [x, z], north: [16 - x, 16 - y], south: [x, 16 - y], west: [z, 16 - y], east: [16 - z, 16 - y] })[out])
        }
        const cull = f.cullface && dirOf(variantTurn(DIRS[f.cullface === 'bottom' ? 'down' : f.cullface].map(d => 8 + d * 8), variant).map(v => (v - 8) / 8))
        const shade = el.shade === false ? 1 : out === 'up' ? 1 : out === 'down' ? 0.5 : out === 'north' || out === 'south' ? 0.8 : out ? 0.65 : 0.85
        quads.push({ pts: pts.map(p => p.map(v => v / 16)), uv, tile: tile(path), face: out, cull, shade, tinted: f.tintindex !== undefined })
      }
    }
  }
  const out = quads.length ? { quads, cube, smooth } : null
  baked.set(key, out)
  return out
}
