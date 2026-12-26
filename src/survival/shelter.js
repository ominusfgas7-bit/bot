const { Vec3 } = require('vec3')
const { sleep } = require('../util')

module.exports = (bot, ctx) => {
  const { inv } = ctx
  const isNight = () => bot.time.timeOfDay > 13000 && bot.time.timeOfDay < 23000

  async function sleepInBed () {
    if (!isNight()) return false
    const bed = bot.findBlock({ matching: b => bot.isABed(b), maxDistance: 24 })
    if (!bed) return false
    await ctx.nav.go(bed.position, 2)
    await bot.sleep(bed)
    return true
  }
  // emergency: wall in the four sides, two high
  async function box () {
    const base = bot.entity.position.floored()
    for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      for (const dy of [0, 1]) {
        const target = base.offset(dx, dy, dz)
        const under = bot.blockAt(target.offset(0, -1, 0))
        const item = inv.block()
        if (!item || bot.blockAt(target)?.boundingBox === 'block' || under?.boundingBox !== 'block') continue
        await bot.equip(item, 'hand')
        await bot.placeBlock(under, new Vec3(0, 1, 0)).catch(() => {})
        await sleep(150)
      }
    }
  }
  return { sleepInBed, box, isNight }
}
