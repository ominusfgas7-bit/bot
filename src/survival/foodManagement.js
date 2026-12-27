const BAD = ['rotten_flesh', 'spider_eye', 'pufferfish', 'poisonous_potato', 'chorus_fruit', 'chicken', 'suspicious_stew']
const ANIMALS = ['cow', 'pig', 'sheep']

module.exports = (bot, ctx) => {
  const { inv } = ctx
  const foods = () => inv.items().filter(i => bot.registry.foodsByName[i.name] && !BAD.includes(i.name))
  let eating = false

  async function eat (emergency = false) {
    if (eating) return false
    const gapple = inv.find('enchanted_golden_apple') || inv.find('golden_apple')
    const item = (emergency && gapple) || foods().filter(i => !i.name.includes('golden_apple'))
      .sort((a, b) => bot.registry.foodsByName[b.name].foodPoints - bot.registry.foodsByName[a.name].foodPoints)[0]
    if (!item || (bot.food >= 18 && !(emergency && gapple))) return false
    eating = true
    try {
      await bot.equip(item, 'hand')
      await bot.consume()
      return true
    } finally { eating = false }
  }
  async function hunt () {
    const prey = bot.nearestEntity(e => ANIMALS.includes(e.name) && !(e.ignoreUntil > Date.now()) &&
      Math.abs(e.position.y - bot.entity.position.y) < 5 && e.position.distanceTo(bot.entity.position) < 32)
    if (!prey) return false
    ctx.combat.engage(prey, 'hunt')
    return true
  }
  const supply = () => foods().reduce((n, i) => n + i.count, 0)
  return { eat, hunt, supply, isEating: () => eating }
}
