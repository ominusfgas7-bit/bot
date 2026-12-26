// gets obsidian and flint and steel, builds a portal, walks through
const { Vec3 } = require('vec3')
const { sleep, log } = require('../util')

module.exports = (bot, ctx) => {
  const { inv, mining, craft, nav, equip } = ctx
  const UP = new Vec3(0, 1, 0)
  const find = name => bot.findBlock({ matching: bot.registry.blocksByName[name].id, maxDistance: 48 })

  async function walkThrough (portal) {
    const from = bot.game.dimension
    await nav.go(portal.position, 0)
    for (let i = 0; i < 20 && bot.game.dimension === from; i++) await sleep(500)
    return bot.game.dimension !== from
  }
  // pour water beside still lava to turn it into obsidian, then take the water back
  async function makeObsidian () {
    if (!inv.find('water_bucket')) return false
    const lava = bot.findBlocks({ matching: bot.registry.blocksByName.lava.id, maxDistance: 24, count: 40 })
      .map(p => bot.blockAt(p)).find(b => b.metadata === 0 && bot.blockAt(b.position.offset(0, 1, 0))?.name === 'air')
    if (!lava) return false
    await nav.go(lava.position, 3)
    await equip.hold('water_bucket')
    await bot.lookAt(lava.position.offset(0.5, 1, 0.5), true)
    bot.activateItem()
    await sleep(800)
    if (await equip.hold('bucket')) { bot.activateItem(); await sleep(500) }
    return true
  }
  async function build () {
    const o = bot.entity.position.floored().offset(-1, 0, 2)
    const at = (x, y) => o.offset(x, y, 0)
    const ground = [0, 1, 2, 3].every(x => bot.blockAt(at(x, -1))?.boundingBox === 'block')
    if (!ground) return ctx.explore.wander()
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 4; x++) {
        const b = bot.blockAt(at(x, y))
        if (b.name !== 'obsidian' && b.boundingBox === 'block' && bot.canDigBlock(b)) {
          await bot.tool.equipForBlock(b)
          await bot.dig(b)
        }
      }
    }
    // corners are throwaway blocks that give the sides something to build on
    const put = async (x, y, ref, face, name) => {
      if (bot.blockAt(at(x, y))?.name === name) return
      await equip.hold(name)
      await bot.placeBlock(bot.blockAt(ref), face)
    }
    const filler = () => inv.block()?.name
    const side = new Vec3(1, 0, 0)
    for (const x of [0, 3]) await put(x, 0, at(x, -1), UP, filler())
    await put(1, 0, at(1, -1), UP, 'obsidian')
    await put(2, 0, at(2, -1), UP, 'obsidian')
    for (let y = 1; y <= 3; y++) for (const x of [0, 3]) await put(x, y, at(x, y - 1), UP, 'obsidian')
    for (const x of [0, 3]) await put(x, 4, at(x, 3), UP, filler())
    await put(1, 4, at(0, 4), side, 'obsidian')
    await put(2, 4, at(1, 4), side, 'obsidian')
    await equip.hold('flint_and_steel')
    await bot.activateBlock(bot.blockAt(at(1, 0)), UP)
    log('portal', 'lit')
    return true
  }
  async function enter () {
    const existing = find('nether_portal')
    if (existing) return walkThrough(existing)
    if (!inv.find('flint_and_steel')) {
      ctx.task('making flint and steel')
      if (!inv.find('flint')) return mining.collect(n => n === 'gravel', 3)
      if (!inv.find('iron_ingot')) return mining.collect(n => n.endsWith('iron_ore'), 1).then(() => craft.smelt('raw_iron'))
      return craft.craft('flint_and_steel', false)
    }
    if (inv.count('obsidian') < 10) {
      ctx.task(`getting obsidian ${inv.count('obsidian')}/10`)
      if (await mining.collect(n => n === 'obsidian', 2)) return true
      if (!inv.find('water_bucket')) return inv.find('iron_ingot') || inv.find('bucket')
        ? fillBucket() : mining.collect(n => n.endsWith('iron_ore'), 3).then(() => craft.smelt('raw_iron'))
      if (await makeObsidian()) return true
      return mining.stripMine(-52)
    }
    ctx.task('building a nether portal')
    return build()
  }
  async function fillBucket () {
    if (!inv.find('bucket') && !await craft.craft('bucket')) return false
    const water = bot.findBlocks({ matching: bot.registry.blocksByName.water.id, maxDistance: 48, count: 30 })
      .map(p => bot.blockAt(p)).find(b => b.metadata === 0 && bot.blockAt(b.position.offset(0, 1, 0))?.name === 'air')
    if (!water) return ctx.explore.wander()
    await nav.go(water.position, 3)
    await equip.hold('bucket')
    await bot.lookAt(water.position.offset(0.5, 0.8, 0.5), true)
    bot.activateItem()
    await sleep(500)
    return true
  }
  return { enter, fillBucket }
}
