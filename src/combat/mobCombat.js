module.exports = (bot, ctx) => async function mob (target, d) {
  const { equip, nav } = ctx
  // creeper: hit and back off; ghast and others out of reach: bow
  if (['creeper', 'ghast', 'blaze', 'phantom'].includes(target.name) && d > 5 && ctx.ranged.canShoot()) {
    return ctx.ranged.shoot(target)
  }
  // raise shield against an incoming arrow or fireball
  const incoming = Object.values(bot.entities).find(e => /arrow|fireball/.test(e.name || '') &&
    e.position.distanceTo(bot.entity.position) < 8 && e.velocity.norm() > 0.3 &&
    bot.entity.position.minus(e.position).normalize().dot(e.velocity.normalize()) > 0.9)
  if (incoming && bot.inventory.slots[45]?.name === 'shield') {
    await bot.lookAt(incoming.position, true)
    bot.activateItem(true)
    await bot.waitForTicks(12)
    return bot.deactivateItem()
  }
  if (target.name === 'enderman') await bot.lookAt(target.position.offset(0, 0.5, 0), true)
  await equip.weapon()
  if (d > 4) return bot.pathfinder.setGoal(new nav.goals.GoalFollow(target, 2), true)
  nav.stop()
  await bot.lookAt(target.position.offset(0, (target.height || 1.6) * 0.8, 0), true)
  // keep ~3.5 blocks while recharging, step in to 3 to hit
  const ready = ctx.cooldownReady()
  bot.setControlState('back', !ready && d < 3.3)
  bot.setControlState('forward', ready ? d > 2.8 : d > 3.7)
  if (target.name !== 'creeper') ctx.moveModel?.(target, d) // practise movement on mobs too
  if (d <= 3 && ctx.cooldownReady()) { ctx.noteSwing?.(); ctx.swing(target) }
}
