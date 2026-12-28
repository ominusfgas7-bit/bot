// workarounds for library bugs that make the server reject what the bot does
const { log } = require('./util')

module.exports = bot => {
  // 1. ores and obsidian: mineflayer ignores the pickaxe's speed, so digging times are wrong
  bot.once('inject_allowed', () => {
    for (const block of bot.registry.blocksArray) {
      if (block.material?.startsWith('incorrect_for_') && block.harvestTools) block.material = 'mineable/pickaxe'
    }
  })

  // 2. rounding error lets the bot walk a hair into walls; the server then snaps it back forever
  const AABB = require(require.resolve('prismarine-physics/lib/aabb.js', { paths: [require.resolve('mineflayer')] }))
  if (!AABB.prototype.roundingFixed) {
    AABB.prototype.roundingFixed = true
    const E = 1e-7
    for (const axis of ['X', 'Y', 'Z']) {
      const original = AABB.prototype[`computeOffset${axis}`]
      AABB.prototype[`computeOffset${axis}`] = function (other, offset) {
        const slim = other.clone()
        for (const a of ['X', 'Y', 'Z']) if (a !== axis) { slim[`min${a}`] += E; slim[`max${a}`] -= E }
        return original.call(this, slim, offset)
      }
    }
  }

  // 3. tell the console when the server keeps pulling the bot back (usually anti-cheat)
  let pulls = 0, badWindows = 0, lastSpot = null
  bot.on('forcedMove', () => { pulls++ })
  const feet = () => {
    const p = bot.entity?.position
    if (!p) return '?'
    return `${bot.blockAt(p)?.name} on ${bot.blockAt(p.offset(0, -1, 0))?.name}${bot.entity.isInWater ? ' (in water)' : ''}`
  }
  const report = setInterval(() => {
    if (pulls >= 5) log('warn', `server pulled the bot back ${pulls} times in 10s (anti-cheat?) at ${bot.entity?.position.floored()} standing in ${feet()}`)
    const here = bot.entity?.position.clone()
    badWindows = pulls >= 30 && lastSpot && here && here.distanceTo(lastSpot) < 1.5 ? badWindows + 1 : 0
    lastSpot = here
    pulls = 0
    if (badWindows >= 6) { badWindows = 0; log('warn', 'stuck in a pullback loop, reconnecting'); bot.quit() }
  }, 10000)

  // 4. walking but not getting anywhere: hop sideways and let the task replan
  let anchor = null, since = 0, side = 'left'
  const unstick = setInterval(() => {
    const moving = bot.entity && bot.pathfinder?.isMoving() && !bot.pathfinder.isMining() && !bot.pathfinder.isBuilding()
    if (!moving || !anchor || bot.entity.position.distanceTo(anchor) > 0.6) {
      anchor = bot.entity?.position.clone(); since = Date.now(); return
    }
    if (Date.now() - since < 4000) return
    since = Date.now(); side = side === 'left' ? 'right' : 'left'
    log('move', 'stuck, hopping out')
    bot.pathfinder.setGoal(null)
    for (const c of ['jump', 'back', side]) bot.setControlState(c, true)
    setTimeout(() => bot.clearControlStates(), 500)
  }, 500)

  // 5. keep the head above water
  let floating = false
  bot.on('physicsTick', () => {
    if (bot.pathfinder?.isMoving()) { floating = false; return }
    if (bot.entity?.isInWater) { bot.setControlState('jump', true); floating = true }
    else if (floating) { bot.setControlState('jump', false); floating = false }
  })
  bot.once('end', () => { clearInterval(report); clearInterval(unstick) })
}
