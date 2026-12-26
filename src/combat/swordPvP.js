const { rand } = require('../util')

module.exports = (bot, ctx) => {
  let strafe = 'left', nextSwitch = 0
  return async function sword (target, d, style) {
    await ctx.equip.weapon()
    const ready = ctx.cooldownReady()
    const now = Date.now()
    if (now > nextSwitch) { strafe = strafe === 'left' ? 'right' : 'left'; nextSwitch = now + rand(500, 1400) }
    bot.setControlState('left', d < 4 && strafe === 'left')
    bot.setControlState('right', d < 4 && strafe === 'right')

    // spacing: s-tap back out if too close, especially when defensive
    const ideal = style === 'aggressive' ? 2.4 : 2.9
    bot.setControlState('forward', d > ideal)
    bot.setControlState('back', d < ideal - 0.9 || (style === 'defensive' && !ready && d < 3.2))
    bot.setControlState('sprint', d > ideal)

    // crit: jump, then hit while falling. otherwise sprint hit with w-tap reset
    const crit = style !== 'aggressive'
    if (crit && ready && d < 3.2 && bot.entity.onGround) {
      bot.setControlState('sprint', false)
      bot.setControlState('jump', true)
      return
    }
    bot.setControlState('jump', !crit && d > 6)
    const falling = !bot.entity.onGround && bot.entity.velocity.y < -0.08
    if (ready && d <= 3 && (!crit || falling)) {
      ctx.swing(target)
      bot.setControlState('forward', false)
      bot.setControlState('sprint', false) // released until next tick = sprint reset
    }
  }
}
