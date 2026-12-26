const { sleep } = require('../util')

module.exports = (bot, ctx) => {
  let last = 0
  const can = () => ctx.cfg.features.mace && !!ctx.inv.find('mace') && !!ctx.inv.find('wind_charge') &&
    bot.health > 12 && Date.now() - last > 4000

  // launch with a wind charge, then smash on the way down
  async function smash (target) {
    last = Date.now()
    ctx.nav.stop()
    await ctx.equip.hold('wind_charge')
    await bot.look(bot.entity.yaw, -Math.PI / 2, true)
    bot.setControlState('jump', true)
    bot.activateItem()
    await sleep(100)
    bot.setControlState('jump', false)
    await ctx.equip.hold('mace')
    for (let t = 0; t < 50 && target.isValid; t++) {
      await bot.lookAt(target.position.offset(0, 1.2, 0), true)
      const d = ctx.threats.dist(target)
      bot.setControlState('forward', d > 1.5)
      if (bot.entity.velocity.y < -0.3 && d <= 3.2) { ctx.swing(target); break }
      if (t > 8 && bot.entity.onGround) break
      await bot.waitForTicks(1)
    }
    bot.clearControlStates()
  }
  return { can, smash }
}
