// mobs, animals and players as real textured models. The shapes and textures are Mojang's own
// Bedrock samples, loaded by the browser straight from their repository
const BEDROCK = 'https://raw.githubusercontent.com/Mojang/bedrock-samples/main/resource_pack/'
let mobTable = null
fetch('/mobs.json').then(r => r.json()).then(t => { mobTable = t }).catch(() => {})
const geoFiles = {}
const geoFile = name => (geoFiles[name] ||= fetch(BEDROCK + 'models/entity/' + name).then(r => r.text()).then(t => JSON.parse(t.replace(/(^|\s)\/\/.*$/gm, '$1'))))
// both geometry file formats, a child's bones replacing its parent's
async function geometry (chain) {
  const bones = new Map(); let tw = 64, th = 64
  for (const [file, id] of chain) {
    const json = await geoFile(file)
    const old = Object.keys(json).find(k => k.split(':')[0] === id)
    const g = old ? json[old] : json['minecraft:geometry'].find(x => x.description.identifier === id)
    tw = g.description?.texture_width || g.texturewidth || tw; th = g.description?.texture_height || g.textureheight || th
    for (const b of g.bones || []) bones.set(b.name, { ...bones.get(b.name), ...b })
  }
  return { bones: [...bones.values()], tw, th }
}
function glTexture (source) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t)
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
  gl.bindTexture(gl.TEXTURE_2D, texture) // back to the block atlas
  return t
}
const picture2d = url => new Promise((ok, fail) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = fail; i.src = url })
// skins come through the bot, which wants the password
const skinImage = async hash => { const res = await api('/skin?h=' + hash); if (!res.ok) throw new Error('no skin'); const url = URL.createObjectURL(await res.blob()); try { return await picture2d(url) } finally { URL.revokeObjectURL(url) } }
// browsers cannot read .tga files. In Bedrock's, alpha often marks dye or glow areas, so coloured pixels are made solid
async function tga (url) {
  const b = new Uint8Array(await (await fetch(url)).arrayBuffer())
  const type = b[2], w = b[12] | b[13] << 8, h = b[14] | b[15] << 8, bytes = b[16] / 8, top = b[17] & 32
  const out = new ImageData(w, h), map = b[5] | b[6] << 8
  let at = 18 + b[0] + (b[1] ? map * (b[7] / 8) : 0), n = 0
  const pixel = p => {
    const x = n % w, y = Math.floor(n / w), i = ((top ? y : h - 1 - y) * w + x) * 4
    const [blue, green, red] = [b[p], b[p + 1], b[p + 2]], alpha = bytes === 4 ? b[p + 3] : 255
    out.data.set([red, green, blue, alpha || red + green + blue > 30 ? 255 : 0], i); n++
  }
  while (n < w * h && at < b.length) {
    if (type === 10) { // run-length packed
      const head = b[at++], count = (head & 127) + 1
      for (let i = 0; i < count; i++) { pixel(at); if (!(head & 128)) at += bytes }
      if (head & 128) at += bytes
    } else { pixel(at); at += bytes }
  }
  return out
}

// ---------- shapes
// one box of a model: six faces with their place in the texture, in pixels
function boxFaces (cube, boneMirror) {
  const i = cube.inflate || 0, [sx, sy, sz] = cube.size
  const [x0, y0, z0] = cube.origin.map(v => v - i), [x1, y1, z1] = cube.origin.map((v, k) => v + cube.size[k] + i)
  const mirror = cube.mirror ?? boneMirror
  let uv
  if (Array.isArray(cube.uv)) {
    const [u, v] = cube.uv, w = Math.floor(sx), h = Math.floor(sy), d = Math.floor(sz)
    const r = (x, y, rw, rh) => [x, y, x + rw, y + rh]
    uv = { up: r(u + d, v, w, d), down: r(u + d + w, v, w, d), east: r(u, v + d, d, h), north: r(u + d, v + d, w, h), west: r(u + d + w, v + d, d, h), south: r(u + d * 2 + w, v + d, w, h) }
    if (mirror) { [uv.east, uv.west] = [uv.west, uv.east]; for (const k in uv) uv[k] = [uv[k][2], uv[k][1], uv[k][0], uv[k][3]] }
  } else {
    uv = {}
    for (const k in cube.uv) { const f = cube.uv[k]; if (f.uv_size) uv[k] = [f.uv[0], f.uv[1], f.uv[0] + f.uv_size[0], f.uv[1] + f.uv_size[1]] }
  }
  // corners: bottom left, bottom right, top right, top left, as seen from outside. The front is -z
  return [
    ['north', 0.8, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]], ['south', 0.8, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
    ['east', 0.65, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]], ['west', 0.65, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
    ['up', 1, [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]]], ['down', 0.5, [[x1, y0, z0], [x0, y0, z0], [x0, y0, z1], [x1, y0, z1]]]
  ].filter(([k]) => uv[k]).map(([k, light, corners]) => ({ corners, uv: uv[k], light, puffed: i > 0 }))
}
const turn3 = (p, r, o) => { // rotate around the point o by degrees, z first
  let q = [p[0] - o[0], p[1] - o[1], p[2] - o[2]]
  q = turnX(turnY(turnZ(q, rad(r[2])), rad(r[1])), rad(r[0]))
  return [q[0] + o[0], q[1] + o[1], q[2] + o[2]]
}
const flipX = r => [-r[0], -r[1], r[2]] // the files count these angles the other way round
// these lie their body down in a Bedrock animation, not in the model file
const LYING = { cat: ['body'], polar_bear: ['body'], wolf: ['body', 'upperbody'] }
function makeBones (geo, name) {
  const byName = new Map(geo.bones.map(b => [b.name.toLowerCase(), b]))
  return geo.bones.filter(b => b.cubes?.length && !b.neverRender).map(b => {
    const faces = []
    for (const cube of b.cubes) {
      for (const f of boxFaces(cube, b.mirror)) {
        if (cube.rotation) f.corners = f.corners.map(p => turn3(p, flipX(cube.rotation), cube.pivot || cube.origin.map((v, k) => v + cube.size[k] / 2)))
        const lie = b.bind_pose_rotation || (LYING[name]?.includes(b.name.toLowerCase()) && [90, 0, 0])
        if (lie) f.corners = f.corners.map(p => turn3(p, flipX(lie), b.pivot || [0, 0, 0]))
        faces.push(f)
      }
    }
    const chain = []
    for (let x = b, n = 0; x && n < 12; x = byName.get(x.parent?.toLowerCase()), n++) chain.push({ name: x.name.toLowerCase(), pivot: x.pivot || [0, 0, 0], rot: x.rotation ? flipX(x.rotation) : null })
    const all = faces.flatMap(f => f.corners), lo = [0, 1, 2].map(k => Math.min(...all.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...all.map(p => p[k])))
    return { faces, chain, x: (b.cubes[0].origin[0] + b.cubes[0].size[0] / 2), lo, hi }
  })
}

// mob textures that a Java resource pack lays out the same way, so a pack can replace them
const PACKABLE = { zombie: 'zombie/zombie', husk: 'zombie/husk', skeleton: 'skeleton/skeleton', stray: 'skeleton/stray', wither_skeleton: 'skeleton/wither_skeleton', creeper: 'creeper/creeper', enderman: 'enderman/enderman', spider: 'spider/spider', cave_spider: 'spider/cave_spider' }
// one texture from the layers drawn over each other, or the resource pack's own if it has one
async function loadSkin (urls, packPaths = []) {
  const layers = await Promise.all(urls.map(u => u.endsWith('.tga') ? tga(u) : picture2d(u)))
  const out = document.createElement('canvas'); out.width = layers[0].width; out.height = layers[0].height
  const g = out.getContext('2d'); g.imageSmoothingEnabled = false
  for (const layer of layers) {
    let img = layer
    if (img instanceof ImageData) { img = document.createElement('canvas'); img.width = layer.width; img.height = layer.height; img.getContext('2d').putImageData(layer, 0, 0) }
    g.drawImage(img, 0, 0, out.width, out.height)
  }
  return await fromPack(packPaths, out) || out
}
const mobModels = {}, broken = new Set() // colour variants that would not load
function mobModel (name, variant) {
  const base = /_chest_boat$|_chest_raft$/.test(name) ? 'chest_boat' : /_boat$|_raft$/.test(name) ? 'boat' : /minecart$/.test(name) ? 'minecart' : name === 'giant' ? 'zombie' : name === 'illusioner' ? 'evoker' : name
  let layers = variantLayers(base, variant), key = layers ? base + ':' + variant : base
  if (broken.has(key)) { layers = null; key = base }
  if (key in mobModels) return mobModels[key]
  const entry = mobTable?.[base]
  if (!entry) return mobTable ? (mobModels[key] = false) : null
  mobModels[key] = null
  const urls = (layers || [entry.t]).map(t => BEDROCK + 'textures/entity/' + t)
  Promise.all([geometry(entry.g), loadSkin(urls, PACKABLE[base] ? ['entity/' + PACKABLE[base]] : [])])
    .then(([geo, img]) => { mobModels[key] = { bones: makeBones(geo, base), tw: geo.tw, th: geo.th, tex: glTexture(img) } })
    .catch(e => { console.warn('model', key, e.message); if (layers) broken.add(key); delete mobModels[key]; if (!layers) mobModels[key] = false })
  return null
}

// ---------- players: the standard skin layout, with the hat and jacket layer
function playerGeometry (slim, old) {
  const a = slim ? 3 : 4
  const part = (name, pivot, origin, size, uv, over, extra = {}) => ({ name, pivot, ...extra, cubes: [{ origin, size, uv }, ...(over && !(old && name !== 'head') ? [{ origin, size, uv: over, inflate: name === 'head' ? 0.5 : 0.25 }] : [])] })
  return { tw: 64, th: old ? 32 : 64, bones: [
    part('head', [0, 24, 0], [-4, 24, -4], [8, 8, 8], [0, 0], [32, 0]),
    part('body', [0, 24, 0], [-4, 12, -2], [8, 12, 4], [16, 16], [16, 32]),
    part('rightarm', [5, 22, 0], [4, 12, -2], [a, 12, 4], [40, 16], [40, 32]),
    part('leftarm', [-5, 22, 0], [-4 - a, 12, -2], [a, 12, 4], old ? [40, 16] : [32, 48], [48, 48], old ? { mirror: true } : {}),
    part('rightleg', [1.9, 12, 0], [0, 0, -2], [4, 12, 4], [0, 16], [0, 32]),
    part('leftleg', [-1.9, 12, 0], [-4, 0, -2], [4, 12, 4], old ? [0, 16] : [16, 48], [0, 48], old ? { mirror: true } : {})
  ] }
}
const skins = {}
function playerModel (hash, slim) {
  const key = (hash || 'steve') + (slim ? ':slim' : '')
  if (key in skins) return skins[key]
  skins[key] = null
  ;(hash ? skinImage(hash) : loadSkin([BEDROCK + 'textures/entity/steve.png'], ['entity/player/wide/steve'])).then(img => { const geo = playerGeometry(slim, img.height === 32); skins[key] = { bones: makeBones(geo), tw: geo.tw, th: geo.th, tex: glTexture(img) } })
    .catch(() => { skins[key] = hash ? { get bones () { return playerModel(null)?.bones || [] }, get tw () { return playerModel(null)?.tw || 64 }, get th () { return playerModel(null)?.th || 64 }, get tex () { return playerModel(null)?.tex || texture } } : false })
  return null
}

// ---------- posing and drawing
const SCALE = { elder_guardian: 2.35, cave_spider: 0.7, wither_skeleton: 1.2, husk: 1.06, giant: 6, villager: 0.94, witch: 0.94, wandering_trader: 0.94, pillager: 0.94, vindicator: 0.94, evoker: 0.94, wither: 2, player: 0.94 }
const ARMS_OUT = /^(zombie|husk|drowned|giant|zombie_villager|zombified_piglin)$/
const FLYERS = /^(bee|bat|phantom|vex|allay|parrot|ender_dragon|breeze)$/
// how one part turns: a list of [x, y, z, pivot?] in degrees, applied in order
function angles (name, part, bone, pose) {
  const swing = Math.sin(pose.step) * pose.speed * 45, flat = part.replace('_', '')
  if (part === 'head') return [[pose.pitch * 180 / Math.PI, 0, 0], [0, (pose.head || 0) * 180 / Math.PI, 0]]
  if (/spider/.test(name) && /^leg\d/.test(part)) { // eight legs spread out and down
    const side = bone.x > 0 ? 1 : -1, row = Math.floor(+part[3] / 2), yaw = [45, 22, -22, -45][row]
    return [[0, side * -yaw + swing * 0.5 * (row % 2 ? side : -side), side * -(row === 0 || row === 3 ? 40 : 32)]]
  }
  if (FLYERS.test(name) && /wing/.test(part) && !/tip|inner/.test(part)) return [[0, 0, (bone.x > 0 ? 1 : -1) * Math.sin(pose.time / (name === 'ender_dragon' ? 250 : 60)) * 35]]
  if (/squid/.test(name) && /tentacle/.test(part)) return [[Math.sin(pose.time / 400) * 25, 0, 0]]
  if (name === 'blaze' && /upbodypart/.test(flat)) return [[0, (pose.time || 0) / 12 % 360, 0, [0, 0, 0]]]
  if (flat === 'rightarm' || flat === 'leftarm') {
    const right = flat === 'rightarm'
    let forward = ARMS_OUT.test(name) ? 85 : (right ? -swing : swing)
    if (pose.sit) forward = 35
    if (right && pose.swing !== undefined) forward += Math.sin(Math.sqrt(pose.swing) * Math.PI) * 75
    return [[forward, 0, 0]]
  }
  if (/leg|^haunch/.test(part) && !/foreleg.*lower|knee/.test(part)) {
    const pivot = bone.chain.find(c => c.name === part).pivot
    if (pose.sit && /^(right|left)leg$/.test(flat)) return [[80, flat[0] === 'r' ? -18 : 18, 0]]
    return [[(pivot[0] > 0) === (pivot[2] > 0) ? swing : -swing, 0, 0]]
  }
  return null
}
const boneMoves = (name, bone, pose) => bone.chain.map(c => [c, [...(angles(name, c.name, bone, pose) || []), ...(c.rot ? [c.rot] : [])]])
// bend one point of a part, then the whole body: sneaking leans it, dying tips it over
function poseAll (p, moves, pose, part) {
  for (const [c, turns] of moves) for (const r of turns) p = turn3(p, r, r[3] || c.pivot)
  if (pose.sneak && !/leg/.test(part)) { p = turn3(p, [-28, 0, 0], [0, 12, 0]); p = [p[0], p[1] - 2, p[2]] }
  if (pose.die) p = turnZ(p, pose.die * Math.PI / 2)
  return p
}
// add one mob to the list for its texture: base = feet in world space, pose = how it stands
function addMob (lists, name, model, base, pose, scale = 1, tint = [1, 1, 1], opts = {}) {
  let list = lists.get(model.tex)
  if (!list) lists.set(model.tex, list = [])
  const size = scale * (SCALE[name] || 1) / 16
  for (const bone of model.bones) {
    const moves = boneMoves(name, bone, pose)
    for (const face of bone.faces) {
      if (face.puffed && opts.sheared) continue
      const pts = face.corners.map(p => {
        p = poseAll(p, moves, pose, bone.chain[0].name)
        const q = turnY([p[0] * size, p[1] * size, p[2] * size], pose.yaw)
        return [q[0] + base[0], q[1] + base[1], q[2] + base[2]]
      })
      const wool = face.puffed && opts.wool, col = tint.map((t, i) => face.light * t * (wool ? wool[i] : 1) * (pose.hurt && i ? 0.4 : 1))
      const [u0, v0, u1, v1] = face.uv, uv = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]
      for (const i of [0, 1, 2, 0, 2, 3]) list.push(...pts[i], uv[i][0] / model.tw, uv[i][1] / model.th, ...col)
    }
  }
}
const mobBuffer = { buf: gl.createBuffer(), n: 0 }, mobLists = new Map()
function drawMobs () {
  for (const [tex, list] of mobLists) {
    gl.bindTexture(gl.TEXTURE_2D, tex); upload(mobBuffer, list); draw(mobBuffer)
  }
  gl.bindTexture(gl.TEXTURE_2D, texture)
}
