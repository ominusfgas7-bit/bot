// what the browser needs to draw an item or a name the way Java Edition shows it
const nbt = require('prismarine-nbt')
const chats = new Map()

// a chat component (renamed item, lore, mob name) as text with § colour codes
function text (bot, value) {
  if (value === undefined || value === null || value === '') return undefined
  try {
    if (!chats.has(bot.version)) chats.set(bot.version, require('prismarine-chat')(bot.registry))
    const Chat = chats.get(bot.version)
    if (typeof value === 'string') {
      try { value = JSON.parse(value) } catch { return value }
      return new Chat(value).toMotd() || undefined
    }
    return (value.type ? Chat.fromNotch(value) : new Chat(value)).toMotd() || undefined
  } catch { return undefined }
}
const pretty = id => String(id).replace('minecraft:', '').replace(/_/g, ' ').replace(/(^| )\w/g, c => c.toUpperCase())
// the first mob id anywhere inside spawner data
function mobIn (data, depth = 0) {
  if (!data || typeof data !== 'object' || depth > 6) return null
  const id = data.entity?.id || data.EntityTag?.id
  if (typeof id === 'string') return id.replace('minecraft:', '')
  for (const v of Object.values(data)) { const found = mobIn(v, depth + 1); if (found) return found }
  return null
}
const simple = v => { try { return v?.type ? nbt.simplify(v) : v } catch { return v } }

function item (bot, i, inside) {
  if (!i) return null
  const c = i.componentMap, get = k => c?.get(k)?.data
  const out = { name: i.name, count: i.count, label: i.displayName }
  try {
    const custom = text(bot, i.customName)
    if (custom) { out.label = custom; out.renamed = true } else out.label = text(bot, get('item_name')) || out.label
    const lore = [].concat(i.customLore || []).map(l => text(bot, l)).filter(Boolean)
    if (lore.length) out.lore = lore.slice(0, 20)
    let ench = get('enchantments') || get('stored_enchantments') || i.enchants
    ench = [].concat(ench?.enchantments || ench || [])
    if (ench.length) out.ench = ench.map(e => [pretty(e.name || bot.registry.enchantments[e.id]?.name || 'enchantment ' + e.id), e.level || e.lvl])
    out.glint = !!(ench.length || get('enchantment_glint_override') || /enchanted_(book|golden_apple)/.test(i.name))
    const dye = get('dyed_color')
    if (dye !== undefined) out.dye = dye.color ?? dye.rgb ?? dye
    const max = get('max_damage') || i.maxDurability
    if (max) { out.max = max; out.damage = i.durabilityUsed || 0 }
    // a spawner or spawn egg: say which mob
    const mob = /spawner/.test(i.name) && mobIn(simple(get('block_entity_data')?.data || get('block_entity_data') || i.nbt))
    if (mob) out.mob = pretty(mob)
    const contents = get('container')?.contents
    if (contents && !inside) {
      const Item = require('prismarine-item')(bot.registry)
      out.contents = contents.map(s => item(bot, Item.fromNotch(s), true)).filter(Boolean).map(x => `${x.label} x${x.count}`).slice(0, 27)
    }
  } catch {} // an odd component must not hide the item
  return out
}
// what a spawner block in the world makes
const spawnerMob = block => { const m = mobIn(block?.blockEntity); return m ? pretty(m) : null }

module.exports = { item, text, spawnerMob }
