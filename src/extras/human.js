// small habits real players have: glance around, look at people, short pauses, go back for items after dying
const { sleep, rand, log } = require('../util')

module.exports = (bot, ctx) => {
  let death = null, nextPause = Date.now() + 40000

  bot.on('death', () => {
    if (bot.entity) death = { pos: bot.entity.position.clone(), dimension: bot.game.dimension, time: Date.now() }
  })

  async function recover () {
    if (!death) return false
    const { pos, dimension, time } = death
    // dropped items vanish after 5 minutes
    if (Date.now() - time > 280000 || dimension !== bot.game.dimension || bot.entity.position.distanceTo(pos) > 400) {
      death = null
      return false
    }
    ctx.task('going back for my stuff')
    await ctx.nav.go(pos, 1)
    await sleep(1500)
    death = null
    log('bot', 'reached my death spot')
    return true
  }

  // stop for a moment and look around, sometimes at a nearby player
  async function pause () {
    if (Date.now() < nextPause) return
    nextPause = Date.now() + rand(30000, 90000)
    const other = bot.nearestEntity(e => e.type === 'player' && e.position.distanceTo(bot.entity.position) < 12)
    for (let i = 0; i < 3 && !ctx.interrupted(); i++) {
      if (other && i === 0) await bot.lookAt(other.position.offset(0, 1.6, 0))
      else await bot.look(bot.entity.yaw + rand(-1.2, 1.2), rand(-0.35, 0.25))
      await sleep(rand(400, 1100))
    }
  }

  return async function step () {
    if (await recover().catch(e => { log('bot', 'could not get my stuff: ' + e.message); death = null })) return true
    await pause()
    return false
  }
}
