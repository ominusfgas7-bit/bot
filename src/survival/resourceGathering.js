module.exports = (bot, ctx) => {
  const { inv, mining, craft, explore } = ctx
  const isLog = n => /_(log|stem)$/.test(n) && !n.startsWith('stripped')

  async function planks () {
    const log = inv.items().find(i => isLog(i.name))
    if (log) await craft.craft(log.name.replace(/_(log|stem)$/, '_planks'), false)
  }
  // deep in a mine with no trees close by: stairs up first
  const underground = () => bot.game.dimension === 'overworld' && bot.entity.position.y < 60 &&
    !bot.findBlock({ matching: b => !!b && isLog(b.name), maxDistance: 8 })
  async function wood () {
    if (underground()) return mining.stripMine(64)
    if (!await mining.collect(isLog, 4)) await explore.wander()
  }
  async function stone () {
    if (!await mining.collect(n => n === 'stone' || n === 'deepslate', 6)) {
      await mining.stripMine(bot.entity.position.y - 4)
    }
  }
  const coal = () => mining.collect(n => n.endsWith('coal_ore'), 4)
  const woodStock = () => inv.count(n => n.endsWith('_planks')) + inv.count(isLog) * 4
  return { planks, wood, stone, coal, woodStock, isLog }
}
