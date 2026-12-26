module.exports = (bot, ctx) => async function axe (target, d) {
  // swap to axe to break a raised shield
  await ctx.equip.hold(ctx.inv.best('axe')?.name)
  bot.setControlState('forward', d > 2.5)
  bot.setControlState('sprint', d > 3)
  if (d <= 3 && ctx.cooldownReady()) ctx.swing(target)
}
