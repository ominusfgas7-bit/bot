// opponent has a shield up: hit it with an axe to disable it, then the sword takes over
module.exports = (bot, ctx) => async function axe (target, d) {
  await ctx.equip.hold(ctx.inv.best('axe')?.name)
  bot.setControlState('back', false)
  bot.setControlState('forward', d > 2.6)
  bot.setControlState('sprint', d > 3)
  if (d <= 3 && ctx.cooldownReady()) ctx.swing(target)
}
