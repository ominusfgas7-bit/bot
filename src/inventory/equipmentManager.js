const { tier } = require('../util')
const ARMOR = { helmet: ['head', 5], chestplate: ['torso', 6], leggings: ['legs', 7], boots: ['feet', 8] }

module.exports = (bot, inv) => {
  const lowDurability = item => item?.maxDurability &&
    item.maxDurability - (item.durabilityUsed || 0) < item.maxDurability * 0.08

  async function armor () {
    for (const [type, [dest, slot]] of Object.entries(ARMOR)) {
      // piglins leave the bot alone while it wears gold
      const gold = type === 'boots' && bot.game.dimension === 'the_nether' && (inv.find('golden_boots') ||
        (bot.inventory.slots[8]?.name === 'golden_boots' ? bot.inventory.slots[8] : null))
      if (gold) { if (bot.inventory.slots[8]?.name !== 'golden_boots') await bot.equip(gold, dest); continue }
      const item = inv.best(type)
      const on = bot.inventory.slots[slot]
      if (item && (!on || tier(item.name) > tier(on.name))) await bot.equip(item, dest)
    }
  }
  async function offhand () {
    const want = inv.find('totem_of_undying') || inv.find('shield')
    const on = bot.inventory.slots[45]
    if (want && on?.name !== 'totem_of_undying' && on?.name !== want.name) await bot.equip(want, 'off-hand')
  }
  async function hold (name) {
    if (!name) return false
    if (bot.heldItem?.name === name) return true
    const item = inv.find(name)
    if (!item) return false
    await bot.equip(item, 'hand')
    return true
  }
  const weapon = () => hold(['sword', 'axe', 'mace', 'spear', 'pickaxe'].map(t => inv.best(t)).find(Boolean)?.name)
  return { armor, offhand, hold, weapon, lowDurability }
}
