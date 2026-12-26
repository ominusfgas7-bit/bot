// water bucket clutch: place water just before hitting the ground, then pick it back up
const { log } = require('../util')

module.exports = (bot, ctx) => {
  let busy = false
  const solidBelow = () => {
    const p = bot.entity.position
    for (let d = 0; d <= 8; d++) {
      const b = bot.blockAt(p.offset(0, -d, 0))
      if (b?.name === 'water') return null
      if (b?.boundingBox === 'block') return p.y - (b.position.y + 1)
    }
    return null
  }
  async function clutch () {
    if (busy || !bot.entity || bot.entity.velocity.y > -0.6 || bot.entity.elytraFlying) return
    if (bot.game.dimension === 'the_nether' || bot.heldItem?.name === 'mace' || !ctx.inv.find('water_bucket') && bot.heldItem?.name !== 'water_bucket') return
    const gap = solidBelow()
    if (gap === null) return
    busy = true
    try {
      await ctx.equip.hold('water_bucket')
      await bot.look(bot.entity.yaw, -Math.PI / 2, true)
      for (let t = 0; t < 30 && !bot.entity.onGround; t++) {
        const left = solidBelow()
        if (left !== null && left < 3.5) { bot.activateItem(); log('clutch', 'water placed'); break }
        await bot.waitForTicks(1)
      }
      await bot.waitForTicks(8)
      if (await ctx.equip.hold('bucket')) bot.activateItem()
    } catch (e) {
      log.debug('clutch', e.message)
    } finally { busy = false }
  }
  bot.on('physicsTick', clutch)
}
