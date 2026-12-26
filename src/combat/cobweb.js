const { Vec3 } = require('vec3')

// drop a cobweb on the opponent's feet to trap them
module.exports = (bot, ctx) => {
  let last = 0
  return async function web (target, d) {
    if (!ctx.inv.find('cobweb') || d > 4 || Date.now() - last < 6000) return false
    const feet = target.position.floored()
    const ground = bot.blockAt(feet.offset(0, -1, 0))
    if (bot.blockAt(feet)?.name !== 'air' || ground?.boundingBox !== 'block') return false
    last = Date.now()
    await ctx.equip.hold('cobweb')
    await bot.placeBlock(ground, new Vec3(0, 1, 0)).catch(() => {})
    await ctx.equip.weapon()
    return true
  }
}
