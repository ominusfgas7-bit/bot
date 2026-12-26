const { Vec3 } = require('vec3')

module.exports = (bot, ctx) => {
  const AIR = ['air', 'cave_air']
  const SIDES = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
  // only blocks a real player could see: no x-ray
  const exposed = p => SIDES.some(d => AIR.includes(bot.blockAt(p.offset(...d))?.name))
  let dir = new Vec3(1, 0, 0)

  async function collect (test, amount = 1) {
    const targets = bot.findBlocks({ matching: b => !!b && test(b.name), maxDistance: 48, count: 48 })
      .filter(exposed).slice(0, amount).map(p => bot.blockAt(p)).filter(Boolean)
    if (!targets.length) return false
    await bot.collectBlock.collect(targets, { ignoreNoPath: true })
    return true
  }
  const danger = p => ['lava', 'water', 'fire', null].includes(bot.blockAt(p)?.name ?? null)

  // one step of a safe staircase / branch tunnel toward targetY
  async function stripMine (targetY) {
    const feet = bot.entity.position.floored()
    const down = feet.y > targetY ? -1 : 0
    const next = feet.plus(dir).offset(0, down, 0)
    const cells = [next.offset(0, 2, 0), next.offset(0, 1, 0), next]
    const floor = bot.blockAt(next.offset(0, -1, 0))
    const unsafe = [...cells, ...cells.map(c => c.plus(dir)), next.offset(0, 3, 0)].some(danger) ||
      !floor || floor.boundingBox !== 'block'
    if (unsafe) { dir = new Vec3(-dir.z, 0, dir.x); return }
    for (const c of cells) {
      if (ctx.interrupted()) return
      const b = bot.blockAt(c)
      if (b && b.boundingBox === 'block' && bot.canDigBlock(b)) {
        await bot.tool.equipForBlock(b)
        await bot.dig(b)
      }
    }
    await ctx.nav.go(next, 0)
  }
  return { collect, stripMine, exposed }
}
