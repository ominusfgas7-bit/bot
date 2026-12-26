const { sleep, tier, log } = require('../util')
const { state, remember } = require('../memory/stateManager')
const DROPS = ['trial_key', 'ominous_trial_key', 'ominous_bottle', 'heavy_core', 'breeze_rod']

module.exports = (bot, ctx) => {
  const { inv } = ctx
  state.vaults = state.vaults || []
  const armored = () => [5, 6, 7, 8].every(s => tier(bot.inventory.slots[s]?.name) >= tier('diamond_x'))
  const fit = () => armored() && inv.best('sword') && bot.health > 16 && ctx.food.supply() >= 8
  const used = p => state.vaults.some(v => v.x === p.x && v.y === p.y && v.z === p.z)
  const find = (name, extra = () => true) => {
    const block = bot.registry.blocksByName[name]
    if (!block) return null
    return bot.findBlocks({ matching: block.id, maxDistance: 48, count: 30 })
      .map(p => bot.blockAt(p)).find(b => b && !used(b.position) && extra(b))
  }

  async function pickUp () {
    const drop = bot.nearestEntity(e => e.name === 'item' && DROPS.includes(e.getDroppedItem?.()?.name) &&
      e.position.distanceTo(bot.entity.position) < 24)
    if (!drop) return false
    await ctx.nav.go(drop.position, 0)
    return true
  }

  return async function step () {
    if (!inv.has('mace') && inv.find('heavy_core') && inv.find('breeze_rod')) return ctx.craft.craft('mace', false)
    if (inv.has('mace') && inv.count('wind_charge') < 8 && inv.find('breeze_rod')) return ctx.craft.craft('wind_charge', false)
    if (inv.has('mace') && inv.count('wind_charge') >= 8) return false
    if (!fit()) return false
    if (await pickUp()) return true

    for (const [key, ominous] of [['ominous_trial_key', true], ['trial_key', false]]) {
      if (!inv.find(key)) continue
      const vault = find('vault', b => String(b.getProperties().ominous) === String(ominous))
      if (!vault) continue
      await ctx.nav.go(vault.position, 2)
      await ctx.equip.hold(key)
      await bot.activateBlock(vault)
      remember('vaults', vault.position, 200)
      await sleep(4000)
      await pickUp()
      return true
    }
    const spawner = find('trial_spawner', b => String(b.getProperties().trial_spawner_state) !== 'cooldown')
    if (!spawner) return false
    await ctx.nav.go(spawner.position, 3)
    const bottle = inv.find('ominous_bottle')
    if (bottle && bot.health >= 20) {   // ominous trial: the only source of heavy cores
      log('trial', 'starting ominous trial')
      await bot.equip(bottle, 'hand')
      await bot.consume()
    }
    await sleep(2000)                   // combat module handles whatever spawns
    return true
  }
}
