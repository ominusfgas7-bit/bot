// jobs you can ask for: mine <block> [n], house. One at a time, survival and combat still interrupt.
const { Vec3 } = require('vec3')
const { sleep, log } = require('../util')

module.exports = (bot, ctx) => {
  const { inv, mining, nav, equip, gather, explore } = ctx
  let job = null

  const buildBlock = () => inv.items().find(i => /_planks$|^cobblestone$|^cobbled_deepslate$|^dirt$/.test(i.name))
  const solid = p => bot.blockAt(p)?.boundingBox === 'block'
  async function put (pos) {
    if (solid(pos)) return true
    const faces = [[0,-1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]].map(f => new Vec3(...f))
    const face = faces.find(f => solid(pos.plus(f)))
    const item = buildBlock()
    if (!face || !item) return false
    if (bot.entity.position.distanceTo(pos) > 4) await nav.go(pos, 3)
    await bot.equip(item, 'hand')
    await bot.placeBlock(bot.blockAt(pos.plus(face)), face.scaled(-1)).catch(() => {})
    await sleep(200)
    return solid(pos)
  }

  // 5x5 hut, 3 high, with a doorway
  async function house () {
    const need = 70
    if (inv.count(n => /_planks$|^cobblestone$|^cobbled_deepslate$|^dirt$/.test(n)) < need) {
      ctx.task('gathering blocks for a house')
      if (inv.count(gather.isLog)) await gather.planks()
      else await gather.wood()
      return
    }
    ctx.task('building a house')
    const o = job.origin || (job.origin = bot.entity.position.floored().offset(-2, 0, -2))
    const cells = []
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 5; x++) {
        for (let z = 0; z < 5; z++) {
          const edge = x === 0 || x === 4 || z === 0 || z === 4
          const door = x === 2 && z === 0 && y < 2
          if ((y < 3 && edge && !door) || y === 3) cells.push(o.offset(x, y, z))
        }
      }
    }
    // roof goes from the edge inwards so every block has a neighbour
    cells.sort((a, b) => a.y - b.y || Math.max(Math.abs(b.x - o.x - 2), Math.abs(b.z - o.z - 2)) - Math.max(Math.abs(a.x - o.x - 2), Math.abs(a.z - o.z - 2)))
    let missing = 0
    for (const c of cells) {
      if (ctx.interrupted()) return
      if (!await put(c).catch(() => false)) missing++
    }
    log('job', missing ? `house done, ${missing} blocks missing` : 'house done')
    job = null
  }

  async function mine () {
    ctx.task(`mining ${job.block} ${job.got}/${job.amount}`)
    const before = inv.count(n => n === job.drop)
    if (!await mining.collect(n => n === job.block, 1)) {
      if (++job.misses > 8) { log('job', `cannot find ${job.block}`); job = null; return }
      return explore.wander()
    }
    job.got += Math.max(1, inv.count(n => n === job.drop) - before)
    if (job.got >= job.amount) { log('job', `mined ${job.block}`); job = null }
  }

  // returns a message for whoever asked
  function request (text) {
    const [name, block, amount] = text.trim().toLowerCase().split(/\s+/)
    if (name === 'cancel') { job = null; ctx.interrupt?.(); return 'ok dropped it' }
    if (name === 'house') { job = { name }; return 'building a house' }
    if (name === 'mine' && bot.registry.blocksByName[block]) {
      const drop = { stone: 'cobblestone', coal_ore: 'coal', iron_ore: 'raw_iron', diamond_ore: 'diamond' }[block] || block
      job = { name, block, drop, amount: Math.min(Number(amount) || 8, 64), got: 0, misses: 0 }
      return `mining ${job.amount} ${block}`
    }
    return null
  }
  async function step () {
    if (job && /_log$/.test(job.block || '') && bot.entity.position.y < 60 &&
      !bot.findBlock({ matching: b => !!b && b.name === job.block, maxDistance: 8 })) job = null
    if (!job) return false
    await (job.name === 'house' ? house() : mine())
    return true
  }
  return { request, step, equip }
}
