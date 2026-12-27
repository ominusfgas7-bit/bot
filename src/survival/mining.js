const { Vec3 } = require('vec3')
const { log } = require('../util')

module.exports = (bot, ctx) => {
  const AIR = ['air', 'cave_air']
  const SIDES = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
  // only blocks a real player could see: no x-ray
  const exposed = p => SIDES.some(d => AIR.includes(bot.blockAt(p.offset(...d))?.name))
  let dir = new Vec3(1, 0, 0)

  const skip = new Map() // unreachable blocks, ignored for 2 minutes
  const withTimeout = (promise, ms) => {
    let timer
    return Promise.race([promise, new Promise((resolve, reject) => {
      timer = setTimeout(() => { ctx.nav.stop(); reject(new Error('took too long')) }, ms)
    })]).finally(() => clearTimeout(timer))
  }

  // returns true only if something was really mined
  async function collect (test, amount = 1) {
    const found = bot.findBlocks({ matching: b => !!b && test(b.name), maxDistance: 48, count: 96 })
      .filter(p => exposed(p) && !(skip.get(p.toString()) > Date.now()))
    let mined = 0, failed = 0
    for (const pos of found) {
      if (mined >= amount || failed >= 3 || ctx.interrupted()) break
      const name = bot.blockAt(pos)?.name
      try {
        await withTimeout(ctx.nav.go(pos, 3), 20000)
        const block = bot.blockAt(pos)
        if (!block || !test(block.name)) continue
        if (!bot.canDigBlock(block)) throw new Error('cannot reach it from here')
        await bot.tool.equipForBlock(block)
        await withTimeout(bot.dig(block), 20000)
        await bot.waitForTicks(10)
        if (bot.blockAt(pos)?.name === name) throw new Error('block came back (protected area?)')
        mined++
        log('mine', `got ${name}`)
        await withTimeout(ctx.nav.go(pos, 1), 6000).catch(() => {}) // pick up the drop
      } catch (e) {
        if (ctx.interrupted()) break
        failed++
        skip.set(pos.toString(), Date.now() + 120000)
        log('mine', `skipping ${name} at ${pos.x} ${pos.y} ${pos.z}: ${e.message}`)
      }
    }
    return mined > 0
  }
  const danger = p => ['lava', 'water', 'fire', null].includes(bot.blockAt(p)?.name ?? null)

  // one step of a safe staircase / branch tunnel toward targetY
  async function stripMine (targetY) {
    const feet = bot.entity.position.floored()
    const down = Math.sign(targetY - feet.y)
    const next = feet.plus(dir).offset(0, down, 0)
    const cells = [next.offset(0, 2, 0), next.offset(0, 1, 0), next]
    if (down === 1) cells.unshift(feet.offset(0, 2, 0))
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
