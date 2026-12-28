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
  let pulls = 0, badWindows = 0, lastSpot = null, escapedFrom = null
  const held = () => Date.now() < (bot.holdUntil || 0) // waiting for a teleport: don't move at all
  let before = null, moved = ''
  const xyz = p => `${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}`
  bot._client?.prependListener('position', () => { before = bot.entity?.position?.clone() })
  // half-jump freeze: a teleport lets the bot jump again at once, straight into the next pullback.
  // After 3 quick pullbacks, let go of every key so it can fall and settle
  let recent = []
  bot.on('forcedMove', () => {
    const now = Date.now()
    recent = [...recent.filter(t => now - t < 2000), now]
    if (recent.length >= 3 && !(now < bot.calmUntil)) {
      recent = []
      bot.calmUntil = now + 1500
      bot.pathfinder?.setGoal(null)
      bot.clearControlStates?.()
    }
    pulls++
    if (before) moved = `, bot was at ${xyz(before)} and server put it at ${xyz(bot.entity.position)}`
  })
  const feet = () => {
    const p = bot.entity?.position
    if (!p) return '?'
    return `${bot.blockAt(p)?.name} on ${bot.blockAt(p.offset(0, -1, 0))?.name}${bot.entity.isInWater ? ' (in water)' : ''}`
  }
  const report = setInterval(() => {
    if (pulls >= 5) log('warn', `server pulled the bot back ${pulls} times in 10s (anti-cheat?) at ${bot.entity?.position.floored()} standing in ${feet()}${moved}`)
    const here = bot.entity?.position.clone()
    badWindows = pulls >= 30 && lastSpot && here && here.distanceTo(lastSpot) < 1.5 ? badWindows + 1 : 0
    lastSpot = here
    pulls = 0
    if (badWindows < 3) return
    badWindows = 0
    // reconnecting puts the bot back on the same spot, so teleport away first
    if (bot.escape && !(escapedFrom && here.distanceTo(escapedFrom) < 16)) {
      escapedFrom = here
      log('warn', 'stuck in a pullback loop, teleporting away')
      return bot.escape()
    }
    log('warn', 'still stuck, reconnecting')
    escapedFrom = null
    bot.quit()
  }, 10000)

  // 4. walking but not getting anywhere: hop sideways and let the task replan
  let anchor = null, since = 0, side = 'left'
  const unstick = setInterval(() => {
    const moving = !held() && bot.entity && bot.pathfinder?.isMoving() && !bot.pathfinder.isMining() && !bot.pathfinder.isBuilding()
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
    if (held()) { if (floating) bot.setControlState('jump', false); floating = false; return }
    if (bot.pathfinder?.isMoving()) { floating = false; return }
    if (bot.entity?.isInWater) { bot.setControlState('jump', true); floating = true }
    else if (floating) { bot.setControlState('jump', false); floating = false }
  })
  bot.once('end', () => { clearInterval(report); clearInterval(unstick) })
}
