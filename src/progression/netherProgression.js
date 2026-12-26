const { log } = require('../util')
const { state, save } = require('../memory/stateManager')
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
  const portal = require('./portal')(bot, ctx)
  const enabled = () => cfg.features.netherite !== false
  const owns = name => inv.has(name)
  const done = () => ['sword', 'chestplate', 'pickaxe', 'leggings', 'helmet', 'boots', 'axe'].every(p => owns('netherite_' + p))

  async function step () {
    if (!enabled() || done()) return false
    if (inv.count('gold_nugget') >= 9 && inv.count('gold_ingot') < 8) return craft.craft('gold_ingot')
    if (inv.count('netherite_scrap') >= 4 && inv.count('gold_ingot') >= 4) return craft.craft('netherite_ingot')
    if (inv.find('ancient_debris')) return craft.smelt('ancient_debris')
    // copy the template so there is one for every piece
    if (inv.count(UPGRADE) === 1 && inv.count('diamond') >= 7 && inv.find('netherrack')) return craft.craft(UPGRADE)
    if (await upgrade()) return true

    if (bot.game.dimension !== 'the_nether') {
      // needs diamond armour and food before going
      if (!['helmet', 'chestplate', 'leggings', 'boots'].every(p => inv.has('diamond_' + p) || inv.has('netherite_' + p))) return false
      if (ctx.food.supply() < 8) return false
      if (!owns('golden_boots') && inv.count('gold_ingot') >= 4) return craft.craft('golden_boots')
      return portal.enter()
    }
    // go home when low on food
    if (ctx.food.supply() < 3) { ctx.task('leaving the nether for food'); return portal.enter() }
    if (await bastion()) return true
    if (await mining.collect(n => n === 'ancient_debris', 1)) return true
    if (await mining.collect(n => n === 'nether_gold_ore', 3)) return true
    if (bot.entity.position.y > 20 || bot.entity.position.y < 10) await mining.stripMine(15)
    else await mining.stripMine(Math.floor(bot.entity.position.y))
    return true
  }
  // the upgrade template only comes from bastion chests
  async function bastion () {
    if (inv.find(UPGRADE)) return false
    const ids = n => bot.registry.blocksByName[n].id
    if (!bot.findBlock({ matching: ids('gilded_blackstone'), maxDistance: 48 })) return false
    const seen = state.bastionChests || (state.bastionChests = [])
    const pos = bot.findBlocks({ matching: ids('chest'), maxDistance: 48, count: 12 })
      .find(p => !seen.includes(p.toString()))
    if (!pos) return false
    seen.push(pos.toString()); save()
    await ctx.nav.go(pos, 2)
    const chest = await bot.openContainer(bot.blockAt(pos))
    try {
      for (const i of chest.containerItems()) {
        if (/smithing_template|ancient_debris|netherite|gold|diamond/.test(i.name)) await chest.withdraw(i.type, null, i.count).catch(() => {})
      }
    } finally { chest.close() }
    return true
  }
  return { step, upgrade }
}
