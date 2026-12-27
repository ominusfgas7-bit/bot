const { rand } = require('../util')
const REACH = 3.0      // vanilla survival reach: hits from further away don't land
const SPACE = 3.5      // where the bot waits while its attack recharges

module.exports = (bot, ctx) => {
  let strafe = 'left', nextSwitch = 0, tapUntil = 0, critNext = false
  return async function sword (target, d, style) {
    await ctx.equip.weapon()
    const ready = ctx.cooldownReady()
    const now = Date.now()
    if (now > nextSwitch) { strafe = strafe === 'left' ? 'right' : 'left'; nextSwitch = now + rand(350, 1100) }
    bot.setControlState('left', d < 5 && strafe === 'left')
    bot.setControlState('right', d < 5 && strafe === 'right')

    const tapping = now < tapUntil          // w-tap: let go of forward to reset sprint
    const forward = !tapping && (ready ? d > 2.6 : d > SPACE + 0.2)
    bot.setControlState('forward', forward)
    bot.setControlState('sprint', forward)
    bot.setControlState('back', !ready && d < (style === 'defensive' ? SPACE : SPACE - 0.4)) // s-tap spacing
    bot.setControlState('jump', forward && d > 7)
    ctx.moveModel?.(target, d) // the learned model can override the movement above

    if (!ready || d > REACH) return
    if (critNext && bot.entity.onGround) {   // jump now, hit on the way down
      bot.setControlState('sprint', false)
      bot.setControlState('jump', true)
      return
    }
    const falling = !bot.entity.onGround && bot.entity.velocity.y < -0.08
    if (critNext) {
      if (!falling) return
      bot.setControlState('sprint', false)
    }
    if (falling) bot.setControlState('sprint', false) // p-crit: knocked into the air counts too
    ctx.noteSwing?.()
    ctx.swing(target)
    tapUntil = now + 120
    bot.setControlState('back', true)        // s-tap: step out right after the hit
    setTimeout(() => bot.setControlState('back', false), 100)
    // mix sprint knockback combos with crits so it is harder to read
    critNext = Math.random() < (style === 'aggressive' ? 0.2 : 0.5)
  }
}
