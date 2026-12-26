const { Vec3 } = require('vec3')
const { sleep, rand } = require('../util')
const AIR = ['air', 'cave_air']

module.exports = (bot, ctx) => {
  const { inv, nav } = ctx

  async function place (name) {
    const item = inv.find(name)
    if (!item) return null
    const base = bot.entity.position.floored()
    for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[2,0],[0,2]]) {
      const spot = base.offset(dx, 0, dz)
      const below = bot.blockAt(spot.offset(0, -1, 0))
      if (AIR.includes(bot.blockAt(spot)?.name) && below?.boundingBox === 'block') {
        await bot.equip(item, 'hand')
        await bot.placeBlock(below, new Vec3(0, 1, 0))
        return bot.blockAt(spot)
      }
    }
    return null
  }
  async function station (name) {
    const id = bot.registry.blocksByName[name].id
    const found = bot.findBlock({ matching: id, maxDistance: 24 })
    if (found && await nav.go(found.position, 2).then(() => true, () => false)) return found
    if (!inv.find(name)) await craft(name, name !== 'crafting_table')
    return place(name)
  }
  async function craft (name, useTable = true) {
    const item = bot.registry.itemsByName[name]
    if (!item) return false
    const table = useTable ? await station('crafting_table') : null
    const recipe = bot.recipesFor(item.id, null, 1, table)[0]
    if (!recipe) return false
    await bot.craft(recipe, 1, table)
    await sleep(rand(350, 900))
    return true
  }
  async function smelt (input, amount = 8) {
    const block = await station('furnace')
    const fuel = inv.items().find(i => /^(coal|charcoal)$|_planks$/.test(i.name))
    const raw = inv.find(input)
    if (!block || !fuel || !raw) return false
    const n = Math.min(raw.count, amount)
    const furnace = await bot.openFurnace(block)
    try {
      if (furnace.outputItem()) await furnace.takeOutput()
      const per = fuel.name.endsWith('_planks') ? 1.5 : 8
      await furnace.putFuel(fuel.type, null, Math.min(fuel.count, Math.ceil(n / per)))
      await furnace.putInput(raw.type, null, n)
      for (let t = 0; t < n * 11 && !ctx.interrupted(); t++) await sleep(1000)
      if (furnace.outputItem()) await furnace.takeOutput()
    } finally { furnace.close() }
    return true
  }
  return { craft, smelt, station, place }
}
