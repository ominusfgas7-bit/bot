// lava and fire escape, torches underground, hiding at night, blaze and enderman hunting
const { Vec3 } = require('vec3')
const { sleep, log } = require('../util')

module.exports = (bot, ctx) => {
  const { inv, equip, nav, craft, shelter, mining, explore } = ctx
  let escaping = false, lastTorch = null

  async function escapeLava () {
    if (escaping || !bot.entity || ctx.manual || ctx.afk) return
    const inLava = bot.entity.isInLava
    const burning = bot.entity.metadata?.[0] & 1
    if (!inLava && !burning) return
    escaping = true
    try {
      ctx.interrupt()
      log('danger', inLava ? 'in lava, getting out' : 'on fire')
      const water = bot.findBlock({ matching: bot.registry.blocksByName.water.id, maxDistance: 16 })
      const dry = bot.findBlocks({ matching: b => !!b && b.boundingBox === 'block', maxDistance: 8, count: 200 })
        .find(p => bot.blockAt(p.offset(0, 1, 0))?.name === 'air' && bot.blockAt(p.offset(0, 2, 0))?.name === 'air')
      const goal = water?.position || dry?.offset(0, 1, 0)
      if (inLava) bot.setControlState('jump', true)
      if (goal) await nav.go(goal, 0).catch(() => {})
    } finally { bot.setControlState('jump', false); escaping = false }
  }

  async function torches () {
    const p = bot.entity.position.floored()
    if (p.y > 50 || bot.game.dimension !== 'overworld') return
    if (lastTorch && lastTorch.distanceTo(p) < 8) return
    if (inv.count('torch') === 0) {
      if (!inv.count(n => n === 'coal' || n === 'charcoal') || !inv.count('stick')) return
      await craft.craft('torch', false)
    }
    const floor = bot.blockAt(p.offset(0, -1, 0))
    if (!inv.find('torch') || floor?.boundingBox !== 'block' || bot.blockAt(p)?.name !== 'air') return
    await equip.hold('torch')
    await bot.placeBlock(floor, new Vec3(0, 1, 0)).catch(() => {})
    lastTorch = p
  }

  // hurt at night with no bed: wall in and wait
  async function hideAtNight () {
    if (bot.game.dimension !== 'overworld' || !shelter.isNight() || bot.health >= 12 || !inv.block() || (bot.food < 18 && ctx.food.supply() === 0)) return false
    ctx.task('hiding for the night')
    await shelter.box()
    for (let i = 0; i < 30 && shelter.isNight() && !ctx.interrupted(); i++) {
      if (bot.food < 18) await ctx.food.eat()
      if (bot.health >= 18) break
      await sleep(2000)
    }
    return true
  }

  // in the nether with diamond armour: collect blaze rods; ender pearls wherever endermen are
  async function hunt () {
    if (ctx.cfg.features.netherHunt === false || bot.health < 16) return false
    if (!['helmet', 'chestplate', 'leggings', 'boots'].every(a => inv.has('diamond_' + a) || inv.has('netherite_' + a))) return false
    const wanted = []
    if (inv.count('blaze_rod') < 7) wanted.push('blaze')
    if (inv.count('ender_pearl') < 12) wanted.push('enderman')
    const prey = bot.nearestEntity(e => wanted.includes(e.name) && !(e.ignoreUntil > Date.now()) &&
      e.position.distanceTo(bot.entity.position) < 24)
    if (!prey) return false
    ctx.task(`hunting ${prey.name}`)
    ctx.combat.engage(prey, 'hunt')
    return true
  }

  async function step () {
    await torches()
    if (await hideAtNight()) return true
    return hunt()
  }
  const timer = setInterval(() => escapeLava().catch(() => { escaping = false }), 300)
  bot.once('end', () => clearInterval(timer))
  return { step, mining, explore }
}
