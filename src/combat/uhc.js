const { Vec3 } = require('vec3')

// UHC tricks: lava on the opponent, water when burning, web while retreating
module.exports = (bot, ctx) => {
  const { inv, equip, cfg } = ctx
  let lastLava = 0, lastWeb = 0

  async function useBucket (name, at) {
    if (!await equip.hold(name)) return false
    await bot.lookAt(at, true)
    bot.activateItem()
    await bot.waitForTicks(3)
    return true
  }
  // returns true when it used this tick
  async function lava (target, d) {
    if (!cfg.features.lava || !inv.find('lava_bucket') || d > 3.5 || d < 1.8 || Date.now() - lastLava < 12000) return false
    const feet = target.position.floored()
    if (bot.blockAt(feet)?.name !== 'air' || bot.blockAt(feet.offset(0, -1, 0))?.boundingBox !== 'block') return false
    // never near friends
    if (Object.values(bot.players).some(p => p.entity && ctx.threats.isFriend(p.username) && p.entity.position.distanceTo(feet) < 8)) return false
    lastLava = Date.now()
    await useBucket('lava_bucket', feet.offset(0.5, 0, 0.5))
    await bot.waitForTicks(15)
    // take it back so it does not flow over builds
    if (bot.blockAt(feet)?.name === 'lava') await useBucket('bucket', feet.offset(0.5, 0.5, 0.5))
    await equip.weapon()
    return true
  }
  async function extinguish () {
    const onFire = bot.entity.metadata?.[0] & 1
    if (!onFire || !inv.find('water_bucket') || bot.game.dimension === 'the_nether') return false
    const feet = bot.entity.position.floored()
    if (bot.blockAt(feet.offset(0, -1, 0))?.boundingBox !== 'block') return false
    await useBucket('water_bucket', feet.offset(0.5, 0, 0.5))
    await bot.waitForTicks(6)
    await useBucket('bucket', feet.offset(0.5, 0.5, 0.5))
    return true
  }
  // web between the bot and the chaser while running
  async function runningWeb (target) {
    if (!inv.find('cobweb') || Date.now() - lastWeb < 5000 || ctx.threats.dist(target) > 6) return
    const step = target.position.minus(bot.entity.position)
    step.y = 0
    if (!step.norm()) return
    const spot = bot.entity.position.plus(step.normalize().scaled(1.5)).floored()
    const ground = bot.blockAt(spot.offset(0, -1, 0))
    if (bot.blockAt(spot)?.name !== 'air' || ground?.boundingBox !== 'block') return
    lastWeb = Date.now()
    await equip.hold('cobweb')
    await bot.placeBlock(ground, new Vec3(0, 1, 0)).catch(() => {})
  }
  return { lava, extinguish, runningWeb }
}
