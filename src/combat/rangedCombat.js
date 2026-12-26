const { sleep } = require('../util')

module.exports = (bot, ctx) => {
  const { inv } = ctx
  const canShoot = () => !!(inv.find('bow') || inv.find('crossbow')) && inv.count(n => n.endsWith('arrow')) > 0

  // lead the target and compensate for arrow drop (approximation)
  function aim (target, speed) {
    const ticks = target.position.distanceTo(bot.entity.position) / speed
    return target.position.plus(target.velocity.scaled(Math.min(ticks, 12)))
      .offset(0, (target.height || 1.6) * 0.6 + 0.025 * ticks * ticks, 0)
  }
  async function shoot (target) {
    const crossbow = !!inv.find('crossbow')
    await ctx.equip.hold(crossbow ? 'crossbow' : 'bow')
    ctx.nav.stop()
    bot.activateItem()
    for (let i = 0; i < (crossbow ? 13 : 11); i++) {
      await bot.lookAt(aim(target, 3), true)
      await sleep(100)
    }
    await bot.lookAt(aim(target, 3), true)
    bot.deactivateItem()
    if (crossbow) { await sleep(150); bot.activateItem(); bot.deactivateItem() }
  }
  return { shoot, canShoot }
}
