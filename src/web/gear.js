// what mobs and players wear and hold, their colours, and flying things
const DYES = ['f9fffe', 'f9801d', 'c74ebd', '3ab3da', 'fed83d', '80c71f', 'f38baa', '474f52', '9d9d97', '169c9c', '8932b8', '3c44aa', '835432', '5e7c16', 'b02e26', '1d1d21']
  .map(h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255))
const HORSES = ['white', 'creamy', 'chestnut', 'brown', 'black', 'gray', 'darkbrown'], MARKS = ['', 'white', 'whitefield', 'whitedots', 'blackdots']
const VILLAGER_TYPES = ['desert', 'jungle', 'plains', 'savanna', 'snow', 'swamp', 'taiga']
const JOBS = ['', 'armorer', 'butcher', 'cartographer', 'cleric', 'farmer', 'fisherman', 'fletcher', 'leatherworker', 'librarian', 'stonemason', 'nitwit', 'shepherd', 'toolsmith', 'weaponsmith']
const pickOne = (list, i) => list[i] || list[0]
// the texture files, layered, for a mob of this colour or profession (null = its usual one)
function variantLayers (name, v) {
  if (v === undefined || v === null) return null
  if (name === 'horse') return [`horse2/horse_${pickOne(HORSES, v & 255)}.png`, ...(MARKS[v >> 8] ? [`horse2/horse_markings_${MARKS[v >> 8]}.png`] : [])]
  if (name === 'axolotl') return [`axolotl/axolotl_${pickOne(['lucy', 'wild', 'gold', 'cyan', 'blue'], v)}.png`]
  if (name === 'parrot') return [`parrot/parrot_${pickOne(['red_blue', 'blue', 'green', 'yellow_blue', 'grey'], v)}.png`]
  if (name === 'llama') return [`llama/llama_${pickOne(['creamy', 'white', 'brown', 'gray'], v)}.png`]
  if (name === 'fox') return [`fox/${v ? 'arctic_fox' : 'fox'}.png`]
  if (name === 'mooshroom') return [`cow/${v ? 'brown_mooshroom' : 'mooshroom'}.png`]
  if (name === 'villager' || name === 'zombie_villager') {
    const [type, job] = String(v).split(',').map(Number), zombie = name === 'zombie_villager'
    const folder = zombie ? 'zombie_villager2' : 'villager2', biome = pickOne(VILLAGER_TYPES, type)
    return [zombie ? 'zombie_villager2/zombie-villager.png' : 'villager2/villager.png',
      zombie ? `${folder}/biomes/biome-${biome}-zombie.png` : `${folder}/biomes/biome_${biome}.png`,
      ...(JOBS[job] ? [`${folder}/professions/${JOBS[job]}.tga`] : [])]
  }
  return null
}

// ---------- armour
const ARMOR = { leather: 'leather', chainmail: 'chain', iron: 'iron', golden: 'gold', diamond: 'diamond', netherite: 'netherite', copper: 'copper', turtle: 'turtle' }
const HUMANOID = /^(player|zombie|husk|drowned|skeleton|stray|bogged|parched|wither_skeleton|zombified_piglin|piglin|piglin_brute|armor_stand|giant)$/
function armorGeometry (piece) {
  const part = (name, pivot, origin, size, uv, inflate, mirror) => ({ name, pivot, mirror, cubes: [{ origin, size, uv, inflate }] })
  const leg = i => [part('rightleg', [1.9, 12, 0], [0, 0, -2], [4, 12, 4], [0, 16], i), part('leftleg', [-1.9, 12, 0], [-4, 0, -2], [4, 12, 4], [0, 16], i, true)]
  const body = i => part('body', [0, 24, 0], [-4, 12, -2], [8, 12, 4], [16, 16], i)
  const bones = piece === 'helmet' ? [part('head', [0, 24, 0], [-4, 24, -4], [8, 8, 8], [0, 0], 1)]
    : piece === 'chestplate' ? [body(1.01), part('rightarm', [5, 22, 0], [4, 12, -2], [4, 12, 4], [40, 16], 1), part('leftarm', [-5, 22, 0], [-8, 12, -2], [4, 12, 4], [40, 16], 1, true)]
      : piece === 'leggings' ? [body(0.5), ...leg(0.5)] : leg(1)
  return { tw: 64, th: 32, bones }
}
const armors = {}
function armorModel (material, piece) {
  const key = material + '_' + piece
  if (key in armors) return armors[key]
  armors[key] = null
  const layer = piece === 'leggings' ? 2 : 1, java = material === 'chain' ? 'chainmail' : material === 'turtle' ? 'turtle_scute' : material
  const url = BEDROCK + `textures/models/armor/${material}_${layer}.${material === 'leather' ? 'tga' : 'png'}`
  loadSkin([url], [`entity/equipment/${layer === 2 ? 'humanoid_leggings' : 'humanoid'}/${java}`, `models/armor/${java}_layer_${layer}`])
    .then(img => { armors[key] = { bones: makeBones(armorGeometry(piece)), tw: 64, th: 32, tex: glTexture(img) } })
    .catch(() => { armors[key] = false })
  return null
}
let elytra = null
function elytraModel () {
  if (elytra !== null) return elytra || null
  elytra = false
  const wing = side => ({ name: side > 0 ? 'rightwing' : 'leftwing', pivot: [side * 5, 24, 2], rotation: [-15, 0, side * 15], mirror: side > 0, cubes: [{ origin: [side > 0 ? -5 : -5, 4, 2], size: [10, 20, 2], uv: [22, 0] }] })
  loadSkin([BEDROCK + 'textures/models/armor/elytra.png'], ['entity/equipment/wings/elytra', 'entity/elytra'])
    .then(img => { elytra = { bones: makeBones({ bones: [wing(1), wing(-1)] }), tw: 64, th: 32, tex: glTexture(img) } }).catch(() => {})
  return null
}
const TOOLS = /sword|_axe|pickaxe|shovel|_hoe|mace|trident|spear|stick|rod$|bone$/
// gear = [main hand, off hand, boots, leggings, chestplate, helmet]
function addGear (atlasOut, lists, name, model, base, pose, scale, gear) {
  if (!gear) return
  const [main, off, ...worn] = gear
  if (HUMANOID.test(name)) {
    for (const item of worn) {
      if (!item) continue
      if (item.name === 'elytra') { const m = elytraModel(); if (m) addMob(lists, name, m, base, pose, scale); continue }
      const m = /^(\w+?)_(helmet|chestplate|leggings|boots)$/.exec(item.name)
      const armor = m && ARMOR[m[1]] && armorModel(ARMOR[m[1]], m[2])
      if (!armor) continue
      let tint = m[1] === 'leather' ? (item.dye !== undefined ? [16, 8, 0].map(s => (item.dye >> s & 255) / 255) : [0.63, 0.4, 0.25]) : [1, 1, 1]
      if (item.glint) { const g = 0.5 + 0.5 * Math.sin(performance.now() / 300); tint = [tint[0] * (1 + 0.15 * g), tint[1] * (1 - 0.2 * g), tint[2] * (1 + 0.6 * g)] }
      addMob(lists, name, armor, base, pose, scale, tint)
    }
  }
  const size = scale * (SCALE[name] || 1) / 16
  const toWorld = p => { const q = turnY([p[0] * size, p[1] * size, p[2] * size], pose.yaw); return [q[0] + base[0], q[1] + base[1], q[2] + base[2]] }
  const attach = (item, partName, place) => {
    const bone = model.bones.find(b => b.chain[0].name.replace('_', '') === partName)
    const m = bone && item && model3d(item.name)
    if (!m) return
    const moves = boneMoves(name, bone, pose)
    const hand = [(bone.lo[0] + bone.hi[0]) / 2, partName === 'head' ? (bone.lo[1] + bone.hi[1]) / 2 : bone.lo[1] + 1.5, (bone.lo[2] + bone.hi[2]) / 2]
    emit(atlasOut, m, p => toWorld(poseAll(place(p, m, item.name).map((v, i) => v + hand[i]), moves, pose, partName)))
  }
  const inHand = side => (p, m, item) => {
    if (m.kind === 'shield') { const q = turnY([(p[0] + 0.5) * 16, (p[1] + 0.5) * 16, (p[2] + 0.5) * 16 - 1.5], side * Math.PI / 2); return [q[0] + side * 2, q[1] + 2, q[2]] }
    if (m.kind === 'block') return [p[0] * 5, p[1] * 5 - 1, p[2] * 5 - 2]
    const tool = TOOLS.test(item)
    const q = turnY(tool ? [(p[0] + 0.3) * 14, (p[1] + 0.3) * 14, p[2] * 14] : [p[0] * 8, p[1] * 8, p[2] * 8], Math.PI / 2)
    return tool ? q : [q[0], q[1], q[2] - 2]
  }
  attach(main, 'rightarm', inHand(1))
  attach(off, 'leftarm', inHand(-1))
  const hat = worn[3]
  if (hat && !/_helmet$/.test(hat.name) && HUMANOID.test(name)) attach(hat, 'head', (p, m) => m.kind === 'block' ? p.map(v => v * 9) : [p[0] * 8, p[1] * 8, p[2] * 8 - 5])
}

// ---------- things that fly or fall
const THROWN = { ender_pearl: 'ender_pearl', snowball: 'snowball', egg: 'egg', potion: 'splash_potion', splash_potion: 'splash_potion', lingering_potion: 'lingering_potion', experience_bottle: 'experience_bottle', eye_of_ender: 'ender_eye', fireball: 'fire_charge', small_fireball: 'fire_charge', dragon_fireball: 'dragon_breath' }
let orbTexture = null
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = v => { const n = Math.hypot(...v) || 1; return v.map(x => x / n) }
// returns false when this entity is not one of these
function addThing (atlasOut, lists, e, m, at, last) {
  const [x, y, z] = at
  const face = (item, size, lift) => { const d = model3d(item); if (d) emit(atlasOut, d, p => { const q = turnY(p.map(v => v * size), cam.yaw); return [x + q[0], y + lift + q[1], z + q[2]] }) }
  if (e.name === 'arrow' || e.name === 'spectral_arrow') {
    const moved = at.map((v, i) => v - last[i])
    if (Math.hypot(...moved) > 0.02) m.dir = unit(moved)
    m.dir ||= [Math.sin(e.yaw) * Math.cos(e.pitch), Math.sin(-e.pitch), -Math.cos(e.yaw) * Math.cos(e.pitch)]
    const f = m.dir, r = unit(Math.abs(f[1]) > 0.99 ? [1, 0, 0] : cross3(f, [0, 1, 0])), u = cross3(r, f), d = model3d(e.name)
    if (d) for (const [a, b] of [[u, r], [r, u]]) emit(atlasOut, d, p => { const q = turnZ(p, -Math.PI / 4); return [0, 1, 2].map(i => at[i] + (f[i] * q[0] + a[i] * q[1] + b[i] * q[2]) * 0.7) })
  } else if (THROWN[e.name]) face(THROWN[e.name], 0.35, 0.15)
  else if (e.name === 'firework_rocket') face('firework_rocket', 0.4, 0.2)
  else if (e.name === 'tnt' || e.name === 'falling_block') {
    const d = model3d(e.name === 'tnt' ? 'tnt' : e.block || 'sand')
    if (d) emit(atlasOut, d, p => [x + p[0] * 0.98, y + 0.49 + p[1] * 0.98, z + p[2] * 0.98])
  } else if (e.name === 'experience_orb' || e.orb) {
    if (orbTexture === null) { orbTexture = false; loadSkin([BEDROCK + 'textures/entity/experience_orb.png'], ['entity/experience_orb']).then(img => { orbTexture = glTexture(img) }).catch(() => {}) }
    if (!orbTexture) return true
    let list = lists.get(orbTexture)
    if (!list) lists.set(orbTexture, list = [])
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 200 + e.id), col = [pulse, 1, 0.1]
    const corners = [[-0.15, -0.15], [0.15, -0.15], [0.15, 0.15], [-0.15, 0.15]].map(([a, b]) => { const q = turnY([a, b, 0], cam.yaw); return [x + q[0], y + 0.2 + q[1], z + q[2]] })
    const uv = [[0.25, 0.5], [0.5, 0.5], [0.5, 0.25], [0.25, 0.25]]
    for (const i of [0, 1, 2, 0, 2, 3]) list.push(...corners[i], ...uv[i], ...col)
  } else return false
  return true
}
