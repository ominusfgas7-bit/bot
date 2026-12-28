const { tier } = require('../util')
const GEAR = [['pickaxe', 3], ['sword', 2], ['chestplate', 8], ['leggings', 7], ['helmet', 5], ['boots', 4], ['axe', 3], ['spear', 1]]

module.exports = (bot, ctx) => {
  const { inv, craft, gather, mining, explore } = ctx
  const depth = require('../ai/survivalLearn')(ctx)
  const cobble = () => inv.count(n => n === 'cobblestone' || n === 'cobbled_deepslate')
  const ownsAt = (slot, min) => inv.has(`netherite_${slot}`) || inv.has(`diamond_${slot}`) ||
    (min === 'iron' && inv.has(`iron_${slot}`))

  // no pickaxe means stuck underground, so make a new one first
  ctx.repick = async () => {
    if (inv.best('pickaxe')) return false
    const iron = inv.count('iron_ingot') + inv.count('raw_iron') >= 3
    if (!iron && cobble() < 3) return false
    ctx.task('replacing my pickaxe')
    if (inv.count(n => n.endsWith('_planks')) < 6 && inv.count(gather.isLog)) { await gather.planks(); return true }
    if (inv.count('stick') < 2) return craft.craft('stick', false)
    if (iron && inv.count('iron_ingot') < 3 && inv.count('raw_iron')) return craft.smelt('raw_iron')
    if (iron && inv.count('iron_ingot') >= 3 && await craft.craft('iron_pickaxe')) return true
    return cobble() >= 3 ? craft.craft('stone_pickaxe') : false
  }

  // does exactly one next step, then returns so combat can interrupt
  return async function step () {
    if (gather.woodStock() < 6) { ctx.task('chopping wood'); return gather.wood() }
    ctx.task('crafting basic tools')
    if (inv.count(n => n.endsWith('_planks')) < 8 && inv.count(gather.isLog)) return gather.planks()
    if (inv.count('stick') < 4) return craft.craft('stick', false)

    ctx.task('making stone tools')
    const pickTier = tier(inv.best('pickaxe')?.name)
    if (pickTier < 0) return craft.craft('wooden_pickaxe')
    if (pickTier < 2) return cobble() < 3 ? gather.stone() : craft.craft('stone_pickaxe')
    if (!inv.best('sword')) return cobble() < 2 ? gather.stone() : craft.craft('stone_sword')
    if (!inv.has('furnace') && !bot.findBlock({ matching: bot.registry.blocksByName.furnace.id, maxDistance: 24 })) {
      return inv.count('cobblestone') < 8 ? gather.stone() : craft.craft('furnace')
    }
    ctx.task('looking for coal')
    if (inv.count(n => n === 'coal' || n === 'charcoal') < 4 && await gather.coal()) return

    for (const mat of ['iron', 'diamond']) {
      const ingot = mat === 'iron' ? 'iron_ingot' : 'diamond'
      // iron pickaxe first, then shield, then the rest
      if (mat === 'iron' && !inv.has('shield') && inv.best('pickaxe') && tier(inv.best('pickaxe').name) >= tier('iron_x') &&
          inv.count('iron_ingot') >= 1) return craft.craft('shield')
      const want = GEAR.find(([slot]) => !ownsAt(slot, mat))
      if (!want) continue
      const [slot, need] = want
      ctx.task(`getting ${mat} ${slot}`)
      if (inv.count(ingot) >= need) return craft.craft(`${mat}_${slot}`)
      if (mat === 'iron' && inv.count('raw_iron') >= need - inv.count(ingot)) return craft.smelt('raw_iron')
      if (!await mining.collect(n => n.endsWith(mat + '_ore'), 3)) await mining.stripMine(depth(mat))
      return
    }
    if (!ctx.hasHome()) { ctx.task('digging an underground home'); return ctx.base() }
    ctx.task('exploring')
    if (ctx.cfg.features.trial && await ctx.trial()) return
    if (await ctx.nether.step()) return
    if (ctx.cfg.features.enchant && await ctx.enchant()) return
    if (await explore.loot()) return
    await explore.wander()
  }
}
