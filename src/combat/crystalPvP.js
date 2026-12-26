const { Vec3 } = require('vec3')
const { sleep, log } = require('../util')
const UP = new Vec3(0, 1, 0)

// worst case explosion damage (full exposure), reduced by armour
function damage (distance, power, armorPoints) {
  const impact = Math.max(0, 1 - distance / (power * 2))
  if (!impact) return 0
  const raw = (impact * impact + impact) / 2 * 7 * power + 1
  return raw * (1 - Math.min(20, armorPoints) / 25 * 0.6)
}

module.exports = (bot, ctx) => {
  const { inv, cfg } = ctx
  let last = 0
  const armor = () => [5, 6, 7, 8].filter(s => bot.inventory.slots[s]).length * 3
  const safe = (pos, power) => {
    const self = damage(bot.entity.position.distanceTo(pos), power, armor())
    return self < bot.health - 8 && self < 10
  }
  const allySafe = pos => !Object.values(bot.players).some(p =>
    p.entity && ctx.threats.isFriend(p.username) && p.entity.position.distanceTo(pos) < 10)
  const ready = () => Date.now() - last > 1200 && inv.has('totem_of_undying') && bot.health > 14

  const can = () => cfg.features.crystal && ready() && !!inv.find('end_crystal')

  async function crystal (target) {
    const base = bot.findBlocks({
      matching: b => !!b && (b.name === 'obsidian' || b.name === 'bedrock'), maxDistance: 4, count: 20
    }).find(p => bot.blockAt(p.offset(0, 1, 0))?.name === 'air' && bot.blockAt(p.offset(0, 2, 0))?.name === 'air' &&
      target.position.distanceTo(p.offset(0.5, 1, 0.5)) < 4 &&
      safe(p.offset(0.5, 1, 0.5), 6) && allySafe(p))
    last = Date.now()
    if (!base) {
      // put obsidian beside the target for the next cycle
      const spot = target.position.floored().offset(1, -1, 0)
      const ground = bot.blockAt(spot.offset(0, -1, 0))
      if (inv.find('obsidian') && ground?.boundingBox === 'block' && bot.blockAt(spot)?.name === 'air') {
        await ctx.equip.hold('obsidian')
        await bot.placeBlock(ground, UP).catch(() => {})
      }
      return
    }
    await ctx.equip.hold('end_crystal')
    const entity = await bot.placeEntity(bot.blockAt(base), UP)
    if (entity && safe(entity.position, 6)) bot.attack(entity)
    log.debug('crystal', 'detonated')
  }

  // respawn anchor: explodes outside the nether
  const canAnchor = () => cfg.features.anchor && ready() && bot.game.dimension === 'overworld' &&
    !!inv.find('respawn_anchor') && !!inv.find('glowstone')

  async function anchor (target) {
    const spot = target.position.floored().offset(1, 0, 0)
    const ground = bot.blockAt(spot.offset(0, -1, 0))
    last = Date.now()
    if (ground?.boundingBox !== 'block' || bot.blockAt(spot)?.name !== 'air') return
    if (!safe(spot.offset(0.5, 0.5, 0.5), 5) || !allySafe(spot)) return
    await ctx.equip.hold('respawn_anchor')
    await bot.placeBlock(ground, UP)
    await ctx.equip.hold('glowstone')
    await bot.activateBlock(bot.blockAt(spot))
    await sleep(100)
    await ctx.equip.weapon()
    await bot.activateBlock(bot.blockAt(spot))
  }
  return { can, crystal, canAnchor, anchor, damage }
}
