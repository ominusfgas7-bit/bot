const { log } = require('../util')
const UPGRADE = 'netherite_upgrade_smithing_template'
const PIECES = ['sword', 'chestplate', 'pickaxe', 'leggings', 'helmet', 'boots', 'axe']

module.exports = (bot, ctx) => {
  const { inv, craft, mining, cfg } = ctx

  // smithing slots: 0 template, 1 diamond item, 2 ingot, 3 result
  async function upgrade () {
    const piece = PIECES.map(p => inv.find('diamond_' + p)).find(Boolean)
    if (!piece || !inv.find(UPGRADE) || !inv.find('netherite_ingot')) return false
    const block = await craft.station('smithing_table')
    if (!block) return false
    const win = await bot.openBlock(block)
    try {
      const names = [UPGRADE, piece.name, 'netherite_ingot']
      for (let slot = 0; slot < 3; slot++) {
        const src = win.slots.findIndex((i, s) => s >= win.inventoryStart && i?.name === names[slot])
        if (src < 0) return false
        await bot.clickWindow(src, 0, 0)
        await bot.clickWindow(slot, 1, 0)
        await bot.clickWindow(src, 0, 0)
      }
      await bot.waitForTicks(10)
      if (!win.slots[3]) return false
      await bot.putAway(3)
      log('gear', 'netherite upgrade: ' + piece.name)
    } finally { bot.closeWindow(win) }
    return true
  }
  async function step () {
    if (inv.count('netherite_scrap') >= 4 && inv.count('gold_ingot') >= 4) return craft.craft('netherite_ingot')
    if (inv.find('ancient_debris')) return craft.smelt('ancient_debris')
    if (await upgrade()) return true
    if (!cfg.features.nether) return false
    if (bot.game.dimension === 'the_nether') {
      if (await mining.collect(n => n === 'ancient_debris', 1)) return true
      if (await mining.collect(n => n === 'nether_gold_ore', 3)) return true
      await mining.stripMine(15)
      return true
    }
    // uses an existing portal only; the bot does not build one
    const portal = bot.findBlock({ matching: bot.registry.blocksByName.nether_portal.id, maxDistance: 32 })
    if (!portal || !inv.best('chestplate')) return false
    await ctx.nav.go(portal.position, 0)
    await bot.waitForTicks(120)
    return true
  }
  return { step, upgrade }
}
