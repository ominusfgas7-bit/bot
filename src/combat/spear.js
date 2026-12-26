// 1.21.11 spears: long jab (about 2 to 4.5 blocks) and a sprinting charge
// The jab is sent as the "stab" player action, not a normal attack. EXPERIMENTAL.
module.exports = (bot, ctx) => {
  let sequence = 0, lastCharge = 0
  const best = () => ctx.inv.best('spear')

  function stab () {
    bot._client.write('block_dig', { status: 7, location: { x: 0, y: 0, z: 0 }, face: 0, sequence: ++sequence })
    bot.swingArm()
  }
  async function jab (target, d) {
    await ctx.equip.hold(best().name)
    await bot.lookAt(target.position.offset(0, 1.2, 0), true)
    bot.setControlState('back', d < 3.3)          // stay at long range, outside sword reach
    bot.setControlState('forward', d > 4.2)
    bot.setControlState('sprint', d > 4.2)
    if (d >= 2.2 && d <= 4.4 && ctx.cooldownReady()) { ctx.markSwing(); stab() }
  }
  const canCharge = (target, d) => !!best() && d > 7 && d < 16 && Date.now() - lastCharge > 8000 &&
    Math.abs(target.position.y - bot.entity.position.y) < 1.5 && bot.food > 6

  // hold use and sprint through the target: faster relative speed = more damage
  async function charge (target) {
    lastCharge = Date.now()
    ctx.nav.stop()
    await ctx.equip.hold(best().name)
    await bot.lookAt(target.position.offset(0, 1.2, 0), true)
    bot.activateItem()
    try {
      for (let t = 0; t < 50 && target.isValid; t++) {
        await bot.lookAt(target.position.offset(0, 1.2, 0), true)
        bot.setControlState('forward', true)
        bot.setControlState('sprint', true)
        if (ctx.threats.dist(target) < 2) break
        await bot.waitForTicks(1)
      }
    } finally { bot.deactivateItem(); bot.clearControlStates() }
  }
  return { has: () => !!best(), jab, canCharge, charge }
}
