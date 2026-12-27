// small wheat farm next to water: till, plant, harvest, replant, bake bread
const { Vec3 } = require('vec3')
const { sleep, log } = require('../util')
const { state, save, flat } = require('../memory/stateManager')
const UP = new Vec3(0, 1, 0)

module.exports = (bot, ctx) => {
  const { inv, mining, craft, nav, equip } = ctx
  let next = 0
  const id = n => bot.registry.blocksByName[n].id
  const above = p => bot.blockAt(p.offset(0, 1, 0))
  const around = (names, test) => bot.findBlocks({ matching: names.map(id), maxDistance: 48, count: 200 })
    .filter(p => test(p))
  const nearWater = p => !!bot.findBlock({ point: p, matching: id('water'), maxDistance: 4 })

  async function plant (pos) {
    if (!await equip.hold('wheat_seeds')) return
    await nav.go(pos, 2)
    await bot.placeBlock(bot.blockAt(pos), UP).catch(() => {})
  }
  async function sugarcane () {
    const tall = around(['sugar_cane'], p => bot.blockAt(p.offset(0, -1, 0))?.name === 'sugar_cane' &&
      bot.blockAt(p.offset(0, -2, 0))?.name !== 'sugar_cane').slice(0, 12)
    for (const p of tall) {
      if (ctx.interrupted()) return
      await nav.go(p, 2)
      await bot.dig(bot.blockAt(p))
      await sleep(400)
      await nav.go(p, 1).catch(() => {})
    }
    const beside = p => [[1,0],[-1,0],[0,1],[0,-1]].some(([x, z]) => bot.blockAt(p.offset(x, 0, z))?.name === 'water')
    const spots = around(['dirt', 'grass_block', 'sand'], p => above(p)?.name === 'air' && beside(p)).slice(0, inv.count('sugar_cane'))
    for (const p of spots) {
      if (ctx.interrupted() || !await equip.hold('sugar_cane')) return
      await nav.go(p, 2)
      await bot.placeBlock(bot.blockAt(p), UP).catch(() => {})
    }
  }
  async function work () {
    await sugarcane()
    const ripe = around(['wheat'], p => bot.blockAt(p).getProperties().age >= 7).slice(0, 8)
    for (const p of ripe) {
      if (ctx.interrupted()) return
      await nav.go(p, 1)
      await bot.dig(bot.blockAt(p))
      await sleep(400)
      await plant(p.offset(0, -1, 0))
    }
    if (inv.count('wheat') >= 3) await craft.craft('bread')

    if (!inv.best('hoe')) {
      if (inv.count('cobblestone') >= 2 && inv.count('stick') >= 2) await craft.craft('stone_hoe')
      if (!inv.best('hoe')) return
    }
    if (!inv.find('wheat_seeds')) {
      await mining.collect(n => n === 'short_grass' || n === 'tall_grass', 8)
      if (!inv.find('wheat_seeds')) return
    }
    const empty = around(['farmland'], p => above(p)?.name === 'air')
    for (const p of empty.slice(0, inv.count('wheat_seeds'))) { if (!ctx.interrupted()) await plant(p) }

    const plots = around(['farmland'], () => true).length
    if (plots >= 16) return
    const soil = around(['dirt', 'grass_block'], p => above(p)?.name === 'air' && nearWater(p)).slice(0, Math.min(6, 16 - plots))
    for (const p of soil) {
      if (ctx.interrupted()) return
      await nav.go(p, 2)
      await equip.hold(inv.best('hoe').name)
      await bot.activateBlock(bot.blockAt(p), UP)
      await sleep(400)
      if (bot.blockAt(p)?.name === 'farmland') {
        if (!state.farm) { state.farm = flat(p); save(); log('farm', 'started a farm') }
        await plant(p)
      }
    }
  }
  // runs every 10 minutes once the bot has stone tools
  async function step () {
    if (ctx.cfg.features.farm === false || Date.now() < next || bot.game.dimension !== 'overworld') return false
    if (!inv.best('pickaxe') || inv.best('pickaxe').name.startsWith('wooden')) return false
    next = Date.now() + 600000
    ctx.task('farming')
    // cook raw meat while at it
    const raw = ['beef', 'porkchop', 'mutton'].find(n => inv.count(n) >= 3)
    if (raw) await craft.smelt(raw)
    if (state.farm && nav.distance(state.farm) > 32) await nav.go(state.farm, 4).catch(() => {})
    await work()
    return true
  }
  return { step }
}
