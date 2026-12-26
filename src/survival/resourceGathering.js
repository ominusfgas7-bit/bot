module.exports = (bot, ctx) => {
  const { inv, mining, craft, explore } = ctx
  const isLog = n => /_(log|stem)$/.test(n) && !n.startsWith('stripped')

  async function planks () {
    const log = inv.items().find(i => isLog(i.name))
    if (log) await craft.craft(log.name.replace(/_(log|stem)$/, '_planks'), false)
  }
  async function wood () {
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
